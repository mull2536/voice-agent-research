/**
 * Interaction Logger Service
 *
 * Logs all user interactions for research purposes.
 * Captures comprehensive data about voice inputs, LLM generations, and TTS outputs.
 */

const supabase = require('../db/supabase');
const logger = require('../utils/logger');

/**
 * Log a complete interaction
 * @param {Object} interaction - Interaction data
 * @returns {Promise<Object>} - Created interaction record
 */
async function logInteraction(interaction) {
  try {
    const { data, error } = await supabase
      .from('interactions')
      .insert([interaction])
      .select()
      .single();

    if (error) {
      logger.error('Failed to log interaction:', error);
      throw error;
    }

    return data;
  } catch (error) {
    logger.error('Error logging interaction:', error);
    throw error;
  }
}

/**
 * Log voice input (transcription)
 * @param {Object} params - Voice input parameters
 * @param {string} params.userId - User UUID
 * @param {string} params.sessionId - Session UUID
 * @param {string} params.audioFilePath - Path to audio file
 * @param {number} params.audioDuration - Audio duration in seconds
 * @param {string} params.transcriptionText - Transcribed text
 * @param {string} params.transcriptionService - 'elevenlabs' or 'openai'
 * @param {string} params.transcriptionLanguage - Language code
 * @param {number} params.transcriptionTimeMs - Processing time in ms
 * @param {string} params.personId - Person ID (optional)
 * @param {string} params.personName - Person name (optional)
 * @param {Object} params.metadata - Additional metadata (optional)
 * @returns {Promise<Object>} - Created interaction record
 */
async function logVoiceInput({
  userId,
  sessionId,
  audioFilePath,
  audioDuration,
  transcriptionText,
  transcriptionService,
  transcriptionLanguage,
  transcriptionTimeMs,
  personId = null,
  personName = null,
  metadata = {}
}) {
  return logInteraction({
    user_id: userId,
    session_id: sessionId,
    interaction_type: 'voice_input',
    audio_file_path: audioFilePath,
    audio_duration: audioDuration,
    transcription_text: transcriptionText,
    transcription_service: transcriptionService,
    transcription_language: transcriptionLanguage,
    transcription_time_ms: transcriptionTimeMs,
    person_id: personId,
    person_name: personName,
    metadata: metadata
  });
}

/**
 * Log LLM response generation
 * @param {Object} params - LLM generation parameters
 * @param {string} params.userId - User UUID
 * @param {string} params.sessionId - Session UUID
 * @param {string} params.llmPrompt - Full prompt sent to LLM
 * @param {Array} params.llmResponses - Array of generated responses
 * @param {number} params.selectedResponseIndex - Index of selected response
 * @param {string} params.selectedResponseText - Text of selected response
 * @param {string} params.llmModel - Model name (e.g., 'gpt-4')
 * @param {number} params.llmTemperature - Temperature used
 * @param {number} params.llmTokensUsed - Tokens consumed
 * @param {number} params.llmTimeMs - Processing time in ms
 * @param {Array} params.ragContextUsed - RAG documents retrieved
 * @param {Array} params.chatHistoryUsed - Chat history used
 * @param {string} params.personId - Person ID (optional)
 * @param {string} params.personName - Person name (optional)
 * @param {Object} params.metadata - Additional metadata (optional)
 * @returns {Promise<Object>} - Created interaction record
 */
async function logResponseGeneration({
  userId,
  sessionId,
  llmPrompt,
  llmResponses,
  selectedResponseIndex = null,
  selectedResponseText = null,
  llmModel,
  llmTemperature,
  llmTokensUsed,
  llmTimeMs,
  ragContextUsed = [],
  chatHistoryUsed = [],
  personId = null,
  personName = null,
  metadata = {}
}) {
  return logInteraction({
    user_id: userId,
    session_id: sessionId,
    interaction_type: 'response_generation',
    llm_prompt: llmPrompt,
    llm_responses: llmResponses,
    selected_response_index: selectedResponseIndex,
    selected_response_text: selectedResponseText,
    llm_model: llmModel,
    llm_temperature: llmTemperature,
    llm_tokens_used: llmTokensUsed,
    llm_time_ms: llmTimeMs,
    rag_context_used: ragContextUsed,
    chat_history_used: chatHistoryUsed,
    person_id: personId,
    person_name: personName,
    metadata: metadata
  });
}

