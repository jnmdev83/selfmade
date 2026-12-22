# Permissions & Access Control Matrix

All permissions are enforced **on the server** inside service-layer guards (`apps/api`). Clients never control access decisions.

## 1. Global Rules
1. **Age Gate (18+)**: Registration and account activation require `dateOfBirth` >= 18 years before creation date and recorded DPDP consent.
2. **Ownership Default**: Every user may read/modify only resources they own unless a higher role + explicit permission grants access.
3. **Paid Video Rule**:
   - `provider = YOUTUBE` is permitted **only** for free lessons (`isFreePreview = true` or `course.priceInr = 0`) and is never placed behind a payment check.
   - `provider = MUX` playback tokens are issued **only** when the user has an `ACTIVE` enrolment for the course, or is the course's educator, an assigned Quality Manager, or an Admin.
4. **30-Day Journal Privacy Rule**: Journal entries with `tradeDate` within the last 30 days remain strictly `PRIVATE` to the student (`isSharedWithEducator` cannot be enabled until 30 days have elapsed).
5. **No Profit Ranking / No Stock Tips**: No endpoint exposes profit-based leaderboards, live market feeds, or personalised buy/sell calls.

## 2. Role Capabilities Matrix

| Domain / Resource | Visitor (Unauthenticated) | Student | Educator | Quality Manager | Admin |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Public catalogue & style guide** | Read published courses, verified educator profiles, legal pages, demo 30d+ chart exercise | Read | Read | Read | Read |
| **Account & profile** | Register (18+), verify email, login, reset password | Read/update own profile, export/delete own data | Same as Student | Same as Student | Read/search/suspend any user, manage roles |
| **Educator application & profile** | — | Apply to become educator (submit bio, experience, SEBI disclosures, docs) | Edit own draft/approved profile; badge shown only when `VERIFIED` | Review applications, request changes, verify or reject | Everything QM can do + override/suspend |
| **Course authoring** | — | — | Create/edit/submit own courses (`DRAFT`, `CHANGES_REQUESTED`), upload Mux video, set YouTube ID for free lessons | View submitted courses; cannot edit educator content | Create/edit official courses (`isOfficial = true`); manage all courses & feature flags |
| **Course quality review** | — | — | Respond to change requests & resubmit | Claim review, audit curriculum/assessments, `UNDER_REVIEW → CHANGES_REQUESTED / APPROVED / PUBLISHED` | Same as QM + `SUSPENDED` / `featured` |
| **Enrolment & progress** | — | Enrol in free/paid courses; track own progress, resume timestamps, private notes | View aggregate progress & submissions of students enrolled in **own** courses | View anonymised/audit metrics during course review | View all enrolments & progress |
| **Paid video playback** | Denied (401) | Signed Mux token if `ACTIVE` enrolment exists | Signed Mux token for **own** courses | Signed Mux token for courses under review | Signed Mux token for any course |
| **Live classes** | Denied | View schedule & join link only if enrolled; mark attendance; view recording | Schedule/update/cancel classes for **own** courses; upload recording & notes; take attendance | Audit class notes/recordings for reviewed courses | Manage any live class |
| **Assignments & quizzes** | Denied | Submit/edit before deadline; take timed quizzes (server timer); view own marks & margin notes | Create assignments/quizzes for **own** courses; grade submissions with rubric; request resubmission | Audit rubric grading & educator feedback quality | Manage any assessment |
| **Trading journal & practice lab** | Homepage 30d+ demo exercise only | Full CRUD on own journal & practice attempts; share entries **older than 30 days** with course educator | View journal entries explicitly shared by enrolled students (only entries > 30 days old) | Audit practice exercises | View system-wide non-private analytics |
| **Certificates** | Public verify endpoint by `certificateCode` | View/download own earned certificates | View certificates issued for own courses | Audit certificate eligibility rules | Issue/revoke certificates |
| **Payments, refunds & payouts** | — | Create order for self; view own orders/receipts; request refund | View own revenue ledger (gross, fee, refunds, net, payouts) | — | View all orders/payments/webhooks; issue refunds; configure revenue share, GST/TDS settings; execute payouts |
| **Community & moderation** | Read public course FAQ only | Post/reply/like in enrolled courses; report stock tips or abuse | Moderate discussions in **own** courses (pin/resolve/hide stock tips) | Review flagged educational issues | Full moderation, resolve reports, suspend accounts |
| **Admin settings & audit logs** | — | — | — | Read review-scoped audit events | Manage categories, platform settings, KPIs, full immutable audit logs |
