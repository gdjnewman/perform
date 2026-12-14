# PERFORM

PERFORM is a personal strength, conditioning and knee-rehabilitation tracker. It's a Progressive Web App (PWA) that you install on your phone's home screen. It works offline and keeps all your data on your device.

> PERFORM is a training log and decision aid. It does not diagnose injuries, and it cannot decide whether an exercise is medically safe for you. Follow your physiotherapist's advice.

---

## 1. Install on your phone

You need the app's HTTPS address, for example `https://<your-github-username>.github.io/perform/`.

### Android (Chrome)
1. Open the address in **Chrome**.
2. Tap **⋮ → Add to Home screen → Install**. If Chrome shows an *Install app* banner, you can tap that instead.
3. Open **PERFORM** from the home screen. It runs full-screen, like a native app.
4. In Profile → Data, the status should read **Storage: persistent ✓**. Chrome normally grants this to installed apps.

### iPhone (Safari)
1. Open the address in **Safari**. Other iOS browsers cannot install web apps on older iOS versions.
2. Tap **Share (□↑) → Add to Home Screen → Add**.
3. Always open PERFORM from the home-screen icon. On iOS, the installed app keeps its own storage, separate from Safari tabs.
4. Vibration is not supported on iPhone. Timer sounds play while the app is open.

### First use
- Enter your name. You can also select any physical considerations, and you can edit both later in Profile. This information stays on the device.
- Leave **Start 8-week training block** on. The programme loads with an empty history.

---

## 2. Updating the app without losing data

- Your data lives in the browser's IndexedDB storage for the app's address. Deploying a new version replaces only the app code, so your data stays where it is.
- When a new version is available, a **"Update ready – Reload"** banner appears. Tap Reload when convenient. The app never updates itself in the middle of a workout.
- Database changes go through versioned migrations (`src/db/db.ts`), so older data is upgraded in place.
- **Keep the same address.** A different domain or path is a different storage area. To move to a new address, take a backup first (Profile → Data → Download backup), then restore it at the new address.
- **Don't uninstall or "clear site data"** for the app. On iPhone, removing the home-screen icon deletes its data.
- **Back up regularly**, for example weekly. Use Profile → Data → *Download backup (JSON)* and save the file to Google Drive or iCloud Files.

---

## 3. Architecture

| Layer | Choice |
|---|---|
| UI | React 19 + TypeScript, built with Vite. Hash routing (`#/training`), so it works on any static host. |
| Styling | Hand-written CSS with variables (`src/styles.css`). Dark theme by default, with a light theme. Fonts are bundled, so they work offline. |
| Storage | IndexedDB via Dexie (`src/db/db.ts`). Screens update automatically through `useLiveQuery`. |
| Offline | `vite-plugin-pwa` (Workbox) precaches the whole app shell. The update prompt is user-controlled. |
| Charts | Small custom SVG charts (`src/components/Chart.tsx`) with tap tooltips and a table view. |
| Tests | Vitest + fake-indexeddb for logic and database tests. Playwright for end-to-end tests on a mobile viewport. |

```
src/
  db/        types.ts (data model) · db.ts (schema, migrations, seeding) · seed.ts (programme & library)
  lib/       calc (volume, e1RM, PBs) · progression · knee · amrap · readiness · block · schedule
             stats (analytics) · backup (JSON/CSV/ICS) · actions (DB writes) · alerts · dates · hooks
  components ui.tsx (sheet, toggles, inputs, toasts) · Chart.tsx · Icons.tsx
  screens/   Home · Training · Workout · Amrap · Mobility · Progress · Profile · History · Zone2
             Library · Editors · Knee · KneeCheckin · Readiness · Body · BlockReport · Onboarding
tests/       unit + database tests
e2e/         Playwright end-to-end tests
```

### Data model (IndexedDB database `perform`)
`exercises`, `templates` (Full Body A/B/C), `amrapTemplates`, `routines` (mobility/rehab), `workouts`, `amraps`, `mobility`, `cardio`, `kneeLogs`, `readiness`, `body`, `photos`, `blocks`, `overrides` (rescheduled days), `settings` (profile and preferences).

Key design rules:
- **Sessions are snapshots.** Each workout stores its exercise names, targets and load types when it starts. Editing the programme never changes past workouts.
- **Every input is saved immediately.** Unfinished workouts, AMRAPs and mobility sessions can be resumed after a reload, a crash or a phone restart.
- **Each exercise variation has its own history.** PBs and prefills use the exact `exerciseId`, so a trap-bar deadlift is never compared with a conventional deadlift.
- **Timers use timestamps.** They store start and end times rather than counting ticks, so they stay correct when the screen locks or the app goes to the background.
- **Dumbbell weights are entered per dumbbell.** Volume counts both dumbbells. Bodyweight, assisted and timed exercises are handled separately.
- **Dates are local.** Dates use the phone's timezone, and weeks start on Monday.

