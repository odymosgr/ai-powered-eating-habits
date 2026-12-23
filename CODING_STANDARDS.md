# Coding standards

The judgement calls every diff is reviewed against. Mechanical rules live in `npm run check`, including which folders may import which. Database rules: [supabase/AGENTS.md](supabase/AGENTS.md).

## Checks

| Check             | Runs                                   | When                                                     |
| ----------------- | -------------------------------------- | -------------------------------------------------------- |
| `npm run check`   | TypeScript, ESLint with Prettier, Jest | Before calling any change done; CI on every pull request |
| `npm run test:db` | pgTAP on the local Supabase stack      | When `supabase/` changed; CI                             |

- **Regenerate, don't merge:** on a conflict in `package-lock.json` or the database types, rerun `npm install` or `npm run gen:types`.

## Folders

| Path                         | Holds                                                                                                                                                                                                                                                                             | Runs on               |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `src/app/`                   | Routes and layouts only (Expo Router): one-line files exporting a screen from its feature                                                                                                                                                                                         | Phone                 |
| `src/features/<feature>/`    | Screens and their tests, subcomponents in `components/`, hooks in `api.ts`, logic and styles                                                                                                                                                                                      | Phone                 |
| `src/components/ui/`         | UI pieces that two or more features use                                                                                                                                                                                                                                           | Phone                 |
| `src/lib/`                   | `supabase.ts`, the only client; `data/<feature>.ts`; `auth.ts`; `query-client.ts`, the one TanStack Query cache; `queries.ts` and `meal-queries.ts`, the reads and saves two or more features share; `ids.ts`, row IDs made on the phone; `days.ts`, days, weeks and today's date | Phone                 |
| `src/shared/`                | Plain TypeScript, free of React and Supabase: scoring, the LLM prompt and output schema                                                                                                                                                                                           | Phone, functions, Mac |
| `supabase/functions/<name>/` | One Edge Function: a thin `index.ts` around plain modules                                                                                                                                                                                                                         | Deno                  |
| `evals/`                     | promptfoo config, cases and grader                                                                                                                                                                                                                                                | Mac                   |

- **Deno imports `src/shared/`** by relative path with the `.ts` extension, and each function's `deno.json` maps the packages shared code imports. TypeScript skips `supabase/functions/`, which only Deno runs.
- **One owner per file,** so agents work in parallel. A new screen is a new file. Shared files (`_layout.tsx` files, `src/components/ui/`, `src/lib/supabase.ts`, `package.json`) change in small tickets of their own. No `index.ts` barrels that every feature edits.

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

## UI

- **No emojis:** icons are SVGs drawn with `react-native-svg` in the app's colours, so they look the same on every phone. One icon per meaning across the app (the Meal Logger's mic is the mic everywhere).
- **Respect the safe areas:** every screen, modal and sheet keeps its content clear of the status bar, notch and navigation bar (`react-native-safe-area-context`), in every orientation it can show.

## Libraries

- **Check the docs for the installed version before using an API:** Expo, React Native and Supabase change with every release.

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
