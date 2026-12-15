# Fullstack Core Blueprint

## 1. Contract First & Frontend-Backend Alignment
- Define shared request/response schemas, types, and error codes before implementing frontend or backend code. Never guess field names.
- Standardize paginated list responses (`items`, `total`, `page`, `pageSize`) and query filter conventions.

## 2. Backend Zero-Trust & Data Integrity
- **Server-Side Enforcement**: Frontend form validation and button disabling are UX aids only. Enforce authentication, authorization, tenant isolation (IDOR protection), payload validation, and state machine transitions on the backend.
- **Concurrency & Idempotency**: Use atomic conditional DB updates or transactions for balances, credits, inventory, and status mutations; enforce idempotency keys on critical writes.
- **Safe Secrets & Error Handling**: Never leak password hashes, secrets, or raw internal stack traces in API responses; document all required environment variables in `.env.example`.

## 3. Frontend Resilience & UX Baseline
- Explicitly handle Loading, Empty, Error, and submit-disabled states so users never encounter silent failures or broken screens.

## 4. End-to-End Verification Checklist
- Verify core flows end-to-end (auth -> primary mutation -> list/query -> authorization/IDOR check) and clean up any spawned headless browser processes.
