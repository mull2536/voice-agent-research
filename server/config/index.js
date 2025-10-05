const path = require('path');
const fs = require('fs');

// Default settings structure (used as fallback when user settings don't exist)
const defaultSettings = {
  llm: {
    model: 'gpt-4.1-mini',
    temperature: 0.7,
    maxTokens: 150,
    systemPrompt: ''  // Empty means use default from LLM service
  },
  tts: {
    voiceId: 'JBFqnCBsd6RMkjVDRZzb',  // Default voice ID
    speechRate: 1.0,
    stability: 0.5,
    similarityBoost: 0.75,
    style: 0.0,
    useSpeakerBoost: true,
    seed: null,
    fixedSeed: false
  },
  recorder: {
    transcriptionLanguage: null  // null means auto-detect
  },
  transcription: {
    language: 'en'  // Default to English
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
  eyeGaze: {
    hoverDuration: 3000,
    visualFeedback: true
  },
  rag: {
    chunkSize: 1000,
    chunkOverlap: 200,
    topK: 5
  },
  chatHistory: {
    decayFactor: 0.95,          // Exponential decay rate (0.95 = 5% decay per day)
    maxAgeDays: 180,            // Hard cutoff for very old conversations (90% reduction)
    speakOnlyWeight: 0.8,       // Weight for speak-only messages (TTS requests)
    unansweredWeight: 0.9       // Weight for unanswered user messages
  },
  internetSearch: {
    enabled: true,
    maxResults: 3
  },
  system: {
    defaultLanguage: 'en'  // en, nl, es
  }
};

const config = {
  // Server settings
  port: parseInt(process.env.PORT) || 5080,
  env: process.env.NODE_ENV || 'development',

  // Default settings (used as fallback when user settings don't exist in database)
  defaultSettings: defaultSettings,

  // LLM settings (defaults)
  llm: {
    model: defaultSettings.llm.model,
    temperature: defaultSettings.llm.temperature,
    maxTokens: defaultSettings.llm.maxTokens,
    systemPrompt: defaultSettings.llm.systemPrompt
  },

  // TTS settings (defaults)
  tts: {
    voiceId: defaultSettings.tts.voiceId,
    speechRate: defaultSettings.tts.speechRate,
    stability: defaultSettings.tts.stability,
    similarityBoost: defaultSettings.tts.similarityBoost,
    style: defaultSettings.tts.style,
    useSpeakerBoost: defaultSettings.tts.useSpeakerBoost,
    seed: defaultSettings.tts.seed,
    fixedSeed: defaultSettings.tts.fixedSeed
  },

  // Recorder settings (defaults)
  recorder: defaultSettings.recorder,

  // Transcription settings (defaults)
  transcription: {
    language: defaultSettings.transcription.language
  },

  // VAD settings (defaults)
  vad: {
    positiveSpeechThreshold: defaultSettings.vad.positiveSpeechThreshold,
    negativeSpeechThreshold: defaultSettings.vad.negativeSpeechThreshold,
    minSpeechFrames: defaultSettings.vad.minSpeechFrames,
    preSpeechPadFrames: defaultSettings.vad.preSpeechPadFrames,
    redemptionFrames: defaultSettings.vad.redemptionFrames,
    threshold: defaultSettings.vad.threshold,
    minSpeechDuration: defaultSettings.vad.minSpeechDuration,
    maxSpeechDuration: defaultSettings.vad.maxSpeechDuration
  },

  // Eye gaze settings (defaults)
  eyeGaze: defaultSettings.eyeGaze,

  // RAG settings
  rag: {
    embeddingModel: 'text-embedding-ada-002',
    chunkSize: defaultSettings.rag.chunkSize,
    chunkOverlap: defaultSettings.rag.chunkOverlap,
    topK: defaultSettings.rag.topK
  },

  // Chat history settings
  chatHistory: defaultSettings.chatHistory,

  // Speaker recognition
  speakerRecognition: {
    enabled: true,
    threshold: 0.85
  },

  // Internet search
  internetSearch: {
    enabled: defaultSettings.internetSearch.enabled
  },

  // System settings
  system: defaultSettings.system
};

// Function to validate required environment variables
function validateEnvironmentVariables() {
  const requiredEnvVars = [
    'OPENAI_API_KEY',
    // ELEVENLABS_API_KEY is now per-user, stored encrypted in database
    'SUPABASE_URL',
    'SUPABASE_SERVICE_KEY',
    'ENCRYPTION_KEY',
    'SESSION_SECRET'
  ];

  for (const envVar of requiredEnvVars) {
    if (!process.env[envVar]) {
      console.error(`Missing required environment variable: ${envVar}`);
      console.error(`Please add ${envVar} to your .env file`);
      process.exit(1);
    }
  }

  console.log('✓ All required environment variables are set');
}

// Helper function to get user-specific data paths
config.getUserPaths = function(userId) {
  const userDataDir = path.join(__dirname, '../../data/users', userId.toString());
  return {
    baseDir: userDataDir,
    vectorStore: path.join(userDataDir, 'vector_store'),
    knowledgeBase: path.join(userDataDir, 'kb'),
    recordings: path.join(userDataDir, 'recordings'),
    archives: path.join(userDataDir, 'archives'),
    logs: path.join(userDataDir, 'logs')
  };
};

// Helper function to ensure user directories exist
config.ensureUserDirectories = async function(userId) {
  const userPaths = this.getUserPaths(userId);
  const directories = Object.values(userPaths);

  for (const dir of directories) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  return userPaths;
};

// Add validation function to config object
config.validateEnvironmentVariables = validateEnvironmentVariables;

module.exports = config;