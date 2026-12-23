# Build a browser pomodoro app

Build a minimal pomodoro timer for one person's daily use on a Windows PC. It is a web app that installs from Chrome and opens in its own window. It has no ads and no tracking, and it works offline.

Each pomodoro has a name, and those names carry through to the analytics page. Reports and analytics are stored in the user's Google Drive. The app also has focus sounds and a floating mini timer.

## Timer

- Modes and default lengths: focus 25:00, short break 5:00, long break 15:00. The user can pick any mode directly.
- After a completed focus session, load a short break, or a long break after every 4th one. After a break, load focus.
- Always show minutes and seconds, including while running. Past an hour, keep counting in minutes, such as 90:00.
- Controls: **Start**, **Pause**, and **Stop**. A paused session shows Resume in place of Start. Stop ends the session and returns the timer to its full length.
- When a session ends, alert the user, load the next session, and **wait**. Never auto-start a session.
- Show the remaining time in the window title.
- Shortcuts: Space starts and pauses, S stops. Ignore them while the user is typing in a field.
- Switching mode during a session asks for confirmation, then stops that session.

### Custom lengths

- While the timer is stopped, the user can drag the minute scale or click the time and type. Accept minutes (`45`) or minutes and seconds (`50:00`), from 0:05 to 180:00. Show a short message for invalid input and keep the previous value.
- Each mode remembers its custom length. A "Restore defaults" action returns to 25:00, 5:00, and 15:00.

### Accuracy

Browsers slow down timers in background windows, so do not count down by subtracting a second per tick. Store the session's end timestamp and calculate the remaining time from the clock. Trigger the end-of-session alert from a Web Worker so that it arrives on time while the app is minimized.

Save the timer state so a reload resumes correctly. If a focus session's end time passed while the app was closed, record it as completed at that end time and show the next session, waiting to start.

## Pomodoro names

- An editable name field sits above the timer. The name can be changed before, during, and after a session.
- The next pomodoro starts with the last name used. Suggest earlier names while typing. An empty name is saved as "Focus".
- Past pomodoros can be renamed on the analytics page. A rename updates every total, chart, and Drive file that uses it.

## End-of-session notification

- Show a Windows notification through the browser and play a chime. Include the pomodoro's name, such as "Write report finished. Time for a break." Clicking it brings the app to the front.
- Ask for notification permission when the user first presses Start, not on page load. If permission is denied, the chime and an on-page message still work.
- Notifications need the app to be open, though it can be minimized or behind other windows. State this in the README.

## Across windows

- A button opens a small mini timer that stays on top of all other Windows applications. It shows the pomodoro's name, the mode, minutes and seconds, and the Start, Pause, and Stop controls.
- Use the Document Picture-in-Picture API. Check for support first; where it is missing, open a small popup window instead and tell the user that it will not stay on top.
- If the app is open in several tabs or windows, they all show and control the same timer. Each session end produces one notification, one chime, and one saved record.
- Closing the mini timer does not affect the session.

## Analytics page

- Record each completed focus session with a unique ID, name, start time, end time, and length. Stopped sessions are not recorded, unless the user saves the partial time (see "Good to have").
- Show today's focus time and session count, a bar chart of the last 7 days, and a bar chart of the last 4 weeks.
- Show total focus time and session count for each pomodoro name, with a choice of today, last 7 days, last 4 weeks, or all time.
- List past pomodoros with their name, date, and length. Names are editable in place, and an entry can be deleted after confirmation.
- Show the current and longest streak. A streak is consecutive days with at least one completed focus session. A day with no session yet today does not break the current streak.
- Use the user's local time zone. A session that crosses midnight belongs to the day it started.

## Google Drive

- A "Connect Google Drive" button signs in with Google Identity Services. Request only the `drive.file` scope, which limits the app to files it created itself.
- Keep a "Pomodoro" folder in the user's Drive with two files:
  - `pomodoro-data.json`: the full history, used for syncing.
  - `pomodoro-report.csv`: a readable report with one row per pomodoro (name, date, start, end, minutes), which opens in Google Sheets.
