-- Migration: Make elevenlabs_voice_id nullable
-- Allows users to register without providing a voice ID upfront
-- They can set it later in settings

-- Remove NOT NULL constraint from elevenlabs_voice_id
ALTER TABLE users ALTER COLUMN elevenlabs_voice_id DROP NOT NULL;

-- Add comment
COMMENT ON COLUMN users.elevenlabs_voice_id IS 'ElevenLabs voice ID (optional - can be set in settings)';
