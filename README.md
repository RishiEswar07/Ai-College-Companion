# AI College Companion

**An Intelligent RAG-Based Student Support System** built with React, Vite, Tailwind CSS, Node.js, Express, Supabase PostgreSQL, Prisma 6, `pgvector` (HNSW cosine similarity), and Google Gemini.

Every AI answer is strictly grounded in authorized uploaded college PDFs and returns exact document names and page numbers.

---

## Application Modules

1. **AI College Knowledge Assistant** — Grounded Q&A over timetables, circulars, handbooks, and syllabi using `pgvector` cosine similarity search (`topK = 6`, configurable threshold) and Google Gemini with strict no-context fallback.
2. **AI Academic Assistant** — Structured syllabus extraction (units/topics/subtopics), saved day-wise study plan generator, unit-wise 2/5/10-mark practice questions (with non-official disclaimer), and academic RAG chat.
3. **AI Placement Assistant** — Live placement dashboard, deterministic company eligibility checker (`ELIGIBLE` / `NOT_ELIGIBLE` / `NEEDS_MORE_INFO`) comparing student profiles against extracted PDF criteria, skill gap analysis, and Resume vs Job Description matching.
4. **AI College Regulation Analyzer** — Side-by-side regulation comparison (`Modified`, `Added`, `Removed`, `Unchanged`) with exact page citations, single-regulation rule extraction clearly separating official wording from AI explanation, and regulation RAG Q&A.
5. **Document Management** — Secure Multer 2.x PDF upload (`%PDF-` signature validation, 10 MB limit, UUID filenames, SHA-256 duplicate protection), `pdf-parse` v2 page-tracked extraction, configurable ~800-token / ~150-overlap chunking, automatic 768-dim `gemini-embedding-001` indexing, and ownership/college-wide permissions.
6. **Unified Chat History** — Persisted conversations across College, Academic, and Regulation modules with module filtering, search, resume links, and delete controls.
7. **Authentication, Profile & Admin Dashboard** — `bcryptjs` (12 rounds), JWT auth with issuer/expiration verification, Student/Admin RBAC, academic profile management, and live admin metrics (`GET /api/auth/admin-stats`).

---

## Architecture

```text
React + Vite + Tailwind CSS (frontend/)
        │  Axios (Bearer JWT)
        ▼
Express REST API (backend/src/)
  ├── Middleware: helmet, cors, rate-limit (api + auth + ai), protect, authorize, Multer 2.x
  ├── Controllers: auth, profile, document, chat, academic, placement, regulation
  └── Services: storageService, pdfService, embeddingService, vectorSearchService,
                ragService, geminiService, documentAccessService
        │                               │
        ▼                               ▼
Supabase PostgreSQL + pgvector      Google Gemini API
  Prisma 6 ORM + HNSW vector(768)     gemini-embedding-001 (768 dims)
                                      gemini-3.5-flash-lite
```

## Database Schema (PostgreSQL + `pgvector`)

| Table | Purpose |
| --- | --- |
| `Users` | Accounts (`STUDENT` / `ADMIN`), unique email, bcrypt password hash |
| `StudentProfiles` | Department, graduation year, CGPA (`0..10` check), arrears, skills, languages |
| `Documents` | PDF metadata, category, `isCollegeWide`, hash unique per user, status/errors |
| `DocumentChunks` | Page-tracked text chunks + `embedding vector(768)` with HNSW cosine index |
| `Chats` | Persisted conversations scoped by `userId` and `moduleType` |
| `Messages` | Ordered `USER` / `ASSISTANT` messages with `sources` `JSONB` |
| `StudyPlans` | Saved day-wise study plans linked to user & optional syllabus document |
| `PlacementChecks` | Saved eligibility verdicts, reasons, skill gaps, and source citations |

---

## Local Setup & Installation

### Prerequisites
- Node.js 20+ (verified on Node.js `v24.20.0`)
- Supabase PostgreSQL project with the `pgvector` extension enabled (or local Docker via [docker-compose.yml](docker-compose.yml))
- Google Gemini API key

### 1. Backend Setup

```bash
cd backend
cp .env.example .env
# Fill in DATABASE_URL, DIRECT_URL, JWT_SECRET (32+ chars), GEMINI_API_KEY
npm install
npm run prisma:validate
npm run prisma:generate
npm run prisma:deploy
npm run dev
```

Verify health endpoint: `http://localhost:5000/api/health`

### 2. Frontend Setup

```bash
cd frontend
cp .env.example .env
# Set VITE_API_BASE_URL=http://localhost:5000/api
npm install
npm run dev
```

Open: `http://localhost:5173`

### Provisioning an Admin Account
Public registration intentionally assigns the `STUDENT` role only. Create an `ADMIN` account directly in PostgreSQL/Prisma using a `bcryptjs` password hash.

---

## Environment Variables

**Backend (`backend/.env` — never commit!)**
```env
PORT=5000
NODE_ENV=development
DATABASE_URL="postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?sslmode=require"
DIRECT_URL="postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres?sslmode=require"
JWT_SECRET=<generate-a-long-random-secret>
JWT_EXPIRES_IN=7d
GEMINI_API_KEY=<your-google-gemini-api-key>
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_EMBEDDING_MODEL=gemini-embedding-001
GEMINI_EMBEDDING_DIMENSIONS=768
FRONTEND_URL=http://localhost:5173
MAX_UPLOAD_SIZE_MB=10
RAG_CHUNK_SIZE_TOKENS=800
RAG_CHUNK_OVERLAP_TOKENS=150
RAG_SIMILARITY_THRESHOLD=0.65
RAG_TOP_K=6
```

