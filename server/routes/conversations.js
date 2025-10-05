const express = require('express');
const router = express.Router();
const supabase = require('../db/supabase');
const { ensureAuthenticated } = require('../auth/middleware');
const logger = require('../utils/logger');

/**
 * GET /api/conversations
 * Get all conversations for the logged-in user
 */
router.get('/', ensureAuthenticated, async (req, res) => {
  try {
    const userId = req.user.id;

    // Get all conversations with exchange counts
    const { data: conversations, error } = await supabase
      .from('conversations')
      .select(`
        id,
        person_name,
        person_notes,
        created_at,
        updated_at
      `)
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch conversations: ${error.message}`);
    }

    // For each conversation, get exchange count and last exchange
    const conversationsWithMetadata = await Promise.all(
      conversations.map(async (conv) => {
        // Get exchange count
        const { count: exchangeCount } = await supabase
          .from('exchanges')
          .select('*', { count: 'exact', head: true })
          .eq('conversation_id', conv.id);

        // Get last exchange
        const { data: lastExchange } = await supabase
          .from('exchanges')
          .select('user_message, assistant_response, timestamp, exchange_type')
          .eq('conversation_id', conv.id)
          .order('timestamp', { ascending: false })
          .limit(1)
          .single();

        return {
          ...conv,
          exchange_count: exchangeCount || 0,
          last_exchange: lastExchange || null
        };
      })
    );

    res.json({
      success: true,
      conversations: conversationsWithMetadata
    });

  } catch (error) {
    logger.error('Get conversations error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch conversations'
    });
  }
});

/**
 * DELETE /api/conversations/all
 * Delete all conversations for the logged-in user
 * MUST come before /:id route to avoid conflicts
 */
router.delete('/all', ensureAuthenticated, async (req, res) => {
  try {
    const userId = req.user.id;

    // Count conversations before deletion
    const { count: conversationCount } = await supabase
      .from('conversations')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId);

    // Delete all conversations (exchanges will be cascade deleted)
    const { error: deleteError } = await supabase
      .from('conversations')
      .delete()
      .eq('user_id', userId);

    if (deleteError) {
      throw new Error(`Failed to delete conversations: ${deleteError.message}`);
    }

    logger.info(`User ${userId} deleted all ${conversationCount} conversations`);

    res.json({
      success: true,
      deletedCount: conversationCount || 0,
      message: 'All conversations deleted successfully'
    });

  } catch (error) {
    logger.error('Delete all conversations error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete conversations'
    });
  }
});

/**
 * GET /api/conversations/:id
 * Get detailed conversation with all exchanges
 */
router.get('/:id', ensureAuthenticated, async (req, res) => {
  try {
    const userId = req.user.id;
    const conversationId = req.params.id;

    // Verify conversation belongs to user
    const { data: conversation, error: convError } = await supabase
      .from('conversations')
      .select('*')
      .eq('id', conversationId)
      .eq('user_id', userId)
      .single();

    if (convError || !conversation) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found'
      });
    }

    // Get all exchanges for this conversation
    const { data: exchanges, error: exchError } = await supabase
      .from('exchanges')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('timestamp', { ascending: true });

    if (exchError) {
      throw new Error(`Failed to fetch exchanges: ${exchError.message}`);
    }

    res.json({
      success: true,
      conversation: {
        ...conversation,
        exchanges: exchanges || []
      }
    });

  } catch (error) {
    logger.error('Get conversation detail error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch conversation details'
    });
  }
});

/**
 * DELETE /api/conversations/:id
 * Delete a specific conversation and all its exchanges
 */
router.delete('/:id', ensureAuthenticated, async (req, res) => {
  try {
    const userId = req.user.id;
    const conversationId = req.params.id;

    // Verify conversation belongs to user
    const { data: conversation, error: verifyError } = await supabase
      .from('conversations')
      .select('id')
      .eq('id', conversationId)
      .eq('user_id', userId)
      .single();

    if (verifyError || !conversation) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found'
      });
    }

    // Delete conversation (exchanges will be cascade deleted due to foreign key)
    const { error: deleteError } = await supabase
      .from('conversations')
      .delete()
      .eq('id', conversationId)
      .eq('user_id', userId);

    if (deleteError) {
      throw new Error(`Failed to delete conversation: ${deleteError.message}`);
    }

    logger.info(`User ${userId} deleted conversation ${conversationId}`);

    res.json({
      success: true,
      message: 'Conversation deleted successfully'
    });

  } catch (error) {
    logger.error('Delete conversation error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to delete conversation'
    });
  }
});

module.exports = router;
