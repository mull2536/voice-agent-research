-- Migration: Add missing columns to kb_files table
-- Adds created_at, updated_at, indexed, and original_filename columns if they don't exist

-- Add created_at column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'kb_files' AND column_name = 'created_at') THEN
        ALTER TABLE kb_files ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
END $$;

-- Add updated_at column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'kb_files' AND column_name = 'updated_at') THEN
        ALTER TABLE kb_files ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;
END $$;

-- Add indexed column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'kb_files' AND column_name = 'indexed') THEN
        ALTER TABLE kb_files ADD COLUMN indexed BOOLEAN DEFAULT FALSE;
    END IF;
END $$;

-- Add original_filename column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'kb_files' AND column_name = 'original_filename') THEN
        ALTER TABLE kb_files ADD COLUMN original_filename VARCHAR(255);
    END IF;
END $$;

-- Create index on created_at for sorting
CREATE INDEX IF NOT EXISTS idx_kb_files_created_at ON kb_files(created_at DESC);

-- Create trigger to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_kb_files_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_kb_files_updated_at ON kb_files;
CREATE TRIGGER update_kb_files_updated_at
    BEFORE UPDATE ON kb_files
    FOR EACH ROW
    EXECUTE FUNCTION update_kb_files_timestamp();
