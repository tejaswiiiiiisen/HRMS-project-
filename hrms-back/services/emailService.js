const { Resend } = require('resend');
const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');

let resendInstance = null;

/**
 * Gets or initializes the Resend SDK instance if the key is present.
 * @returns {Resend|null} Resend instance or null if not configured
 */
const getResendInstance = () => {
    if (!resendInstance) {
        if (!process.env.RESEND_API_KEY) {
            return null;
        }
        resendInstance = new Resend(process.env.RESEND_API_KEY);
    }
    return resendInstance;
};

/**
 * Creates a reusable Nodemailer SMTP transporter.
 */
const createSmtpTransporter = () => {
    return nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: parseInt(process.env.SMTP_PORT || '587', 10),
        secure: process.env.SMTP_SECURE === 'true',
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS,
        },
    });
};

/**
 * Sends an email using Nodemailer SMTP fallback.
 * The "from" address is forced to match SMTP_USER to prevent SMTP server rejection,
 * but the displayName is preserved.
 */
const sendSmtpFallback = async ({ to, subject, html, displayName, replyTo, attachments }) => {
    console.log('Falling back to Nodemailer SMTP...');
    const transporter = createSmtpTransporter();

    // Gmail SMTP requires the sender address to match the authenticated account (SMTP_USER).
    // Prepend the displayName so the inbox displays the correct sender name.
    const smtpFrom = displayName ? `${displayName} <${process.env.SMTP_USER}>` : (process.env.EMAIL_FROM || process.env.SMTP_USER);

    const mailOptions = {
        from: smtpFrom,
        to,
        subject,
        html,
        replyTo,
    };

    if (attachments && Array.isArray(attachments)) {
        mailOptions.attachments = attachments.map(att => {
            if (att.path) {
                return {
                    filename: att.filename,
                    content: fs.readFileSync(path.resolve(att.path))
                };
            }
            return att;
        });
    }

    const info = await transporter.sendMail(mailOptions);
    console.log('SMTP email sent successfully:', info.messageId);
    return { id: info.messageId };
};

/**
 * Reusable utility to send emails.
 * Uses Resend SDK if RESEND_API_KEY is configured; otherwise falls back to Nodemailer SMTP.
 * If Resend triggers sandbox restrictions, it automatically self-heals by falling back to SMTP.
 * @param {Object} options - Mail options
 * @param {string} options.to - Recipient email address
 * @param {string} options.subject - Email subject
 * @param {string} options.html - HTML content of the email
 * @param {string} [options.from] - Sender email address/name (e.g. "Name <onboarding@resend.dev>")
 * @param {string} [options.replyTo] - Reply-to email address
 * @param {Array} [options.attachments] - Array of attachments
 * @returns {Promise<any>} Response info
 */
