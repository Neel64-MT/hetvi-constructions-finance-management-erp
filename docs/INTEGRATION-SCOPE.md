# Integration scope — ERP core vs extended UI

## Decision (Phase 2)

**Option B — feature flag with API-safe defaults**

| Mode | Investors / Loans nav | P&L & Balance Sheet (Dashboard) | Data source |
|------|------------------------|----------------------------------|-------------|
| Demo (no `VITE_API_BASE_URL`) | Visible | Visible | `localStorage` via `store.ts` |
| API (`VITE_API_BASE_URL` set) | Hidden by default | Hidden by default | ERP modules via API; extended modules stay local-only if enabled |

Set `VITE_ENABLE_EXTENDED_MODULES=true` to keep extended screens while API mode is on (hybrid). They continue to use `localStorage` until Phase 3 backend APIs exist.

## Routes

When extended modules are disabled, `/investors/*` and `/loans` redirect to `/`.

## Related docs

- [FRONTEND-INTEGRATION-PHASE1.md](./FRONTEND-INTEGRATION-PHASE1.md) — auth + API client
- [FRONTEND-INTEGRATION-PHASE2.md](./FRONTEND-INTEGRATION-PHASE2.md) — data layer + vertical slices
- Backend mirror: `backend/docs/INTEGRATION-SCOPE.md`
