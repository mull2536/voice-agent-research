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
const translations = require('../../client/translations.json');

// COMMENT OUT THIS LINE TO ENABLE EMAIL FUNCTIONALITY
const EMAIL_DISABLED = false;

// Supported languages - fallback to English if not supported
const SUPPORTED_LANGUAGES = ['en', 'nl', 'es', 'de', 'fr', 'it', 'pt', 'pl', 'ro', 'bg', 'cs', 'da', 'el', 'fi', 'sv', 'hr', 'sk', 'ru', 'uk', 'ar', 'hi', 'ja', 'ko', 'zh', 'ta', 'id', 'tl', 'ms', 'tr'];

/**
 * Get translated text with placeholder replacement
 * @param {string} language - Language code (e.g., 'en', 'es')
 * @param {string} path - Path to translation (e.g., 'email.verification.subject')
 * @param {object} placeholders - Object with placeholder values (e.g., {username: 'John'})
 * @returns {string} Translated text with replaced placeholders
 */
function getTranslatedText(language, path, placeholders = {}) {
    // Fallback to English if language not supported
    const lang = SUPPORTED_LANGUAGES.includes(language) ? language : 'en';

    // Navigate through the translation object using the path
    const keys = path.split('.');
    let text = translations[lang];

    for (const key of keys) {
        if (text && text[key] !== undefined) {
            text = text[key];
        } else {
            // Fallback to English if path not found
            logger.warn(`Translation not found for ${path} in ${lang}, falling back to English`);
            text = translations.en;
            for (const k of keys) {
                text = text[k];
            }
            break;
        }
    }

    // Replace placeholders in the text
    if (typeof text === 'string' && placeholders) {
        Object.keys(placeholders).forEach(key => {
            const placeholder = `{{${key}}}`;
            text = text.replace(new RegExp(placeholder, 'g'), placeholders[key]);
        });
    }

    return text;
}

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
     * @param {string} email - Recipient email address
     * @param {string} username - User's username
     * @param {string} verificationToken - Verification token
     * @param {string} language - Language code (default: 'en')
     */
    async sendVerificationEmail(email, username, verificationToken, language = 'en') {
        if (EMAIL_DISABLED || !this.transporter) {
            logger.info(`[EMAIL DISABLED] Would send verification email to ${email} in ${language}`);
            logger.info(`Verification link: ${process.env.BASE_URL || 'http://localhost:5080'}/verify-email.html?token=${verificationToken}`);
            return { success: true, disabled: true };
        }

        const verificationLink = `${process.env.BASE_URL || 'http://localhost:5080'}/verify-email.html?token=${verificationToken}`;

        // Get translated text
        const subject = getTranslatedText(language, 'email.verification.subject');
        const title = getTranslatedText(language, 'email.verification.title');
        const greeting = getTranslatedText(language, 'email.verification.greeting', { username });
        const body = getTranslatedText(language, 'email.verification.body');
        const buttonText = getTranslatedText(language, 'email.verification.buttonText');
        const linkText = getTranslatedText(language, 'email.verification.linkText');
        const footer = getTranslatedText(language, 'email.verification.footer');

        const mailOptions = {
            from: `"${process.env.EMAIL_FROM_NAME || 'VoxAI'}" <${process.env.EMAIL_USER}>`,
            to: email,
            subject: subject,
            html: `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                </head>
                <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
                    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
                        <h1 style="color: white; margin: 0;">${title}</h1>
                    </div>

                    <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
                        <h2 style="color: #667eea;">${greeting}</h2>

                        <p>${body}</p>

                        <div style="text-align: center; margin: 30px 0;">
                            <a href="${verificationLink}"
                               style="background: #667eea; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                                ${buttonText}
                            </a>
                        </div>

                        <p style="color: #666; font-size: 14px;">${linkText}</p>
                        <p style="background: white; padding: 10px; border: 1px solid #ddd; border-radius: 5px; word-break: break-all; font-size: 12px;">
                            ${verificationLink}
                        </p>

                        <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

                        <p style="color: #999; font-size: 12px; text-align: center;">
                            ${footer}
                        </p>
                    </div>
                </body>
                </html>
            `
        };

        try {
            const info = await this.transporter.sendMail(mailOptions);
            logger.info(`Verification email sent to ${email} in ${language}: ${info.messageId}`);
            return { success: true, messageId: info.messageId };
        } catch (error) {
            logger.error('Failed to send verification email:', error);
            throw error;
        }
    }

    /**
     * Send password reset link
     * @param {string} email - Recipient email address
     * @param {string} username - User's username
     * @param {string} resetToken - Password reset token
     * @param {string} language - Language code (default: 'en')
     */
    async sendPasswordResetEmail(email, username, resetToken, language = 'en') {
        if (EMAIL_DISABLED || !this.transporter) {
            logger.info(`[EMAIL DISABLED] Would send password reset email to ${email} in ${language}`);
            logger.info(`Reset link: ${process.env.BASE_URL || 'http://localhost:5080'}/reset-password.html?token=${resetToken}`);
            return { success: true, disabled: true };
        }

        const resetLink = `${process.env.BASE_URL || 'http://localhost:5080'}/reset-password.html?token=${resetToken}`;

        // Get translated text
        const subject = getTranslatedText(language, 'email.passwordReset.subject');
        const title = getTranslatedText(language, 'email.passwordReset.title');
        const greeting = getTranslatedText(language, 'email.passwordReset.greeting', { username });
        const body = getTranslatedText(language, 'email.passwordReset.body');
        const buttonText = getTranslatedText(language, 'email.passwordReset.buttonText');
        const linkText = getTranslatedText(language, 'email.passwordReset.linkText');
        const warningTitle = getTranslatedText(language, 'email.passwordReset.warningTitle');
        const warningText = getTranslatedText(language, 'email.passwordReset.warningText');
        const footer = getTranslatedText(language, 'email.passwordReset.footer');

        const mailOptions = {
            from: `"${process.env.EMAIL_FROM_NAME || 'VoxAI'}" <${process.env.EMAIL_USER}>`,
            to: email,
            subject: subject,
            html: `
                <!DOCTYPE html>
                <html>
                <head>
                    <meta charset="UTF-8">
                    <meta name="viewport" content="width=device-width, initial-scale=1.0">
                </head>
                <body style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
                    <div style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); padding: 30px; text-align: center; border-radius: 10px 10px 0 0;">
                        <h1 style="color: white; margin: 0;">${title}</h1>
                    </div>

                    <div style="background: #f9f9f9; padding: 30px; border-radius: 0 0 10px 10px;">
                        <h2 style="color: #667eea;">${greeting}</h2>

                        <p>${body}</p>

                        <div style="text-align: center; margin: 30px 0;">
                            <a href="${resetLink}"
                               style="background: #667eea; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                                ${buttonText}
                            </a>
                        </div>

                        <p style="color: #666; font-size: 14px;">${linkText}</p>
                        <p style="background: white; padding: 10px; border: 1px solid #ddd; border-radius: 5px; word-break: break-all; font-size: 12px;">
                            ${resetLink}
                        </p>

                        <p style="background: #fff3cd; padding: 15px; border-left: 4px solid #ffc107; margin: 20px 0;">
                            <strong>${warningTitle}</strong> ${warningText}
                        </p>

                        <hr style="border: none; border-top: 1px solid #ddd; margin: 30px 0;">

                        <p style="color: #999; font-size: 12px; text-align: center;">
                            ${footer}
                        </p>
                    </div>
                </body>
                </html>
            `
        };

        try {
            const info = await this.transporter.sendMail(mailOptions);
            logger.info(`Password reset email sent to ${email} in ${language}: ${info.messageId}`);
            return { success: true, messageId: info.messageId };
        } catch (error) {
            logger.error('Failed to send password reset email:', error);
            throw error;
        }
    }
}

module.exports = new EmailService();
