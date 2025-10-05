/**
 * Email Service
 *
 * Handles sending emails for verification and password reset.
 * Uses Gmail SMTP with App Password authentication.
 *
 * SETUP REQUIRED:
 * 1. Go to https://myaccount.google.com/apppasswords
 * 2. Create an App Password for "Mail"
 * 3. Add to .env:
 *    EMAIL_USER=noreply@scottmorganfoundation.org
 *    EMAIL_APP_PASSWORD=<16-character app password>
 *    EMAIL_FROM_NAME=Scott Morgan Foundation
 *    BASE_URL=http://localhost:5080 (or your production URL)
 */

const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

// COMMENT OUT THIS LINE TO ENABLE EMAIL FUNCTIONALITY
const EMAIL_DISABLED = false;

class EmailService {
    constructor() {
        if (EMAIL_DISABLED) {
            logger.warn('Email service is DISABLED. Set EMAIL_DISABLED = false in server/services/email.js to enable.');
            this.transporter = null;
            return;
        }

        // Validate required environment variables
        if (!process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD) {
            logger.error('EMAIL_USER and EMAIL_APP_PASSWORD must be set in .env file');
            this.transporter = null;
            return;
        }

        // Create Gmail transporter
        this.transporter = nodemailer.createTransport({
            service: 'gmail',
            auth: {
                user: process.env.EMAIL_USER,
                pass: process.env.EMAIL_APP_PASSWORD
            }
        });

        // Verify connection
        this.transporter.verify((error, success) => {
            if (error) {
                logger.error('Email service connection failed:', error);
            } else {
                logger.info('Email service ready to send messages');
            }
        });
    }

    /**
     * Send email verification link
     */
    async sendVerificationEmail(email, username, verificationToken) {
        if (EMAIL_DISABLED || !this.transporter) {
            logger.info(`[EMAIL DISABLED] Would send verification email to ${email}`);
            logger.info(`Verification link: ${process.env.BASE_URL || 'http://localhost:5080'}/verify-email.html?token=${verificationToken}`);
            return { success: true, disabled: true };
        }

        const verificationLink = `${process.env.BASE_URL || 'http://localhost:5080'}/verify-email.html?token=${verificationToken}`;

        const mailOptions = {
            from: `"${process.env.EMAIL_FROM_NAME || 'VoxAI'}" <${process.env.EMAIL_USER}>`,
            to: email,
            subject: 'Verify Your Email - VoxAI',
            html: `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                </head>
                <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
                    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
                        <h1 style="color: white; margin: 0;">Welcome to VoxAI</h1>
                    </div>

                    <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
                        <h2 style="color: #667eea;">Hello ${username}!</h2>

                        <p>Thank you for registering with VoxAI. To complete your registration and start using our voice agent platform, please verify your email address.</p>

                        <div style="text-align: center; margin: 30px 0;">
                            <a href="${verificationLink}"
                               style="background: #667eea; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                                Verify Email Address
                            </a>
                        </div>

                        <p style="color: #666; font-size: 14px;">Or copy and paste this link into your browser:</p>
                        <p style="background: white; padding: 10px; border: 1px solid #ddd; border-radius: 5px; word-break: break-all; font-size: 12px;">
                            ${verificationLink}
                        </p>

                        <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

                        <p style="color: #999; font-size: 12px; text-align: center;">
                            If you didn't create an account with VoxAI, please ignore this email.
                        </p>
                    </div>
                </body>
                </html>
            `
        };

        try {
            const info = await this.transporter.sendMail(mailOptions);
            logger.info(`Verification email sent to ${email}: ${info.messageId}`);
            return { success: true, messageId: info.messageId };
        } catch (error) {
            logger.error('Failed to send verification email:', error);
            throw error;
        }
    }

    /**
     * Send password reset link
     */
    async sendPasswordResetEmail(email, username, resetToken) {
        if (EMAIL_DISABLED || !this.transporter) {
            logger.info(`[EMAIL DISABLED] Would send password reset email to ${email}`);
            logger.info(`Reset link: ${process.env.BASE_URL || 'http://localhost:5080'}/reset-password.html?token=${resetToken}`);
            return { success: true, disabled: true };
        }

        const resetLink = `${process.env.BASE_URL || 'http://localhost:5080'}/reset-password.html?token=${resetToken}`;

        const mailOptions = {
            from: `"${process.env.EMAIL_FROM_NAME || 'VoxAI'}" <${process.env.EMAIL_USER}>`,
            to: email,
            subject: 'Reset Your Password - VoxAI',
            html: `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                </head>
                <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
                    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
                        <h1 style="color: white; margin: 0;">Password Reset Request</h1>
                    </div>

                    <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
                        <h2 style="color: #667eea;">Hello ${username}!</h2>

                        <p>We received a request to reset your password for your VoxAI account. Click the button below to create a new password.</p>

                        <div style="text-align: center; margin: 30px 0;">
                            <a href="${resetLink}"
                               style="background: #667eea; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                                Reset Password
                            </a>
                        </div>

                        <p style="color: #666; font-size: 14px;">Or copy and paste this link into your browser:</p>
                        <p style="background: white; padding: 10px; border: 1px solid #ddd; border-radius: 5px; word-break: break-all; font-size: 12px;">
                            ${resetLink}
                        </p>

                        <p style="background: #fff3cd; padding: 15px; border-left: 4px solid #ffc107; margin: 20px 0;">
                            <strong>⚠️ Security Notice:</strong> This link will expire in 1 hour. If you didn't request a password reset, please ignore this email and your password will remain unchanged.
                        </p>

                        <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

                        <p style="color: #999; font-size: 12px; text-align: center;">
                            If you didn't request a password reset, please contact support immediately.
                        </p>
                    </div>
                </body>
                </html>
            `
        };

        try {
            const info = await this.transporter.sendMail(mailOptions);
            logger.info(`Password reset email sent to ${email}: ${info.messageId}`);
            return { success: true, messageId: info.messageId };
        } catch (error) {
            logger.error('Failed to send password reset email:', error);
            throw error;
        }
    }
}

module.exports = new EmailService();
