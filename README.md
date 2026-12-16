# AI-Powered Eating Habits

A mobile app that turns quick voice, text or photo logs into a clear weekly view of your eating habits, with an AI dietitian that helps you change them one small step at a time. 

A solo project, built to learn AI software engineering, maybe even a business.

[Product plan](docs/product-plan.md) · [Tech stack and codebase](docs/tech-stack.md) · [Setup](#setup)

# Building Log

What I did, week by week. Start date: 6 Oct 2026.

## Half-Time

- **Weeks 1–2:** put all my ideas on paper to get a complete view of the project, even a basic homepage design. Transcribed them with Claude into a product plan.
- **Week 3:** continued with long-term decisions, made the Weight Room wireframes and the voice-to-meal-logging flow. Also initialized react-native setup.
- **Week 4:** Learned react-native basics. ESLint, Prettier & Jest.
- **Week 5:** Supabase w/ Docker setup. More learning react-native & supabase. Basic sign-in screen.
- **Week 6:** Matt Pocock's Skills: Introduction, Set-Up. TanStack Query setup for server state cache in client.
- **Week 7:** CI set-up through GitHub. Worktrees hands-on. First screen with Matt's skills and workflow.
- **Week 8:** Weight Room shipped. Repo ready for worktrees, one session and PR per feature.
- **Week 9:** Agents can see the phone and prototype screens. Coding standards. Meal Logger spec, then its first slices: words saved to a log thread, voice input, and the AI reading the words with Claude Haiku.
- **Weeks 10–11:** My Mac was stolen. Set up a new one from scratch and wrote the setup down below. Haiku parsing for real, its output regrouped for the eye, and every meal now asks where and with whom.

# Decision Log

Copied from [docs/adr/](docs/adr/), the source of truth.

- **27 Oct 2026, [React Native and Expo for the client](docs/adr/0001-react-native-and-expo.md):** We build the app with React Native and Expo, so one TypeScript codebase serves both iOS and Android. Both are well documented and long-lived, coding agents write TypeScript and React best, and Expo's tooling makes testing on a real phone easy.
- **27 Oct 2026, [Postgres on Supabase](docs/adr/0002-postgres-on-supabase.md):** Our data lives in Postgres, a relational database hosted on Supabase, instead of a document store like Firebase's Firestore. Postgres checks every write, which matters when an LLM and coding agents make the riskiest writes, and it reaches planetary scale by sharding on user ID, since no daily query reads across users. Supabase is open source and self-hostable, so moving to our own servers or to AWS later stays possible. We'd reconsider if offline logging became a hard requirement.
- **27 Oct 2026, [Online only](docs/adr/0003-online-only.md):** The app needs a connection to work: offline-first, where the phone keeps its own copy of the data and syncs it later, costs too much for a first app. A small outbox on the phone still retries a log sent on bad signal, so nothing is lost.

# Setup

From a clean Mac (Apple Silicon) to the app on an Android phone, against a local Supabase.

**Tools.** Homebrew's installer also installs Apple's Command Line Tools (git included):

```bash
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
brew install gh fnm
brew install --cask docker android-studio zulu@17
gh auth login
```

Then in `~/.zshrc`:

```bash
eval "$(/opt/homebrew/bin/brew shellenv zsh)"
eval "$(fnm env --use-on-cd --shell zsh)"
export JAVA_HOME=/Library/Java/JavaVirtualMachines/zulu-17.jdk/Contents/Home
export ANDROID_HOME=$HOME/Library/Android/sdk
export PATH=$PATH:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools
```

Open Docker Desktop once, and in its settings start it at login without the window. Open Android Studio once and finish its setup wizard.

**Project.**

```bash
gh repo clone odymosgr/ai-powered-eating-habits ~/code/ai-powered-eating-habits
cd ~/code/ai-powered-eating-habits
fnm install && npm ci
npx supabase start
```

`npx supabase status` prints the local keys. Two files hold secrets, and git ignores both:

- `.env.local`: `EXPO_PUBLIC_SUPABASE_URL=http://localhost:54321` (keep `localhost`: in development the app swaps it for the Mac's IP) and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…`
- `supabase/functions/.env`: `ANTHROPIC_API_KEY=sk-ant-…`, for the parse function

The local database starts empty: add a user in Studio, http://localhost:54323 → Authentication.

**Check and run.**

```bash
npm run check && npm run test:db
npx supabase functions serve        # the Edge Functions, in its own tab
npx expo run:android --device       # first build, or after a native library
npx expo start                      # every other time
```

Pair the phone first: [terminal cheatsheet](docs/terminal-cheatsheet.md).

Copyright © 2026 Odysseas Moschidis. All rights reserved.
