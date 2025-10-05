/**
 * Research Data Routes
 *
 * Endpoints for exporting research data and viewing statistics.
 * Access should be restricted to researchers/admins in production.
 */

const express = require('express');
const { ensureAuthenticated } = require('../auth/middleware');
const interactionLogger = require('../services/interactionLogger');
const sessionTracker = require('../services/sessionTracker');

const router = express.Router();

/**
 * GET /api/research/export/:userId
 * Export all research data for a user
 * NOTE: In production, add admin-only authorization check
 */
router.get('/export/:userId', ensureAuthenticated, async (req, res) => {
  try {
    const { userId } = req.params;
    const { startDate, endDate, format = 'json' } = req.query;

    // TODO: Add admin authorization check
    // if (!req.user.isAdmin) {
    //   return res.status(403).json({ error: 'Admin access required' });
    // }

    const options = {
      includeSessions: true,
      includeInteractions: true
    };

    if (startDate) {
      options.startDate = new Date(startDate);
    }

    if (endDate) {
      options.endDate = new Date(endDate);
    }

    const data = await interactionLogger.exportUserData(userId, options);

    if (format === 'csv') {
      // TODO: Implement CSV export
      return res.status(501).json({ error: 'CSV format not yet implemented' });
    }

    res.json({
      success: true,
      data
    });
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to export data'
    });
  }
});

/**
 * GET /api/research/sessions/:userId
 * Get session statistics for a user
 */
router.get('/sessions/:userId', ensureAuthenticated, async (req, res) => {
  try {
    const { userId } = req.params;
    const { limit, startDate, endDate } = req.query;

    const options = {};

    if (limit) {
      options.limit = parseInt(limit);
    }

    if (startDate) {
      options.startDate = new Date(startDate);
    }

    if (endDate) {
      options.endDate = new Date(endDate);
    }

    const stats = await sessionTracker.getUserSessionStats(userId, options);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('Session stats error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get session statistics'
    });
  }
});

/**
 * GET /api/research/interactions/:userId
 * Get interactions for a user
 */
router.get('/interactions/:userId', ensureAuthenticated, async (req, res) => {
  try {
    const { userId } = req.params;
    const { limit, type, sessionId, startDate, endDate } = req.query;

    const options = {};

    if (limit) {
      options.limit = parseInt(limit);
    }

    if (type) {
      options.interactionType = type;
    }

    if (sessionId) {
      options.sessionId = sessionId;
    }

    if (startDate) {
      options.startDate = new Date(startDate);
    }

    if (endDate) {
      options.endDate = new Date(endDate);
    }

    const interactions = await interactionLogger.getUserInteractions(userId, options);

    res.json({
      success: true,
      count: interactions.length,
      data: interactions
    });
  } catch (error) {
    console.error('Get interactions error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get interactions'
    });
  }
});

/**
 * GET /api/research/session-stats/:sessionId
 * Get detailed statistics for a specific session
 */
router.get('/session-stats/:sessionId', ensureAuthenticated, async (req, res) => {
  try {
    const { sessionId } = req.params;

    const stats = await interactionLogger.getSessionStats(sessionId);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('Session stats error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get session statistics'
    });
  }
});

/**
 * GET /api/research/active-sessions
 * Get all currently active sessions
 * NOTE: Admin only in production
 */
router.get('/active-sessions', ensureAuthenticated, async (req, res) => {
  try {
    // TODO: Add admin authorization check

    const activeSessions = sessionTracker.getActiveSessions();

    res.json({
      success: true,
      count: activeSessions.length,
      data: activeSessions
    });
  } catch (error) {
    console.error('Active sessions error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get active sessions'
    });
  }
});

/**
 * GET /api/research/my-data
 * Allow users to export their own data
 */
router.get('/my-data', ensureAuthenticated, async (req, res) => {
  try {
    const userId = req.user.id;
    const { startDate, endDate } = req.query;

    const options = {
      includeSessions: true,
      includeInteractions: true
    };

    if (startDate) {
      options.startDate = new Date(startDate);
    }

    if (endDate) {
      options.endDate = new Date(endDate);
    }

    const data = await interactionLogger.exportUserData(userId, options);

    res.json({
      success: true,
      data
    });
  } catch (error) {
    console.error('Export own data error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to export your data'
    });
  }
});

/**
 * GET /api/research/my-sessions
 * Get current user's session statistics
 */
router.get('/my-sessions', ensureAuthenticated, async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit, startDate, endDate } = req.query;

    const options = {};

    if (limit) {
      options.limit = parseInt(limit);
    }

    if (startDate) {
      options.startDate = new Date(startDate);
    }

    if (endDate) {
      options.endDate = new Date(endDate);
    }

    const stats = await sessionTracker.getUserSessionStats(userId, options);

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('Get own sessions error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get your sessions'
    });
  }
});

/**
 * POST /api/research/cleanup-stale-sessions
 * Clean up stale sessions (admin only)
 */
router.post('/cleanup-stale-sessions', ensureAuthenticated, async (req, res) => {
  try {
    // TODO: Add admin authorization check

    const cleaned = await sessionTracker.cleanupStaleSessions();

    res.json({
      success: true,
      message: `Cleaned up ${cleaned ? cleaned.length : 0} stale sessions`,
      data: cleaned
    });
  } catch (error) {
    console.error('Cleanup error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to cleanup stale sessions'
    });
  }
});

module.exports = router;