const sendEmail = async ({ to, subject, html, from, replyTo, attachments }) => {
    const defaultFrom = process.env.EMAIL_FROM || 'onboarding@resend.dev';
    const finalFrom = from || defaultFrom;

    // Extract display name and email address at the top level
    let displayName = '';
    let emailAddress = finalFrom;
    const emailMatch = finalFrom.match(/^(.*?)\s*<(.+?)>$/);
    if (emailMatch) {
        displayName = emailMatch[1].trim();
        emailAddress = emailMatch[2].trim();
    }

    let resend = null;
    try {
        resend = getResendInstance();
    } catch (err) {
        console.warn('Resend initialization failed, falling back to SMTP:', err.message);
    }

    if (resend) {
        console.log('Attempting to send email using Resend SDK...');
        
        // Check domain and swap to onboarding@resend.dev if it's a public unverified domain
        let senderEmail = emailAddress;
        const domain = emailAddress.split('@')[1];
        const publicDomains = ['gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'live.com', 'aol.com', 'icloud.com'];
        if (domain && (publicDomains.includes(domain.toLowerCase()) || domain.toLowerCase() === 'example.com')) {
            senderEmail = 'onboarding@resend.dev';
        }

        const fromDisplay = displayName ? `${displayName} <${senderEmail}>` : senderEmail;

        const payload = {
            from: fromDisplay,
            to,
            subject,
            html,
        };

        if (replyTo) {
            payload.reply_to = replyTo;
        }

        if (attachments && Array.isArray(attachments)) {
            payload.attachments = attachments.map(att => {
                if (att.path) {
                    return {
                        filename: att.filename,
                        content: fs.readFileSync(path.resolve(att.path))
                    };
                }
                return att;
            });
        }

        try {
            const { data, error } = await resend.emails.send(payload);

            if (error) {
                const errMsg = error.message || '';
                // Check if we hit sandbox restrictions
                if (errMsg.includes('own email address') || errMsg.includes('verify a domain') || errMsg.includes('unverified')) {
                    console.warn(`Resend sandbox restriction hit: "${errMsg}". Self-healing via SMTP...`);
                    return await sendSmtpFallback({ to, subject, html, displayName, replyTo, attachments });
                }
                console.error('Error sending email through Resend:', error);
                throw new Error(errMsg || 'Failed to send email.');
            }

            return data;
        } catch (resendError) {
            const errMsg = resendError.message || '';
            if (errMsg.includes('own email address') || errMsg.includes('verify a domain') || errMsg.includes('unverified')) {
                console.warn(`Resend sandbox error caught: "${errMsg}". Self-healing via SMTP...`);
                return await sendSmtpFallback({ to, subject, html, displayName, replyTo, attachments });
            }
            throw resendError;
        }
    } else {
        return await sendSmtpFallback({ to, subject, html, displayName, replyTo, attachments });
    }
};

/**
 * Sends an invoice email with PDF attachment (used by payment/registration flow).
 * Uses direct SMTP transport since Resend SDK does not support attachments in free/sandbox tier.
 */
const sendInvoiceEmail = async ({ toEmail, orgName, planName, amountPaid, transactionId, pdfPath, invoiceNumber }) => {
    try {
        const transporter = createSmtpTransporter();
        const absolutePdfPath = path.resolve(pdfPath);
        const pdfBuffer = fs.readFileSync(absolutePdfPath);

        const emailHtml = `
            <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
                <div style="text-align: center; margin-bottom: 20px;">
                    <h1 style="color: #1e3a8a; margin: 0;">HRMS Portal</h1>
                    <p style="color: #666; margin: 5px 0 0 0;">Official Payment Receipt</p>
                </div>
                
                <h2 style="color: #1e3a8a;">Thank you for your payment, ${orgName}!</h2>
                <p>We've successfully verified your payment for your HRMS subscription.</p>
                
                <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
                
                <table style="width: 100%; border-collapse: collapse; background-color: #f9fafb; padding: 15px; border-radius: 6px;">
                    <tr>
                        <td style="padding: 8px 15px; font-weight: bold; border-bottom: 1px solid #e5e7eb;">Invoice Number:</td>
                        <td style="padding: 8px 15px; text-align: right; border-bottom: 1px solid #e5e7eb;">${invoiceNumber}</td>
                    </tr>
                    <tr>
                        <td style="padding: 8px 15px; font-weight: bold; border-bottom: 1px solid #e5e7eb;">Plan Subscribed:</td>
                        <td style="padding: 8px 15px; text-align: right; border-bottom: 1px solid #e5e7eb;">${planName}</td>
                    </tr>
                    <tr>
                        <td style="padding: 8px 15px; font-weight: bold; border-bottom: 1px solid #e5e7eb;">Amount Paid:</td>
                        <td style="padding: 8px 15px; text-align: right; border-bottom: 1px solid #e5e7eb; color: #166534; font-weight: bold;">₹${amountPaid}</td>
                    </tr>
                    <tr>
                        <td style="padding: 8px 15px; font-weight: bold;">Transaction ID:</td>
                        <td style="padding: 8px 15px; text-align: right; font-family: monospace; color: #6b7280;">${transactionId}</td>
                    </tr>
                </table>
                
                <hr style="border: 0; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
                
                <p>Your subscription is now active! Please find your official invoice PDF attached to this email for your accounting records.</p>
                
                <div style="margin-top: 40px; padding-top: 20px; border-top: 2px solid #1e3a8a; text-align: center; font-size: 0.85em; color: #666;">
                    <strong>HRMS Technologies Pvt. Ltd.</strong><br/>
                    Siddhart Nagar, Mayo Link Road, Ajmer-305001, Rajasthan, India<br/>
                    GSTIN: 29XXXXX1234X1ZX | Email: support@hrms.com | Phone: +91 800 123 4567<br/>
                    <br/>
                    <em>This is a system-generated invoice. No physical signature is required.</em>
                </div>
            </div>
        `;

        const mailOptions = {
            from: process.env.EMAIL_FROM || '"HRMS Portal" <noreply@hrms.com>',
            to: toEmail,
            subject: `Invoice ${invoiceNumber} for your HRMS subscription`,
            html: emailHtml,
            attachments: [
                {
                    filename: `Invoice_${invoiceNumber}.pdf`,
                    content: pdfBuffer
                }
            ]
        };

        const info = await transporter.sendMail(mailOptions);
        console.log(`✉️ Invoice email sent successfully: ${info.messageId}`);
        return { id: info.messageId };
    } catch (err) {
        console.error('❌ Nodemailer Invoice Email failure:', err.message);
        throw err;
    }
};

const sendTrialExpiringTomorrowEmail = async ({ toEmail, orgName, planName }) => {
    const html = `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
            <div style="text-align: center; margin-bottom: 20px;">
                <h1 style="color: #6D5DFD; margin: 0;">HRMS Portal</h1>
                <p style="color: #666; margin: 5px 0 0 0;">Free Trial Reminder</p>
            </div>
            
            <h2 style="color: #1e3a8a;">Your Free Trial Expires Tomorrow!</h2>
            <p>Dear Administrator of ${orgName},</p>
            <p>This is a reminder that your 3-day free trial of the <strong>HRMS ${planName} Plan</strong> expires tomorrow.</p>
            <p>To avoid any disruption to your workforce operations, team settings, and employee files, we encourage you to upgrade to a paid plan today.</p>
            
            <div style="text-align: center; margin: 30px 0;">
                <a href="http://localhost:3000/subscription" style="background-color: #6D5DFD; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Upgrade to Paid Plan</a>
            </div>
            
            <p>If you have any questions or need assistance, feel free to reply to this email.</p>
            
            <div style="margin-top: 40px; padding-top: 20px; border-top: 2px solid #6D5DFD; text-align: center; font-size: 0.85em; color: #666;">
                <strong>HRMS Technologies Pvt. Ltd.</strong><br/>
                Email: support@hrms.com | Phone: +91 800 123 4567<br/>
            </div>
        </div>
    `;
    return sendEmail({
        to: toEmail,
        subject: `Your HRMS Free Trial Expires Tomorrow!`,
        html,
        displayName: 'HRMS Portal'
    });
};

const sendTrialExpiredEmail = async ({ toEmail, orgName, planName }) => {
    const html = `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
            <div style="text-align: center; margin-bottom: 20px;">
                <h1 style="color: #ef4444; margin: 0;">HRMS Portal</h1>
                <p style="color: #666; margin: 5px 0 0 0;">Trial Ended</p>
            </div>
            
            <h2 style="color: #1e3a8a;">Your Free Trial Has Ended</h2>
            <p>Dear Administrator of ${orgName},</p>
            <p>We hope you enjoyed using HRMS. Your 3-day free trial of the <strong>HRMS ${planName} Plan</strong> has ended.</p>
            <p>Your access to the platform has been restricted. You can easily restore full access and retrieve all your data by purchasing a subscription.</p>
            
            <div style="text-align: center; margin: 30px 0;">
                <a href="http://localhost:3000/subscription" style="background-color: #ef4444; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">Purchase Subscription</a>
            </div>
            
            <p>Thank you for trying out HRMS!</p>
            
            <div style="margin-top: 40px; padding-top: 20px; border-top: 2px solid #ef4444; text-align: center; font-size: 0.85em; color: #666;">
                <strong>HRMS Technologies Pvt. Ltd.</strong><br/>
                Email: support@hrms.com | Phone: +91 800 123 4567<br/>
            </div>
        </div>
    `;
    return sendEmail({
        to: toEmail,
        subject: `Your HRMS Free Trial Has Ended`,
        html,
        displayName: 'HRMS Portal'
    });
};

/**
 * Send interview scheduled/rescheduled notification email to the candidate
 */
const sendInterviewScheduledEmail = async ({ toEmail, candidateName, jobTitle, roundType, scheduledTime, durationMinutes, portalUrl, isReschedule }) => {
    const formattedDate = new Date(scheduledTime).toLocaleString('en-US', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
        timeZoneName: 'short'
    });

    const subject = isReschedule 
        ? `RESCHEDULED: Your Interview for ${jobTitle} is updated` 
        : `Scheduled: Your Interview for ${jobTitle}`;

    const introText = isReschedule
        ? `Please note that your upcoming interview round has been rescheduled. Below are the updated details:`
        : `We are pleased to inform you that your interview round has been scheduled. Below are the details of your upcoming session:`;

    const html = `
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 12px; background-color: #ffffff;">
            <div style="text-align: center; border-bottom: 2px solid #ef4444; padding-bottom: 20px;">
                <h1 style="color: #111827; margin: 0; font-size: 24px; font-weight: 800;">HRMS Portal</h1>
                <p style="color: #6b7280; margin: 5px 0 0 0; font-size: 14px;">Interview Schedule Confirmation</p>
            </div>
            
            <div style="padding: 20px 0;">
                <p style="font-size: 16px; color: #374151; line-height: 1.6; margin-top: 0;">Dear <strong>${candidateName}</strong>,</p>
                <p style="font-size: 16px; color: #374151; line-height: 1.6;">${introText}</p>
                
                <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
                    <tr style="background-color: #f9fafb;">
                        <td style="padding: 10px 15px; font-weight: 600; color: #4b5563; border-bottom: 1px solid #f3f4f6;">Job Position</td>
                        <td style="padding: 10px 15px; color: #111827; border-bottom: 1px solid #f3f4f6;">${jobTitle}</td>
                    </tr>
                    <tr>
                        <td style="padding: 10px 15px; font-weight: 600; color: #4b5563; border-bottom: 1px solid #f3f4f6;">Interview Round</td>
                        <td style="padding: 10px 15px; color: #111827; border-bottom: 1px solid #f3f4f6;">${roundType}</td>
                    </tr>
                    <tr style="background-color: #f9fafb;">
                        <td style="padding: 10px 15px; font-weight: 600; color: #4b5563; border-bottom: 1px solid #f3f4f6;">Scheduled Time</td>
                        <td style="padding: 10px 15px; color: #111827; border-bottom: 1px solid #f3f4f6;">${formattedDate}</td>
                    </tr>
                    <tr>
                        <td style="padding: 10px 15px; font-weight: 600; color: #4b5563; border-bottom: 1px solid #f3f4f6;">Duration</td>
                        <td style="padding: 10px 15px; color: #111827; border-bottom: 1px solid #f3f4f6;">${durationMinutes} Minutes</td>
                    </tr>
                </table>
                
                <p style="font-size: 16px; color: #374151; line-height: 1.6;">To join the interview lobby and complete your system check, please click the button below:</p>
                
                <div style="text-align: center; margin: 30px 0;">
                    <a href="${portalUrl}" style="background-color: #ef4444; color: white; padding: 12px 28px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block; box-shadow: 0 4px 6px -1px rgba(239, 68, 68, 0.2);">Enter Interview Portal</a>
                </div>
                
                <p style="font-size: 14px; color: #6b7280; line-height: 1.5; background-color: #f3f4f6; padding: 12px; border-radius: 8px; margin-top: 20px;">
                    <strong>Important Instructions:</strong> Please ensure you are in a quiet room, have a stable internet connection, and your camera/microphone permissions are allowed.
                </p>
            </div>
            
            <div style="margin-top: 40px; padding-top: 20px; border-top: 2px solid #ef4444; text-align: center; font-size: 0.85em; color: #666;">
                <strong>HRMS Technologies Pvt. Ltd.</strong><br/>
                Email: support@hrms.com | Phone: +91 800 123 4567<br/>
            </div>
        </div>
    `;

    return sendEmail({
        to: toEmail,
        subject,
        html,
        displayName: 'HRMS Careers'
    });
};

module.exports = {
    sendEmail,
    sendInvoiceEmail,
    sendTrialExpiringTomorrowEmail,
    sendTrialExpiredEmail,
    sendInterviewScheduledEmail
};