/**
 * Log TTS output
 * @param {Object} params - TTS parameters
 * @param {string} params.userId - User UUID
 * @param {string} params.sessionId - Session UUID
 * @param {string} params.ttsText - Text synthesized
 * @param {string} params.ttsAudioPath - Path to generated audio
 * @param {string} params.ttsVoiceId - Voice ID used
 * @param {number} params.ttsDuration - Audio duration in seconds
 * @param {number} params.ttsTimeMs - Processing time in ms
 * @param {string} params.personId - Person ID (optional)
 * @param {string} params.personName - Person name (optional)
 * @param {Object} params.metadata - Additional metadata (optional)
 * @returns {Promise<Object>} - Created interaction record
 */
async function logTTSOutput({
  userId,
  sessionId,
  ttsText,
  ttsAudioPath,
  ttsVoiceId,
  ttsDuration,
  ttsTimeMs,
  personId = null,
  personName = null,
  metadata = {}
}) {
  return logInteraction({
    user_id: userId,
    session_id: sessionId,
    interaction_type: 'tts_output',
    tts_text: ttsText,
    tts_audio_path: ttsAudioPath,
    tts_voice_id: ttsVoiceId,
    tts_duration: ttsDuration,
    tts_time_ms: ttsTimeMs,
    person_id: personId,
    person_name: personName,
    metadata: metadata
  });
}

/**
 * Log text input (manual typing)
 * @param {Object} params - Text input parameters
 * @param {string} params.userId - User UUID
 * @param {string} params.sessionId - Session UUID
 * @param {string} params.transcriptionText - Text entered by user
 * @param {string} params.personId - Person ID (optional)
 * @param {string} params.personName - Person name (optional)
 * @param {Object} params.metadata - Additional metadata (optional)
 * @returns {Promise<Object>} - Created interaction record
 */
async function logTextInput({
  userId,
  sessionId,
  transcriptionText,
  personId = null,
  personName = null,
  metadata = {}
}) {
  return logInteraction({
    user_id: userId,
    session_id: sessionId,
    interaction_type: 'text_input',
    transcription_text: transcriptionText,
    person_id: personId,
    person_name: personName,
    metadata: metadata
  });
}

/**
 * Log an error
 * @param {Object} params - Error parameters
 * @param {string} params.userId - User UUID (optional)
 * @param {string} params.sessionId - Session UUID (optional)
 * @param {string} params.errorType - Error type/category
 * @param {string} params.errorMessage - Error message
 * @param {string} params.errorStack - Error stack trace
 * @param {Object} params.context - Additional context
 * @returns {Promise<Object>} - Created error log
 */
async function logError({
  userId = null,
  sessionId = null,
  errorType,
  errorMessage,
  errorStack,
  context = {}
}) {
  try {
    const { data, error } = await supabase
      .from('error_logs')
      .insert([
        {
          user_id: userId,
          session_id: sessionId,
          error_type: errorType,
          error_message: errorMessage,
          error_stack: errorStack,
          context: context
        }
      ])
      .select()
      .single();

    if (error) {
      logger.error('Failed to log error:', error);
      throw error;
    }

    return data;
  } catch (error) {
    logger.error('Error logging error (meta!):', error);
    throw error;
  }
}

/**
 * Get user interactions
 * @param {string} userId - User UUID
 * @param {Object} options - Query options
 * @param {number} options.limit - Max number of interactions
 * @param {string} options.interactionType - Filter by type
 * @param {Date} options.startDate - Filter after this date
 * @param {Date} options.endDate - Filter before this date
 * @param {string} options.sessionId - Filter by session
 * @returns {Promise<Array>} - Array of interactions
 */
async function getUserInteractions(userId, options = {}) {
  try {
    let query = supabase
      .from('interactions')
      .select('*')
      .eq('user_id', userId)
      .order('timestamp', { ascending: false });

    if (options.limit) {
      query = query.limit(options.limit);
    }

    if (options.interactionType) {
      query = query.eq('interaction_type', options.interactionType);
    }

    if (options.sessionId) {
      query = query.eq('session_id', options.sessionId);
    }

    if (options.startDate) {
      query = query.gte('timestamp', options.startDate.toISOString());
    }

    if (options.endDate) {
      query = query.lte('timestamp', options.endDate.toISOString());
    }

    const { data, error } = await query;

    if (error) {
      logger.error('Failed to get user interactions:', error);
      throw error;
    }

    return data;
  } catch (error) {
    logger.error('Error getting user interactions:', error);
    throw error;
  }
}

