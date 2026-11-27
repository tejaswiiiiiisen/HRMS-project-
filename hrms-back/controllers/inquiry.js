const emailService = require('../services/emailService');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @desc    Submit Contact Inquiry and send email to admin via Resend
 * @route   POST /api/inquiry
 * @access  Public
 */
exports.submitInquiry = asyncHandler(async (req, res, next) => {
    const { name, email, phone, subject, message } = req.body;

    const recipient = 'akshitakumawat11@gmail.com';
    const emailSubject = 'New Inquiry from HRMS Website';

    // Build inquiry HTML template
    const htmlContent = `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; padding: 24px; border-radius: 12px; background-color: #ffffff;">
            <h2 style="color: #6D5DFD; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; margin-top: 0; font-size: 20px;">
                New Contact Inquiry
            </h2>
            <p style="font-size: 15px; color: #4a5568; margin-bottom: 20px;">
                A new message has been submitted from the HRMS website contact form. Detail summary is listed below:
            </p>
            <table style="width: 100%; border-collapse: collapse; margin-top: 15px;">
                <tbody>
                    <tr>
                        <td style="padding: 10px; font-weight: bold; border-bottom: 1px solid #edf2f7; width: 30%; color: #4a5568; font-size: 14px;">Name:</td>
                        <td style="padding: 10px; border-bottom: 1px solid #edf2f7; color: #1a202c; font-size: 14px;">${name}</td>
                    </tr>
                    <tr>
                        <td style="padding: 10px; font-weight: bold; border-bottom: 1px solid #edf2f7; color: #4a5568; font-size: 14px;">Email:</td>
                        <td style="padding: 10px; border-bottom: 1px solid #edf2f7; color: #1a202c; font-size: 14px;">
                            <a href="mailto:${email}" style="color: #6D5DFD; text-decoration: none;">${email}</a>
                        </td>
                    </tr>
                    <tr>
                        <td style="padding: 10px; font-weight: bold; border-bottom: 1px solid #edf2f7; color: #4a5568; font-size: 14px;">Phone:</td>
                        <td style="padding: 10px; border-bottom: 1px solid #edf2f7; color: #1a202c; font-size: 14px;">${phone || 'N/A'}</td>
                    </tr>
                    <tr>
                        <td style="padding: 10px; font-weight: bold; border-bottom: 1px solid #edf2f7; color: #4a5568; font-size: 14px;">Subject:</td>
                        <td style="padding: 10px; border-bottom: 1px solid #edf2f7; color: #1a202c; font-size: 14px;">${subject || 'N/A'}</td>
                    </tr>
                    <tr>
                        <td style="padding: 10px; font-weight: bold; vertical-align: top; border-bottom: 1px solid #edf2f7; color: #4a5568; font-size: 14px;">Message:</td>
                        <td style="padding: 10px; border-bottom: 1px solid #edf2f7; color: #1a202c; font-size: 14px; white-space: pre-wrap; font-family: inherit;">${message}</td>
                    </tr>
                </tbody>
            </table>
            <div style="font-size: 12px; color: #a0aec0; margin-top: 30px; border-top: 1px solid #edf2f7; padding-top: 15px; text-align: center;">
                This automated notification was generated from the HRMS Website.
            </div>
        </div>
    `;

    try {
        // Formulate a dynamic display name using the sender's name with a verified sending domain.
        const defaultFrom = process.env.EMAIL_FROM || 'onboarding@resend.dev';
        const emailMatch = defaultFrom.match(/<(.+)>/);
        const emailAddress = emailMatch ? emailMatch[1] : defaultFrom;
        const fromDisplay = `${name} <${emailAddress}>`;

        await emailService.sendEmail({
            to: recipient,
            subject: emailSubject,
            html: htmlContent,
            from: fromDisplay,
            replyTo: email,
        });

        return res.status(200).json({
            success: true,
            message: "Inquiry submitted successfully"
        });
    } catch (error) {
        console.error('Failed to process contact inquiry:', error);
        return res.status(500).json({
            success: false,
            message: "Failed to submit inquiry"
        });
    }
});
