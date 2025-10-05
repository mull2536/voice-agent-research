-- Migration: Add missing columns to kb_urls table
-- Adds created_at and indexed columns if they don't exist

-- Add created_at column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'kb_urls' AND column_name = 'created_at') THEN
        ALTER TABLE kb_urls ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
END $$;

-- Add indexed column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'kb_urls' AND column_name = 'indexed') THEN
        ALTER TABLE kb_urls ADD COLUMN indexed BOOLEAN DEFAULT FALSE;
    END IF;
END $$;

-- Create index on created_at for sorting
CREATE INDEX IF NOT EXISTS idx_kb_urls_created_at ON kb_urls(created_at DESC);
