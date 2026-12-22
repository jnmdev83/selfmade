# REST API Specification (`/api/v1`)

All request bodies, query parameters, and path params are validated with **Zod**.
Authentication uses `Authorization: Bearer <accessToken>` plus an `HttpOnly` rotating refresh token cookie (`sm_refresh`).

## 1. Auth & Identity (`/auth`, `/users`)
- `POST /api/v1/auth/register` — Register user (enforces 18+ DOB, password strength, DPDP consent).
- `POST /api/v1/auth/verify-email` — Verify email with signed token.
- `POST /api/v1/auth/login` — Issue access JWT + rotating refresh cookie.
- `POST /api/v1/auth/refresh` — Rotate refresh token cookie and return fresh access JWT (CSRF-checked).
- `POST /api/v1/auth/logout` — Revoke current refresh token family and clear cookie.
- `POST /api/v1/auth/forgot-password` — Send password reset email.
- `POST /api/v1/auth/reset-password` — Reset password using single-use token.
- `GET /api/v1/users/me` — Get current user, roles, profile, notification preferences.
- `PATCH /api/v1/users/me` — Update profile fields (name, bio, city, languages, avatar).
- `DELETE /api/v1/users/me` — Request DPDP soft-deletion / anonymisation.
- `GET /api/v1/users/me/export` — Export personal data snapshot (DPDP).

## 2. Educators & Quality Review (`/educators`, `/quality`)
- `GET /api/v1/educators` — Public list of verified educators with filters (specialisation, language, rating).
- `GET /api/v1/educators/:id` — Public verified educator profile & published programmes.
- `POST /api/v1/educators/apply` — Student applies to become educator (experience, SEBI registration if any, disclosures, signed S3 document keys).
- `GET /api/v1/educators/me/profile` — Educator's own profile & verification status.
- `PATCH /api/v1/educators/me/profile` — Update educator profile details.
- `GET /api/v1/educators/me/overview` — Educator overview KPIs (students, pending grading, upcoming classes, net revenue).
- `GET /api/v1/educators/me/students` — Enrolled students, progress, pending work, shared (>30d) journals.
- `GET /api/v1/quality/educator-applications` — `[QM, Admin]` List pending/under-review educator applications.
- `POST /api/v1/quality/educator-applications/:id/decision` — `[QM, Admin]` Approve (`VERIFIED`), request changes, or reject with notes.
- `GET /api/v1/quality/courses` — `[QM, Admin]` List submitted / under-review courses.
- `POST /api/v1/quality/courses/:id/decision` — `[QM, Admin]` Move course to `UNDER_REVIEW`, `CHANGES_REQUESTED`, `APPROVED`, or `PUBLISHED`.
- `GET /api/v1/quality/evaluations` — `[QM, Admin]` Audit educator grading & feedback samples.

## 3. Courses, Curriculum & Search (`/courses`, `/categories`, `/search`)
- `GET /api/v1/categories` — List course categories.
- `GET /api/v1/courses` — Public catalogue with filters (`level`, `style`, `format`, `minPrice`, `maxPrice`, `educatorId`, `minRating`, `category`, `sort`, `page`, `limit`).
- `GET /api/v1/courses/:slug` — Public programme detail (objectives, prerequisites, syllabus shape, assignments summary, educator, refund policy, verified reviews).
- `POST /api/v1/courses` — `[Educator, Admin]` Create draft course (Admin can mark `isOfficial: true`).
- `PATCH /api/v1/courses/:id` — `[Educator (owner), Admin]` Update draft/changes-requested course metadata.
- `POST /api/v1/courses/:id/submit` — `[Educator (owner)]` Submit course for quality review.
- `POST /api/v1/courses/:id/modules` — `[Educator (owner), Admin]` Create/reorder modules.
- `PATCH /api/v1/modules/:id` / `DELETE /api/v1/modules/:id` — Manage module.
- `POST /api/v1/modules/:id/lessons` — `[Educator (owner), Admin]` Create/reorder lessons & prerequisites.
- `PATCH /api/v1/lessons/:id` / `DELETE /api/v1/lessons/:id` — Manage lesson & attachments.
- `GET /api/v1/search` — PostgreSQL full-text search across courses, educators, topics, lessons, and categories.

## 4. Video, Files & Learning (`/video`, `/files`, `/learning`)
- `POST /api/v1/video/mux/upload-url` — `[Educator, Admin]` Create Mux direct upload URL for a paid lesson.
- `POST /api/v1/video/webhooks/mux` — Mux asset ready/errored webhook.
- `GET /api/v1/lessons/:id/playback` — Issue signed Mux playback token (if enrolled/owner/QM/Admin) OR return unauthenticated YouTube ID for free lessons only.
- `POST /api/v1/files/presign-upload` — Issue S3 pre-signed upload URL (validated MIME & size).
- `GET /api/v1/files/:key/presign-download` — Issue short-lived S3 download URL after ownership/enrolment check.
- `GET /api/v1/learning/home` — Student ordered agenda (next lesson, due assignments, upcoming live class, unread educator feedback, streak).
- `GET /api/v1/learning/courses` — Enrolled courses with module completion and resume pointer.
- `POST /api/v1/enrolments/free` — Enrol in a free programme immediately.
- `PUT /api/v1/lessons/:id/progress` — Save playback timestamp (`lastPositionSec`) and/or mark lesson complete.
- `GET /api/v1/lessons/:id/notes` / `PUT /api/v1/lessons/:id/notes` — Private student notes for a lesson.

