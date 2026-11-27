/**
 * Professional HTML email template for Password Reset OTP.
 * Matches HRMS branding with #6D5DFD accent color.
 */
module.exports.getResetEmailHtml = (otp, expiryMinutes = 10) => {
    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Reset Your Password</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f5f7;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f4f5f7;padding:40px 0;">
        <tr>
            <td align="center">
                <table role="presentation" width="480" cellspacing="0" cellpadding="0" style="background-color:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
                    <!-- Header -->
                    <tr>
                        <td style="background:linear-gradient(135deg,#6D5DFD 0%,#8B7BFF 100%);padding:32px 40px;text-align:center;">
                            <div style="width:48px;height:48px;background:rgba(255,255,255,0.2);border-radius:12px;display:inline-flex;align-items:center;justify-content:center;margin-bottom:12px;">
                                <span style="color:#ffffff;font-size:24px;font-weight:900;line-height:48px;">M</span>
                            </div>
                            <h1 style="color:#ffffff;font-size:20px;font-weight:700;margin:0;letter-spacing:-0.3px;">
                                Reset Your Password
                            </h1>
                        </td>
                    </tr>
                    <!-- Body -->
                    <tr>
                        <td style="padding:36px 40px;">
                            <p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 24px;">
                                Hello,
                            </p>
                            <p style="color:#374151;font-size:15px;line-height:1.6;margin:0 0 28px;">
                                We received a request to reset your password. Use the verification code below to proceed. This code is valid for <strong>${expiryMinutes} minutes</strong>.
                            </p>
                            <!-- OTP Code -->
                            <div style="background:#f8f7ff;border:2px dashed #6D5DFD;border-radius:12px;padding:24px;text-align:center;margin:0 0 28px;">
                                <span style="font-size:36px;font-weight:900;letter-spacing:12px;color:#6D5DFD;font-family:'Courier New',monospace;">
                                    ${otp}
                                </span>
                            </div>
                            <!-- Expiry Notice -->
                            <div style="background:#fef3cd;border-left:4px solid #f59e0b;border-radius:0 8px 8px 0;padding:12px 16px;margin:0 0 28px;">
                                <p style="color:#92400e;font-size:13px;margin:0;font-weight:600;">
                                    ⏱️ This code will expire in ${expiryMinutes} minutes.
                                </p>
                            </div>
                            <!-- Security Notice -->
                            <div style="background:#fef2f2;border-left:4px solid #ef4444;border-radius:0 8px 8px 0;padding:12px 16px;margin:0 0 8px;">
                                <p style="color:#991b1b;font-size:12px;line-height:1.5;margin:0;">
                                    🔒 <strong>Didn't request this?</strong> If you didn't request a password reset, you can safely ignore this email. Your password will remain unchanged. If you suspect unauthorized access, please contact your administrator immediately.
                                </p>
                            </div>
                        </td>
                    </tr>
                    <!-- Footer -->
                    <tr>
                        <td style="background:#f9fafb;padding:20px 40px;border-top:1px solid #e5e7eb;text-align:center;">
                            <p style="color:#9ca3af;font-size:11px;margin:0;line-height:1.5;">
                                © ${new Date().getFullYear()} HRMS Portal. All rights reserved.<br>
                                This is an automated email. Please do not reply.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>`;
};

module.exports.getResetEmailSubject = () => 'Password Reset Request — HRMS Portal';
