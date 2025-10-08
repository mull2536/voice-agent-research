# Database Migrations

This directory contains SQL migration files to enable Row Level Security (RLS) on Supabase tables.

## How to Apply Migrations

### Option 1: Via Supabase Dashboard (Recommended)

1. Go to your Supabase project dashboard
2. Navigate to **SQL Editor** (left sidebar)
3. Click **New query**
4. Copy and paste the contents of each migration file in order:
   - `001_enable_rls_error_logs.sql`
   - `002_enable_rls_research_annotations.sql`
   - `003_enable_rls_translations.sql`
5. Click **Run** for each migration

### Option 2: Via Supabase CLI

```bash
# Install Supabase CLI if not already installed
npm install -g supabase

# Login to Supabase
supabase login

# Link to your project
supabase link --project-ref YOUR_PROJECT_REF

# Run migrations
supabase db push
```

## Migrations

### 001_enable_rls_error_logs.sql
- Enables RLS on `error_logs` table
- Users can only view their own error logs
- Service role can insert/view all logs for monitoring

### 002_enable_rls_research_annotations.sql
- Enables RLS on `research_annotations` table
- Users can CRUD their own annotations
- Service role has full access for research purposes

### 003_enable_rls_translations.sql
- Enables RLS on `translations` table
- Public read access (translations needed for UI)
- Only service role can modify (admin-only)

## Security Notes

- All migrations enforce user-level data isolation via RLS
- Service role (used by backend) bypasses RLS for server operations
- These policies prevent data leakage between users
- The `translations` table is intentionally public-readable for i18n

## Verification

After applying migrations, verify in Supabase Dashboard:

1. Go to **Database** → **Tables**
2. For each table (`error_logs`, `research_annotations`, `translations`):
   - Click on the table
   - Check that **RLS enabled** badge appears
   - Click **Policies** tab to verify policies are created

You should see no more Security Advisor warnings for these tables.