- The browser keeps its own copy, so the app works fully when offline or not connected. Sync after any change to the history, such as a completed pomodoro, rename, or deletion, and when the app opens with a valid connection. Retry waiting changes later.
- Merge by session ID. If the same entry changed in two places, the latest edit wins. Deleted entries must not come back after a sync.
- Access tokens expire after about an hour and a browser-only app cannot renew them silently in a reliable way. When one expires, keep saving locally and show a small "Reconnect" button. Never interrupt the timer or open a sign-in window without a click.
- Show the sync status: not connected, synced, waiting, or failed with a reason.
- Provide "Disconnect", which leaves the Drive files in place.
- Read the Google OAuth client ID from the `VITE_GOOGLE_CLIENT_ID` environment variable, and include a `.env.example` file. If it is empty, disable the Connect button and explain why; everything else still works. Never use or store a client secret. Keep access tokens in memory only.
- The README gives step-by-step instructions for creating the client ID, enabling the Drive API, and setting the allowed web addresses.

## Focus sounds

- Offer white noise, brown noise, and rain, plus "off". Generate them with the Web Audio API so there are no audio files to download or license.
- Sound plays only while a focus session is running. It fades out on pause, on stop, and at the end of the session.
- Provide one volume slider for focus sounds and another for the chime. Remember the choices.

## Look

`ui-mockup.html`, next to this file, is the approved design. Open it and match its layout, proportions, and behavior. Rebuild it in React and Tailwind instead of copying its code. Where the mockup and this text disagree, this text wins. Its sample data, mini timer preview, and unconnected buttons are placeholders.

The idea: the window is a kitchen timer. The time fills it, and a sliding minute scale sets and shows the length.

### Color

- Solid red, `#C62828`, fills the main window, mini timer, and analytics page. Everything on it is fully white.
- Settings opens as a solid white sheet with red text. This reversal is the only layering effect.
- Use no other colors, no gradients, and no separate light or dark theme. Translucent white is allowed only for thin divider lines.
- Every mode looks the same, so identify modes and chart bars with text, not color.

### Type

- The time is by far the largest thing on screen. Scale it to fill the available width or height, whichever runs out first, and never clip it, including at 180:00.
- Give each digit a fixed-width slot so nothing shifts while counting.
- Use the Windows system font, Segoe UI Variable Display, falling back to Segoe UI and then the system default. Download no fonts.
- Apart from the time and the analytics headline number, use one heading size and one or two small text sizes.

### Timer screen

- Top left: the pomodoro's name as large editable text with no box. Under it, one status line shows the daily goal progress or the latest message. If the daily goal is not built, show the number of pomodoros completed today.
- Top right: Analytics and Settings, as plain text buttons.
- Middle: the time. Click it to type a new length in place.
- Below the time: the minute scale, across the full window width, from 0 to 180. It has a mark for each minute, a longer mark and number every 5 minutes, and a fixed pointer in the center.
  - While stopped, drag the scale to set the length in whole minutes. It is also a keyboard slider: arrow keys change 1 minute, Page Up and Page Down change 5.
  - While running, the scale slides smoothly toward 0. Drag and keyboard changes are off until the session is stopped.
- Bottom left: Focus, Short break, and Long break as text, with the current one underlined.
- Bottom center: the main button, a solid white pill with red text showing Start, Pause, or Resume. Stop appears beside it only during a session.
- Bottom right: the current focus sound and the mini timer button.
- After about 2.5 seconds without input during a running session, fade out everything except the name, status line, time, scale, Pause, and Stop. Bring it back on mouse movement, touch, or keyboard focus.

### Other screens

- **Analytics:** a full page. It opens with today's focus time as a huge number, with today's count and streaks beside it. Below, divided by thin lines: the solid white bar chart with a 7 days / 4 weeks switch, time by name as horizontal bars, and the list of past pomodoros with names editable in place.
- **Settings:** a sheet from the right edge, full width on phones. It holds lengths, presets, Restore defaults, focus sound and volumes, Google Drive, install, and data export, import, and clearing.
- **Mini timer:** the name, mode, time, main button, and Stop. The time fills the width.
- **Phone width:** stack the bottom controls in this order: main button, modes, then sound and mini timer.

### Motion

- Use motion only for feedback: a slight press effect on buttons, the settings sheet sliding in, bars growing when the range changes, and one gentle pulse of the time when a session ends. Digits do not animate every second.
- Keep transitions at about 150 to 500 ms with soft spring easing, written in CSS without an animation library.
- Move between the timer and analytics with the View Transitions API, and switch instantly where it is missing.
- With the reduced-motion setting on, remove all of these. The scale may still move, because it shows the time.

### Avoid

Cards, boxes, drop shadows, glass or blur effects, faint text, decorative illustrations, icons without labels, and animated backgrounds.

### Access

- Touch targets are at least 44px in the main window. Text contrast is at least 4.5:1.
- Support full keyboard use with visible focus outlines: white on red, and red on white.

