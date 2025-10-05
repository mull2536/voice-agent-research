-- Migration: Add exchange type tracking
-- Enables tracking different types of conversation exchanges

-- Add column for exchange type tracking
ALTER TABLE exchanges ADD COLUMN IF NOT EXISTS exchange_type VARCHAR(50) DEFAULT 'complete';

-- Types:
-- 'complete' - User message + Assistant response (normal Q&A)
-- 'unanswered' - User message with no response selected yet
-- 'speak_only' - Direct TTS request (speak button clicked)

-- Add comment
COMMENT ON COLUMN exchanges.exchange_type IS 'Type of exchange: complete (user+response), unanswered (user only), speak_only (TTS request)';
