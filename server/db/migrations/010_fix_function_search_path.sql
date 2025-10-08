-- Fix "Function Search Path Mutable" warnings
-- Setting search_path prevents SQL injection attacks in functions

-- Fix update_conversation_timestamp function
CREATE OR REPLACE FUNCTION update_conversation_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE conversations
    SET updated_at = NOW()
    WHERE id = NEW.conversation_id;
    RETURN NEW;
END;
$$;

-- Fix update_kb_files_timestamp function
CREATE OR REPLACE FUNCTION update_kb_files_timestamp()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- Add comments
COMMENT ON FUNCTION update_conversation_timestamp() IS 'Updates conversation timestamp when exchanges are modified. Search path secured.';
COMMENT ON FUNCTION update_kb_files_timestamp() IS 'Updates kb_files timestamp on modification. Search path secured.';