## 5. Payments, Refunds & Revenue (`/payments`, `/educators/me/revenue`)
- `POST /api/v1/payments/orders` — Create Razorpay order on server for a paid course.
- `POST /api/v1/payments/verify` — Verify Razorpay checkout signature and return order status.
- `POST /api/v1/payments/webhooks/razorpay` — Idempotent webhook handler (verifies HMAC signature, records `webhook_events.eventId`, creates enrolment & commission inside DB transaction).
- `GET /api/v1/payments/my-orders` — Student payment & receipt history.
- `POST /api/v1/payments/refunds` — `[Admin]` Process Razorpay refund, update enrolment & educator earnings inside transaction.
- `GET /api/v1/educators/me/revenue` — `[Educator]` Gross sales, platform fee, refunds, net earnings, pending/paid payouts.

## 6. Live Classes (`/live-sessions`)
- `GET /api/v1/courses/:courseId/live-sessions` — List sessions for course (join link only returned to enrolled students / educator / admin).
- `POST /api/v1/courses/:courseId/live-sessions` — `[Educator (owner), Admin]` Schedule live class (Google Meet / Zoom link, capacity, agenda).
- `PATCH /api/v1/live-sessions/:id` — Update schedule, recording URL, or session notes.
- `POST /api/v1/live-sessions/:id/attendance` — Record attendance & reminders.

## 7. Assignments, Quizzes & Grading (`/assignments`, `/submissions`, `/quizzes`)
- `POST /api/v1/courses/:courseId/assignments` — `[Educator (owner), Admin]` Create assignment (8 supported formats, deadline, rubric, resubmission rule).
- `GET /api/v1/courses/:courseId/assignments` — List assignments for enrolled student or educator.
- `POST /api/v1/assignments/:id/submissions` — `[Student (enrolled)]` Submit or edit work before deadline (or resubmit when permitted).
- `GET /api/v1/educators/me/grading-queue` — `[Educator]` Filter pending submissions.
- `POST /api/v1/submissions/:id/evaluate` — `[Educator (owner)]` Save rubric scores (default 5 × 20), margin comments, status (`GRADED` / `RESUBMIT_REQUESTED`), publish feedback.
- `POST /api/v1/courses/:courseId/quizzes` — `[Educator (owner), Admin]` Create quiz, questions, options, time limit, pass mark.
- `POST /api/v1/quizzes/:id/attempts` — `[Student (enrolled)]` Start server-timed quiz attempt.
- `POST /api/v1/quiz-attempts/:id/submit` — `[Student (owner)]` Submit answers before server deadline; auto-grade objective items & queue descriptive items.
- `POST /api/v1/quiz-attempts/:id/grade` — `[Educator (owner)]` Grade descriptive quiz answers.

## 8. Practice Lab, Journal, Performance & Certificates (`/practice`, `/journal`, `/performance`, `/certificates`)
- `GET /api/v1/practice/market-data` — Serve 30-day+ historical OHLCV candles for Lightweight Charts (`isHistoricalDataCompliant` enforced).
- `GET /api/v1/practice/exercises` / `POST /api/v1/practice/exercises/:id/attempt` — Fetch chart exercises and record student setups/simulated trades.
- `GET /api/v1/journal` / `POST /api/v1/journal` / `PATCH /api/v1/journal/:id` / `DELETE /api/v1/journal/:id` — Student trading journal CRUD + analytics (`self-reported & unverified` label; entries < 30 days locked private).
- `GET /api/v1/performance/me` — Mastery across 7 competencies (never ranked by profit).
- `GET /api/v1/certificates/me` — Earned certificates.
- `GET /api/v1/certificates/verify/:code` — Public certificate verification endpoint.

## 9. Community, Notifications & Admin (`/discussions`, `/notifications`, `/admin`)
- `GET /api/v1/courses/:courseId/discussions` / `POST /api/v1/courses/:courseId/discussions` — Course Q&A threads (filters stock tips).
- `POST /api/v1/discussions/:id/replies` / `POST /api/v1/discussions/:id/like` / `POST /api/v1/discussions/:id/resolve` — Thread actions.
- `POST /api/v1/reports` — Report stock tips or policy violations.
- `GET /api/v1/notifications` / `PATCH /api/v1/notifications/:id/read` / `PUT /api/v1/notifications/preferences` — In-app & email alerts.
- `GET /api/v1/admin/kpis` — `[Admin]` Platform KPIs & growth/completion charts.
- `GET /api/v1/admin/users` / `PATCH /api/v1/admin/users/:id/status` — `[Admin]` Search & suspend/reinstate accounts.
- `POST /api/v1/admin/categories` / `PATCH /api/v1/admin/settings` — `[Admin]` Categories, revenue share, GST/TDS config.
- `POST /api/v1/admin/payouts` — `[Admin]` Record/execute educator payouts.
- `GET /api/v1/admin/audit-logs` — `[Admin]` Query immutable audit trail.
