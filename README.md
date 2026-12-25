# InsureAI — Intelligent Insurance Claim Verification & Fraud Risk Analysis System

Full-stack implementation covering all 9 modules using:

| Layer | Technology | Port |
| --- | --- | --- |
| Frontend | **Angular 19** (standalone components, signals, HTML/CSS/TypeScript) | `4200` |
| Backend | **Java 21 + Spring Boot 3.4.3** (Spring Security + HS256 JWT) | `8080` |
| Auth | **Firebase Authentication** REST adapter (with automatic local JWT fallback) | — |
| Database | **Firebase Realtime Database** REST adapter (with automatic local JSON RTDB mirror) | — |
| File Storage | **Supabase Storage** REST adapter (with automatic local bucket fallback) | — |
| AI Service | **Python FastAPI** (Document Intelligence/OCR, RAG Policy Assistant, Fraud Risk Detection) | `8001` |

> **Zero-config local run:** Without cloud keys configured, InsureAI automatically uses local adapters that mirror the exact Firebase RTDB tree (`backend/data/insureai-rtdb.json`) and Supabase bucket (`backend/data/supabase-bucket/`) and runs strictly grounded extractive RAG in Python. Supply `.env` values to switch live to Firebase, Supabase, and Gemini/OpenAI.

## Demo Accounts

| Role | Email | Password |
| --- | --- | --- |
| **Customer** | `arjun@insureai.demo` | `Customer@123` |
| **Customer 2** | `priya@insureai.demo` | `Customer@123` |
| **Employee / Investigator** | `meera@insureai.demo` | `Employee@123` |
| **Employee / Investigator 2** | `rohan@insureai.demo` | `Employee@123` |
| **Administrator** | `admin@insureai.demo` | `Admin@123` |

## Highlighted Seeded Scenario
- **Claim `INS-1025`** (Arjun Mehta, Motor Insurance): Submitted **₹45,000**, uploaded repair invoice OCR extracted **₹52,000** (`+₹7,000 / 15.6%`), flagged **Medium Risk (62/100)** with full 5-check breakdown.
- Test live OCR mismatch detection yourself by uploading [`ai-service/sample_docs/motor_repair_invoice_mismatch_52000.txt`](ai-service/sample_docs/motor_repair_invoice_mismatch_52000.txt) during **Submit Claim**.

## Quick Start

Run the launcher script from the project root:

```powershell
.\start-all.ps1
```

Or start each service manually:

```powershell
# 1. Python AI Service (port 8001)
cd ai-service
python -m uvicorn main:app --host 127.0.0.1 --port 8001 --reload

# 2. Spring Boot Backend (port 8080)
cd backend
mvn spring-boot:run

# 3. Angular Frontend (port 4200)
cd frontend
npm start
```

Open **http://localhost:4200** in your browser.

## Switching to Live Firebase, Supabase & LLM API
See [`.env.example`](.env.example). Set the environment variables before starting the backend and Python AI service:
- `FIREBASE_WEB_API_KEY`, `FIREBASE_DATABASE_URL`, `FIREBASE_AUTH_TOKEN`
- `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_BUCKET`
- `GEMINI_API_KEY` or `OPENAI_API_KEY` (optional LLM synthesis for Module 5 Policy Assistant)
- Optional frontend Firebase Web SDK config in [`frontend/src/environments/environment.ts`](frontend/src/environments/environment.ts).

You can inspect live connection status anytime in the app under **Profile & Stack** (`/profile`).

## Modules Implemented
1. **Authentication & User Management** — Role-based login (`CUSTOMER`, `EMPLOYEE`, `ADMIN`), customer registration, JWT + Firebase Auth adapter, forgot/reset password, profile management.
2. **Insurance Policy Management** — Motor, Health, and Home policies; coverage details, limits, exclusions, required documents, expiry checks, admin CRUD & activate/deactivate.
3. **Smart Claim Submission** — Policy validity check, coverage type match check, unique `INS-XXXX` ID generation, least-loaded investigator auto-assignment, document upload.
4. **AI Document Intelligence** — PDF/text/image extraction (pypdf + optional Tesseract OCR hook), policy/amount/date/vendor parsing, variance comparison against claim.
5. **AI-Powered Policy Assistant** — Grounded RAG retrieval over `policy_kb.json` with section citations, "not found" guardrail, and optional Gemini/OpenAI LLM synthesis.
6. **Duplicate & Suspicious Claim Detection** — 5-point checks (duplicate records, incident similarity, unusual amounts, OCR mismatch, multiple submissions) producing 0–100 score + reasons + human-in-the-loop disclaimer.
7. **Employee Investigation Dashboard** — Filterable queue, side-by-side OCR review, request additional docs, remarks, mandatory decision reason for Approve/Reject.
8. **Admin Dashboard & Analytics** — KPIs, 6-month trend chart, risk distribution, type breakdown, employee workload, policy & user management.
9. **Notifications** — In-app alerts for submission confirmations, OCR mismatches, status changes, document requests, decisions, and policy expiry reminders.
