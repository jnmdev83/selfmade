# Architecture & System Design

## 1. Overview
This platform delivers practical Indian stock market education around the core loop **Learn → Practise → Review → Improve**. It is structured as a plain-JavaScript monorepo with strict separation between presentation (`apps/web`), domain APIs (`apps/api`), database schema & migrations (`packages/database`), and shared constants/validation schemas (`packages/shared`).

> **Non-negotiable platform rules**
> - Plain JavaScript (`.js`, `.jsx`) everywhere; zero TypeScript.
> - Paid video lessons use **Mux** signed playback tokens issued only after verifying active enrolment; free lessons may embed **YouTube** (`youtube_id`) and are never gated behind payment.
> - All securities price data shown in lessons, charts, practice exercises, and shared journals is **at least 30 days old**. No live market feeds, stock tips, price predictions, profit claims, or real order execution.
> - All users must be **18 years or older** and record explicit consent in line with India's Digital Personal Data Protection (DPDP) Act.

## 2. Project Layout (Separate Frontend & Backend)
```text
/
├── backend/                # Standalone Node.js + Express + Prisma API server (Port 4000)
│   ├── config/             # env, db singleton, shared domain constants
│   ├── middleware/         # auth/RBAC, Zod validation, security/CSRF/rate-limit, errors
│   ├── modules/            # Feature modules (routes, controller, service, repository)
│   ├── prisma/             # schema.prisma, migrations, seed.js
│   ├── services/           # audit, email, S3/local-signed storage
│   ├── tests/              # unit & PostgreSQL integration tests
│   └── server.js
├── frontend/               # Standalone Next.js App Router web app (Port 3000, JS/.jsx, CSS Modules)
│   └── src/
│       ├── app/            # Routes & pages
│       ├── components/     # TopBar, LoopBar, Practice Desk UI
│       ├── config/         # Domain constants
│       ├── lib/            # API client & AuthProvider
│       └── styles/         # Shared CSS Module tokens & desk patterns
└── docs/
    ├── architecture.md     # System architecture & ER diagram
    ├── permissions.md      # Role & resource ownership matrix
    └── api.md              # REST API contract across all modules
```

## 3. Backend Module Architecture (`backend/`)
Every feature module follows a strict four-layer pattern:
1. **`*.routes.js`**: Express router, rate limiting, auth/role middleware, Zod request validation (`body`, `query`, `params`), CSRF protection on state-changing cookie routes.
2. **`*.controller.js`**: Extracts validated input and authenticated actor (`req.user`), calls service, formats HTTP status & JSON response.
3. **`*.service.js`**: Business rules, ownership enforcement, state-machine transitions, transactions, JSDoc documentation on every exported service function, audit log emission.
4. **`*.repository.js`**: Prisma queries scoped with `deletedAt: null` and explicit projections.

### Feature Modules
- `auth` — registration (18+ verification + DPDP consent), email verification, login, rotating HTTP-only refresh token cookies, password reset, logout, account deletion.
- `users` — user profiles, notification preferences, role inspection, DPDP data export/erasure.
- `educators` — educator application, profile, KYC/SEBI disclosure details, verification state machine, verified roster.
- `quality` — Quality Manager review queues for educator applications, courses, assessments, and feedback audits.
- `courses` — categories, courses, official programmes, modules, lessons, resources, prerequisites, course state machine (`DRAFT → SUBMITTED → UNDER_REVIEW → CHANGES_REQUESTED / APPROVED → PUBLISHED / SUSPENDED`), PostgreSQL full-text/trigram search.
- `video` — `VideoProvider` abstraction (`MuxProvider` with signed playback JWTs & direct upload URLs for paid lessons; `YouTubeProvider` metadata & unauthenticated embed IDs for free lessons).
- `enrolments` — free & paid enrolments, lesson progress, resume timestamp, private student notes.
- `payments` — Razorpay order creation, signature verification, idempotent webhook ingestion (`webhook_events` unique `event_id` inside DB transactions), refunds, configurable GST/TDS metadata, educator commission & payout ledger (Razorpay Route planned).
- `live` — scheduled Google Meet / Zoom sessions, capacity, attendance, recordings, session notes, reminders.
- `assessments` — assignments (8 formats), submissions, attachments (S3 signed upload/download URLs), rubric evaluations (default 5 × 20 marks), resubmissions, timed server-authoritative quizzes, question banks, automatic & manual grading.
- `practice` — 30-day-old historical market charts (Lightweight Charts), chart exercises, simulated trades, trading journal (entries dated within 30 days forced private), journal analytics (always labelled self-reported & unverified).
- `performance` — student mastery across 7 dimensions (no profit leaderboards), basic & practical certificates with public verification codes.
- `community` — course discussions, replies, likes, attachments, resolved answers, stock-tip moderation & abuse reports.
- `notifications` — in-app inbox, SMTP email dispatch, per-channel user preferences.
- `admin` — KPIs, user/educator suspension, featured courses, category & revenue-share settings, refunds, payouts, moderation queue, audit logs.

