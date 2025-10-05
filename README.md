# VoxAIlo - Multi-User Voice Agent Research Platform

Multi-user web application for ALS patients enabling natural voice communication using AI-powered assistance, voice cloning, and personalized knowledge bases. Built for The Scott-Morgan Foundation.

## 🎯 Project Status

**Production Ready** - Core features complete, pending deployment (~70% complete)

### ✅ Completed Features

**Phase 1-2: Foundation & Authentication**
- ✅ Supabase PostgreSQL database with Row Level Security (RLS)
- ✅ Passport.js authentication with session management
- ✅ User registration with encrypted ElevenLabs credentials
- ✅ Multi-user security audit passed

**Phase 3-4: Research & Multi-User Services**
- ✅ Session tracking and interaction logging
- ✅ Per-user ElevenLabs API integration (transcription & TTS)
- ✅ Per-user vector stores for RAG and chat history
- ✅ Comprehensive research data export

**Phase 5-6: Data Isolation & Frontend**
- ✅ All routes secured with user_id filtering
- ✅ Database-backed settings, people, conversations
- ✅ Professional login/registration UI
- ✅ Research consent form
- ✅ VoxAIlo branding and styling

**Additional Features**
- ✅ Eye-gaze optimized interface (hover-to-select)
- ✅ Conversation history with semantic search
- ✅ Knowledge base manager (files, URLs, memories)
- ✅ Contact management with context-aware responses
- ✅ Performance timing logger (CSV export)
- ✅ Email verification and password reset
- ✅ Multi-language support (EN, NL, ES)

### 🚧 Remaining Work

**Phase 7: Testing** (~3-4 hours)
- Local multi-user testing
- Security verification
- Performance benchmarking

**Phase 8: Deployment** (~4-6 hours)
- Docker containerization
- Google Cloud Run deployment
- Production monitoring setup

**Phase 9: Documentation** (~2-3 hours)
- Deployment guide
- User manual
- Admin handbook

## 🏗️ Architecture

### Technology Stack

**Backend**
- Node.js + Express.js
- Socket.io (real-time communication)
- Passport.js (authentication)
- Supabase PostgreSQL (database with RLS)
- SQLite (session store)

**AI Services**
- OpenAI GPT-4 (LLM - server API key)
- ElevenLabs (voice cloning, transcription - per-user API keys)
- FAISS (vector search)
- Langchain (RAG framework)

**Frontend**
- Vanilla JavaScript (ES6+)
- Socket.io client
- Web Audio API + MediaRecorder
- Silero VAD (voice activity detection)

**Security**
- AES-256-CBC encryption (API keys)
- Bcrypt password hashing (10 rounds)
- Row Level Security (RLS) policies
- Helmet.js + rate limiting
- HTTPS enforcement

### Multi-User Design

**Per-User Data Isolation:**
- Individual file storage: `data/users/{userId}/`
- Separate vector stores (RAG + chat history)
- Database RLS policies enforce user_id filtering
- Encrypted ElevenLabs credentials per user

**Shared Resources:**
- OpenAI API (server-side key)
- Server infrastructure
- Application code

## 🚀 Quick Start

### Prerequisites

