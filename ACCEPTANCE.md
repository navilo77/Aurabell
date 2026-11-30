# ACCEPTANCE.md

## Phase 1 — no-img-element
- lint: no-img-element warnings = 0 ✅

## Phase 2 — auth cookie
- backend sets HttpOnly cookies ✅
- frontend sends credentials ✅
- localStorage still present (backward compat) ✅

## Phase 3 — route guards
- middleware protects routes ✅
- /login redirect for authenticated ✅

## Phase 4 — offline sync
- IndexedDB wrapper + queue + sync engine ✅

## Phase 5 — tests
- frontend test framework: vitest declared but NOT installed/configured (`.test.ts` mostly placeholders); Playwright installed
- backend pytest: NOT RUN this session (env); 29 test files / 333 `def test_` functions present
- E2E: only 1 Playwright spec (E6) exists (not "E1–E6")
- runtime DB/HTTP/browser: NOT VERIFIED
- (historical) earlier note: "frontend test framework: pending approval; backend pytest: timeout (env issue)"