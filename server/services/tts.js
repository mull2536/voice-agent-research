// server/services/tts.js

const { ElevenLabsClient } = require('@elevenlabs/elevenlabs-js');
const logger = require('../utils/logger');
const config = require('../config');
const dataStore = require('../utils/simpleDataStore');
const User = require('../models/User');
const sessionTracker = require('./sessionTracker');
const interactionLogger = require('./interactionLogger');

class TTSService {
  constructor() {
    // No longer initialize with API key - will use per-user keys
    // Load initial voice settings from config (used as defaults)
    this.voiceSettings = {
      stability: config.tts.stability,
      similarityBoost: config.tts.similarityBoost,
      style: config.tts.style,
      useSpeakerBoost: config.tts.useSpeakerBoost
    };

    // Speech rate and seed settings
    this.speechRate = config.tts.speechRate || 1.0;
    this.seed = config.tts.seed || null;
    this.fixedSeed = config.tts.fixedSeed || false;
  }

  /**
   * Get current settings for a specific user
   */
  async getCurrentSettings(userId = null) {
    try {
      if (!userId) {
        logger.warn('No userId provided to getCurrentSettings, using defaults');
        return {};
      }

      const supabase = require('../db/supabase');
      const { data: userSettings, error } = await supabase
        .from('user_settings')
        .select('settings')
        .eq('user_id', userId)
        .single();

      if (error || !userSettings) {
        logger.warn(`Failed to get settings for user ${userId}, using defaults`);
        return {};
      }

      return userSettings.settings?.tts || {};
    } catch (error) {
      logger.warn('Failed to get TTS settings, using defaults:', error);
      return {};
    }
  }

  /**
   * Synthesize speech for the given text.
   * Returns a Base64-encoded MP3 string.
   * KEPT FOR BACKWARD COMPATIBILITY
   */
  async synthesize(text, userId = null, socketId = null) {
    const startTime = Date.now();

    try {
      // Get user's ElevenLabs credentials
      const { apiKey } = await User.getElevenLabsCredentials(userId);

      if (!apiKey) {
        throw new Error('User ElevenLabs API key not found');
      }

      // Create client with user's API key
      const client = new ElevenLabsClient({ apiKey });

      // Get current settings (includes voiceId)
      const currentSettings = await this.getCurrentSettings(userId);

      // Get voice ID from settings
      const voiceId = currentSettings.voiceId;
      if (!voiceId) {
        throw new Error('No voice ID configured in settings');
      }

      const speechRate = currentSettings.speechRate !== undefined ? currentSettings.speechRate : this.speechRate;
      const fixedSeed = currentSettings.fixedSeed !== undefined ? currentSettings.fixedSeed : this.fixedSeed;
      const seed = fixedSeed && currentSettings.seed ? currentSettings.seed : null;

      // Get model from settings or use default
      const modelId = currentSettings.model || 'eleven_multilingual_v2';

      // Prepare request options
      const options = {
        text,
        modelId: modelId,
        outputFormat: 'mp3_44100_192',
        enableLogging: false,
        voiceSettings: {
          stability: currentSettings.stability !== undefined ? currentSettings.stability : this.voiceSettings.stability,
          similarityBoost: currentSettings.similarityBoost !== undefined ? currentSettings.similarityBoost : this.voiceSettings.similarityBoost,
          style: currentSettings.style !== undefined ? currentSettings.style : this.voiceSettings.style,
          useSpeakerBoost: currentSettings.useSpeakerBoost !== undefined ? currentSettings.useSpeakerBoost : this.voiceSettings.useSpeakerBoost
        }
      };

      // Add speed (speechRate) to the payload
      if (speechRate !== 1.0) {
        options.speed = speechRate;
      }

      // Add seed if enabled
      if (seed !== null && fixedSeed) {
        options.seed = parseInt(seed);
      }

      // Use voice ID from settings
      const audioStream = await client.textToSpeech.convert(
        voiceId,
        options
      );

      // Accumulate the stream into a Buffer
      const chunks = [];
      for await (const chunk of audioStream) {
        chunks.push(chunk);
      }
      const audioBuffer = Buffer.concat(chunks);

      const endTime = Date.now();
      const processingTime = endTime - startTime;

      // Log the interaction
      if (userId && socketId) {
        try {
          const sessionId = sessionTracker.getSessionId(socketId);

          await interactionLogger.logTTSOutput({
            userId,
            sessionId,
            ttsText: text,
            ttsAudioPath: null, // Not saving to file in this version
            ttsVoiceId: userVoiceId,
            ttsDuration: null, // Could be calculated if needed
            ttsTimeMs: processingTime,
            metadata: { model: modelId, speechRate, seed }
          });
        } catch (logError) {
          logger.error('Failed to log TTS output:', logError);
          // Don't fail TTS if logging fails
        }
      }

      return audioBuffer.toString('base64');

    } catch (error) {
      logger.error('TTS synthesis failed:', error);

      // Log error
      if (userId && socketId) {
        try {
          const sessionId = sessionTracker.getSessionId(socketId);
          await interactionLogger.logError({
            userId,
            sessionId,
            errorType: 'tts_error',
            errorMessage: error.message,
            errorStack: error.stack,
            context: { text: text.slice(0, 50) }
          });
        } catch (logError) {
          logger.error('Failed to log error:', logError);
        }
      }

      throw error;
    }
  }

