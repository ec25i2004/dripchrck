# DripCheck

> **"Does this fit actually go hard?"**

DripCheck is a full-stack, mobile-first AI fashion styling, outfit evaluation, digital wardrobe, and social fashion platform built for Gen Z.

## Current Implementation Status (Phased Build)

This repository follows the staged build plan in the specification:

- **Phase 1 — Core MVP (Implemented & Tested):**
  - Authentication (Registration, Login, Logout, Password Reset flow, JWT Bearer auth + bcrypt password hashing)
  - Onboarding & User Profiles (Profile photo upload, username/display name, preferred aesthetics, optional style preferences, skip support, privacy toggle, account deletion)
  - **Drip Check — AI Outfit Analysis**:
    - Full-body photo upload with preview, replace, remove, magic-byte/MIME validation, size limits, and automatic safe image normalization
    - Occasion selection (`College`, `Date`, `Wedding`, `Party`, `Interview`, `Fest`, `Casual Hangout`, `Travel`)
    - Aesthetic selection (`Streetwear`, `Minimalist`, `Old Money`, `Korean`, `Casual`, `Y2K`, `Smart Casual`)
    - **Structured, Explainable Drip Score (out of 10)** computed deterministically by backend scoring logic from structured rubric signals (`Colour Harmony`, `Occasion Match`, `Aesthetic Match`, `Fit & Proportions`, `Accessories`)
    - OpenAI Vision (`gpt-4o-mini` / configurable `OPENAI_VISION_MODEL`) integration via secure backend endpoint, plus a **clearly-labeled Demo/Heuristic Analyzer** fallback when `OPENAI_API_KEY` is not configured
    - Detailed feedback: *What's Working*, *Needs Work*, *Quick Fixes*, *Potential Improved Score*, *Accessory Suggestions*, *Grooming Suggestions*, *Outfit Explanation*, and uncertainty/visibility notices
    - Save/unsave analyses & view Drip Check history
- **Phase 2 — Wardrobe Intelligence (Implemented & Tested):**
  - **AI Wardrobe Management (`/wardrobe`):** Upload clothing photos across 9 categories (`T-shirts`, `Shirts`, `Trousers`, `Jeans`, `Cargo pants`, `Jackets`, `Hoodies`, `Footwear`, `Accessories`), automatic category/colour/style/formality/aesthetic tagging, inline tag editing, search/filtering, and image cleanup on delete
  - **Fit Roulette (`/fit-roulette`):** Weighted outfit combinations strictly from owned wardrobe items, compatibility filtering, item replacement/removal, saved outfits (`SavedOutfit`), and one-click **Send to Drip Check** collage evaluation
  - **Improve My Fit:** Interactive upgrade prompts on any Drip Check (`Make it more streetwear`, `Make it more formal`, `Make it cleaner`, `Make it trendier`, `Make it more suitable for a date`, `Suggest alternatives using my wardrobe`, or custom requests) grounded in owned wardrobe items
  - **Wardrobe Gap Analysis:** Category variety breakdown, potential combination count, suggested high-impact additions, and an explicitly-labeled **estimated** completeness percentage
- **Phase 3 — Community (Implemented & Tested):**
  - **Community Feed (`/community` & `/community/[id]`):** Publish outfit photos directly or straight from any saved Drip Check, optional AI Drip Score display, filter by Occasion/Aesthetic/Saved, Like, and Save
  - **Structured Community Voting:** One vote per user per post (`Fire 🔥` or `Needs Work ⚡`) with structured constructive reasons (`Colours clash.`, `Wrong footwear.`, `Doesn't fit occasion.`, `Doesn't fit aesthetic.`, `Poor layering.`), keeping community reactions strictly separate from AI Drip Scores
  - **Public Profiles & Safety (`/users/[username]`):** Respects account privacy toggles, displays published outfits & received likes, supports User Blocking/Unblocking, Post Reporting (with automatic hiding at moderation threshold), and rate-limited anti-spam protections
- **Phase 4 — Competition (Implemented & Tested):**
  - **Drip Duel (`Fit A vs Fit B`):** Launch outfit comparison polls with occasion, aesthetic, and optional closing deadline; vote once per user (`409` duplicate prevention), inspect live percentage splits, and close/delete owned duels
  - **Dripfluencer Creator Rankings (`/dripfluencer`):** Four transparent leaderboards (`Weekly Dripfluencers`, `All-Time Legends`, `Aesthetic Rankings`, `Rising Dripfluencers`), featured creator spotlights, automated achievement badges (`First Fit Drop`, `Crowd Favorite`, `Drip Icon`, `Fire Magnet`, `Duel Host`, `Style Chameleon`), and anti-fraud protections (self-likes & duplicate likes excluded from leaderboard scoring)
- **Phase 5 — Growth (Implemented & Tested):**
  - **AI Chat Assistant (`/stylist`):** Conversational stylist backed by owned `WardrobeItem` context, preferred aesthetics, optional linked Drip Checks, and persistent conversation history (`AIChatConversation` / `AIChatMessage`)
  - **Notifications:** Event-driven notifications for Community likes, Fire/Needs Work votes, Drip Duel votes, and unlocked achievement badges (`GET /api/notifications`, unread counter, mark-read)
  - **Monetization Architecture (`GET /api/monetization/overview`):** Tier & entitlement blueprint for Free, Pro, and Partner streams (`Requires Payment Integration` clearly marked—no fake paid flows)

---

## Tech Stack

- **Frontend:** Next.js (App Router), React, TypeScript, Tailwind CSS
- **Backend:** Python, FastAPI, SQLAlchemy ORM, Alembic migrations, SlowAPI / in-memory rate limiting, Pillow image validation
- **Database:** PostgreSQL (Docker / Production) with SQLite local development fallback
- **AI:** OpenAI Vision API (structured JSON schema output) + deterministic scoring engine

---

## Environment Variables

Copy `.env.example` to `backend/.env` (and `.env` at the root if using Docker Compose):

| Variable | Description | Default |
|---|---|---|
| `APP_ENV` | `development` or `production` | `development` |
| `SECRET_KEY` | JWT signing key (change in production!) | dev fallback in `.env.example` |
| `DATABASE_URL` | PostgreSQL URL or SQLite URL | `sqlite:///./dripcheck_dev.db` |
| `OPENAI_API_KEY` | OpenAI API key for live Vision analysis | *(empty → uses labeled Demo/Heuristic mode)* |
| `OPENAI_VISION_MODEL` | Vision-capable OpenAI model | `gpt-4o-mini` |
| `ALLOW_DEMO_AI_FALLBACK` | Allow labeled heuristic fallback when `OPENAI_API_KEY` is unset | `true` |
| `UPLOAD_DIR` | Local validated upload directory | `./uploads` |
| `MAX_UPLOAD_MB` | Max image upload size in MB | `10` |
| `CORS_ORIGINS` | Comma-separated allowed frontend origins | `http://localhost:3000` |
| `NEXT_PUBLIC_API_URL` | Backend base URL for Next.js frontend | `http://localhost:8000` |

---

## Local Development Setup

### 1. Backend (FastAPI)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy ..\.env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

API docs will be available at `http://localhost:8000/docs`.

### 2. Frontend (Next.js)

```powershell
cd frontend
npm install
copy .env.local.example .env.local
npm run dev
```

Open `http://localhost:3000`.

### 3. Docker Compose (PostgreSQL + Backend + Frontend)

```bash
cp .env.example .env
docker compose up --build
```

---

## Running Tests

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
pytest -v
```