**Frontend (`frontend/.env` — never store secrets here!)**
```env
VITE_API_BASE_URL=http://localhost:5000/api
```

---

## REST API Reference

**Health**
- `GET /api/health` — Live server, DB, `pgvector`, and Gemini config status

**Auth & Admin**
- `POST /api/auth/register` — Student signup (`201`, role locked to `STUDENT`)
- `POST /api/auth/login` — Student/Admin login (`200`, JWT)
- `GET /api/auth/profile` *(JWT)* — Authenticated user + student profile
- `POST /api/auth/logout` *(JWT)* — Session sign-out acknowledgement
- `GET /api/auth/admin-check` *(ADMIN)* — Verify admin access
- `GET /api/auth/admin-stats` *(ADMIN)* — Non-PII platform metrics

**Profile**
- `GET /api/profile` *(JWT)* / `PUT /api/profile` *(JWT)*

**Documents**
- `POST /api/documents/upload` *(JWT)* — Multipart PDF (`file`, `category`, Admin-only `isCollegeWide`)
- `GET /api/documents` *(JWT)* — List authorized docs (`?category=&status=&search=`)
- `GET /api/documents/:id` *(JWT)* — Details + extracted chunks
- `DELETE /api/documents/:id` *(JWT)* — Delete DB record, cascade chunks, remove stored PDF

**Chat (Unified History)**
- `POST /api/chat/ask` *(JWT)* — Grounded RAG Q&A
- `GET /api/chat/history` *(JWT)* — List user chats (`?moduleType=&search=`)
- `GET /api/chat/:id` *(JWT, owner-only)* — Conversation + ordered messages + citations
- `DELETE /api/chat/:id` *(JWT, owner-only)* — Delete chat

**Academic Assistant**
- `POST /api/academic/important-topics` *(JWT)* — Structured syllabus extraction
- `POST /api/academic/study-plan` *(JWT)* — Generate & save day-wise study plan
- `GET /api/academic/study-plans` *(JWT)* — List saved study plans
- `DELETE /api/academic/study-plans/:id` *(JWT, owner-only)*
- `POST /api/academic/practice-questions` *(JWT)* — Unit-wise 2/5/10-mark practice questions
- `POST /api/academic/chat` *(JWT)* — Syllabus RAG chat

**Placement Assistant**
- `POST /api/placement/check-eligibility` *(JWT)* — Deterministic eligibility check vs PDF
- `POST /api/placement/analyze-resume` *(JWT)* — Resume vs JD / PDF skill gap analysis
- `GET /api/placement/recommendations` *(JWT)* — Live placement dashboard stats & checks
- `DELETE /api/placement/checks/:id` *(JWT, owner-only)*

**Regulation Analyzer**
- `POST /api/regulations/compare` *(JWT)* — Compare old vs new regulation PDFs
- `POST /api/regulations/explain` *(JWT)* — `mode: 'analyze'` or `mode: 'ask'` (RAG)

---

## Testing

```bash
cd backend
npm run db:verify        # Live DB, pgvector, HNSW index, CRUD, constraints, cascade delete
npm run test:auth        # Auth, JWT, RBAC, profile validation
npm run test:documents   # Multer 2.x security, PDF parsing, chunks, embeddings, isolation
npm run test:rag         # Live Gemini embeddings + pgvector + RAG grounding + chat history
npm run test:modules     # Academic, Placement (incl. resume analysis), Regulations, Admin stats
```

---

## Production Deployment Guide

1. **Database:** Use Supabase PostgreSQL with `pgvector` enabled. Run `npm run prisma:deploy` against production credentials.
2. **Backend (Render / Railway / VPS):**
   - Root directory: `backend`
   - Build command: `npm install && npm run prisma:generate && npm run prisma:deploy`
   - Start command: `npm start`
   - Set `NODE_ENV=production`, strong `JWT_SECRET`, `GEMINI_API_KEY`, `DATABASE_URL`, `DIRECT_URL`, and `FRONTEND_URL` (exact deployed frontend origin).
   - For persistent multi-instance file storage in production, swap `backend/src/services/storageService.js` to S3 or Supabase Storage.
3. **Frontend (Vercel / Netlify):**
   - Root directory: `frontend`
   - Build command: `npm run build`
   - Output directory: `dist`
   - Set `VITE_API_BASE_URL` to your deployed backend `/api` URL.
   - SPA rewrites are pre-configured via [frontend/vercel.json](frontend/vercel.json) and [frontend/public/_redirects](frontend/public/_redirects).

---

## Security Checklist

- Passwords hashed with `bcryptjs` (12 salt rounds); never returned in API responses.
- JWT tokens verified with `issuer` and expiration checks; public signup forces `STUDENT`.
- Rate limiting enabled on general `/api`, stricter on `/api/auth`, and dedicated limiter on AI routes.
- PDF uploads enforce `.pdf` extension, MIME type, `%PDF-` magic-byte signature, 10 MB cap, UUID filenames, and path-traversal containment outside public static directories.
- SQL queries strictly parameterized through Prisma / `Prisma.sql`.
- `GEMINI_API_KEY`, `DATABASE_URL`, and `JWT_SECRET` stay strictly server-side in `backend/.env` (ignored by Git).
