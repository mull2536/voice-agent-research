/**
 * Authentication Middleware
 *
 * Provides middleware functions for protecting routes and checking authentication status.
 */

/**
 * Ensure user is authenticated
 * Redirects to login page if not authenticated
 */
function ensureAuthenticated(req, res, next) {
  if (req.isAuthenticated()) {
    return next();
  }

  // For API requests, return 401
  // Check both req.originalUrl and req.path to handle all cases
  if (req.originalUrl.startsWith('/api/') || req.path.startsWith('/api/') || req.baseUrl.startsWith('/api/')) {
    return res.status(401).json({
      success: false,
      error: 'Authentication required'
    });
  }

  // For page requests, redirect to login
  res.redirect('/login.html');
}

/**
 * Ensure user is NOT authenticated
 * Redirects to home page if already logged in
 */
function ensureNotAuthenticated(req, res, next) {
  if (!req.isAuthenticated()) {
    return next();
  }

  // Already logged in, redirect to home
  res.redirect('/');
}

/**
 * Ensure user has given consent
 * Redirects to consent page if not given
 */
function ensureConsent(req, res, next) {
  if (!req.isAuthenticated()) {
    // For API requests, return 401
    if (req.originalUrl.startsWith('/api/') || req.path.startsWith('/api/') || req.baseUrl.startsWith('/api/')) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }
    return res.redirect('/login.html');
  }

  if (req.user.consentGiven) {
    return next();
  }

  // For API requests, return 403
  if (req.originalUrl.startsWith('/api/') || req.path.startsWith('/api/') || req.baseUrl.startsWith('/api/')) {
    return res.status(403).json({
      success: false,
      error: 'Consent required',
      redirectTo: '/consent.html'
    });
  }

  // For page requests, redirect to consent
  res.redirect('/consent.html');
}

/**
 * Optional authentication
 * Continues regardless of auth status, but populates req.user if authenticated
 */
function optionalAuth(req, res, next) {
  next();
}

module.exports = {
  ensureAuthenticated,
  ensureNotAuthenticated,
  ensureConsent,
  optionalAuth
};
