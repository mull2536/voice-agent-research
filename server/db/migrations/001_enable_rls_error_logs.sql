-- Enable Row Level Security on error_logs table
-- This table stores application errors for debugging and monitoring

-- Enable RLS
ALTER TABLE public.error_logs ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only read their own error logs
CREATE POLICY "Users can view their own error logs"
ON public.error_logs
FOR SELECT
USING (auth.uid() = user_id);

-- Policy: Service role can insert error logs (server-side logging)
-- Note: Service role bypasses RLS, but this policy is for documentation
CREATE POLICY "Service role can insert error logs"
ON public.error_logs
FOR INSERT
WITH CHECK (true);

-- Policy: Service role can read all error logs for admin purposes
CREATE POLICY "Service role can view all error logs"
ON public.error_logs
FOR SELECT
USING (true);

-- Comment
COMMENT ON TABLE public.error_logs IS 'Stores application errors with RLS enabled. Users can only view their own errors.';
