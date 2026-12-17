# Coding standards

The judgement calls every diff is reviewed against. Mechanical rules live in `npm run check` (TypeScript, ESLint, Prettier, Jest), including which folders may import which ([tech-stack.md §4–5](docs/tech-stack.md#4-folders)). Database rules: [supabase/AGENTS.md](supabase/AGENTS.md).

## Structure

- **A screen's layers,** each calling only the next:
  1. a one-line route in `src/app/`;
  2. the screen, in `src/features/<feature>/`, built from its subcomponents in that feature's `components/`;
  3. the feature's `api.ts`, holding its TanStack Query hooks (e.g. `useBodyweights`, `useSaveBodyweightEntryAttempt`);
  4. `src/lib/data/<feature>.ts`, plain functions that read and write the database.
- **Only `src/lib/data/` reads and writes tables.** Elsewhere in `src/lib/`, `auth.ts` handles sign-in and `supabase.ts` makes the client. Lint keeps Supabase out of everything else.
- **Hooks own the data work:** the query keys (one factory per feature), new rows' IDs and the refresh after a save. A screen only shows data and takes input.
- **Shared code earns its place:** it moves to `src/lib/`, `src/shared/` or `src/components/ui/` once a second feature needs it, not before.
- **Styles:** colours and font sizes come from `src/components/ui/theme.ts`; a feature's styles live in its `styles.ts`.
- **Files:** kebab-case names.

## Security

- **Treat user input and LLM output as hostile:** cap their size and count, validate them before saving, and keep keys and quotas server-side.

## Phones

- **Code runs on any Android or iOS phone:** use a platform API only when its docs list both, and say so when only Android has been tested.

## React

- **Derive, don't sync:** compute values during render. An effect only connects to something outside React, and cleans up after itself.
- **Server data lives in TanStack Query,** never copied into component state.
- **Pure render:** the React Compiler caches render results, so render reads nothing that changes on its own. Today's date comes from `useToday()`, not `new Date()`.
- **Leave memoization to the compiler:** no `useMemo`, `useCallback` or `memo`.

## Tests

- **Test through the screen:** find elements by role, label or text, act with `userEvent`, and check what the user sees or what reaches the data module. Mock `src/lib/data/<feature>`, nothing deeper, and a native module only through the feature's own wrapper of it (e.g. `speech.ts`).
- **Every pressable has a role and a label,** so tests find it the way a screen reader does.
- **Tests sit beside their code** as `*.test.ts(x)`, never in `src/app/`, where every file is a route.

## Comments

- **Comment only what the code can't say:** the why behind a surprising choice, linking its doc, and a library workaround. Names and types document the rest.
