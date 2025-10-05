const express = require('express');
const router = express.Router();
const dataStore = require('../utils/simpleDataStore');
const config = require('../config');
const logger = require('../utils/logger');
const supabase = require('../db/supabase');
const { decrypt } = require('../utils/encryption');

// Get all settings
router.get('/', async (req, res) => {
  try {
    const userId = req.user.id;

    // Get user settings from database
    const { data: userSettings, error } = await supabase
      .from('user_settings')
      .select('settings')
      .eq('user_id', userId)
      .single();

    if (error && error.code !== 'PGRST116') { // PGRST116 = no rows returned
      throw error;
    }

    // Parse settings or use empty object if none exist
    const savedSettings = userSettings?.settings || {};

    // Merge with default config
    const allSettings = {
      llm: { ...(config.llm || {}), ...(savedSettings.llm || {}) },
      tts: { ...(config.tts || {}), ...(savedSettings.tts || {}) },
      vad: { ...(config.vad || {}), ...(savedSettings.vad || {}) },
      recorder: { ...(config.recorder || {}), ...(savedSettings.recorder || {}) },
      transcription: { ...(config.transcription || {}), ...(savedSettings.transcription || {}) },
      eyeGaze: { ...(config.eyeGaze || {}), ...(savedSettings.eyeGaze || {}) },
      rag: { ...(config.rag || {}), ...(savedSettings.rag || {}) },
      internetSearch: { ...(config.internetSearch || {}), ...(savedSettings.internetSearch || {}) },
      system: { ...(config.system || {}), ...(savedSettings.system || {}) }
    };

    res.json({
      success: true,
      settings: allSettings
    });
  } catch (error) {
    logger.error('Failed to get settings:', error);
    logger.error('Error details:', {
      message: error.message,
      stack: error.stack,
      code: error.code
    });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve settings',
      details: error.message
    });
  }
});

// Update settings
router.put('/', async (req, res) => {
  try {
    const userId = req.user.id;
    const updates = req.body;

    // Clean up any unwanted properties
    if (updates.tts) {
      // Remove properties that shouldn't be saved
      delete updates.tts.outputQuality;
      delete updates.tts.useFixedSeed;

      // Ensure fixedSeed is boolean, not null
      if (updates.tts.fixedSeed === null) {
        updates.tts.fixedSeed = false;
      }

      // Ensure seed is either a number or null
      if (updates.tts.seed === '' || updates.tts.seed === undefined) {
        updates.tts.seed = null;
      }
    }

    // Ensure model is set for LLM
    if (updates.llm && !updates.llm.model) {
      updates.llm.model = 'gpt-4.1-mini';
    }

    // Get current settings
    const { data: currentSettings } = await supabase
      .from('user_settings')
      .select('settings')
      .eq('user_id', userId)
      .single();

    // Merge with current settings
    const mergedSettings = { ...(currentSettings?.settings || {}), ...updates };

    // Upsert settings to database
    const { error } = await supabase
      .from('user_settings')
      .upsert({
        user_id: userId,
        settings: mergedSettings,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id'
      });

    if (error) {
      throw error;
    }

    res.json({
      success: true,
      message: 'Settings updated successfully'
    });
  } catch (error) {
    logger.error('Failed to update settings:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update settings',
      details: error.message
    });
  }
});

// Update a specific setting category
router.put('/:category', async (req, res) => {
  try {
    const userId = req.user.id;
    const { category } = req.params;
    const categorySettings = req.body;

    // Validate category
    const validCategories = ['llm', 'tts', 'vad', 'recorder', 'eyeGaze', 'rag', 'internetSearch', 'system'];
    if (!validCategories.includes(category)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid settings category'
      });
    }

    // Get current settings
    const { data: currentSettings } = await supabase
      .from('user_settings')
      .select('settings')
      .eq('user_id', userId)
      .single();

    // Update specific category
    const newSettings = {
      ...(currentSettings?.settings || {}),
      [category]: categorySettings
    };

    // Upsert settings
    const { error } = await supabase
      .from('user_settings')
      .upsert({
        user_id: userId,
        settings: newSettings,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id'
      });

    if (error) {
      throw error;
    }

    res.json({
      success: true,
      message: `${category} settings updated successfully`,
      settings: newSettings[category]
    });
  } catch (error) {
    logger.error('Failed to update settings:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to update settings'
    });
  }
});