/**
 * Get session statistics
 * @param {string} sessionId - Session UUID
 * @returns {Promise<Object>} - Session statistics
 */
async function getSessionStats(sessionId) {
  try {
    const { data, error } = await supabase
      .from('interactions')
      .select('*')
      .eq('session_id', sessionId);

    if (error) {
      logger.error('Failed to get session stats:', error);
      throw error;
    }

    // Calculate statistics
    const voiceInputs = data.filter(i => i.interaction_type === 'voice_input');
    const responseGenerations = data.filter(i => i.interaction_type === 'response_generation');
    const ttsOutputs = data.filter(i => i.interaction_type === 'tts_output');

    const totalTranscriptionTime = voiceInputs.reduce((sum, i) => sum + (i.transcription_time_ms || 0), 0);
    const totalLLMTime = responseGenerations.reduce((sum, i) => sum + (i.llm_time_ms || 0), 0);
    const totalTTSTime = ttsOutputs.reduce((sum, i) => sum + (i.tts_time_ms || 0), 0);
    const totalTokens = responseGenerations.reduce((sum, i) => sum + (i.llm_tokens_used || 0), 0);

    return {
      sessionId,
      totalInteractions: data.length,
      voiceInputs: voiceInputs.length,
      responseGenerations: responseGenerations.length,
      ttsOutputs: ttsOutputs.length,
      totalTranscriptionTimeMs: totalTranscriptionTime,
      totalLLMTimeMs: totalLLMTime,
      totalTTSTimeMs: totalTTSTime,
      totalProcessingTimeMs: totalTranscriptionTime + totalLLMTime + totalTTSTime,
      totalTokensUsed: totalTokens,
      interactions: data
    };
  } catch (error) {
    logger.error('Error getting session stats:', error);
    throw error;
  }
}

/**
 * Export user data for research
 * @param {string} userId - User UUID
 * @param {Object} options - Export options
 * @param {boolean} options.includeSessions - Include session data
 * @param {boolean} options.includeInteractions - Include interaction data
 * @param {Date} options.startDate - Filter after this date
 * @param {Date} options.endDate - Filter before this date
 * @returns {Promise<Object>} - Exported data
 */
async function exportUserData(userId, options = {}) {
  try {
    const result = {
      userId,
      exportedAt: new Date().toISOString(),
      data: {}
    };

    // Export sessions
    if (options.includeSessions !== false) {
      let sessionsQuery = supabase
        .from('user_sessions')
        .select('*')
        .eq('user_id', userId)
        .order('session_start', { ascending: false });

      if (options.startDate) {
        sessionsQuery = sessionsQuery.gte('session_start', options.startDate.toISOString());
      }

      if (options.endDate) {
        sessionsQuery = sessionsQuery.lte('session_start', options.endDate.toISOString());
      }

      const { data: sessions, error: sessionsError } = await sessionsQuery;

      if (sessionsError) {
        throw sessionsError;
      }

      result.data.sessions = sessions;
    }

    // Export interactions
    if (options.includeInteractions !== false) {
      let interactionsQuery = supabase
        .from('interactions')
        .select('*')
        .eq('user_id', userId)
        .order('timestamp', { ascending: false });

      if (options.startDate) {
        interactionsQuery = interactionsQuery.gte('timestamp', options.startDate.toISOString());
      }

      if (options.endDate) {
        interactionsQuery = interactionsQuery.lte('timestamp', options.endDate.toISOString());
      }

      const { data: interactions, error: interactionsError } = await interactionsQuery;

      if (interactionsError) {
        throw interactionsError;
      }

      result.data.interactions = interactions;
    }

    return result;
  } catch (error) {
    logger.error('Error exporting user data:', error);
    throw error;
  }
}

module.exports = {
  logInteraction,
  logVoiceInput,
  logResponseGeneration,
  logTTSOutput,
  logTextInput,
  logError,
  getUserInteractions,
  getSessionStats,
  exportUserData
};
