# BodyCache · phases 1 and 2

Branch `revamp/stability-design` starts at `a2f67ef`. The two phases cover stability and the shared design system. The workout interaction redesign and migration of full screens remain separate work. There is no schema migration.

## Parallel ownership

Use one writer per area. Changes that cross a boundary should agree on the exported interface first. The integration owner handles shared wiring and the combined build. Start follow-up branches from the integrated tip. The commits below describe review boundaries, and later commits rely on the earlier shared interfaces.

| Area                | Commit    | Files to own                                                                                        | Check before handing off                                                              |
| ------------------- | --------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Dependencies        | `73f2b7d` | package manifests, Node and lint configuration                                                      | Clean install, both audits, build and precache                                        |
| Platform            | `3b4ab12` | Vite, service worker registration, headers, Evolu configuration                                     | First launch and update with a workout open                                           |
| Local data          | `6e3aa3b` | Evolu queries and mutations                                                                         | Archive access, all unfinished sessions and commit callbacks                          |
| Backup and recovery | `fc207cf` | Settings, photo storage and transfer worker                                                         | Invalid files, storage failure, missing photos and matching rows                      |
| History             | `27e0423` | Session detail, records, weekly and monthly stats                                                   | Earlier records survive later improvements, no record on a baseline, timed days count |
| Workout             | `9ee73d2` | Workout start, logging, active session, Today, plan start, exercise detail, router and restore spec | Duplicate blocks, reload, paused conflicts, write rejection, second clean database    |
| Design system       | `8e9ec54` | Shared components, timer bar, page spacing, tokens and navigation spec                              | [Layout and accessibility checks](design-system.md)                                   |

## Integration contracts

- The current session query includes active and paused sessions. The selected ID stays in the tab. Today exposes multiple unfinished workouts after a sync conflict. The start guard uses Web Locks where available and suppresses repeated taps within a tab. Offline devices can still start independent sessions.
- A log link can include a specific workout exercise ID. Ambiguous old links offer a choice. Drafts are local to the browser and keyed by session, exercise and block. A revision mismatch prevents an automatic overwrite. Finishing warns about pending drafts. Saving local data does not require relay delivery.
- The backup payload stays at version 2. Version 1 lacks plans. Encrypted files wrap the same JSON in binary age format. Import expects the passphrase format emitted here. The JSON limit is 128 MiB. Available device memory may impose a lower practical limit during encryption or import.
- Preview a merge before applying it. For matching IDs, incoming values can replace local ones. Photos and structured rows use separate storage engines. A successful photo write followed by a database failure can leave unreferenced blobs. Existing photo files are preserved. A download request cannot prove the file was saved.
- The shared footer owns the timer, page action, resume button, navigation and safe area. Avoid fixed bottom offsets. Keep page-level labels in English.
- The platform configuration keeps isolation headers and adds a report-only content policy. The policy does not block scripts or forward reports externally. Check it on a preview deployment before enforcement. The scoped Workbox glob override should be removed once the upstream range accepts a patched version.

## Verification on 19 December 2026

The clean install used Node 22.23.4, npm 10 and `npm ci --ignore-scripts`. All 374 tests in 53 files passed. Lint, TypeScript, the production build and the chunk budget passed. Both npm audits reported zero findings at the time of the check. Vite still warns about large chunks. The starter catalog is loaded dynamically. Coverage includes selected TypeScript modules and excludes most interface rendering and database wiring.

The local browser run used synthetic records and disabled relay sync. A plan with the same exercise twice kept its first target at 30 kg unconfirmed while the second recorded 40 kg × 7. A reload preserved that draft. Starting the plan again returned to the paused workout. A JSON export with 14 records restored to a fresh origin. All eight tables matched on re-export after sorting by ID. This sample contained no photos. An encrypted download completed. Automated tests checked decryption, a wrong password and a truncated file.

Mobile viewport checks covered 320, 390 and 430 px. The timer, action, resume and tab controls stayed separate. The new browser specs passed type checking. The full Playwright suite, physical phone keyboard, cross-device relay, real photo transfer and installed PWA upgrade without connectivity remain release checks.

## Reproduction

Run these from a clean checkout using the Node version in `.nvmrc`. Use a fresh browser profile with synthetic data for transfer checks.

```sh
npm ci
npm audit --omit=dev
npm audit
npm run lint
npm run type-check
npm run test:coverage
VITE_EVOLU_RELAY_URL='' npm run build
npm run check-chunks
npm run e2e
```

The browser suite uses the production preview with relay disabled and needs Playwright Chromium installed. Use a free preview port so a pre-existing server with sync enabled cannot be reused.
