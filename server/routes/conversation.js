const express = require('express');
const router = express.Router();
const dataStore = require('../utils/simpleDataStore');
const logger = require('../utils/logger');
const { getChatHistoryService } = require('../services/llm'); // Import to get chatHistoryService
const supabase = require('../db/supabase');

// Helper function to generate personId from person name
function generatePersonId(personName) {
  return personName.toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_]/g, '');
}

// Get recent conversations
router.get('/recent', async (req, res) => {
  try {
    const userId = req.user.id;
    const limit = parseInt(req.query.limit) || 10;

    // Get recent interactions from database
    const { data: interactions, error } = await supabase
      .from('interactions')
      .select('*')
      .eq('user_id', userId)
      .not('llm_prompt', 'is', null) // Only get LLM interactions (conversations)
      .order('timestamp', { ascending: false })
      .limit(limit);

    if (error) {
      throw error;
    }

    // Transform to match expected format
    const conversations = (interactions || []).map(interaction => ({
      id: interaction.id,
      timestamp: interaction.timestamp,
      personId: interaction.person_id || 'unknown',
      personName: interaction.person_name || 'Unknown',
      userMessage: interaction.llm_prompt,
      selectedResponse: interaction.llm_responses?.[0] || null // First response
    }));

    res.json({
      success: true,
      conversations
    });
  } catch (error) {
    logger.error('Failed to get recent conversations:', error);
    logger.error('Error details:', {
      message: error.message,
      stack: error.stack,
      code: error.code
    });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve conversations',
      details: error.message
    });
  }
});

// Get conversation context for LLM
router.get('/context', async (req, res) => {
  try {
    const userId = req.user.id;
    const personId = req.query.personId || null;
    const hoursBack = parseInt(req.query.hoursBack) || 24;

    const cutoffTime = new Date(Date.now() - hoursBack * 60 * 60 * 1000).toISOString();

    let query = supabase
      .from('interactions')
      .select('*')
      .eq('user_id', userId)
      .not('llm_prompt', 'is', null)
      .gte('timestamp', cutoffTime)
      .order('timestamp', { ascending: true });

    // Filter by person if specified
    if (personId) {
      query = query.eq('person_id', personId);
    }

    const { data: interactions, error } = await query;

    if (error) {
      throw error;
    }

    // Format as context string
    const context = (interactions || []).map(interaction => {
      const timestamp = new Date(interaction.timestamp).toLocaleString();
      const personName = interaction.person_name || 'Unknown';
      let text = `[${timestamp}] ${personName}: ${interaction.llm_prompt}`;

      if (interaction.llm_responses && interaction.llm_responses.length > 0) {
        text += `\nAssistant: ${interaction.llm_responses[0]}`;
      }

      return text;
    }).join('\n\n');

    res.json({
      success: true,
      context
    });
  } catch (error) {
    logger.error('Failed to get conversation context:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve context'
    });
  }
});

// Search conversations
router.get('/search', async (req, res) => {
  try {
    const userId = req.user.id;
    const { query } = req.query;

    if (!query) {
      return res.status(400).json({
        success: false,
        error: 'Search query is required'
      });
    }

    const searchLower = query.toLowerCase();

    // Get all conversations for this user
    const { data: interactions, error } = await supabase
      .from('interactions')
      .select('*')
      .eq('user_id', userId)
      .not('llm_prompt', 'is', null)
      .order('timestamp', { ascending: false });

    if (error) {
      throw error;
    }

    // Filter by search query
    const results = (interactions || [])
      .filter(interaction => {
        const promptMatch = interaction.llm_prompt?.toLowerCase().includes(searchLower);
        const responseMatch = interaction.llm_responses?.some(resp =>
          resp.toLowerCase().includes(searchLower)
        );
        return promptMatch || responseMatch;
      })
      .map(interaction => ({
        id: interaction.id,
        timestamp: interaction.timestamp,
        personId: interaction.person_id || 'unknown',
        personName: interaction.person_name || 'Unknown',
        userMessage: interaction.llm_prompt,
        selectedResponse: interaction.llm_responses?.[0] || null,
        matchedIn: interaction.llm_prompt?.toLowerCase().includes(searchLower) ? 'user' : 'assistant'
      }));

    res.json({
      success: true,
      results,
      count: results.length
    });
  } catch (error) {
    logger.error('Failed to search conversations:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to search conversations'
    });
  }
});

// Export all data
router.get('/export', async (req, res) => {
  try {
    const exportData = await dataStore.exportData();
    
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="smf-communication-export-${new Date().toISOString().split('T')[0]}.json"`);
    res.send(JSON.stringify(exportData, null, 2));
  } catch (error) {
    logger.error('Failed to export data:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to export data'
    });
  }
});

// Get conversations by person
router.get('/by-person/:personId', async (req, res) => {
  try {
    const userId = req.user.id;
    const { personId } = req.params;
    const limit = parseInt(req.query.limit) || 50;

    const { data: interactions, error } = await supabase
      .from('interactions')
      .select('*')
      .eq('user_id', userId)
      .eq('person_id', personId)
      .not('llm_prompt', 'is', null)
      .order('timestamp', { ascending: false })
      .limit(limit);

    if (error) {
      throw error;
    }

    // Transform to match expected format
    const conversations = (interactions || []).map(interaction => ({
      id: interaction.id,
      timestamp: interaction.timestamp,
      personId: interaction.person_id,
      personName: interaction.person_name || 'Unknown',
      userMessage: interaction.llm_prompt,
      selectedResponse: interaction.llm_responses?.[0] || null
    }));

    res.json({
      success: true,
      conversations
    });
  } catch (error) {
    logger.error('Failed to get conversations by person:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve conversations'
    });
  }
});

// Get conversation statistics
router.get('/stats', async (req, res) => {
  try {
    const userId = req.user.id;

    // Get all conversations for this user
    const { data: interactions, error } = await supabase
      .from('interactions')
      .select('*')
      .eq('user_id', userId)
      .not('llm_prompt', 'is', null);

    if (error) {
      throw error;
    }

    // Get user's people
    const { data: people } = await supabase
      .from('people')
      .select('*')
      .eq('user_id', userId);

    // Calculate statistics
    const stats = {
      totalConversations: interactions?.length || 0,
      conversationsToday: 0,
      conversationsByPerson: {},
      unrespondedCount: 0,
      averageResponseTime: 0,
      mostActiveTimes: {}
    };

    const today = new Date().toDateString();

    // Initialize person stats
    (people || []).forEach(person => {
      stats.conversationsByPerson[person.name] = 0;
    });

    // Process all interactions
    (interactions || []).forEach(interaction => {
      // Count today's conversations
      if (new Date(interaction.timestamp).toDateString() === today) {
        stats.conversationsToday++;
      }

      // Count by person
      const personName = interaction.person_name || 'Unknown';
      if (stats.conversationsByPerson[personName] !== undefined) {
        stats.conversationsByPerson[personName]++;
      } else {
        stats.conversationsByPerson[personName] = 1;
      }

      // Count unresponded
      if (!interaction.llm_responses || interaction.llm_responses.length === 0) {
        stats.unrespondedCount++;
      }

      // Track active hours
      const hour = new Date(interaction.timestamp).getHours();
      stats.mostActiveTimes[hour] = (stats.mostActiveTimes[hour] || 0) + 1;
    });

    res.json({
      success: true,
      stats
    });
  } catch (error) {
    logger.error('Failed to get statistics:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to calculate statistics'
    });
  }
});

module.exports = router;
