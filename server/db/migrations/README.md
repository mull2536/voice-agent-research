# Database Migrations

## Running Migrations

These SQL migration files need to be run in your Supabase dashboard:

1. Go to your Supabase project dashboard
2. Click on "SQL Editor" in the left sidebar
3. Click "New query"
4. Copy the contents of the migration file
5. Paste and run the query

## Migration Order

Run migrations in numerical order:

1. `001_*` - Initial user tables (if not already run)
2. `002_*` - Additional tables (if not already run)
3. `003_create_conversations_tables.sql` - Conversations and exchanges tables
4. `004_add_kb_files_missing_columns.sql` - Add missing kb_files columns
5. `005_add_kb_urls_missing_columns.sql` - Add missing kb_urls columns
6. `006_add_memories_memory_date.sql` - Add missing memories memory_date column
7. `007_add_email_verification.sql` - Add email verification and password reset functionality
8. `008_make_voice_id_optional.sql` - Make voice ID optional during registration
9. `009_add_exchange_type.sql` - **NEW**: Add exchange type tracking for comprehensive conversation indexing

## Migration 003: Conversations Tables

This migration creates:
- `conversations` table - Stores conversation metadata per user
- `exchanges` table - Stores individual message exchanges
- Indexes for performance
- Row Level Security (RLS) policies for data isolation
- Automatic timestamp updates

### What This Fixes

Previously, chat history was stored in a shared `chat_history.json` file, meaning:
- All users could see each other's conversations
- No data isolation
- Security risk

Now, each user's conversations are:
- Stored separately in the database
- Protected by RLS policies
- Isolated from other users

## Migration 004: KB Files Missing Columns

This migration adds:
- `created_at` column - Timestamp when file was uploaded
- `updated_at` column - Timestamp when file metadata was last updated
- `indexed` column - Boolean flag indicating if file has been indexed by RAG
- `original_filename` column - Original filename as uploaded by user
- Automatic timestamp trigger
- Index on `created_at` for performance

### What This Fixes

The `kb_files` table was missing essential columns needed for:
- File upload tracking
- Storing original filenames
- Sorting files by upload date
- Tracking indexing status

### After Running This Migration

File uploads to the knowledge base will work correctly without errors.

## Migration 005: KB URLs Missing Columns

This migration adds:
- `created_at` column - Timestamp when URL was added
- `indexed` column - Boolean flag indicating if URL has been indexed by RAG
- Index on `created_at` for performance

### What This Fixes

The `kb_urls` table was missing columns needed for:
- Sorting URLs by date added
- Tracking indexing status
- Matching the expected interface used by the route handlers

### After Running This Migration

URL additions to the knowledge base will work correctly without errors.

## Migration 006: Memories Memory Date

This migration adds:
- `memory_date` column - Date field for when the memory occurred (distinct from created_at)
- Index on `memory_date` for performance

### What This Fixes

The `memories` table was missing the `memory_date` column that the code expects. The schema had `created_at` (when the memory was added to the system) but not `memory_date` (when the memory actually occurred).

### After Running This Migration

Memory additions will work correctly with proper date tracking.

## Migration 007: Email Verification and Password Reset

This migration adds:
- `email_verified` column - Boolean flag indicating if email has been verified
- `email_verification_token` column - Token sent via email for verification (24 hour expiry)
- `email_verification_expires` column - Expiration timestamp for verification token
- `password_reset_token` column - Token sent via email for password reset (1 hour expiry)
- `password_reset_expires` column - Expiration timestamp for reset token
- Indexes on tokens for fast lookup

### What This Enables

Email verification and password reset functionality:
- Users receive verification emails after registration
- Users can request password reset links
- Secure token-based authentication for both flows
- Automatic token expiration for security

### After Running This Migration

Email verification and password reset features will be available. Configure email settings in `.env`:
```
EMAIL_USER=noreply@scottmorganfoundation.org
EMAIL_APP_PASSWORD=<your-gmail-app-password>
EMAIL_FROM_NAME=Scott Morgan Foundation
BASE_URL=http://localhost:5080
```

See `server/services/email.js` and set `EMAIL_DISABLED = false` to enable.

## Migration 008: Make Voice ID Optional

This migration makes the `elevenlabs_voice_id` column nullable:
- Users can now register without providing a voice ID
- Voice ID can be set later in the Settings page
- Removes NOT NULL constraint from `elevenlabs_voice_id`

### What This Fixes

Registration was failing when users didn't provide a voice ID during signup. Now voice ID is truly optional and can be configured after registration.

### After Running This Migration

Users can register with just:
- Username
- Email
- Password
- ElevenLabs API Key

The voice ID can be set later in Settings.

## Migration 009: Add Exchange Type Tracking

This migration adds the `exchange_type` column to the `exchanges` table:
- `exchange_type` VARCHAR(50) - Classifies the type of conversation exchange
- Default value: `'complete'`
- Supported types:
  - `'complete'` - Normal Q&A exchange (user message + assistant response)
  - `'unanswered'` - User message without selected response
  - `'speak_only'` - Direct TTS request (speak button clicked)

### What This Enables

Comprehensive conversation history tracking and retrieval:
- **All meaningful exchanges** are now indexed in the vector store
- **Unanswered user messages** are saved and searchable (user spoke but didn't select a response)
- **Speak-only messages** are saved and searchable (TTS requests via speak button)
- **Time-based decay** - Older conversations receive lower weight during retrieval
- **Type-specific weighting** - Different exchange types have different reliability scores

### Time Decay Formula

Search results are weighted using exponential time decay:

```
finalScore = originalScore × (0.95 ^ daysOld) × typeWeight × ageCutoffMultiplier
```

Where:
- `originalScore` - Original FAISS similarity score
- `decayFactor` - Configurable (default: 0.95 = 5% decay per day)
- `daysOld` - Age of exchange in days
- `typeWeight` - Type-specific multiplier:
  - `complete`: 1.0 (full weight)
  - `unanswered`: 0.9 (slightly reduced)
  - `speak_only`: 0.8 (more reduced)
- `ageCutoffMultiplier` - Hard cutoff for very old conversations (0.1 after 180 days)

### Configuration

Time decay parameters can be configured in `server/config/index.js`:

```javascript
chatHistory: {
  decayFactor: 0.95,          // Exponential decay rate
  maxAgeDays: 180,            // Hard cutoff age
  speakOnlyWeight: 0.8,       // Weight for speak-only messages
  unansweredWeight: 0.9       // Weight for unanswered messages
}
```

### After Running This Migration

The system will:
1. Track exchange types for all new conversations
2. Index ALL exchanges immediately (complete, unanswered, speak-only)
3. Apply time-based decay during retrieval
4. Provide more comprehensive conversation context to the LLM
5. Prioritize recent and complete exchanges over older or partial ones
