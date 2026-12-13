# CLAUDE.md

Guide for agents working on this repository.

## What this is

La Douloureuse is a small static bill-splitting web app: users add participants and
expenses (who paid, shared among whom), and the app shows each person's balance and
the list of reimbursements. It is a demo project, deployed to GitHub Pages at
<https://yoanbernabeu.github.io/la-douloureuse/>.

## Stack

Astro (static output, `base: '/la-douloureuse'`), TypeScript strict, Vitest, pnpm, Node 24 (`.nvmrc`).

## Structure

- `src/lib/`: all business logic, pure TypeScript with no DOM or framework dependency.
  - `split.ts`: `splitEqually` (share of an expense per participant)
  - `balances.ts`: `computeBalances` (paid minus owed, per participant)
  - `settlements.ts`: `computeSettlements` (greedy: biggest debtor pays biggest creditor)
  - `money.ts`: `formatCents` / `parseEuros`
  - `state.ts`: app state, (de)serialization, participant removal
  - `types.ts`: shared types
- `src/scripts/app.ts`: DOM wiring and localStorage; it only calls `src/lib/` functions.
- `src/pages/index.astro`: the single page. `src/styles/global.css`: styles.
- `tests/`: Vitest tests mirroring `src/lib/` (e.g. `tests/lib/split.test.ts`).

## Commands

```sh
pnpm install
pnpm dev       # local dev server
pnpm check     # astro check (types)
pnpm test      # vitest run
pnpm build     # static build into dist/
pnpm preview   # serve dist/
```

CI (`.github/workflows/ci.yml`) runs check, test and build on every pull request.
Deployment (`.github/workflows/deploy.yml`) runs on `v*` tags or manually.

## Rules

- Money is always handled as integer cents. Convert only at the edges (`parseEuros` on input, `formatCents` for display).
- Business logic goes in `src/lib/` and gets tests in `tests/`. Keep the UI thin.
- UI text is in French. Code, identifiers, comments and commit messages are in English.
- No external runtime services, analytics or tracking.

## Commit convention

- Subject in English, imperative mood, 72 characters max.
- Start with a type: `feat`, `fix`, `docs`, `refactor`, `test`, `chore`, `ci`.
- Never mention AI tools in commit messages; no `Co-Authored-By` trailers.
- Prefer small, logical commits.