## 4. Security & Compliance Controls
- **Authentication**: Short-lived JWT access tokens (15m) + rotating opaque refresh tokens stored hashed in PostgreSQL (`refresh_tokens` / session family with reuse detection) inside `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookies.
- **CSRF**: Double-submit or custom header + `Origin`/`Referer` check on cookie-authenticated refresh/logout endpoints.
- **Authorization**: Server-side RBAC + resource ownership checks in every service method (e.g., student sees only own journal, notes, submissions, orders; educator sees only their courses, live classes, and enrolled students' non-private work).
- **Uploads**: Pre-signed S3 URLs with MIME allowlist, file size caps, and private object ACLs (served only via short-lived signed download URLs after ownership check).
- **Compliance**:
  - `isHistoricalDataCompliant()` enforced at API and seed level (`date <= now - 30 days`).
  - Trading journal entries with `tradeDate > now - 30 days` cannot be shared with educators or community.
  - Certificates carry explicit statement: *"Completion certificate for educational purposes only; not a professional or regulatory qualification."*
  - Immutable `audit_logs` on role changes, approvals, suspensions, refunds, payouts, and deletions.

## 5. Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    users ||--|| profiles : has
    users ||--o{ user_roles : holds
    roles ||--o{ user_roles : assigned
    users ||--o| educator_profiles : applies_as
    educator_profiles ||--o{ educator_verifications : audited_by
    users ||--o{ consent_records : signs
    users ||--o{ refresh_tokens : authenticates

    categories ||--o{ courses : classifies
    users ||--o{ courses : teaches
    courses ||--o{ modules : contains
    modules ||--o{ lessons : contains
    lessons ||--o| videos : backed_by
    lessons ||--o{ lesson_resources : attaches
    courses ||--o{ course_prerequisites : requires

    users ||--o{ enrolments : purchases
    courses ||--o{ enrolments : grants
    enrolments ||--o{ lesson_progress : tracks
    users ||--o{ lesson_notes : writes
    lessons ||--o{ lesson_notes : annotates

    courses ||--o{ live_sessions : schedules
    live_sessions ||--o{ session_attendance : records
    live_sessions ||--o{ session_recordings : archives

    courses ||--o{ assignments : defines
    assignments ||--o{ submissions : receives
    submissions ||--o{ submission_attachments : includes
    submissions ||--o{ evaluations : graded_by
    rubrics ||--o{ rubric_scores : structures
    evaluations ||--o{ rubric_scores : scores

    courses ||--o{ quizzes : tests
    quizzes ||--o{ quiz_questions : contains
    quiz_questions ||--o{ quiz_options : offers
    quizzes ||--o{ quiz_attempts : taken_in
    quiz_attempts ||--o{ quiz_answers : answers

    users ||--o{ journal_entries : logs
    journal_entries ||--o{ journal_attachments : attaches
    courses ||--o{ exercises : includes
    exercises ||--o{ practice_attempts : practised_in

    users ||--o{ orders : places
    orders ||--o{ payments : settled_by
    payments ||--o{ refunds : reversed_by
    payments ||--o{ commissions : splits
    commissions ||--o{ educator_earnings : credits
    payouts ||--o{ educator_earnings : settles

    courses ||--o{ discussions : hosts
    discussions ||--o{ discussion_replies : threads
    discussions ||--o{ discussion_likes : liked_by
    discussions ||--o{ discussion_attachments : attaches
    users ||--o{ reports : files
    courses ||--o{ reviews : rated_in
    users ||--o{ notifications : receives
    users ||--|| notification_preferences : configures
    users ||--o{ certificates : earns
    users ||--o{ audit_logs : triggers
```
