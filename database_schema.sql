-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================
-- USERS TABLE
-- ============================================================
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(255) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,

    -- ElevenLabs credentials (per-user, REQUIRED)
    elevenlabs_api_key_encrypted TEXT NOT NULL,
    elevenlabs_voice_id VARCHAR(255) NOT NULL,

    -- Consent tracking
    consent_given BOOLEAN DEFAULT false,
    consent_date TIMESTAMP,

    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),

    -- Additional metadata
    metadata JSONB DEFAULT '{}'::jsonb
);

-- ============================================================
-- USER SESSIONS (for research tracking)
-- ============================================================
CREATE TABLE user_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    session_start TIMESTAMP DEFAULT NOW(),
    session_end TIMESTAMP,
    session_duration INTEGER,
    socket_id VARCHAR(255),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- ============================================================
-- INTERACTIONS (comprehensive research data)
-- ============================================================
CREATE TABLE interactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES user_sessions(id) ON DELETE CASCADE,
    interaction_type VARCHAR(50) NOT NULL,
    timestamp TIMESTAMP DEFAULT NOW(),

    -- Audio input data
    audio_file_path TEXT,
    audio_duration FLOAT,
    transcription_text TEXT,
    transcription_service VARCHAR(50),
    transcription_language VARCHAR(10),

    -- Conversation context
    person_id VARCHAR(255),
    person_name VARCHAR(255),

    -- LLM data
    llm_prompt TEXT,
    llm_responses JSONB,
    selected_response_index INTEGER,
    selected_response_text TEXT,
    llm_model VARCHAR(100),
    llm_temperature FLOAT,
    llm_tokens_used INTEGER,

    -- TTS data
    tts_text TEXT,
    tts_audio_path TEXT,
    tts_voice_id VARCHAR(255),
    tts_duration FLOAT,

    -- RAG context
    rag_context_used JSONB,
    chat_history_used JSONB,

    -- Timing metrics
    processing_time_ms INTEGER,
    transcription_time_ms INTEGER,
    llm_time_ms INTEGER,
    tts_time_ms INTEGER,

    -- Additional metadata
    metadata JSONB DEFAULT '{}'::jsonb
);

-- ============================================================
-- KNOWLEDGE BASE FILES
-- ============================================================
CREATE TABLE kb_files (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    filename VARCHAR(255) NOT NULL,
    file_path TEXT NOT NULL,
    file_size INTEGER,
    mime_type VARCHAR(100),
    uploaded_at TIMESTAMP DEFAULT NOW(),
    indexed_at TIMESTAMP,
    embedding_model VARCHAR(100),
    chunk_count INTEGER,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- ============================================================
-- KNOWLEDGE BASE URLs
-- ============================================================
CREATE TABLE kb_urls (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    title TEXT,
    indexed_at TIMESTAMP DEFAULT NOW(),
    last_updated TIMESTAMP,
    chunk_count INTEGER,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- ============================================================
-- MEMORIES
-- ============================================================
CREATE TABLE memories (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    content TEXT NOT NULL,
    category VARCHAR(100),
    tags TEXT[],
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- ============================================================
-- PEOPLE/CONTACTS
-- ============================================================
CREATE TABLE people (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    notes TEXT,
    relationship VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW(),
    interaction_count INTEGER DEFAULT 0,
    last_interaction TIMESTAMP,
    metadata JSONB DEFAULT '{}'::jsonb
);

-- ============================================================
-- USER SETTINGS
-- ============================================================
CREATE TABLE user_settings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    settings JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- ERROR LOGS
-- ============================================================
CREATE TABLE error_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    session_id UUID REFERENCES user_sessions(id) ON DELETE SET NULL,
    error_type VARCHAR(100),
    error_message TEXT,
    error_stack TEXT,
    context JSONB DEFAULT '{}'::jsonb,
    timestamp TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- RESEARCH ANNOTATIONS (for researchers)
-- ============================================================
CREATE TABLE research_annotations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    interaction_id UUID REFERENCES interactions(id) ON DELETE CASCADE,
    researcher_id VARCHAR(255),
    annotation_type VARCHAR(100),
    annotation_value TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'::jsonb
);

-- ============================================================
-- INDEXES (for performance)
-- ============================================================
CREATE INDEX idx_interactions_user_id ON interactions(user_id);
CREATE INDEX idx_interactions_session_id ON interactions(session_id);
CREATE INDEX idx_interactions_timestamp ON interactions(timestamp);
CREATE INDEX idx_interactions_type ON interactions(interaction_type);
CREATE INDEX idx_user_sessions_user_id ON user_sessions(user_id);
CREATE INDEX idx_kb_files_user_id ON kb_files(user_id);
CREATE INDEX idx_kb_urls_user_id ON kb_urls(user_id);
CREATE INDEX idx_memories_user_id ON memories(user_id);
CREATE INDEX idx_people_user_id ON people(user_id);

-- ============================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE kb_urls ENABLE ROW LEVEL SECURITY;
ALTER TABLE memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE people ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;

-- Users can only see their own data
CREATE POLICY "Users can view own profile" ON users
    FOR SELECT USING (id = auth.uid());

CREATE POLICY "Users can update own profile" ON users
    FOR UPDATE USING (id = auth.uid());

-- Sessions: users can only see their own
CREATE POLICY "Users can view own sessions" ON user_sessions
    FOR SELECT USING (user_id = auth.uid());

-- Interactions: users can only see their own
CREATE POLICY "Users can view own interactions" ON interactions
    FOR SELECT USING (user_id = auth.uid());

-- Knowledge base: users can only access their own
CREATE POLICY "Users can manage own kb_files" ON kb_files
    FOR ALL USING (user_id = auth.uid());

CREATE POLICY "Users can manage own kb_urls" ON kb_urls
    FOR ALL USING (user_id = auth.uid());

CREATE POLICY "Users can manage own memories" ON memories
    FOR ALL USING (user_id = auth.uid());

CREATE POLICY "Users can manage own people" ON people
    FOR ALL USING (user_id = auth.uid());

CREATE POLICY "Users can manage own settings" ON user_settings
    FOR ALL USING (user_id = auth.uid());
