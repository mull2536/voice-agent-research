-- Enable Row Level Security on research_annotations table
-- This table stores research annotations/notes for interactions and sessions
-- Note: research_annotations links to interactions via interaction_id
-- We need to join through interactions table to get user_id

-- Enable RLS
ALTER TABLE public.research_annotations ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only read annotations for their own interactions
CREATE POLICY "Users can view their own research annotations"
ON public.research_annotations
FOR SELECT
USING (
    EXISTS (
        SELECT 1 FROM interactions
        WHERE interactions.id = research_annotations.interaction_id
        AND interactions.user_id = auth.uid()
    )
);

-- Policy: Users can insert annotations for their own interactions
CREATE POLICY "Users can insert their own research annotations"
ON public.research_annotations
FOR INSERT
WITH CHECK (
    EXISTS (
        SELECT 1 FROM interactions
        WHERE interactions.id = research_annotations.interaction_id
        AND interactions.user_id = auth.uid()
    )
);

-- Policy: Users can update annotations for their own interactions
CREATE POLICY "Users can update their own research annotations"
ON public.research_annotations
FOR UPDATE
USING (
    EXISTS (
        SELECT 1 FROM interactions
        WHERE interactions.id = research_annotations.interaction_id
        AND interactions.user_id = auth.uid()
    )
);

-- Policy: Users can delete annotations for their own interactions
CREATE POLICY "Users can delete their own research annotations"
ON public.research_annotations
FOR DELETE
USING (
    EXISTS (
        SELECT 1 FROM interactions
        WHERE interactions.id = research_annotations.interaction_id
        AND interactions.user_id = auth.uid()
    )
);

-- Comment
COMMENT ON TABLE public.research_annotations IS 'Stores research annotations with RLS enabled. Users can only access annotations for their own interactions.';