  async streamSynthesis(text, userId = null) {
    try {
      // Get user's ElevenLabs credentials
      const User = require('../models/User');
      const { apiKey } = await User.getElevenLabsCredentials(userId);

      if (!apiKey) {
        throw new Error('User ElevenLabs API key not found');
      }

      // Create client with user's API key
      const { ElevenLabsClient } = require('@elevenlabs/elevenlabs-js');
      const client = new ElevenLabsClient({ apiKey });

      // Get current settings
      const currentSettings = await this.getCurrentSettings(userId);

      // Use settings from dataStore, fallback to config/defaults
      const voiceId = currentSettings.voiceId || this.voiceId;
      const speechRate = currentSettings.speechRate !== undefined ? currentSettings.speechRate : this.speechRate;
      const fixedSeed = currentSettings.fixedSeed !== undefined ? currentSettings.fixedSeed : this.fixedSeed;
      const seed = fixedSeed && currentSettings.seed ? currentSettings.seed : null;

      // Get model from settings or use default
      const modelId = currentSettings.model || 'eleven_multilingual_v2';

      // Prepare request options for streaming
      const options = {
        text,
        modelId: modelId, // Now uses model from settings
        voiceSettings: {
          stability: currentSettings.stability !== undefined ? currentSettings.stability : this.voiceSettings.stability,
          similarityBoost: currentSettings.similarityBoost !== undefined ? currentSettings.similarityBoost : this.voiceSettings.similarityBoost,
          style: currentSettings.style !== undefined ? currentSettings.style : this.voiceSettings.style,
          useSpeakerBoost: currentSettings.useSpeakerBoost !== undefined ? currentSettings.useSpeakerBoost : this.voiceSettings.useSpeakerBoost
        }
      };

      // Add speed (speechRate) to the payload - ElevenLabs expects 'speed' parameter
      if (speechRate !== 1.0) {
        options.speed = speechRate; // Value between 0-1, where 1.0 is normal speed
      }

      // Add seed if enabled
      if (seed !== null && fixedSeed) {
        options.seed = parseInt(seed);
      }

      // Add optimize_streaming_latency for faster streaming
      options.optimize_streaming_latency = 3; // Maximum optimization


      // Use the stream method instead of convert
      const audioStream = await client.textToSpeech.stream(
        voiceId,
        options
      );

      return audioStream;

    } catch (error) {
      logger.error('TTS streaming failed:', error);
      throw error; // Let the caller handle the error
    }
  }

  // Add these methods to the TTSService class
async synthesizeV3(text) {
  try {
    const currentSettings = await this.getCurrentSettings();
    const voiceId = currentSettings.voiceId || this.voiceId;
    const modelId = currentSettings.model || 'eleven_v3'; // Get model from settings
    
    // V3 textToDialogue endpoint only accepts these parameters
    const options = {
      inputs: [{
        text: text,
        voice_id: voiceId
      }],
      model_id: modelId, // Use the model from settings
      stability: currentSettings.stability !== undefined ? currentSettings.stability : this.voiceSettings.stability,
      use_speaker_boost: currentSettings.useSpeakerBoost !== undefined ? currentSettings.useSpeakerBoost : this.voiceSettings.useSpeakerBoost
    };
    
    const audioStream = await this.client.textToDialogue.stream(options);

    const chunks = [];
    for await (const chunk of audioStream) {
      chunks.push(chunk);
    }
    const audioBuffer = Buffer.concat(chunks);
    return audioBuffer.toString('base64');
    
  } catch (error) {
    logger.error('TTS V3 synthesis failed:', error);
    throw error;
  }
}

async streamSynthesisV3(text, userId = null) {
  try {
    // Get user's ElevenLabs credentials
    const User = require('../models/User');
    const { apiKey } = await User.getElevenLabsCredentials(userId);

    if (!apiKey) {
      throw new Error('User ElevenLabs API key not found');
    }

    // Create client with user's API key
    const { ElevenLabsClient } = require('@elevenlabs/elevenlabs-js');
    const client = new ElevenLabsClient({ apiKey });

    const currentSettings = await this.getCurrentSettings(userId);
    const voiceId = currentSettings.voiceId || this.voiceId;
    const modelId = currentSettings.model || 'eleven_v3'; // Get model from settings

    const options = {
      inputs: [{
        text: text,
        voice_id: voiceId
      }],
      model_id: modelId, // Use the model from settings
      stability: currentSettings.stability !== undefined ? currentSettings.stability : this.voiceSettings.stability,
      use_speaker_boost: currentSettings.useSpeakerBoost !== undefined ? currentSettings.useSpeakerBoost : this.voiceSettings.useSpeakerBoost
    };

    const audioStream = await client.textToDialogue.stream(options);
    return audioStream;
    
  } catch (error) {
    logger.error('TTS V3 streaming failed:', error);
    throw error;
  }
}

