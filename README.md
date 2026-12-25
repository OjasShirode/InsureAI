<div align="center">

<img src="frontend/public/logo.png" alt="InsureAI Logo" width="88" height="88" />

# InsureAI

**Intelligent Insurance Claim Verification & Fraud Risk Analysis System**

Real-time claim management uniting policyholders, investigators, and administrators with automated document verification, grounded policy Q&A, 5-point risk screening, and live status sync.

[![Angular](https://img.shields.io/badge/Angular-19-0D9488?style=for-the-badge&logo=angular&logoColor=white)](https://angular.dev)
[![Spring Boot](https://img.shields.io/badge/Spring%20Boot-3.4.3-0F766E?style=for-the-badge&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![Java](https://img.shields.io/badge/Java-21-0B191C?style=for-the-badge&logo=openjdk&logoColor=white)](https://openjdk.org)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%26%20RTDB-D97706?style=for-the-badge&logo=firebase&logoColor=white)](https://firebase.google.com)
[![FastAPI](https://img.shields.io/badge/FastAPI-AI%20Service-059669?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![Vercel](https://img.shields.io/badge/Deployed-Vercel-0B191C?style=for-the-badge&logo=vercel&logoColor=white)](https://insure-ai-five.vercel.app)

[Live Frontend](https://insure-ai-five.vercel.app) &nbsp;&bull;&nbsp; [Architecture](#architecture) &nbsp;&bull;&nbsp; [Modules](#platform-modules) &nbsp;&bull;&nbsp; [Quick Start](#quick-start) &nbsp;&bull;&nbsp; [Deployment](#deployment)

</div>

---

## Overview

Insurance teams process high volumes of claims every day across manual document checks, policy validation, duplicate screening, and status updates. **InsureAI** streamlines the entire lifecycle in a single real-time platform:

- **Faster verification** with automated PDF/TXT document parsing and variance detection.
- **Transparent decision support** with 5-point risk scoring (0–100) — *AI never auto-rejects claims*.
- **Grounded policy assistance** that cites exact policy sections and refuses to guess when clauses are missing.
- **Relationship-scoped live updates (SSE)** so investigator actions reflect instantaneously inside the connected customer's dashboard without refreshing.
- **Clean role separation** across **Customer**, **Investigator**, and **Administrator** portals with independent sign-up.

---

## Architecture

```mermaid
flowchart LR
    U["Web App (Angular 19)<br/>Customer / Investigator / Admin"] -->|REST + JWT + SSE| B["Core API (Spring Boot 3.4 / Java 21)"]
    B -->|Auth & Identity| FA["Firebase Authentication"]
    B -->|Live Records| FDB["Firebase Realtime Database"]
    B -->|Documents PDF/TXT| ST["Supabase Storage / Local Vault"]
    B -->|OCR, RAG & Risk| AI["AI Service (Python FastAPI)"]
    AI -->|Policy Clauses| KB["Indexed Policy Knowledge Base"]
```

### Technology Stack

| Layer | Technology | Role |
| --- | --- | --- |
| **Frontend** | Angular 19 (Standalone, Signals, Responsive CSS) | Role portals, live SSE sync, animations, mobile drawer |
| **Backend** | Java 21 + Spring Boot 3.4.3 + Spring Security | REST APIs, RBAC, HS256 JWT, SSE broker, CSV export |
| **Authentication** | Firebase Authentication (+ JWT sessions) | Role-aware sign-up, login, password reset |
| **Database** | Firebase Realtime Database | Real-time persistence for users, policies, claims, notifications |
| **Document Storage** | Supabase Storage (with local vault fallback) | Secure PDF/TXT claim document storage & proxy downloads |
| **AI Microservice** | Python FastAPI + `pypdf` | Document intelligence, RAG policy assistant, fraud risk scoring |

---

## Platform Modules

| # | Module | Key Capabilities |
| --- | --- | --- |
| **01** | **Authentication & Role Access** | Separate sign-up and sign-in for `CUSTOMER`, `EMPLOYEE` (Investigator), and `ADMIN`, JWT session security, password recovery, account profile |
| **02** | **Policy Management** | Motor, Health & Home policies; coverage limits, deductibles, exclusions, live validity checker with remaining days, term progress bars, Admin CRUD & status toggle |
| **03** | **Smart Claim Submission** | Active-policy & coverage-type checks, unique `INS-XXXX` ID generation, least-loaded investigator auto-assignment, PDF/TXT-only validation |
| **04** | **AI Document Intelligence** | Extracts policy numbers, invoice amounts, dates, and issuers from PDF/TXT documents; flags amount/date/policy discrepancies for human review |
| **05** | **AI Policy Assistant (RAG)** | Grounded Q&A over stored policy wording with section citations (e.g., `MTR-4.1`, `HLT-3.2`), guardrail when info is missing, live clause indexing for staff |
| **06** | **Duplicate & Risk Screening** | 5-point checks — duplicate records, similar descriptions, unusual amounts, document mismatch, and multiple submissions — generating an explainable 0–100 score |
| **07** | **Investigation Workbench** | Filterable claim queue, side-by-side OCR review, request extra documents, investigator reassignment, mandatory decision reasons, CSV export, printable AI reports |
| **08** | **Admin Analytics & Governance** | Live KPIs, real 6-month trend chart, claim status donut chart, risk mix, investigator workload, policy & user management |
| **09** | **Real-Time Notifications** | Targeted SSE delivery pushing confirmations, document requests, status updates, and decisions strictly to connected users in that claim |

---

## Project Structure

```text
InsureAI/
├── frontend/                  # Angular 19 web application (port 4200)
│   ├── public/logo.png        # Brand logo & favicon
│   ├── vercel.json            # Vercel SPA rewrite & output config
│   └── src/app/
│       ├── core/              # Auth, API, SSE Realtime, Toast, Guards
│       ├── shared/            # Shell, SVG Icons, Status Pills, Risk Ring
│       └── pages/             # Landing, Auth, Customer, Employee, Admin
├── backend/                   # Java 21 Spring Boot API (port 8080)
│   └── src/main/java/com/insureai/
│       ├── config/            # Security, CORS, App Properties
│       ├── controller/        # Auth, Policy, Claim, AI, Admin, Events, Health
│       ├── repository/        # Firebase Realtime Database adapter
│       ├── security/          # JWT + Firebase Auth client + filter
│       ├── service/           # AI client, Notifications, SSE broker
│       └── storage/           # Supabase Storage adapter (+ local fallback)
├── ai-service/                # Python FastAPI AI microservice (port 8001)
│   ├── main.py                # FastAPI endpoints
│   ├── policy_kb.json         # Indexed Motor, Health & Home policy clauses
│   └── services/              # document_ai.py, policy_rag.py, fraud_risk.py
├── .env.example               # Environment variables template
├── vercel.json                # Root Vercel deployment configuration
└── start-all.ps1              # One-command local launcher (Windows)
```

---

## Quick Start

### Prerequisites
- **Java 21** + Maven
- **Node.js 20+** & npm
- **Python 3.11+**

### One-Command Launch (Windows PowerShell)
```powershell
.\start-all.ps1
```

### Manual Launch (3 Terminals)

```powershell
# 1. Python AI Service (port 8001)
cd ai-service
pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8001 --reload

# 2. Spring Boot Backend (port 8080)
cd backend
mvn spring-boot:run

# 3. Angular Frontend (port 4200)
cd frontend
npm install
npm start
```

Open **http://localhost:4200** in your browser.

---

## Environment Configuration

Copy `.env.example` values into your runtime environment to configure cloud integrations:

```env
SERVER_PORT=8080
JWT_SECRET=change-this-secret-in-production
CORS_ALLOWED_ORIGINS=http://localhost:4200

FIREBASE_WEB_API_KEY=your_firebase_web_api_key
FIREBASE_DATABASE_URL=https://your-project-default-rtdb.firebaseio.com
FIREBASE_AUTH_TOKEN=

SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_KEY=your_supabase_service_key
SUPABASE_BUCKET=insureai-documents

AI_SERVICE_URL=http://127.0.0.1:8001
GEMINI_API_KEY=
OPENAI_API_KEY=
```

---

## Deployment

| Service | Recommended Host | Configuration |
| --- | --- | --- |
| **Frontend** (`frontend/`) | **Vercel** | Uses `vercel.json` (`dist/insureai-frontend/browser` + SPA rewrites) |
| **Backend** (`backend/`) | **Render / Railway** | Java 21 runtime; set `CORS_ALLOWED_ORIGINS` to your Vercel domain |
| **AI Service** (`ai-service/`) | **Render / Railway** | `uvicorn main:app --host 0.0.0.0 --port $PORT`; wire URL via `AI_SERVICE_URL` |

> **Important:** After deploying `backend/`, update `apiUrl` in `frontend/src/environments/environment.ts` to your live backend HTTPS URL and push to redeploy Vercel.

---

## Responsible AI & Security Notes

- **Human-in-the-loop:** Risk scores are decision-support signals, *not* proof of fraud. AI never automatically rejects a claim; final approvals and rejections require an authorized investigator with a mandatory written reason.
- **Role-based isolation:** Real-time SSE events, API endpoints, and routes strictly scope data to the authenticated user's role and claim relationships.
- **File validation:** Claim uploads accept `.pdf` and `.txt` documents only on both client and server.
- **Production hardening:** Lock down Firebase Realtime Database security rules, rotate `JWT_SECRET`, and restrict API key domains before public production launch.
