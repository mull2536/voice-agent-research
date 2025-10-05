/**
 * Passport.js Configuration
 *
 * Configures Passport with LocalStrategy for username/password authentication.
 */

const passport = require('passport');
const LocalStrategy = require('passport-local').Strategy;
const User = require('../models/User');

// Configure LocalStrategy for username/password authentication
passport.use(
  new LocalStrategy(
    {
      usernameField: 'username',
      passwordField: 'password'
    },
    async (username, password, done) => {
      try {
        // Find user by username
        const user = await User.findByUsername(username);

        if (!user) {
          return done(null, false, { message: 'Invalid username or password' });
        }

        // Validate password
        const isValid = await User.validatePassword(password, user.passwordHash);

        if (!isValid) {
          return done(null, false, { message: 'Invalid username or password' });
        }

        // Return user object (without password hash)
        return done(null, {
          id: user.id,
          username: user.username,
          email: user.email,
          voiceId: user.voiceId,
          consentGiven: user.consentGiven
        });
      } catch (error) {
        return done(error);
      }
    }
  )
);

// Serialize user for session storage
// Only store user ID in session
passport.serializeUser((user, done) => {
  done(null, user.id);
});

// Deserialize user from session
// Retrieve full user object from database using stored ID
passport.deserializeUser(async (id, done) => {
  try {
    const user = await User.findById(id);

    if (!user) {
      return done(null, false);
    }

    done(null, user);
  } catch (error) {
    done(error);
  }
});

module.exports = passport;
