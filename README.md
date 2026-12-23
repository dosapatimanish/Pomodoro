# Pomodoro

A minimal pomodoro timer for one person's daily use on a Windows PC. It is a web app that installs from Chrome and opens in its own window. No ads, no tracking, no backend. It works offline.

Built from [docs/pomodoro-app-prompt.md](docs/pomodoro-app-prompt.md) and the approved design in [docs/ui-mockup.html](docs/ui-mockup.html).

## Run locally

```
npm install
npm run dev          # http://localhost:5173
```

Production build, served locally (needed to test install and offline):

```
npm run build
npm run preview      # http://localhost:4173
```

Other scripts: `npm test` (Vitest), `npm run typecheck`.

`localhost` counts as a secure origin, so Chrome offers the install button there. Open the preview URL, then use **Settings > Install app** or the install icon in the address bar.

## Publish to a static host

`npm run build` writes a static site to `dist/`. Upload the contents to any static host that serves **HTTPS** (GitHub Pages, Netlify, Cloudflare Pages, S3 + CloudFront). Asset paths are relative, so it also works from a sub-folder. No server code is needed. Chrome only allows installing over HTTPS or `localhost`.

Each build produces a new service worker. It takes over on the next load, and old caches are removed.

## Notifications

Windows notifications come from the browser. **The app must be open for them to appear**, although it can be minimized or behind other windows. If the app is fully closed, nothing can fire. A session that ended while the app was closed is recorded at its real end time when the app opens next, with no late notification.

The browser asks for permission the first time you press Start. If you refuse, the chime and the on-page message still work.

## Google Drive (optional)

Without a client ID, everything works except Drive. The Connect button is disabled and says why.

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create a project (or pick one).
2. **APIs & Services > Library**: search for **Google Drive API** and click **Enable**.
3. **APIs & Services > OAuth consent screen** (or **Google Auth Platform**): choose **External**, fill in the app name and your email, and add the scope `https://www.googleapis.com/auth/drive.file`. While the app is in *Testing*, add your own Google account under **Test users**.
4. **Credentials > Create credentials > OAuth client ID**, type **Web application**.
5. Under **Authorized JavaScript origins**, add every address you use, with no trailing slash and no path:
   - `http://localhost:5173` (dev)
   - `http://localhost:4173` (preview)
   - your published address, for example `https://yourname.github.io`
6. Create it and copy the **Client ID**. You do not need the client secret. The app never uses or stores one.
7. Copy `.env.example` to `.env` and set `VITE_GOOGLE_CLIENT_ID=<your id>`. Rebuild, because Vite reads it at build time.
8. In the app: **Settings > Connect Google Drive**.

The app asks only for the `drive.file` scope, so it can see only files it created. It keeps a **Pomodoro** folder with:

- `pomodoro-data.json`: full history, used for syncing.
- `pomodoro-report.csv`: one row per pomodoro (name, date, start, end, minutes, type). Opens in Google Sheets.

How sync works:

- The browser keeps its own copy (IndexedDB), so the app works offline and while not connected.
- It syncs after every change (completed pomodoro, rename, deletion) and when you connect. Changes that cannot be sent wait and retry.
- Merge is by session ID. If an entry changed in two places the latest edit wins. Deleted entries are kept as markers, so they never come back.
- Access tokens last about an hour and a browser-only app cannot renew them quietly. When one expires the app keeps saving locally and shows **Reconnect**. It never opens a sign-in window without a click and never interrupts the timer.
- The access token is kept in memory only. It is never in Redux or in saved state. After a reload you press **Reconnect** once.
- **Disconnect** forgets the token and leaves the Drive files in place.

## What is where

| Path | What |
| --- | --- |
| `src/lib/timer.ts`, `analytics.ts`, `sync.ts`, `csv.ts`, `format.ts`, `backup.ts` | Plain functions: cycle, totals, streaks, merge, CSV, validation. Tested alone. |
| `src/store/*Slice.ts` | Redux Toolkit slices: timer, history, settings, Drive sync status (plus a tiny unsaved `ui` slice for the stop prompt). |
| `src/store/thunks.ts`, `effects.ts` | Thunks and listener middleware: saving, notifications, chime, sound, Drive, messages between windows. |
| `src/lib/timerWorker.ts` | Web Worker that signals the end of a session on time while the app is minimized. |
| `src/lib/audio.ts` | Web Audio: white, brown and rain noise and the chime. No audio files. |
| `src/lib/drive.ts` | Google Identity Services sign-in and Drive REST calls. |
| `src/components/` | UI. `useMini.tsx` renders the mini timer through a portal into a Picture-in-Picture window. |

## How it behaves

- **Accuracy:** the session stores its end timestamp. Remaining time is calculated from the clock, never by subtracting a second per tick. No action is dispatched each second; only the clock component re-renders. The worker triggers the end.
- **Reload:** timer state is in `localStorage`. If a session's end passed while the app was closed, it is recorded as completed at that end time and the next session waits.
- **Several windows:** they share one timer through `localStorage` events and a `BroadcastChannel`. A Web Lock makes the end-of-session step atomic, and the record ID is the session ID, so there is one record, one chime, and one notification. Focus sound plays only in the window that started the session.
- **Mini timer:** uses Document Picture-in-Picture (stays on top). Browsers without it get a plain popup, and the app says it will not stay on top. Closing it does not affect the session.
- **Data:** settings and timer in `localStorage`, history in IndexedDB. Export and import JSON (validated before anything changes) and "Clear all data" are in Settings.
- **Network:** the app contacts no other site. Google's sign-in script and Drive are loaded only after you press Connect. The service worker precaches only the app's own files and has no runtime caching, so Google responses are never cached.

## Shortcuts

Space starts and pauses. S stops. Both are ignored while typing in a field. On the scale: arrow keys move 1 minute, Page Up and Page Down move 5.

## Good-to-have features

| Feature | Status |
| --- | --- |
| 1. Length presets (add, rename, delete) | Built, in Settings |
| 2. Add 5 minutes | Built (`+5 min` beside Stop). The record keeps the actual length |
| 3. Save partial time | Built. Stop after 5+ minutes offers Save time or Discard. Marked partial in history and CSV |
| 4. Daily goal | Built, in Settings. Shown as "3 of 8 today" |
| 5. Notes | **Not built** |
| 6. Add a missed pomodoro | **Not built** |
| 7. Weekly insight | **Not built** |
| 8. Taskbar badge | **Not built** |
| 9. Idle reminder | **Not built** |

## Dependencies

Required by the brief: React, TypeScript, Vite, Redux Toolkit, React Redux, Tailwind CSS, `vite-plugin-pwa`, Vitest, React Testing Library. Extra dev-only packages: `jsdom` (test DOM), `@testing-library/user-event` and `@testing-library/jest-dom` (test helpers), `fake-indexeddb` (IndexedDB in tests). No runtime dependency was added beyond the required ones, and no chart library: the bars are plain elements.

## Verification status

See the notes at the end of the build report. Checks that need a real Google client ID, real Windows notifications, or the installed Chrome app window could not be run by the assistant; the sync logic is tested against a simulated Drive only.
