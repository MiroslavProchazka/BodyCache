# BodyCache

BodyCache is a mobile-first, offline-first PWA that helps you track gym exercises, sets, weights, reps, duration, and progress.

## Requirements

- Node.js >= 22.13.0 (see `.nvmrc`)
- npm >= 10
- Modern browser with IndexedDB support

### Node Version Management

Use a Node version manager so local and CI runtimes match.

With nvm:

```bash
nvm install
nvm use
```

With fnm:

```bash
fnm use
```

## Quick Start

```bash
npm install
npm run dev
```

Dev server runs on http://localhost:5173 by default.

## Scripts

- `npm run dev`: start Vite dev server
- `npm run build`: run TypeScript project build check and create production bundle
- `npm run preview`: preview production build
- `npm run type-check`: run TypeScript checks for app and node configs
- `npm run lint`: run ESLint
- `npm run lint:fix`: run ESLint with auto-fix
- `npm run format`: format repository files with Prettier
- `npm run format:check`: check formatting with Prettier
- `npm run test`: run Vitest once
- `npm run test:watch`: run Vitest in watch mode
- `npm run test:coverage`: run Vitest with coverage

## Tech Stack

- React 19 + TypeScript
- Vite 6
- Tailwind CSS
- React Router
- Evolu for offline-first local data storage
- Vite PWA plugin with Workbox

## Architecture

- `src/app`: app composition and providers
- `src/evolu`: schema, queries, and mutations
- `src/features`: feature pages (workouts, exercises, settings)
- `src/shared`: shared UI components

## Offline and PWA Notes

- Evolu is configured for encrypted relay sync by default (`VITE_EVOLU_RELAY_URL`, defaults to `wss://free.evoluhq.com`).
- Set `VITE_EVOLU_RELAY_URL=` (empty value) to force local-only mode with no sync.
- End-to-end tests intentionally run with sync disabled to keep test data local and deterministic.
- PWA assets and manifest are configured through Vite PWA plugin.

## Cross-device sync notes (relay hardening)

- **Cross-origin isolation must match everywhere.** Evolu's SQLite worker wants
  `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: credentialless`.
  These are set for the Vite dev/preview servers (`vite.config.ts`) **and** for the
  production deploy (`vercel.json`). If you host elsewhere, send the same two headers on
  the app's HTML responses — otherwise the deployed app runs un-isolated and can behave
  differently from local.
- **The default relay is the shared free one.** `wss://free.evoluhq.com` is Evolu's public
  best-effort relay with no delivery/retention guarantees. For reliable multi-device sync,
  point `VITE_EVOLU_RELAY_URL` at a **dedicated relay** you control (a bare `wss://…` base
  URL, no query string) — see the Evolu relay docs for self-hosting.
- **Sync is background and currently unobservable.** Evolu 7.x exposes no live `SyncState`
  (the React `useSyncState` hook throws a TODO), so the app cannot confirm when a device has
  finished uploading or downloading. Settings distinguishes disabled sync, offline mode
  and enabled sync with unconfirmed delivery.
- **Photos stay on the device.** A phrase can recover only structured data available
  from the relay. Use a file backup to transfer available photos.

## Using BodyCache at the gym

- In **Library → My gyms**, create a gym, add a machine or assign an exercise.
  Store a photo, seat position, pads and range of motion in **Machine setup**.
  Each exercise has one setup. Create separate entries for different machines.
- **Find by photo** compares a camera shot or file locally with up to 120 saved
  still photos. Try the same angle and lighting. Confirm one of up to three
  suggestions. It cannot identify a machine you have never photographed.
- In the set editor, enable progression per exercise to suggest an extra rep or
  a weight increment after reaching the upper rep target. The suggestion uses
  the matching set from the previous workout. You always confirm the result.
  The rule is a device preference. **Machine busy?** offers exercises for the
  same body part and filters out machines assigned to other gyms.
- **Progress** opens on the last 28 days. Choose **All time** for full history.
  The front and back maps estimate muscle involvement from working sets.
  They do not measure fatigue or recovery.
- Open the app online before going offline. Check **Settings → Offline access**
  and let downloads finish. Catalog instructions are bundled. Remote demos
  require a connection unless previously saved. To activate a pending update,
  finish your session, close all app windows and reopen.

## Backup and restore

In Settings, **Encrypted backup** downloads a password-protected age file
(`.bodycache`). **Back up now** downloads readable JSON. Version 3 files contain gyms,
machine settings, exercises, plans, sessions, sets, notes and available photos.
Version 1 and 2 imports retain existing machine settings for matching exercises.
Backups exclude the recovery
phrase, profile, preferences and unsaved drafts. Keep the backup password
separate. Losing it prevents recovery of the encrypted file.

**Restore from backup** checks the file and previews the merge. Review matching
rows before confirming. Back up the current device first. The supported JSON
payload is at most 128 MiB. Check the message after importing for missing files
and skipped records.

## Development

- [Design system](docs/design-system.md)
- [Stability and design workstreams](docs/revamp-1-2.md)
