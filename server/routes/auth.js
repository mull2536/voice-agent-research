/**
 * Authentication Routes
 *
 * Handles user registration, login, logout, and profile management.
 */

const express = require('express');
const passport = require('../auth/passport');
const User = require('../models/User');
const { ensureAuthenticated, ensureNotAuthenticated } = require('../auth/middleware');
const emailService = require('../services/email');
const logger = require('../utils/logger');

const router = express.Router();

/**
 * POST /api/auth/register
 * Register a new user
 */
router.post('/register', ensureNotAuthenticated, async (req, res) => {
  try {
    const { username, email, password, elevenLabsApiKey, elevenLabsVoiceId, preferredLanguage } = req.body;

    // Validate input (voiceId is now optional - can be set in settings later)
    if (!username || !email || !password || !elevenLabsApiKey) {
      return res.status(400).json({
        success: false,
        error: 'Username, email, password, and ElevenLabs API key are required'
      });
    }

    // Validate password strength
    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        error: 'Password must be at least 8 characters long'
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid email format'
      });
    }

    // Validate and sanitize preferred language
    const supportedLanguages = ['en', 'nl', 'es', 'de', 'fr', 'it', 'pt', 'pl', 'ro', 'bg', 'cs', 'da', 'el', 'fi', 'sv', 'hr', 'sk', 'ru', 'uk', 'ar', 'hi', 'ja', 'ko', 'zh', 'ta', 'id', 'tl', 'ms', 'tr'];
    const userLanguage = (preferredLanguage && supportedLanguages.includes(preferredLanguage)) ? preferredLanguage : 'en';

    // Create user (voiceId is optional, defaults to null)
    const user = await User.createUser({
      username,
      email,
      password,
      elevenLabsApiKey,
      elevenLabsVoiceId: elevenLabsVoiceId || null
    });

    // Create initial user settings with preferred language
    try {
      const supabase = require('../db/supabase');
      await supabase
        .from('user_settings')
        .insert({
          user_id: user.id,
          settings: {
            system: {
              defaultLanguage: userLanguage
            }
          }
        });
      logger.info(`User settings created for ${user.id} with language ${userLanguage}`);
    } catch (settingsError) {
      logger.error('Failed to create user settings:', settingsError);
      // Don't fail registration if settings creation fails
    }

    // Generate and send email verification in user's preferred language
    try {
      const verificationToken = await User.generateEmailVerificationToken(user.id);
      await emailService.sendVerificationEmail(email, username, verificationToken, userLanguage);
      logger.info(`Verification email sent to ${email} in ${userLanguage}`);
    } catch (emailError) {
      logger.error('Failed to send verification email:', emailError);
      // Don't fail registration if email fails
    }

    res.json({
      success: true,
      message: 'User registered successfully. Please check your email to verify your account.',
      user: {
        id: user.id,
        username: user.username,
        email: user.email
      },
      redirectTo: '/consent.html' // Redirect to beta testing agreement page
    });
  } catch (error) {
    console.error('Registration error:', error);

    if (error.message.includes('already exists')) {
      return res.status(409).json({
        success: false,
        error: error.message
      });
    }

    res.status(500).json({
      success: false,
      error: 'Registration failed. Please try again.'
    });
  }
});

/**
 * POST /api/auth/login
 * Login with username and password
 */
router.post('/login', ensureNotAuthenticated, (req, res, next) => {
  passport.authenticate('local', (err, user, info) => {
    if (err) {
      return res.status(500).json({
        success: false,
        error: 'Login failed. Please try again.'
      });
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        error: info.message || 'Invalid credentials'
      });
    }

    req.logIn(user, (err) => {
      if (err) {
        return res.status(500).json({
          success: false,
          error: 'Login failed. Please try again.'
        });
      }

      // Check if beta agreement is accepted
      const redirectTo = user.consentGiven ? '/' : '/consent.html';

      res.json({
        success: true,
        message: 'Login successful',
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          consentGiven: user.consentGiven
        },
        redirectTo
      });
    });
  })(req, res, next);
});

/**
 * POST /api/auth/logout
 * Logout current user
 */
router.post('/logout', ensureAuthenticated, (req, res) => {
  req.logout((err) => {
    if (err) {
      return res.status(500).json({
        success: false,
        error: 'Logout failed'
      });
    }

    res.json({
      success: true,
      message: 'Logout successful',
      redirectTo: '/login.html'
    });
  });
});

/**
 * GET /api/auth/me
 * Get current user information
 */
router.get('/me', ensureAuthenticated, async (req, res) => {
  try {
    // Fetch fresh user data from database to avoid stale session data
    const supabase = require('../db/supabase');
    const { data: user, error } = await supabase
      .from('users')
      .select('id, username, email, elevenlabs_voice_id, consent_given, elevenlabs_api_key_encrypted')
      .eq('id', req.user.id)
      .single();

    if (error || !user) {
      const logger = require('../utils/logger');
      logger.error('/api/auth/me - Error or no user:', error);
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    res.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        voiceId: user.elevenlabs_voice_id,
        consentGiven: user.consent_given,
        hasElevenLabsKey: !!(user.elevenlabs_api_key_encrypted)
      }
    });
  } catch (error) {
    console.error('Error fetching user:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch user data'
    });
  }
});

/**
 * PUT /api/auth/profile
 * Update user profile
 */
router.put('/profile', ensureAuthenticated, async (req, res) => {
  try {
    const { username, email } = req.body;

    const updates = {};
    if (username) updates.username = username;
    if (email) updates.email = email;

    const updatedUser = await User.updateUser(req.user.id, updates);

    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: updatedUser
    });
  } catch (error) {
    console.error('Profile update error:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to update profile'
    });
  }
});

