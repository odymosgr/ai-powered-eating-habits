# Coding standards

The judgement calls every diff is reviewed against. Mechanical rules live in `npm run check` (TypeScript, ESLint, Prettier, Jest); folders in [tech-stack.md §4](docs/tech-stack.md#4-folders); database rules in [supabase/AGENTS.md](supabase/AGENTS.md).

## Structure

- **A screen's layers:** a one-line route in `src/app/`, the screen in its feature, the feature's hooks in `api.ts`, then `src/lib/data/<feature>.ts`. Only `src/lib/` talks to Supabase.
- **Hooks own the data work:** the query keys (one factory per feature), new rows' IDs and the refresh after a save. A screen only shows data and takes input.
- **Features stay apart:** a feature imports only from `src/lib/`, `src/shared/` and `src/components/ui/`. What two features need goes there.
- **Styles:** colours and font sizes come from `src/components/ui/theme.ts`; a feature's styles live in its `styles.ts`.
- **Files:** kebab-case names; `@/` imports instead of `../`.

## React

- **Derive, don't sync:** compute values during render. An effect only connects to something outside React, and cleans up after itself.
- **Server data lives in TanStack Query,** never copied into component state.
- **Pure render:** the React Compiler caches render results, so render reads nothing that changes on its own. Today's date comes from `useToday()`, not `new Date()`.
- **Leave memoization to the compiler:** no `useMemo`, `useCallback` or `memo`.

## Tests

- **Test through the screen:** find elements by role, label or text, act with `userEvent`, and check what the user sees or what reaches the data module. Mock `src/lib/data/<feature>`, nothing deeper.
- **Every pressable has a role and a label,** so tests find it the way a screen reader does.
- **Tests sit beside their code** as `*.test.ts(x)`, never in `src/app/`, where every file is a route.

## Comments

- **Comment only what the code can't say:** the why behind a surprising choice, linking its doc, and a library workaround. Names and types document the rest.
