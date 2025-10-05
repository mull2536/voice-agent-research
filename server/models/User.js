/**
 * User Model
 *
 * Handles user authentication, credential management, and database operations.
 * ElevenLabs API keys are stored encrypted in the database.
 */

const bcrypt = require('bcrypt');
const supabase = require('../db/supabase');
const { encrypt, decrypt } = require('../utils/encryption');

const SALT_ROUNDS = 10;

class User {
  /**
   * Create a new user
   * @param {Object} userData - User data
   * @param {string} userData.username - Username
   * @param {string} userData.email - Email address
   * @param {string} userData.password - Plain text password
   * @param {string} userData.elevenLabsApiKey - ElevenLabs API key
   * @param {string} userData.elevenLabsVoiceId - ElevenLabs voice ID
   * @returns {Promise<Object>} - Created user object
   */
  static async createUser(userData) {
    const { username, email, password, elevenLabsApiKey, elevenLabsVoiceId } = userData;

    // Validate required fields (voiceId is optional)
    if (!username || !email || !password || !elevenLabsApiKey) {
      throw new Error('Missing required fields: username, email, password, elevenLabsApiKey');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    // Encrypt ElevenLabs API key
    const elevenlabsApiKeyEncrypted = encrypt(elevenLabsApiKey);

    // Insert user into database
    const { data, error } = await supabase
      .from('users')
      .insert([
        {
          username,
          email: email.toLowerCase(),
          password_hash: passwordHash,
          elevenlabs_api_key_encrypted: elevenlabsApiKeyEncrypted,
          elevenlabs_voice_id: elevenLabsVoiceId,
          consent_given: false
        }
      ])
      .select()
      .single();

    if (error) {
      if (error.code === '23505') { // Unique constraint violation
        throw new Error('Username or email already exists');
      }
      throw new Error(`Failed to create user: ${error.message}`);
    }

    return {
      id: data.id,
      username: data.username,
      email: data.email,
      consentGiven: data.consent_given
    };
  }

  /**
   * Find user by ID
   * @param {string} userId - User UUID
   * @returns {Promise<Object|null>} - User object or null
   */
  static async findById(userId) {
    const { data, error } = await supabase
      .from('users')
      .select('id, username, email, elevenlabs_voice_id, consent_given, created_at')
      .eq('id', userId)
      .single();

    if (error || !data) {
      return null;
    }

    return {
      id: data.id,
      username: data.username,
      email: data.email,
      voiceId: data.elevenlabs_voice_id,
      consentGiven: data.consent_given,
      createdAt: data.created_at
    };
  }

  /**
   * Find user by username
   * @param {string} username - Username
   * @returns {Promise<Object|null>} - User object with password_hash or null
   */
  static async findByUsername(username) {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('username', username)
      .single();

    if (error || !data) {
      return null;
    }

    return {
      id: data.id,
      username: data.username,
      email: data.email,
      passwordHash: data.password_hash,
      voiceId: data.elevenlabs_voice_id,
      consentGiven: data.consent_given,
      createdAt: data.created_at
    };
  }

  /**
   * Find user by email
   * @param {string} email - Email address
   * @returns {Promise<Object|null>} - User object or null
   */
  static async findByEmail(email) {
    const { data, error } = await supabase
      .from('users')
      .select('*')
      .eq('email', email.toLowerCase())
      .single();

    if (error || !data) {
      return null;
    }

    return {
      id: data.id,
      username: data.username,
      email: data.email,
      passwordHash: data.password_hash,
      voiceId: data.elevenlabs_voice_id,
      consentGiven: data.consent_given,
      createdAt: data.created_at
    };
  }

  /**
   * Validate password
   * @param {string} password - Plain text password
   * @param {string} passwordHash - Hashed password from database
   * @returns {Promise<boolean>} - True if password matches
   */
  static async validatePassword(password, passwordHash) {
    return bcrypt.compare(password, passwordHash);
  }

  /**
   * Update user profile
   * @param {string} userId - User UUID
   * @param {Object} updates - Fields to update
   * @returns {Promise<Object>} - Updated user object
   */
  static async updateUser(userId, updates) {
    const allowedFields = ['username', 'email'];
    const updateData = {};

    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        updateData[field] = updates[field];
      }
    }

    if (Object.keys(updateData).length === 0) {
      throw new Error('No valid fields to update');
    }

    updateData.updated_at = new Date().toISOString();

    const { data, error } = await supabase
      .from('users')
      .update(updateData)
      .eq('id', userId)
      .select()
      .single();

    if (error) {
      throw new Error(`Failed to update user: ${error.message}`);
    }

