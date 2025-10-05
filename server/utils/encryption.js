/**
 * Encryption Utilities
 *
 * Provides AES-256-CBC encryption/decryption for storing sensitive user data
 * (e.g., ElevenLabs API keys) in the database.
 *
 * Format: IV:ENCRYPTED_DATA (both in hex)
 */

const crypto = require('crypto');
require('dotenv').config();

// Encryption algorithm
const ALGORITHM = 'aes-256-cbc';

// Validate encryption key on module load
if (!process.env.ENCRYPTION_KEY) {
  throw new Error('Missing ENCRYPTION_KEY environment variable. Generate with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
}

const ENCRYPTION_KEY = Buffer.from(process.env.ENCRYPTION_KEY, 'hex');

if (ENCRYPTION_KEY.length !== 32) {
  throw new Error('ENCRYPTION_KEY must be 32 bytes (64 hex characters)');
}

/**
 * Encrypt a string using AES-256-CBC
 * @param {string} text - Plain text to encrypt
 * @returns {string} - Encrypted string in format: IV:ENCRYPTED_DATA (hex)
 */
function encrypt(text) {
  if (!text) {
    throw new Error('Cannot encrypt empty text');
  }

  // Generate random initialization vector
  const iv = crypto.randomBytes(16);

  // Create cipher
  const cipher = crypto.createCipheriv(ALGORITHM, ENCRYPTION_KEY, iv);

  // Encrypt the text
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');

  // Return format: IV:ENCRYPTED_DATA
  return `${iv.toString('hex')}:${encrypted}`;
}

/**
 * Decrypt an encrypted string
 * @param {string} encryptedText - Encrypted string in format: IV:ENCRYPTED_DATA
 * @returns {string} - Decrypted plain text
 */
function decrypt(encryptedText) {
  if (!encryptedText) {
    throw new Error('Cannot decrypt empty text');
  }

  // Split IV and encrypted data
  const parts = encryptedText.split(':');
  if (parts.length !== 2) {
    throw new Error('Invalid encrypted text format. Expected: IV:ENCRYPTED_DATA');
  }

  const iv = Buffer.from(parts[0], 'hex');
  const encrypted = parts[1];

  // Create decipher
  const decipher = crypto.createDecipheriv(ALGORITHM, ENCRYPTION_KEY, iv);

  // Decrypt the text
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

/**
 * Validate that a string is properly encrypted
 * @param {string} encryptedText - Text to validate
 * @returns {boolean} - True if valid encrypted format
 */
function isValidEncrypted(encryptedText) {
  if (!encryptedText || typeof encryptedText !== 'string') {
    return false;
  }

  const parts = encryptedText.split(':');
  if (parts.length !== 2) {
    return false;
  }

  // Check IV is 32 hex characters (16 bytes)
  if (parts[0].length !== 32 || !/^[0-9a-f]+$/i.test(parts[0])) {
    return false;
  }

  // Check encrypted data is hex
  if (!/^[0-9a-f]+$/i.test(parts[1])) {
    return false;
  }

  return true;
}

module.exports = {
  encrypt,
  decrypt,
  isValidEncrypted
};
