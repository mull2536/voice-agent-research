-- Migration: Create conversations and exchanges tables for per-user chat history
-- This replaces the file-based chat_history.json system

-- Create conversations table
CREATE TABLE IF NOT EXISTS conversations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    person_id UUID REFERENCES people(id) ON DELETE SET NULL,
    person_name VARCHAR(255) NOT NULL,
    person_notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    -- Index for faster queries
    CONSTRAINT conversations_user_person_unique UNIQUE(user_id, person_name)
);

-- Create exchanges table (conversation history)
CREATE TABLE IF NOT EXISTS exchanges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    user_message TEXT NOT NULL,
    assistant_response TEXT,
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    vectorized BOOLEAN DEFAULT FALSE,

    -- Metadata
    rag_context JSONB,
    metadata JSONB
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_conversations_user_id ON conversations(user_id);
CREATE INDEX IF NOT EXISTS idx_conversations_updated_at ON conversations(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_exchanges_conversation_id ON exchanges(conversation_id);
CREATE INDEX IF NOT EXISTS idx_exchanges_timestamp ON exchanges(timestamp DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE exchanges ENABLE ROW LEVEL SECURITY;

-- RLS Policies for conversations
CREATE POLICY "Users can view their own conversations"
    ON conversations FOR SELECT
    USING (user_id = auth.uid());

CREATE POLICY "Users can insert their own conversations"
    ON conversations FOR INSERT
    WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users can update their own conversations"
    ON conversations FOR UPDATE
    USING (user_id = auth.uid());

CREATE POLICY "Users can delete their own conversations"
    ON conversations FOR DELETE
    USING (user_id = auth.uid());

-- RLS Policies for exchanges
CREATE POLICY "Users can view exchanges in their conversations"
    ON exchanges FOR SELECT
    USING (
        conversation_id IN (
            SELECT id FROM conversations WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Users can insert exchanges in their conversations"
    ON exchanges FOR INSERT
    WITH CHECK (
        conversation_id IN (
            SELECT id FROM conversations WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Users can update exchanges in their conversations"
    ON exchanges FOR UPDATE
    USING (
        conversation_id IN (
            SELECT id FROM conversations WHERE user_id = auth.uid()
        )
    );

CREATE POLICY "Users can delete exchanges in their conversations"
    ON exchanges FOR DELETE
    USING (
        conversation_id IN (
            SELECT id FROM conversations WHERE user_id = auth.uid()
        )
    );

-- Create function to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_conversation_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE conversations
    SET updated_at = NOW()
    WHERE id = NEW.conversation_id;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to update conversation timestamp when exchange is added
CREATE TRIGGER update_conversation_on_exchange
    AFTER INSERT OR UPDATE ON exchanges
    FOR EACH ROW
    EXECUTE FUNCTION update_conversation_timestamp();

-- Grant permissions (for service role)
GRANT ALL ON conversations TO authenticated;
GRANT ALL ON exchanges TO authenticated;
