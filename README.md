# Practice Desk — Stock Market Education Platform

Plain-JavaScript web platform for practical Indian stock market education around the loop **Learn → Practise → Review → Improve**.

## Project Structure

```text
selfmade/
├── backend/          ← Standalone Express + Prisma REST API (Port 4000)
│   ├── config/       ← Environment, Prisma client singleton, domain constants
│   ├── middleware/   ← Auth/RBAC, Zod validation, CSRF/rate limits, errors
│   ├── modules/      ← Feature modules (routes, controller, service, repository)
│   ├── prisma/       ← PostgreSQL schema, migrations, seed script
│   ├── services/     ← Audit log, SMTP email, S3/local-signed file storage
│   ├── tests/        ← Unit & integration tests
│   └── server.js
├── frontend/         ← Standalone Next.js App Router app (Port 3000)
│   └── src/
│       ├── app/      ← Pages & routes (.jsx)
│       ├── components/
│       ├── config/
│       ├── lib/      ← API client & AuthContext
│       └── styles/   ← CSS Modules (Practice Desk design tokens)
└── docs/             ← Architecture + ER diagram, permissions matrix, API spec
```

## Running Locally

### 1. Backend (`http://localhost:4000`)
```powershell
cd backend
copy .env.example .env   # set DATABASE_URL to your PostgreSQL database
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
npm run dev
```
Health check: `http://localhost:4000/api/v1/health`

### 2. Frontend (`http://localhost:3000`)
```powershell
cd frontend
copy .env.example .env.local
npm install
npm run dev
```
Style guide: `http://localhost:3000/style`
