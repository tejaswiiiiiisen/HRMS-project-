exports.getCredentialTemplate = (name, email, password) => {
    return `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>Your HRMS Login Credentials</title>
        <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f9fafb; margin: 0; padding: 0; color: #111827; }
            .container { max-width: 600px; margin: 40px auto; background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); }
            .header { background: linear-gradient(135deg, #2563eb, #1d4ed8); padding: 32px; text-align: center; color: #ffffff; }
            .header h1 { margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.025em; }
            .content { padding: 40px 32px; line-height: 1.6; }
            .greeting { font-size: 18px; font-weight: 700; margin-bottom: 16px; color: #1f2937; }
            .creds-box { background-color: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 8px; padding: 24px; margin: 24px 0; }
            .cred-row { display: flex; margin-bottom: 12px; }
            .cred-row:last-child { margin-bottom: 0; }
            .cred-label { width: 100px; font-weight: bold; color: #4b5563; }
            .cred-value { font-family: monospace; font-size: 15px; color: #111827; font-weight: bold; }
            .btn-container { text-align: center; margin-top: 32px; }
            .btn { display: inline-block; padding: 12px 28px; background-color: #2563eb; color: #ffffff !important; font-weight: 600; text-decoration: none; border-radius: 8px; box-shadow: 0 4px 12px rgba(37, 99, 235, 0.2); }
            .footer { background-color: #f9fafb; padding: 24px; text-align: center; font-size: 12px; color: #6b7280; border-top: 1px solid #e5e7eb; }
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <h1>HRMS Portal</h1>
            </div>
            <div class="content">
                <div class="greeting">Hello ${name},</div>
                <p>Welcome to the team! Your official employee account has been created successfully. Below are your login credentials to access the HRMS Portal:</p>
                
                <div class="creds-box">
                    <div class="cred-row">
                        <div class="cred-label" style="width: 100px; font-weight: bold; color: #4b5563;">Email:</div>
                        <div class="cred-value" style="font-family: monospace; font-size: 15px; color: #111827; font-weight: bold;">${email}</div>
                    </div>
                    <div class="cred-row">
                        <div class="cred-label" style="width: 100px; font-weight: bold; color: #4b5563;">Password:</div>
                        <div class="cred-value" style="font-family: monospace; font-size: 15px; color: #111827; font-weight: bold;">${password}</div>
                    </div>
                </div>

                <p>For security purposes, we highly recommend changing your password after your first login via the Account Settings page.</p>

                <div class="btn-container">
                    <a href="http://localhost:3000/login" class="btn">Login to Portal</a>
                </div>
            </div>
            <div class="footer">
                This is an automated notification. Please do not reply directly to this email.<br>
                &copy; ${new Date().getFullYear()} HRMS Portal. All rights reserved.
            </div>
        </div>
    </body>
    </html>
    `;
};
