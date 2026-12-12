# Backend (NestJS + PostgreSQL)

## Run
1. `npm install`
2. Copy `.env.example` to `.env` and fill in `DATABASE_URL` (Neon connection string) and `JWT_SECRET`.
3. `npm run start:dev`
4. Open http://localhost:3000/health, which should return `{"status":"ok"}`.

## Endpoints
| Method | Path | Auth | Body |
|---|---|---|---|
| GET | /health | no | |
| POST | /auth/register | no | `{email, password}` (min 8 chars) |
| POST | /auth/login | no | `{email, password}` |
| GET | /profile | Bearer token | |
| PUT | /profile | Bearer token | JSON object, string values only |
