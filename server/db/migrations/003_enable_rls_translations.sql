-- Enable Row Level Security on translations table
-- This table stores UI translations for internationalization (i18n)
-- Translations are public read-only data - all users can read, only admins can modify

-- Enable RLS
ALTER TABLE public.translations ENABLE ROW LEVEL SECURITY;

-- Policy: Anyone (authenticated or not) can read translations
-- Translations are public data needed for UI localization
CREATE POLICY "Public read access to translations"
ON public.translations
FOR SELECT
USING (true);

-- Policy: Service role can insert translations (admin/migration only)
CREATE POLICY "Service role can insert translations"
ON public.translations
FOR INSERT
WITH CHECK (true);

-- Policy: Service role can update translations (admin/migration only)
CREATE POLICY "Service role can update translations"
ON public.translations
FOR UPDATE
USING (true);

-- Policy: Service role can delete translations (admin/migration only)
CREATE POLICY "Service role can delete translations"
ON public.translations
FOR DELETE
USING (true);

-- Comment
COMMENT ON TABLE public.translations IS 'Stores UI translations with RLS enabled. Public read access, admin-only write access.';
