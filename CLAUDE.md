# CLAUDE.md

**Project Name:** VoxAIlo - Multi-User Voice Agent Research Platform
**Organization:** The Scott-Morgan Foundation

**Project Purpose:**
This is a multi-user web application designed for ALS patients who use eye-gaze technology. The system enables natural voice communication using AI-powered response generation, voice cloning, and personalized knowledge bases. Built for research purposes with comprehensive interaction logging and strict per-user data isolation.

**Current Status:** ~70% Complete (Production-ready core, pending deployment)

## Project Overview

**Target Users:** ALS patients with eye-gaze control
**Key Features:**
- Voice cloning via ElevenLabs (per-user API keys)
- AI conversation assistance with multiple response options
- Eye-gaze optimized interface (hover-to-select)
- Personal knowledge base with RAG
- Conversation history with semantic search
- Contact management with context-aware responses
- Comprehensive research data logging

**Architecture:**
- **Backend:** Node.js + Express + Socket.io + Supabase (PostgreSQL)
- **Frontend:** Vanilla JS (eye-gaze optimized, mobile-responsive)
- **AI Services:** OpenAI GPT-4, ElevenLabs (voice/transcription), FAISS vectors
- **Security:** Row Level Security (RLS), encrypted credentials, session-based auth

## Core Principles

1. **Accessibility First:** Every feature must work with eye-gaze control
2. **Data Isolation:** Strict per-user data separation (RLS enforced)
3. **Privacy & Security:** Encrypted credentials, comprehensive audit logs
4. **Performance Tracking:** All interactions logged to CSV for analysis
5. **User Autonomy:** Per-user API keys, personal settings, individual voice profiles

## Key Technical Constraints

**DO NOT:**
- Share data between users (all queries MUST filter by user_id)
- Use shared file storage (use per-user directories: `data/users/{userId}/`)
- Skip authentication/authorization checks
- Modify database schema without migration files
- Remove performance timing logs
- Create global vector stores (always per-user)

**ALWAYS:**
- Filter database queries by user_id
- Use Supabase RLS policies for data access
- Encrypt sensitive credentials (ElevenLabs API keys)
- Log interactions for research purposes
- Track performance metrics in CSV
- Maintain eye-gaze accessibility

## File Structure

```
voice-agent-research/
├── server/
│   ├── index.js                    # Main server + Socket.io handlers
│   ├── auth/                       # Passport.js authentication
│   ├── db/                         # Supabase client + migrations
│   ├── models/                     # User model
│   ├── routes/                     # REST API endpoints
│   ├── services/                   # LLM, TTS, RAG, chat history, etc.
│   └── utils/                      # Logger, encryption, timing, etc.
├── client/
│   ├── index.html                  # Main app (authenticated)
│   ├── login.html                  # Login/registration
│   ├── consent.html                # Research consent
│   ├── js/                         # Frontend modules
│   └── assets/                     # Icons, logos, VAD model
├── data/
│   ├── sessions.db                 # SQLite session store
│   ├── logs/timing_logs.csv        # Performance metrics
│   └── users/{userId}/             # Per-user data directories
│       ├── kb/                     # Knowledge base files
│       ├── vector_store/           # RAG FAISS index
│       └── chat_vector_store/      # Chat history FAISS index
└── Documentation/
    └── (archived - legacy docs)
```

## Database Schema (Supabase)

**Core Tables:**
- `users` - User accounts with encrypted ElevenLabs credentials
- `user_sessions` - Research session tracking
- `interactions` - Comprehensive interaction logging (voice, LLM, TTS)
- `conversations` + `exchanges` - Chat history
- `kb_files`, `kb_urls`, `memories` - Knowledge base
- `people` - Contact management
- `user_settings` - Per-user configuration (JSONB)
- `error_logs` - Error tracking

**All tables have RLS policies enforcing user_id filtering.**

## Performance Timing System

**CSV Location:** `data/logs/timing_logs.csv`

**Tracked Metrics:**
- Pipeline timing (audio → transcription → LLM → TTS)
- Decision time (how long user takes to select response)
- Service breakdown (RAG, chat history, LLM API, etc.)
- Per-user, per-interaction logging

**CSV Format:**
```
timestamp,user_id,total_ms,audio_ms,transcription_ms,llm_total_ms,llm_api_ms,rag_ms,chat_history_ms,other_aux_ms,decision_time_ms,tts_ms,message_type,llm_model,internet_search_enabled,prompt,selected_response
```

## Standard Workflow

1. **Understand the Context:**
   - Review relevant code and existing patterns
   - Check for similar implementations in the codebase
   - Verify multi-user data isolation requirements

2. **Security Check:**
   - Ensure all database queries filter by user_id
   - Verify RLS policies apply
   - Check for data leakage between users

3. **Plan & Communicate:**
   - Use TodoWrite tool for multi-step tasks
   - Outline approach before implementing
   - Get approval for significant changes

4. **Implement with Care:**
   - Maintain existing code style and patterns
   - Add comprehensive error handling
   - Update performance timing logs if adding new services
   - Test data isolation

5. **Document Changes:**
   - Update comments for complex logic
   - Log important operations with Winston
   - Add migration files for schema changes

## Common Patterns

**Database Query Pattern:**
```javascript
const { data, error } = await supabase
    .from('table_name')
    .select('*')
    .eq('user_id', userId)  // ALWAYS filter by user_id
    .single();
```

**Service Pattern with Timing:**
```javascript
const startTime = performance.now();
const result = await someService.method(params, userId);
const endTime = performance.now();
logger.info(`Service completed in ${(endTime - startTime).toFixed(2)}ms`);
```

**Socket Event Pattern:**
```javascript
socket.on('event-name', async (data) => {
    try {
        // Get user_id from socket.data.userId
        const userId = socket.data.userId;

        // Process with user isolation
        const result = await service.method(data, userId);

        // Emit response
        socket.emit('response-event', result);
    } catch (error) {
        logger.error('Event failed:', error);
        socket.emit('error', { message: 'Friendly error message' });
    }
});
```

## Communication Guidelines

**When Unclear:**
- Ask for clarification on requirements
- Verify expected behavior
- Confirm data isolation requirements

**When Making Changes:**
- Explain the "why" not just the "what"
- Highlight security implications
- Note performance impacts

**Expertise Expected:**
- Expert Node.js/Express patterns
- Socket.io real-time communication
- PostgreSQL/Supabase (RLS, policies)
- Multi-tenant architecture
- Accessibility best practices

## Priorities (In Order)

1. **Security & Privacy** - Data isolation, encryption, RLS
2. **Accessibility** - Eye-gaze compatibility, clear UI
3. **Performance** - Fast response times, efficient services
4. **Research Value** - Comprehensive logging, timing metrics
5. **User Experience** - Intuitive, reliable, forgiving
6. **Maintainability** - Clear code, good patterns, documentation

---

**Remember:** Every feature serves ALS patients. Prioritize their needs: accessibility, privacy, reliability, and dignity in communication.