## Installing on Windows

- Meet Chrome's requirements for an installable web app: a manifest with a name, 192px and 512px icons, a `standalone` display mode, and the red theme color.
- Show an "Install app" button when the browser offers installation, and hide it once installed.
- Once installed, the app opens in its own window without browser tabs or an address bar, and can be launched from the Start menu.
- A service worker makes the app load offline. It must not cache Google sign-in or Drive responses. A new version must replace the old cached one reliably.
- Installation needs HTTPS or `localhost`. The README covers both running locally and publishing to a static web host.

## Technical constraints

### Stack

- React with TypeScript, built with Vite.
- Redux Toolkit and React Redux for app state.
- Tailwind CSS for all styling. Define the red once as a theme color and reuse it everywhere.
- `vite-plugin-pwa` for the manifest and service worker.
- Vitest and React Testing Library for tests.
- Use current stable versions, and check each library's official docs for setup. Draw the simple bar charts without a chart library. Add any other dependency only when it clearly saves work, and explain why in the README.

### Redux

- Use separate slices for the timer, session history, settings, and Drive sync status.
- Do not dispatch an action every second. Store the end timestamp in Redux and calculate the displayed time in a hook, so only the clock re-renders.
- Keep reducers pure. Put saving, notifications, sounds, Drive calls, and messages between tabs in listener middleware or thunks.
- Use memoized selectors for analytics totals.
- Never put the Google access token in the Redux store or in saved state.

### General

- No backend.
- Contact no other sites except Google's sign-in and Drive services, and load those only after the user chooses to connect.
- Store settings and timer state in `localStorage`, and session history in IndexedDB.
- Render the mini timer from the same React app and store with a portal, and copy the Tailwind styles into its window.
- Keep the timer, analytics, and sync-merge logic in plain functions outside the components so they can be tested alone.
- Provide JSON export and import, and "Clear all data" with a confirmation that says whether Drive files are also affected. Validate an imported file before changing any existing data.

## Good to have

Build these only after everything above works. Keep the main screen minimal, and make each one independent so it can be left out.

1. **Length presets:** one-click sets such as 25/5, 45/10, and 50/10. The user can add, rename, and delete presets.
2. **Add 5 minutes:** a small button that extends the running session. The record keeps the actual focused length.
3. **Save partial time:** stopping a focus session after at least 5 minutes offers "Save time" or "Discard". Saved partial time counts toward focus time, but not toward session counts, streaks, or the long-break cycle. Mark it as partial in the history and the CSV report.
4. **Daily goal:** the user sets a number of pomodoros per day, and the main screen shows progress in small text, such as "3 of 8".
5. **Notes:** an optional short note on each pomodoro, editable on the analytics page and included in the CSV report.
6. **Add a missed pomodoro:** enter a name, date, start time, and length by hand on the analytics page. Reject future times and overlaps with existing entries.
7. **Weekly insight:** compare this week's focus time with last week's, and show the most productive hour of the day.
8. **Taskbar badge:** show the minutes remaining on the installed app's taskbar icon where the browser supports it.
9. **Idle reminder:** one gentle notification if the next session has not been started 5 minutes after the last one ended. Off by default.

## Out of scope

Task lists, website blocking, auto-starting sessions, and a server.

## Done when

1. Automated tests cover timer transitions, custom length input, the long-break cycle, reload recovery, renames, totals by name, streaks, sessions that cross midnight, and sync merging with edits and deletions. All of them pass.
2. In a real browser, a shortened session runs to its end with the app minimized, sends one notification on time, and then waits for the user.
3. A focus session set to 45:00 and one set to 50:00 both count down correctly in minutes and seconds.
4. A pomodoro's name appears on the analytics page, and renaming it there updates the totals.
5. The mini timer stays above other applications, stays in sync, and can start, pause, and stop the session.
6. The app installs from Chrome on Windows, opens in its own window, and works with the network turned off.
7. With a real client ID, a completed pomodoro appears in both Drive files, and a rename updates them. If no client ID is available, test against a simulated Drive and say clearly that the real connection was not tested.
8. The type check and production build succeed, and checks 2 to 7 are done on the production build.
9. The browser console shows no errors.
10. Screenshots of the idle timer, running timer, and analytics page at phone and desktop widths, plus the mini timer, show no clipped, overlapping, or hard-to-read content. Check each against the Look section and fix what does not match.
11. Each good-to-have feature is either working and tested, or listed as not built.

Report anything you could not verify.
