/**
 * DEPRECATED: ContextManager
 *
 * This module is NOT USED and is deprecated.
 *
 * Context is now managed by:
 * 1. sessionQueueManager.js - Recent conversation exchanges per socket
 * 2. chatHistory.js service - Long-term chat history with vector search (per-user)
 * 3. rag.js service - Knowledge base context (per-user)
 *
 * This file is kept only for reference and will be removed in future versions.
 */

const logger = require('./logger');

logger.warn('contextmanager.js is deprecated and should not be used');

module.exports = {
  getConversationContext: () => {
    throw new Error('contextmanager is deprecated - use sessionQueueManager and chatHistory service');
  },
  storeConversation: () => {
    throw new Error('contextmanager is deprecated - use chatHistory service');
  },
  updateConversationWithResponse: () => {
    throw new Error('contextmanager is deprecated - use chatHistory service');
  },
  getFullConversationHistory: () => {
    throw new Error('contextmanager is deprecated - use chatHistory service');
  },
  getSpeakerContext: () => {
    throw new Error('contextmanager is deprecated - use chatHistory service');
  },
  archiveOldConversations: () => {
    throw new Error('contextmanager is deprecated - use database archival');
  }
};