  /**
   * Fallback method using direct ElevenLabs HTTP API.
   */
  async synthesizeFallback(text) {
    try {
      const currentSettings = await this.getCurrentSettings();
      const voiceId = currentSettings.voiceId || this.voiceId;
      const speechRate = currentSettings.speechRate !== undefined ? currentSettings.speechRate : this.speechRate;
      const fixedSeed = currentSettings.fixedSeed !== undefined ? currentSettings.fixedSeed : this.fixedSeed;
      const seed = fixedSeed && currentSettings.seed ? parseInt(currentSettings.seed) : null;
      
      // Get model from settings
      const modelId = currentSettings.model || 'eleven_multilingual_v2';
      
      const axios = require('axios');
      
      const payload = {
        text,
        model_id: modelId, // Now uses model from settings
        output_format: 'mp3_44100_192',
        voice_settings: {
          stability: currentSettings.stability !== undefined ? currentSettings.stability : this.voiceSettings.stability,
          similarity_boost: currentSettings.similarityBoost !== undefined ? currentSettings.similarityBoost : this.voiceSettings.similarityBoost,
          style: currentSettings.style !== undefined ? currentSettings.style : this.voiceSettings.style,
          use_speaker_boost: currentSettings.useSpeakerBoost !== undefined ? currentSettings.useSpeakerBoost : this.voiceSettings.useSpeakerBoost
        }
      };
      
      // Add speed to payload if not default
      if (speechRate !== 1.0) {
        payload.speed = speechRate;
      }
      
      // Add seed if enabled
      if (seed !== null && fixedSeed) {
        payload.seed = seed;
      }
      
      const response = await axios.post(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
        payload,
        {
          headers: {
            'Accept': 'audio/mpeg',
            'Content-Type': 'application/json',
            'xi-api-key': process.env.ELEVENLABS_API_KEY
          },
          responseType: 'arraybuffer'
        }
      );

      const audioBuffer = Buffer.from(response.data);
      return audioBuffer.toString('base64');

    } catch (error) {
      logger.error('TTS fallback also failed:', error);
      throw error;
    }
  }

  /**
   * Dynamically update voice settings at runtime.
   */
  async updateVoiceSettings(newSettings) {
    Object.assign(this.voiceSettings, {
      stability: newSettings.stability ?? this.voiceSettings.stability,
      similarityBoost: newSettings.similarityBoost ?? this.voiceSettings.similarityBoost,
      style: newSettings.style ?? this.voiceSettings.style,
      useSpeakerBoost: newSettings.useSpeakerBoost ?? this.voiceSettings.useSpeakerBoost
    });
    
    // Update speech rate and seed settings
    if (newSettings.speechRate !== undefined) {
      this.speechRate = newSettings.speechRate;
    }
    if (newSettings.seed !== undefined) {
      this.seed = newSettings.seed;
    }
    if (newSettings.fixedSeed !== undefined) {
      this.fixedSeed = newSettings.fixedSeed;
    }
    
    logger.info('TTS voice settings updated:', this.voiceSettings);
  }

  /**
   * List available voices via the SDK, with HTTP fallback.
   */
  async listVoices() {
    try {
      return await this.client.voices.getAll();
    } catch (error) {
      logger.error('Failed to list voices via SDK:', error);
      // HTTP fallback
      const axios = require('axios');
      const resp = await axios.get('https://api.elevenlabs.io/v1/voices', {
        headers: { 'xi-api-key': process.env.ELEVENLABS_API_KEY }
      });
      return resp.data.voices;
    }
  }
}

module.exports = TTSService;