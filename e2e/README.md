# End-to-end tests

Playwright specs that drive the real app, including Evolu's local-first SQLite
store. The suite starts with an empty database. It covers optional profile setup, recovery, unit preferences, creating and repeating workouts, draft recovery, undo, local and catalog exercises, plan archives, mobile navigation, progress, and a backup round trip across two isolated contexts.

## Running

```bash
npm run e2e:install
npm run e2e
```

Playwright builds and serves the production bundle with the relay disabled.
Leave port 4173 free so the suite runs against this build. CI runs Chromium
on Ubuntu 24.04. A mobile viewport checks layout, but cannot emulate a
physical device’s keyboard, storage pressure or safe areas.