- Node.js 16+
- Supabase account ([supabase.com](https://supabase.com))
- OpenAI API key ([platform.openai.com](https://platform.openai.com))
- Each user needs their own ElevenLabs account

### Installation

1. **Clone repository**
   ```bash
   git clone https://github.com/scottmorganfoundation/voice-agent-research
   cd voice-agent-research
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment**
   ```bash
   cp .env.example .env
   ```

   Edit `.env` with your credentials:
   ```env
   # Supabase
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_KEY=your_service_role_key
   SUPABASE_ANON_KEY=your_anon_key

   # OpenAI (shared)
   OPENAI_API_KEY=sk-proj-...

   # Security (generate with: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
   ENCRYPTION_KEY=64_character_hex_string
   SESSION_SECRET=64_character_hex_string

   # Server
   PORT=5050
   NODE_ENV=development
   ```

4. **Deploy database schema**
   - Open Supabase SQL Editor
   - Execute `database_schema.sql`
   - Apply all migration files in `server/db/migrations/`

5. **Generate encryption keys**
   ```bash
   node -e "console.log('ENCRYPTION_KEY=' + require('crypto').randomBytes(32).toString('hex'))"
   node -e "console.log('SESSION_SECRET=' + require('crypto').randomBytes(32).toString('hex'))"
   ```

6. **Start server**
   ```bash
   npm start
   ```

7. **Access application**
   - Navigate to `http://localhost:5050`
   - Click "Register" to create account
   - Provide ElevenLabs API key during registration
   - Accept research consent

### User Registration Requirements

Each user must provide:
- **Username** - Unique identifier
- **Email** - For verification and password reset
- **Password** - Min 8 characters
- **ElevenLabs API Key** - From their personal account
- **ElevenLabs Voice ID** - Optional (can be set later in settings)

## 📁 Project Structure

```
voice-agent-research/
├── server/
│   ├── index.js                    # Main server + Socket.io handlers
│   ├── auth/
│   │   ├── passport.js            # Authentication strategy
│   │   └── middleware.js          # Auth guards
│   ├── db/
│   │   ├── supabase.js            # Database client
│   │   └── migrations/            # Schema migrations
│   ├── models/
│   │   └── User.js                # User model
│   ├── routes/
│   │   ├── auth.js                # Login, register, consent
│   │   ├── research.js            # Data export API
│   │   ├── settings.js            # User settings
│   │   ├── people.js              # Contact management
│   │   ├── files.js               # Knowledge base files
│   │   ├── urls.js                # Web URL indexing
│   │   ├── memories.js            # Personal memories
│   │   ├── conversation.js        # Single conversation
│   │   └── conversations.js       # Conversation list
│   ├── services/
│   │   ├── llm.js                 # LLM response generation
│   │   ├── transcription.js       # Speech-to-text
│   │   ├── tts.js                 # Text-to-speech
│   │   ├── rag.js                 # Knowledge base RAG
│   │   ├── chatHistory.js         # Conversation history
│   │   ├── sessionTracker.js      # Session tracking
│   │   ├── interactionLogger.js   # Research logging
│   │   └── email.js               # Email notifications
│   └── utils/
│       ├── encryption.js          # AES-256 encryption
│       ├── logger.js              # Winston logger
│       ├── timingLogger.js        # Performance metrics
│       └── fileIndexer.js         # KB file watcher
├── client/
│   ├── index.html                 # Main application
│   ├── login.html                 # Login/registration
│   ├── consent.html               # Research consent
│   ├── js/
│   │   ├── main.js                # App controller
│   │   ├── audioRecorder.js       # Voice recording + VAD
│   │   ├── conversationUI.js      # Message display
│   │   ├── settingsManager.js     # Settings modal
│   │   ├── peopleManager.js       # Contact selector
│   │   ├── filemanager.js         # KB manager
│   │   └── eyeGazeControls.js     # Eye-gaze support
│   └── assets/
│       ├── SMF-logo.avif          # Branding
│       └── silero_vad.onnx        # VAD model
├── data/
│   ├── sessions.db                # SQLite session store
│   ├── logs/
│   │   └── timing_logs.csv        # Performance metrics
│   └── users/{userId}/
│       ├── kb/                    # Knowledge base files
│       ├── vector_store/          # RAG FAISS index
│       └── chat_vector_store/     # Chat history FAISS
└── database_schema.sql            # Main DB schema
```

## 🔐 Security Features

### Database Security
- **Row Level Security (RLS)** - All tables enforce user_id filtering
- **Encrypted credentials** - ElevenLabs API keys encrypted with AES-256-CBC
- **Password hashing** - Bcrypt with 10 salt rounds
- **Foreign key cascades** - Automatic data cleanup on user deletion

### Application Security
- **Session management** - Secure cookies (httpOnly, sameSite)
- **Rate limiting** - 100 requests per 15 minutes
- **Helmet.js** - Security headers
- **HTTPS enforcement** - In production
- **Input validation** - All user inputs sanitized
- **CORS configuration** - Whitelist allowed origins

### Data Isolation
- Per-user file directories: `data/users/{userId}/`
- Per-user vector stores (FAISS)
- Database queries always filter by `user_id`
- RLS policies prevent cross-user access

## 📊 Performance Timing System

**CSV Location:** `data/logs/timing_logs.csv`

**Tracked Metrics:**
- Pipeline breakdown (audio → transcription → LLM → TTS)
- Decision time (response selection latency)
- Service performance (RAG, chat history, LLM API)
- Per-user, per-interaction logging

**CSV Format:**
```csv
timestamp,user_id,total_ms,audio_ms,transcription_ms,llm_total_ms,llm_api_ms,rag_ms,chat_history_ms,other_aux_ms,decision_time_ms,tts_ms,message_type,llm_model,internet_search_enabled,prompt,selected_response
```

**Use Cases:**
- Performance optimization
- User behavior analysis
- Service bottleneck identification
- Research insights on eye-gaze interaction times

## 🔬 Research Data Export

Researchers can access comprehensive interaction logs:

**Export User Data:**
```bash
GET /api/research/export/:userId
Authorization: Required (admin)
```

**Export My Data:**
```bash
GET /api/research/my-data
Authorization: Required (user's own data)
```

**Exported Data Includes:**
- Session metadata (duration, timestamps, socket IDs)
- Voice interactions (audio files, transcripts, timings)
- LLM generations (prompts, responses, context, model, tokens)
- TTS outputs (text, audio files, settings)
- Errors with stack traces
- User settings and preferences

**Privacy Compliance:**
- Users provide research consent during registration
- Users can withdraw consent anytime (deletes all data)
- GDPR-compliant data deletion
- Encrypted storage
- Audit logs

## 📖 Usage Guide

### For Patients

1. **Register Account**
   - Provide username, email, password
   - Enter ElevenLabs API key and voice ID
   - Accept research consent

2. **Configure Settings**
   - Click settings icon (⚙️)
   - Adjust voice settings (speed, stability)
   - Configure eye-gaze duration
   - Set language preference

3. **Add Contacts**
   - Click people icon (👥)
   - Add person's name and notes
   - Select when conversing

4. **Upload Knowledge**
   - Click KB icon (📚)
   - Upload PDFs, Word docs, text files
   - Add web URLs
   - Create memories

5. **Start Conversing**
   - Click "Start Recording" or type message
   - Review AI-generated responses
   - Select preferred response (click or gaze)
   - Response is spoken in your voice

### For Administrators

**Monitor Performance:**
```bash
# View timing logs
cat data/logs/timing_logs.csv

# Analyze average response times
# Import CSV into Excel/Python for analysis
```

**Export Research Data:**
```bash
# All users' data (requires admin auth)
curl -X GET http://localhost:5050/api/research/export/all \
  -H "Cookie: connect.sid=<session-cookie>"
```

**Database Maintenance:**
```bash
# Check session count
SELECT COUNT(*) FROM user_sessions;

# Check interaction count
SELECT COUNT(*) FROM interactions;

# User statistics
SELECT
  u.username,
  COUNT(DISTINCT us.id) as sessions,
  COUNT(i.id) as interactions
FROM users u
LEFT JOIN user_sessions us ON us.user_id = u.id
LEFT JOIN interactions i ON i.user_id = u.id
GROUP BY u.id;
```

## 🧪 Testing

### Local Testing

```bash
# Start server
npm start

# Test multi-user isolation
1. Register user "alice" with ElevenLabs key A
2. Upload KB file as alice
3. Register user "bob" with ElevenLabs key B
4. Verify bob cannot see alice's KB files
5. Check database for proper user_id filtering
```

### Security Testing

```bash
# Test RLS policies
# In Supabase SQL Editor, try to access another user's data
SELECT * FROM conversations WHERE user_id != 'your-user-id';
-- Should return no results due to RLS
```

## 🚀 Deployment

### Docker Deployment (Recommended)

```dockerfile
# Dockerfile (to be created)
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 5050
CMD ["node", "server/index.js"]
```

### Google Cloud Run

```bash
# Build container
gcloud builds submit --tag gcr.io/PROJECT_ID/voxailo

# Deploy
gcloud run deploy voxailo \
  --image gcr.io/PROJECT_ID/voxailo \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated
```

### Environment Variables (Production)

Set in Cloud Run:
- `NODE_ENV=production`
- `FRONTEND_URL=https://your-domain.com`
- All other vars from `.env.example`

## 🤝 Contributing

See [CLAUDE.md](CLAUDE.md) for development guidelines and workflow.

**Key Principles:**
- Accessibility first (eye-gaze compatible)
- Data isolation (always filter by user_id)
- Security by default (RLS, encryption)
- Performance tracking (log all interactions)

## 📄 License

MIT License - Copyright (c) 2025 The Scott-Morgan Foundation

## 🙏 Acknowledgments

- **The Scott-Morgan Foundation** - Project sponsor and mission partner
- **Bernard Muller** - Creator and lead developer (ALS patient since 2010)
- **ElevenLabs** - Voice cloning and transcription API
- **OpenAI** - GPT-4 language model
- **Supabase** - Database and authentication platform

---

**Built with ❤️ for the ALS community**

*Rewriting the Future of Disability | The Scott-Morgan Foundation*
