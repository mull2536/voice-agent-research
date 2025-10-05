/**
 * Session Tracker Service
 *
 * Tracks user sessions for research purposes.
 * Records session start/end times, duration, and socket connections.
 */

const supabase = require('../db/supabase');
const logger = require('../utils/logger');

// In-memory session tracking (socket-to-session mapping)
const activeSessions = new Map();

/**
 * Start a new user session
 * @param {string} userId - User UUID
 * @param {string} socketId - Socket.io socket ID
 * @returns {Promise<Object>} - Session object with session ID
 */
async function startSession(userId, socketId) {
  try {
    // Create session in database
    const { data, error } = await supabase
      .from('user_sessions')
      .insert([
        {
          user_id: userId,
          socket_id: socketId,
          session_start: new Date().toISOString(),
          metadata: {
            userAgent: null, // Can be added from socket handshake
            ipAddress: null  // Can be added from socket handshake
          }
        }
      ])
      .select()
      .single();

    if (error) {
      logger.error('Failed to start session:', error);
      throw error;
    }

    // Store in memory for quick lookup
    activeSessions.set(socketId, {
      sessionId: data.id,
      userId: userId,
      startTime: new Date(data.session_start)
    });

    logger.info(`Session started: ${data.id} for user ${userId}, socket ${socketId}`);

    return {
      sessionId: data.id,
      userId: userId,
      startTime: data.session_start
    };
  } catch (error) {
    logger.error('Error starting session:', error);
    throw error;
  }
}

/**
 * End a user session
 * @param {string} socketId - Socket.io socket ID
 * @returns {Promise<Object>} - Updated session object
 */
async function endSession(socketId) {
  try {
    const session = activeSessions.get(socketId);

    if (!session) {
      logger.warn(`No active session found for socket ${socketId}`);
      return null;
    }

    const sessionEnd = new Date();
    const duration = Math.floor((sessionEnd - session.startTime) / 1000); // Duration in seconds

    // Update session in database
    const { data, error } = await supabase
      .from('user_sessions')
      .update({
        session_end: sessionEnd.toISOString(),
        session_duration: duration
      })
      .eq('id', session.sessionId)
      .select()
      .single();

    if (error) {
      logger.error('Failed to end session:', error);
      throw error;
    }

    // Remove from memory
    activeSessions.delete(socketId);

    logger.info(`Session ended: ${session.sessionId}, duration: ${duration}s`);

    return {
      sessionId: session.sessionId,
      userId: session.userId,
      duration: duration
    };
  } catch (error) {
    logger.error('Error ending session:', error);
    // Still remove from memory even if database update fails
    activeSessions.delete(socketId);
    throw error;
  }
}

/**
 * Get session ID for a socket
 * @param {string} socketId - Socket.io socket ID
 * @returns {string|null} - Session ID or null
 */
function getSessionId(socketId) {
  const session = activeSessions.get(socketId);
  return session ? session.sessionId : null;
}

/**
 * Get user ID for a socket
 * @param {string} socketId - Socket.io socket ID
 * @returns {string|null} - User ID or null
 */
function getUserId(socketId) {
  const session = activeSessions.get(socketId);
  return session ? session.userId : null;
}

/**
 * Get all active sessions
 * @returns {Array} - Array of active session objects
 */
function getActiveSessions() {
  return Array.from(activeSessions.entries()).map(([socketId, session]) => ({
    socketId,
    sessionId: session.sessionId,
    userId: session.userId,
    startTime: session.startTime,
    duration: Math.floor((new Date() - session.startTime) / 1000)
  }));
}

/**
 * Get session statistics for a user
 * @param {string} userId - User UUID
 * @param {Object} options - Query options
 * @param {number} options.limit - Max number of sessions to return
 * @param {Date} options.startDate - Filter sessions after this date
 * @param {Date} options.endDate - Filter sessions before this date
 * @returns {Promise<Object>} - Session statistics
 */
async function getUserSessionStats(userId, options = {}) {
  try {
    let query = supabase
      .from('user_sessions')
      .select('*')
      .eq('user_id', userId)
      .order('session_start', { ascending: false });

    if (options.limit) {
      query = query.limit(options.limit);
    }

    if (options.startDate) {
      query = query.gte('session_start', options.startDate.toISOString());
    }

    if (options.endDate) {
      query = query.lte('session_start', options.endDate.toISOString());
    }

    const { data, error } = await query;

    if (error) {
      logger.error('Failed to get session stats:', error);
      throw error;
    }

    // Calculate statistics
    const totalSessions = data.length;
    const completedSessions = data.filter(s => s.session_end !== null);
    const totalDuration = completedSessions.reduce((sum, s) => sum + (s.session_duration || 0), 0);
    const avgDuration = completedSessions.length > 0 ? totalDuration / completedSessions.length : 0;

    return {
      totalSessions,
      completedSessions: completedSessions.length,
      activeSessions: totalSessions - completedSessions.length,
      totalDuration, // in seconds
      averageDuration: Math.round(avgDuration), // in seconds
      sessions: data
    };
  } catch (error) {
    logger.error('Error getting session stats:', error);
    throw error;
  }
}

/**
 * Update session metadata
 * @param {string} sessionId - Session UUID
 * @param {Object} metadata - Metadata to add/update
 * @returns {Promise<Object>} - Updated session
 */
async function updateSessionMetadata(sessionId, metadata) {
  try {
    const { data, error } = await supabase
      .from('user_sessions')
      .update({
        metadata: metadata
      })
      .eq('id', sessionId)
      .select()
      .single();

    if (error) {
      logger.error('Failed to update session metadata:', error);
      throw error;
    }

    return data;
  } catch (error) {
    logger.error('Error updating session metadata:', error);
    throw error;
  }
}

/**
 * Clean up stale sessions (sessions without end time older than 24 hours)
 * Should be run periodically
 */
async function cleanupStaleSessions() {
  try {
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const { data, error } = await supabase
      .from('user_sessions')
      .update({
        session_end: new Date().toISOString(),
        session_duration: 86400, // 24 hours in seconds
        metadata: { note: 'Session auto-closed due to timeout' }
      })
      .is('session_end', null)
      .lt('session_start', oneDayAgo.toISOString())
      .select();

    if (error) {
      logger.error('Failed to cleanup stale sessions:', error);
      throw error;
    }

    if (data && data.length > 0) {
      logger.info(`Cleaned up ${data.length} stale sessions`);
    }

    return data;
  } catch (error) {
    logger.error('Error cleaning up stale sessions:', error);
    throw error;
  }
}

module.exports = {
  startSession,
  endSession,
  getSessionId,
  getUserId,
  getActiveSessions,
  getUserSessionStats,
  updateSessionMetadata,
  cleanupStaleSessions
};