// Reset settings to defaults
router.post('/reset', async (req, res) => {
  try {
    const userId = req.user.id;
    const { category } = req.body;

    // Define defaults with correct values
    const defaults = {
      llm: {
        model: 'gpt-4.1-mini',
        temperature: 0.7,
        maxTokens: 150,  // Fixed to 150
        systemPrompt: ''
      },
      tts: {
        voiceId: 'JBFqnCBsd6RMkjVDRZzb',
        model: 'eleven_multilingual_v2',
        speechRate: 1.0,
        stability: 0.5,
        similarityBoost: 0.75,
        style: 0.0,
        useSpeakerBoost: true,
        seed: null,
        fixedSeed: false
      },
      vad: {
        positiveSpeechThreshold: 0.4,
        negativeSpeechThreshold: 0.55,
        minSpeechFrames: 8,
        preSpeechPadFrames: 3,
        redemptionFrames: 30,
        threshold: 0.5,
        minSpeechDuration: 250,
        maxSpeechDuration: 10000
      },
      recorder: {
        transcriptionLanguage: null
      },
      eyeGaze: {
        hoverDuration: 3000,
        visualFeedback: true
      },
      rag: {
        chunkSize: 1000,
        chunkOverlap: 200,
        topK: 5
      },
      internetSearch: {
        enabled: true,
        maxResults: 3
      },
      system: {
        defaultLanguage: 'en'
      }
    };

    let newSettings;

    if (category && defaults[category]) {
      // Reset specific category
      const { data: currentSettings } = await supabase
        .from('user_settings')
        .select('settings_json')
        .eq('user_id', userId)
        .single();

      newSettings = {
        ...(currentSettings?.settings_json || {}),
        [category]: defaults[category]
      };
    } else {
      // Reset all settings
      newSettings = defaults;
    }

    // Upsert settings
    const { error } = await supabase
      .from('user_settings')
      .upsert({
        user_id: userId,
        settings_json: newSettings,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id'
      });

    if (error) {
      throw error;
    }

    res.json({
      success: true,
      message: category ? `${category} settings reset to defaults` : 'All settings reset to defaults',
      settings: category ? newSettings[category] : newSettings
    });
  } catch (error) {
    logger.error('Failed to reset settings:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to reset settings'
    });
  }
});

// Get available languages
router.get('/languages', async (req, res) => {
  try {
    const { languages } = require('../config/languages');
    
    // Transform to array format for frontend
    const languageList = Object.entries(languages).map(([code, info]) => ({
      code,
      name: info.name,
      nativeName: info.nativeName
    }));

    res.json({
      success: true,
      languages: languageList
    });
  } catch (error) {
    logger.error('Failed to get languages:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve languages',
      languages: []
    });
  }
});

// Get available voices from ElevenLabs
router.get('/voices', async (req, res) => {
  try {
    const userId = req.user.id;

    // Get user's ElevenLabs API key
    const { data: user, error: userError } = await supabase
      .from('users')
      .select('elevenlabs_api_key_encrypted')
      .eq('id', userId)
      .single();

    if (userError || !user || !user.elevenlabs_api_key_encrypted) {
      return res.json({
        success: true,
        voices: [],
        message: 'No API key configured. Please add your ElevenLabs API key in settings.'
      });
    }

    // Decrypt the API key
    const apiKey = decrypt(user.elevenlabs_api_key_encrypted);

    // Use ElevenLabs SDK to get voices
    const { ElevenLabsClient } = require('@elevenlabs/elevenlabs-js');
    const client = new ElevenLabsClient({ apiKey });

    try {
      const voicesData = await client.voices.getAll();

      // Extract voices array
      let voices = [];
      if (Array.isArray(voicesData)) {
        voices = voicesData;
      } else if (voicesData && voicesData.voices) {
        voices = voicesData.voices;
      }

      res.json({
        success: true,
        voices: voices
      });
    } catch (apiError) {
      logger.error('ElevenLabs API error:', apiError.message || apiError.toString());

      // Try HTTP fallback
      try {
        const axios = require('axios');
        const resp = await axios.get('https://api.elevenlabs.io/v1/voices', {
          headers: { 'xi-api-key': apiKey }
        });

        const voices = resp.data.voices || [];

        res.json({
          success: true,
          voices: voices
        });
      } catch (httpError) {
        logger.error('HTTP fallback also failed:', httpError.message || httpError.toString());

        // Return helpful error message
        res.status(401).json({
          success: false,
          error: 'Invalid API key. Please update your ElevenLabs API key in settings.',
          voices: []
        });
      }
    }
  } catch (error) {
    logger.error('Failed to get voices:', error.message || error.toString());
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve voices from ElevenLabs',
      voices: []
    });
  }
});

module.exports = router;