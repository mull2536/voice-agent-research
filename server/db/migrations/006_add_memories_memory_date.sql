-- Migration: Add memory_date column to memories table
-- The code expects memory_date but the schema has created_at

-- Add memory_date column if it doesn't exist
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_name = 'memories' AND column_name = 'memory_date') THEN
        ALTER TABLE memories ADD COLUMN memory_date DATE;
    END IF;
END $$;

-- Create index on memory_date for sorting
CREATE INDEX IF NOT EXISTS idx_memories_memory_date ON memories(memory_date DESC);
