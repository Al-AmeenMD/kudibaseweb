# KudiBase

A full-stack shop management web application for small businesses. Features POS sales recording, inventory tracking, debt management, receipt generation, and multi-user access with role-based permissions.

Built with **React**, **Express**, **Prisma**, and **Supabase Auth**. Designed for per-business deployment.

---

## Features

- **Point of Sale (POS)** — Quick product search, cart management, multiple payment methods (Cash, Transfer, POS, Pay Later)
- **Inventory Management** — Product catalog with SKU tracking, stock movements (IN/OUT/ADJUST), low stock alerts
- **Debt Tracking** — Record customer debts, partial payments, WhatsApp reminder links
- **Receipt Generation** — Auto-generated receipt numbers, printable receipt view
- **Sales Records** — Filterable sales history with date range and payment method filters
- **Admin Panel** — User management (create staff, assign roles, activate/deactivate accounts)
- **Business Profile** — Configurable business info, bank details, custom reminder templates
- **Offline Support** — IndexedDB-backed offline mode with background sync
- **Password Reset** — Supabase-powered forgot password and reset flow
- **Role-Based Access** — ADMIN and STAFF roles with scoped data access
- **Mobile Responsive** — Optimized for desktop and mobile use

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, Tailwind CSS, React Router, TanStack Query |
| Backend | Node.js, Express, Prisma ORM |
| Database | PostgreSQL (via Supabase) |
| Auth | Supabase Auth (server-side admin SDK + client-side sessions) |
| Offline | IndexedDB (idb) |

## Project Structure

```
KudiBaseWeb/
├── backend/
│   ├── prisma/          # Schema, migrations, seed script
│   ├── src/
│   │   ├── lib/         # Supabase admin client, DB connection
│   │   ├── middleware/   # Auth middleware (token verification + cache)
│   │   ├── routes/      # API routes (auth, sales, products, debts, etc.)
│   │   └── validation/  # Zod request validation schemas
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/  # Reusable UI components
│   │   ├── hooks/       # useAuth, useOnlineStatus
│   │   ├── lib/         # API client, Supabase client, offline DB
│   │   ├── pages/       # All page components
│   │   ├── routes/      # AuthProvider, ProtectedRoute, AdminRoute
│   │   └── layout/      # App shell layout
│   └── package.json
└── README.md
```

## Getting Started

### Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) project (free tier works)

### 1. Clone the repo

```bash
git clone https://github.com/YOUR_USERNAME/KudiBaseWeb.git
cd KudiBaseWeb
```

### 2. Backend Setup

```bash
cd backend
cp .env.example .env
npm install
```

Edit `.env` with your Supabase credentials:

```env
PORT=4000
DATABASE_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres.[PROJECT_REF]:[PASSWORD]@aws-[REGION].pooler.supabase.com:5432/postgres"
SUPABASE_URL="https://[PROJECT_REF].supabase.co"
SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"
```

Push the schema and seed the database:

```bash
npx prisma db push
npx prisma db seed
```

Start the dev server:

```bash
npm run dev
```

### 3. Frontend Setup

```bash
cd frontend
cp .env.example .env
npm install
```

Edit `.env`:

```env
VITE_API_URL=http://localhost:4000
VITE_SUPABASE_URL=https://[PROJECT_REF].supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

Start the dev server:

```bash
npm run dev
```

### 4. First-Time Setup

1. Open the app at `http://localhost:5173`
2. Click **"Set up your account"** on the login page
3. Register — the first user automatically becomes **ADMIN**
4. After setup, registration is locked. Create staff accounts from the **Admin** panel.

## Demo Credentials

If you seeded the database:

| Email | Password | Role |
|-------|----------|------|
| `admin@kudibase.local` | `Demo1234` | ADMIN |

## Deployment

KudiBase uses a **per-business deployment** model. Each business gets its own instance with a separate Supabase project.

1. Create a new Supabase project
2. Deploy the backend (Railway, Render, or VPS)
3. Deploy the frontend (Vercel, Netlify, or same VPS)
4. Configure `.env` files with the new Supabase credentials
5. First user to register becomes the admin

## API Endpoints

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| GET | `/api/auth/setup-status` | No | Check if initial setup is needed |
| POST | `/api/auth/register` | No | Register (first-time setup only) |
| POST | `/api/auth/login` | No | Login |
| GET | `/api/auth/me` | Yes | Get current user |
| GET | `/api/products` | Yes | List products |
| POST | `/api/products` | Admin | Create product |
| POST | `/api/sales` | Yes | Record a sale |
| GET | `/api/sales` | Yes | List sales |
| GET | `/api/debts` | Yes | List debts |
| POST | `/api/debts/:id/payments` | Yes | Record debt payment |
| GET | `/api/reports/dashboard` | Yes | Dashboard stats |

## License

MIT