    return {
      id: data.id,
      username: data.username,
      email: data.email
    };
  }

  /**
   * Get user's ElevenLabs credentials (decrypted)
   * @param {string} userId - User UUID
   * @returns {Promise<Object>} - { apiKey, voiceId }
   */
  static async getElevenLabsCredentials(userId) {
    const { data, error } = await supabase
      .from('users')
      .select('elevenlabs_api_key_encrypted, elevenlabs_voice_id')
      .eq('id', userId)
      .single();

    if (error || !data) {
      throw new Error('User not found or credentials missing');
    }

    // Decrypt API key
    const apiKey = decrypt(data.elevenlabs_api_key_encrypted);

    return {
      apiKey,
      voiceId: data.elevenlabs_voice_id
    };
  }

  /**
   * Update user's ElevenLabs API key
   * @param {string} userId - User UUID
   * @param {string} newApiKey - New ElevenLabs API key
   * @param {string} newVoiceId - New voice ID (optional)
   * @returns {Promise<Object>} - Success message
   */
  static async updateElevenLabsKey(userId, newApiKey, newVoiceId = null) {
    const encryptedKey = encrypt(newApiKey);

    const updateData = {
      elevenlabs_api_key_encrypted: encryptedKey,
      updated_at: new Date().toISOString()
    };

    if (newVoiceId) {
      updateData.elevenlabs_voice_id = newVoiceId;
    }

    const { error } = await supabase
      .from('users')
      .update(updateData)
      .eq('id', userId);

    if (error) {
      throw new Error(`Failed to update ElevenLabs credentials: ${error.message}`);
    }

    return { success: true, message: 'ElevenLabs credentials updated successfully' };
  }

  /**
   * Record user consent
   * @param {string} userId - User UUID
   * @returns {Promise<Object>} - Success message
   */
  static async recordConsent(userId) {
    const { error } = await supabase
      .from('users')
      .update({
        consent_given: true,
        consent_date: new Date().toISOString()
      })
      .eq('id', userId);

    if (error) {
      throw new Error(`Failed to record consent: ${error.message}`);
    }

    return { success: true, message: 'Consent recorded successfully' };
  }

  /**
   * Update user password
   * @param {string} userId - User UUID
   * @param {string} newPassword - New plain text password
   * @returns {Promise<Object>} - Success message
   */
  static async updatePassword(userId, newPassword) {
    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    const { error } = await supabase
      .from('users')
      .update({
        password_hash: passwordHash,
        updated_at: new Date().toISOString()
      })
      .eq('id', userId);

    if (error) {
      throw new Error(`Failed to update password: ${error.message}`);
    }

    return { success: true, message: 'Password updated successfully' };
  }

  /**
   * Generate email verification token
   * @param {string} userId - User UUID
   * @returns {Promise<string>} - Verification token
   */
  static async generateEmailVerificationToken(userId) {
    const crypto = require('crypto');
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours

    const { error } = await supabase
      .from('users')
      .update({
        email_verification_token: token,
        email_verification_expires: expires.toISOString()
      })
      .eq('id', userId);

    if (error) {
      throw new Error(`Failed to generate verification token: ${error.message}`);
    }

    return token;
  }

  /**
   * Verify email with token
   * @param {string} token - Verification token
   * @returns {Promise<Object>} - User object if successful
   */
  static async verifyEmail(token) {
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('email_verification_token', token)
      .single();

    if (error || !user) {
      throw new Error('Invalid verification token');
    }

    // Check if token expired
    if (new Date(user.email_verification_expires) < new Date()) {
      throw new Error('Verification token has expired');
    }

    // Mark email as verified
    const { error: updateError } = await supabase
      .from('users')
      .update({
        email_verified: true,
        email_verification_token: null,
        email_verification_expires: null
      })
      .eq('id', user.id);

    if (updateError) {
      throw new Error(`Failed to verify email: ${updateError.message}`);
    }

    return {
      id: user.id,
      username: user.username,
      email: user.email
    };
  }

  /**
   * Generate password reset token
   * @param {string} email - User email
   * @returns {Promise<Object>} - Token and user info
   */
  static async generatePasswordResetToken(email) {
    const { data: user, error } = await supabase
      .from('users')
      .select('id, username, email')
      .eq('email', email.toLowerCase())
      .single();

    if (error || !user) {
      // Don't reveal if email exists for security
      return null;
    }

    const crypto = require('crypto');
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    const { error: updateError } = await supabase
      .from('users')
      .update({
        password_reset_token: token,
        password_reset_expires: expires.toISOString()
      })
      .eq('id', user.id);

    if (updateError) {
      throw new Error(`Failed to generate reset token: ${updateError.message}`);
    }

    return { token, user };
  }

  /**
   * Reset password with token
   * @param {string} token - Reset token
   * @param {string} newPassword - New password
   * @returns {Promise<Object>} - Success message
   */
  static async resetPasswordWithToken(token, newPassword) {
    const { data: user, error } = await supabase
      .from('users')
      .select('*')
      .eq('password_reset_token', token)
      .single();

    if (error || !user) {
      throw new Error('Invalid reset token');
    }

    // Check if token expired
    if (new Date(user.password_reset_expires) < new Date()) {
      throw new Error('Reset token has expired');
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);

    // Update password and clear reset token
    const { error: updateError } = await supabase
      .from('users')
      .update({
        password_hash: passwordHash,
        password_reset_token: null,
        password_reset_expires: null,
        updated_at: new Date().toISOString()
      })
      .eq('id', user.id);

    if (updateError) {
      throw new Error(`Failed to reset password: ${updateError.message}`);
    }

    return { success: true, message: 'Password reset successfully' };
  }
}

module.exports = User;
