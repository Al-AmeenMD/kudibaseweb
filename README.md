# KudiBase Web (Phase 0)

Monorepo structure:
- `backend/` Express + Prisma (empty schema)
- `frontend/` Vite React + Tailwind + React Router

## Demo credentials

Email: `admin@kudibase.local`  
Password: `Demo1234`

## Backend

```bash
cd backend
cp .env.example .env
npm install
npm run prisma:generate
npm run prisma:migrate -- --name init
npm run seed
npm run dev
```

Health check: `GET http://localhost:4000/health` -> `OK`

## Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```

Vite dev server will print the local URL.

## Setup notes

- Ensure PostgreSQL is running and `DATABASE_URL` is valid.
- Set `JWT_SECRET` in `backend/.env`.

## Screenshots

- Dashboard (placeholder)
- Inventory (placeholder)
- Sales POS (placeholder)
- Receipts (placeholder)
