const cron = require('node-cron');
const Customer = require('../models/Customer');
const notificationService = require('./notificationService');

exports.init = () => {
    // Run daily at 00:00 to check for expiring subscriptions
    cron.schedule('0 0 * * *', async () => {
        try {
            const today = new Date();
            const threeDaysFromNow = new Date();
            threeDaysFromNow.setDate(today.getDate() + 3);

            const startOfExpiryDay = new Date(threeDaysFromNow.setHours(0, 0, 0, 0));
            const endOfExpiryDay = new Date(threeDaysFromNow.setHours(23, 59, 59, 999));

            const expiringCustomers = await Customer.find({
                expiryDate: { $gte: startOfExpiryDay, $lte: endOfExpiryDay }
            });

            for (const customer of expiringCustomers) {
                await notificationService.sendNotification({
                    orgId: customer._id,
                    title: 'Subscription Expiring Soon',
                    message: `Your ${customer.subscriptionPlan} subscription expires in 3 days. Please renew to avoid service interruption.`,
                    type: 'SUBSCRIPTION_EXPIRY',
                    link: '/billing/subscription'
                });
            }

            console.log(`Cron: Processed ${expiringCustomers.length} expiring subscriptions.`);
            // Check for trial expiry (one day before and expired)
            const trials = await Customer.find({ isFreeTrial: true });

            for (const customer of trials) {
                const trialExpiry = new Date(customer.trialExpiryDate);
                const oneDayFromNow = new Date(today);
                oneDayFromNow.setDate(oneDayFromNow.getDate() + 1);

                // Trial expiring tomorrow
                if (trialExpiry <= oneDayFromNow && !customer.trialExpiryOneDayEmailSent) {
                    try {
                        const emailService = require('./emailService');
                        await emailService.sendTrialExpiringTomorrowEmail({
                            toEmail: customer.email,
                            orgName: customer.companyName,
                            planName: customer.subscriptionPlan
                        });
                        customer.trialExpiryOneDayEmailSent = true;
                        await customer.save();
                        console.log(`Sent trial expiring tomorrow email to ${customer.email}`);
                    } catch (e) {
                        console.error(`Failed to send trial expiring tomorrow email to ${customer.email}:`, e);
                    }
                }

                // Trial expired
                if (trialExpiry <= today && !customer.trialExpiredEmailSent) {
                    try {
                        const emailService = require('./emailService');
                        await emailService.sendTrialExpiredEmail({
                            toEmail: customer.email,
                            orgName: customer.companyName,
                            planName: customer.subscriptionPlan
                        });
                        customer.trialExpiredEmailSent = true;
                        customer.subscriptionStatus = 'Canceled'; // set status to canceled on expiry
                        await customer.save();
                        console.log(`Sent trial expired email and canceled subscription for ${customer.email}`);
                    } catch (e) {
                        console.error(`Failed to send trial expired email for ${customer.email}:`, e);
                    }
                }
            }
        } catch (err) {
            console.error('Error in Subscription Expiry Cron:', err);
        }
    });

    // Run every minute to auto-complete expired interview rounds
    cron.schedule('* * * * *', async () => {
        try {
            const InterviewRound = require('../models/InterviewRound');
            const Interview = require('../models/Interview');
            
            const now = new Date();
            // Fetch scheduled and in-progress rounds
            const scheduledRounds = await InterviewRound.find({ status: { $in: ['Scheduled', 'In-Progress'] } });
            
            let completedRoundsCount = 0;
            for (const round of scheduledRounds) {
                const completionTime = new Date(round.scheduledTime.getTime() + 60 * 60 * 1000); // 1 hour after scheduled time
                if (completionTime < now) {
                    round.status = 'Completed';
                    await round.save();
                    completedRoundsCount++;
                    console.log(`[Interview Auto-Complete] Round ${round.roundNumber} of interview ${round.interviewId} auto-completed.`);
                }
            }
            if (completedRoundsCount > 0) {
                console.log(`[Interview Auto-Complete] Cron completed: auto-marked ${completedRoundsCount} rounds as Completed.`);
            }

            // Periodically clean up parent interviews whose status should be Completed
            const activeInterviews = await Interview.find({ status: { $in: ['Scheduled', 'In-Progress'] } });
            for (const interview of activeInterviews) {
                const totalRounds = await InterviewRound.find({ interviewId: interview._id });
                if (totalRounds.length > 0) {
                    const nonCompletedRounds = totalRounds.filter(r => 
                        r.status !== 'Completed' && 
                        r.status !== 'Evaluation-Completed' && 
                        r.status !== 'Failed'
                    );
                    if (nonCompletedRounds.length === 0) {
                        interview.status = 'Completed';
                        await interview.save();
                        
                        // Recalculate score and recommendation
                        try {
                            const { updateInterviewOverallScore } = require('../modules/interview/interview.service');
                            await updateInterviewOverallScore(interview._id);
                        } catch (err) {
                            console.error('[Interview Auto-Complete] Failed to recalculate score:', err.message);
                        }

                        console.log(`[Interview Auto-Complete] Parent Interview ${interview._id} status auto-updated to Completed.`);
                    }
                }
            }
        } catch (cronErr) {
            console.error('[Interview Auto-Complete] Error in cron job:', cronErr.message);
        }
    });

    console.log('Notification Cron Jobs Initialized.');
};