/**
 * PUT /api/auth/elevenlabs-key
 * Update ElevenLabs API key and/or voice ID
 */
router.put('/elevenlabs-key', ensureAuthenticated, async (req, res) => {
  try {
    const { apiKey, voiceId } = req.body;

    if (!apiKey) {
      return res.status(400).json({
        success: false,
        error: 'API key is required'
      });
    }

    await User.updateElevenLabsKey(req.user.id, apiKey, voiceId || null);

    res.json({
      success: true,
      message: 'ElevenLabs credentials updated successfully'
    });
  } catch (error) {
    const logger = require('../utils/logger');
    logger.error('ElevenLabs update error:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to update ElevenLabs credentials'
    });
  }
});

/**
 * POST /api/auth/consent
 * Record beta testing agreement acceptance
 */
router.post('/consent', ensureAuthenticated, async (req, res) => {
  try {
    await User.recordConsent(req.user.id);

    // Update session
    req.user.consentGiven = true;

    res.json({
      success: true,
      message: 'Beta testing agreement accepted successfully',
      redirectTo: '/'
    });
  } catch (error) {
    console.error('Beta agreement error:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to record beta agreement'
    });
  }
});

/**
 * POST /api/auth/withdraw-consent
 * Withdraw user consent
 */
router.post('/withdraw-consent', ensureAuthenticated, async (req, res) => {
  try {
    const supabase = require('../db/supabase');

    const { error } = await supabase
      .from('users')
      .update({
        consent_given: false,
        consent_date: null
      })
      .eq('id', req.user.id);

    if (error) {
      throw new Error(`Failed to withdraw consent: ${error.message}`);
    }

    // Log out the user
    req.logout((err) => {
      if (err) {
        return res.status(500).json({
          success: false,
          error: 'Failed to log out after withdrawing consent'
        });
      }

      res.json({
        success: true,
        message: 'Consent withdrawn successfully'
      });
    });
  } catch (error) {
    console.error('Withdraw consent error:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to withdraw consent'
    });
  }
});

/**
 * PUT /api/auth/password
 * Update user password
 */
router.put('/password', ensureAuthenticated, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        error: 'Current password and new password are required'
      });
    }

    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        error: 'New password must be at least 8 characters long'
      });
    }

    // Verify current password
    const user = await User.findById(req.user.id);
    const isValid = await User.validatePassword(currentPassword, user.passwordHash);

    if (!isValid) {
      return res.status(401).json({
        success: false,
        error: 'Current password is incorrect'
      });
    }

    // Update password
    await User.updatePassword(req.user.id, newPassword);

    res.json({
      success: true,
      message: 'Password updated successfully'
    });
  } catch (error) {
    console.error('Password update error:', error);

    res.status(500).json({
      success: false,
      error: 'Failed to update password'
    });
  }
});

/**
 * POST /api/auth/verify-email
 * Verify email with token from email link
 */
router.post('/verify-email', async (req, res) => {
  try {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({
        success: false,
        error: 'Verification token is required'
      });
    }

    const user = await User.verifyEmail(token);

    res.json({
      success: true,
      message: 'Email verified successfully! You can now log in.',
      user: {
        username: user.username,
        email: user.email
      }
    });
  } catch (error) {
    logger.error('Email verification error:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/auth/forgot-password
 * Request password reset email
 */
router.post('/forgot-password', ensureNotAuthenticated, async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        success: false,
        error: 'Email is required'
      });
    }

    // Generate reset token (returns null if email doesn't exist for security)
    const result = await User.generatePasswordResetToken(email);

    if (result) {
      // Fetch user's language preference from settings
      let userLanguage = 'en'; // Default to English
      try {
        const supabase = require('../db/supabase');
        const { data: settings } = await supabase
          .from('user_settings')
          .select('settings')
          .eq('user_id', result.user.id)
          .single();

        if (settings && settings.settings && settings.settings.system && settings.settings.system.defaultLanguage) {
          userLanguage = settings.settings.system.defaultLanguage;
        }
      } catch (settingsError) {
        logger.warn(`Could not fetch language settings for user ${result.user.id}, using default language`);
      }

      // Send reset email in user's preferred language
      try {
        await emailService.sendPasswordResetEmail(result.user.email, result.user.username, result.token, userLanguage);
        logger.info(`Password reset email sent to ${email} in ${userLanguage}`);
      } catch (emailError) {
        logger.error('Failed to send password reset email:', emailError);
        throw new Error('Failed to send reset email');
      }
    }

    // Always return success to prevent email enumeration
    res.json({
      success: true,
      message: 'If an account with that email exists, a password reset link has been sent.'
    });
  } catch (error) {
    logger.error('Forgot password error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process password reset request'
    });
  }
});

/**
 * POST /api/auth/reset-password
 * Reset password with token
 */
router.post('/reset-password', ensureNotAuthenticated, async (req, res) => {
  try {
    const { token, newPassword } = req.body;

    if (!token || !newPassword) {
      return res.status(400).json({
        success: false,
        error: 'Token and new password are required'
      });
    }

    // Validate password strength
    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        error: 'Password must be at least 8 characters long'
      });
    }

    await User.resetPasswordWithToken(token, newPassword);

    res.json({
      success: true,
      message: 'Password reset successfully. You can now log in with your new password.'
    });
  } catch (error) {
    logger.error('Reset password error:', error);
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