### Migrations
Each `this.version(n)` in `src/db/db.ts` declares its schema and an `upgrade()` function. Version 1 is the original layout. Version 2 added `photos` and `overrides` and backfilled new settings fields. To add version 3, add a new `this.version(3).stores(...).upgrade(...)` block, extend `migrateBackup()` in `src/lib/backup.ts` so older backups still import, and add a test in `tests/db.test.ts`. `ensureSeed()` adds new library exercises from future releases without overwriting your edits.

### Progression logic (`src/lib/progression.ts`)
PERFORM uses double progression. When every working set reaches the top of the rep range with suitable reps in reserve (≥1 upper body, ≥2 lower body), it suggests a small weight increase. Otherwise it suggests adding a rep. Every suggestion is shown on screen. You choose **Use X kg**, **I'll choose** or **Keep weight**; nothing is applied automatically. Lower-body suggestions are held back when the knee logs show worsening: any warning symptom in the last 7 days, pain at least 2 points above your recent average, or exercise discomfort of 4/10 or more last time. Suggestions are also held back if you flagged a technique breakdown, missed sets, or it is a deload week.

### Readiness score
The score is the average of eight self-ratings, all weighted equally and each mapped to 0–100. The breakdown is shown in the app. It is subjective, not medically validated. When the score is low, the app suggests a lighter session but never changes your plan.

### Future cloud sync (Supabase)
Every record already has a string UUID primary key and an `updatedAt` timestamp. A sync layer could push and pull each table to Supabase with "latest `updatedAt` wins" per record, and Supabase Auth would scope rows to your account. Nothing in the current app sends data off the device.

---

## 4. Privacy
- No accounts, analytics or network calls for data. Your profile, health considerations, knee logs, measurements and photos stay in IndexedDB on your phone.
- The source code contains only the generic programme and exercise library. It holds no personal information, so the public repository and hosted site expose nothing personal.
- Backup files contain your health data. Store them somewhere private. `.gitignore` excludes `perform-backup-*.json` and CSV exports.

---

## 5. Development

```bash
npm install
npm run dev          # local dev server
npm test             # 36 unit/database tests
npm run build        # production build to dist/
npx playwright test  # 11 end-to-end tests (builds must exist; starts `vite preview`)
npm run icons        # regenerate icons/splash screens from scripts/icon.svg
```
If the installed Playwright browsers don't match, set `PW_CHROMIUM=/path/to/chrome` to use another Chromium binary.

### Deploying (GitHub Pages)
`.github/workflows/deploy.yml` runs the unit tests, builds with `BASE=/<repo-name>/` and publishes to GitHub Pages on every push to `main`.
1. Create a **public** GitHub repository named `perform`. GitHub Pages is free for public repositories, and the code contains no personal data.
2. Push this project to `main`.
3. In the repository, open **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
4. The app is published at `https://<username>.github.io/perform/`.

Netlify, Vercel and Cloudflare Pages also work. Build with `npm run build` and publish `dist/`. Leave `BASE` unset when the app is served from the domain root.

---

## 6. What has been tested

These tests were run in a cloud container on headless Chromium, emulating a Pixel 7 and an iPhone SE viewport:

- **Unit and database tests (36, passing in UTC, Europe/London and America/Los_Angeles):** volume (dumbbell ×2, warm-ups excluded), e1RM, PB detection per variation, all progression branches (load, reps, RIR hold, missed sets, technique flag, knee hold, deload, per-dumbbell increments), knee warning symptoms and worsening detection, exercise and symptom associations, AMRAP timing under backgrounding, pause and undo, readiness score, block phases including a moved deload, local-date and DST handling, the seeded programme (45 sets, 15 lower body, no excluded movements), the **v1→v2 database migration**, seeding that never overwrites user edits, prefill without auto-completing sets, programme changes not altering history, an exact **backup and restore round trip**, rejection of invalid backups, migration of old backups, and CSV export.
- **End-to-end tests (11, passing):**
  - No horizontal scrolling on any screen.
  - A full workout: logging, rest timer (including skipped time), resuming after a reload, prefill, accepting a suggestion, a PB celebration, the summary with the AMRAP offer, and searching and editing history.
  - Substitution, both for one session and permanently.
  - AMRAP: rounds and partial rounds, backgrounding, pause, reload, the result and the best score.
  - A knee check-in with a warning symptom.
  - Mobility checklist and guided hold timer, streak and adherence.
  - Zone 2, body metrics and readiness.
  - **Backup → erase → restore through the UI.**
  - **The PWA manifest, icons and service worker, and full offline operation with saved data.**
  - **Data surviving a full browser shutdown and relaunch** (a persistent profile, simulating a restart).
  - Light theme on a small screen.

**Not tested here (these need your real phone):** installing on Android or iOS, a real device restart, vibration and audio on your device, the screen wake lock, and the gym workflow by hand. Please run through §1 and log a short test workout before relying on the app.
