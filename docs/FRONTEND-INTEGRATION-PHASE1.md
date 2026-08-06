# Frontend integration — Phase 1

Mirror of backend [FRONTEND-INTEGRATION-PHASE1.md](../backend/docs/FRONTEND-INTEGRATION-PHASE1.md) with paths relative to this repo.

## Quick start

1. Copy `.env.example` to `.env.local`
2. Set `VITE_API_BASE_URL=/api/v1` (uses Vite proxy) or full URL to backend
3. Start backend on port 3000, then `npm run dev`

Implementation files:

- [src/config/env.ts](../src/config/env.ts)
- [src/api/client.ts](../src/api/client.ts)
- [src/context/AuthContext.tsx](../src/context/AuthContext.tsx) (API mode when env set)

## Phase 2

See [../backend/docs/FRONTEND-INTEGRATION-PHASE2.md](../backend/docs/FRONTEND-INTEGRATION-PHASE2.md).
