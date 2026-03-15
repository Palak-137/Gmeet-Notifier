# GMeet Notifier — Chrome Extension

A Chrome extension that notifies you **5 minutes before** any Google Meet meeting with a phone-style ring sound and a desktop notification with a one-click **Join** button.

---

## Features

- Rings with a classic phone sound 5 minutes before every Google Meet
- Desktop notification with meeting name + **Join Now** button
- Popup shows all upcoming meetings in the next hour with live countdowns
- Color-coded badges: red (< 5 min), green (5–15 min), blue (> 15 min)
- One-click join — opens Meet directly in a new tab
- Smart dedup — never notifies you twice for the same meeting

---

## Project Structure

```
MeetingExtension/
├── manifest.json       Chrome MV3 manifest (permissions, OAuth config)
├── background.js       Service worker — polls Calendar, triggers notification + ring
├── offscreen.html      Hidden page required for audio playback in MV3
├── offscreen.js        Plays the phone ring via Web Audio API
├── popup.html          Toolbar popup UI
├── popup.js            Popup logic — meetings list, countdowns, auth
├── create_icons.js     Node script to generate icons (run once)
├── generate_icons.html Alternative browser-based icon generator
└── icons/
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## Setup

### Prerequisites

- Google Chrome browser
- A Google account with Google Calendar
- Node.js (only needed once to generate icons — already done if `icons/` folder has PNGs)

---

### Step 1 — Create a Google Cloud Project

1. Go to [https://console.cloud.google.com](https://console.cloud.google.com)
2. Click the project dropdown (top-left) → **New Project**
3. Name it `GMeet Notifier` → click **Create**
4. Make sure the new project is selected in the dropdown

---

### Step 2 — Enable Google Calendar API

1. In the left sidebar go to **APIs & Services** → **Library**
2. Search for `Google Calendar API`
3. Click it → click **Enable**

---

### Step 3 — Configure OAuth Consent Screen

1. Go to **APIs & Services** → **OAuth consent screen**
2. Click **Get started** (or select user type if shown)
3. Choose **External** (personal Gmail) or **Internal** (Workspace account)
4. Fill in:
   - **App name**: `GMeet Notifier`
   - **User support email**: your email
   - **Developer contact email**: your email
5. Click through **Save and Continue** on all steps
6. If using External type — go to **Test users** → add your own Google account

---

### Step 4 — Load the Extension to get its ID

> You need the extension ID before creating the OAuth client.

1. Open Chrome → go to `chrome://extensions`
2. Toggle **Developer mode** ON (top-right)
3. Click **Load unpacked** → select the `MeetingExtension` folder
4. Copy the **ID** shown under the extension name (looks like `abcdefghijklmnopabcdefghijklmnop`)

---

### Step 5 — Create OAuth 2.0 Client ID

1. Go to **APIs & Services** → **Credentials**
2. Click **+ Create Credentials** → **OAuth client ID**
3. For **Application type** select **Chrome Extension**
4. Paste your extension ID (from Step 4) into the **Item ID** field
5. Click **Create**
6. Copy the **Client ID** from the dialog (ends in `.apps.googleusercontent.com`)

---

### Step 6 — Add Client ID to manifest.json

Open `manifest.json` and replace the placeholder:

```json
"oauth2": {
  "client_id": "YOUR_CLIENT_ID.apps.googleusercontent.com",
  ...
}
```

with your actual Client ID:

```json
"oauth2": {
  "client_id": "123456789-abcxyz.apps.googleusercontent.com",
  ...
}
```

---

### Step 7 — Reload the Extension

1. Go back to `chrome://extensions`
2. Click the **refresh icon** on the GMeet Notifier card
3. The extension is now fully configured

---

### Step 8 — Sign In

1. Click the GMeet Notifier icon in the Chrome toolbar
   (click the puzzle piece icon → pin GMeet Notifier if not visible)
2. Click **Sign in with Google**
3. Select your Google account → allow calendar read access
4. The status dot turns **green** and your upcoming meetings appear

---

### Step 9 — Test It

1. Click **Test Ring** in the popup — you should hear a 2-second phone ring
2. Create a Google Calendar event **6 minutes from now** with a Google Meet link
3. Wait — at the 5-minute mark a notification appears and the ring plays
4. Click **Join** in the notification or in the popup to open Meet

---

## How It Works

```
Chrome starts
     │
     ▼
Alarm fires every 1 minute
     │
     ▼
background.js fetches Google Calendar (next 60 minutes)
     │
     ├── Caches events → popup shows them with live countdowns
     │
     └── For each Meet event starting within 5 minutes:
              │
              ├── Show desktop notification (title + Join Now button)
              │
              └── Play phone ring via offscreen.js (Web Audio API)
```

> **Why alarms?** Chrome MV3 service workers sleep after 30 seconds of inactivity. `chrome.alarms` reliably wakes the service worker on schedule — `setInterval` would not survive.

> **Why offscreen.html?** Service workers have no access to the Audio or Web Audio API. Chrome MV3 requires an offscreen document to play any sound.

---

## Customization

| What | Where | Default |
|---|---|---|
| How early to notify | `background.js` → `NOTIFY_BEFORE_MS` | `5 * 60 * 1000` (5 min) |
| How often to poll | `background.js` → `CHECK_INTERVAL_MINUTES` | `1` min |
| How far ahead popup shows | `background.js` → `LOOKAHEAD_MS` | `60 * 60 * 1000` (1 hour) |
| Ring duration | `background.js` → `RING_DURATION_MS` | `2000` ms |

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Sign in fails silently | Confirm the extension ID in your OAuth client matches exactly |
| No ring sound | Check system volume; Chrome must not be muted |
| No desktop notification | Windows Settings → Notifications → allow Chrome |
| Meetings not showing | Make sure the Calendar event has a Google Meet link attached |
| OAuth consent warning | Add your account as a **Test User** in the Cloud Console consent screen |
| Extension ID changed | Re-load unpacked gives a new ID — update the OAuth client's Item ID |

---

## Permissions Used

| Permission | Why |
|---|---|
| `identity` | OAuth sign-in and token refresh |
| `notifications` | Show desktop notification before meetings |
| `alarms` | Wake service worker every minute to check calendar |
| `storage` | Cache meeting list and dedup notified events |
| `offscreen` | Play ring audio from a service worker |
| `https://www.googleapis.com/*` | Call Google Calendar API |
