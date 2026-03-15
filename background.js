// background.js — service worker

const CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const CHECK_INTERVAL_MINUTES = 1;       // poll every minute
const NOTIFY_BEFORE_MS = 5 * 60 * 1000; // notify 5 min before
const RING_DURATION_MS = 2000;
const LOOKAHEAD_MS = 60 * 60 * 1000;    // show meetings up to 1 hour ahead in popup

// --- Auth ---

async function getAuthToken() {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive: false }, (token) => {
      if (chrome.runtime.lastError || !token) {
        reject(chrome.runtime.lastError?.message || "Not signed in");
      } else {
        resolve(token);
      }
    });
  });
}

// --- Calendar fetch ---

async function fetchUpcomingMeetEvents(token, lookaheadMs = 10 * 60 * 1000) {
  const now = new Date();
  const windowEnd = new Date(now.getTime() + lookaheadMs);

  const params = new URLSearchParams({
    timeMin: now.toISOString(),
    timeMax: windowEnd.toISOString(),
    singleEvents: "true",
    orderBy: "startTime",
    maxResults: "20",
  });

  const res = await fetch(
    `${CALENDAR_API}/calendars/primary/events?${params}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error?.message || "Calendar fetch failed");
  }

  const data = await res.json();

  // Keep only events that have a Google Meet link
  return (data.items || []).filter(
    (e) => e.hangoutLink || e.conferenceData?.entryPoints?.some(
      (ep) => ep.entryPointType === "video"
    )
  );
}

// --- Notification + ring ---

async function playRing() {
  // Create an offscreen document to play audio (MV3 service workers have no Audio)
  const existing = await chrome.offscreen.hasDocument?.() ?? false;
  if (!existing) {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Play meeting notification ring",
    }).catch(() => {}); // ignore if already exists
  }
  chrome.runtime.sendMessage({ type: "PLAY_RING", duration: RING_DURATION_MS });
}

function showNotification(event) {
  const title = event.summary || "Upcoming Meeting";
  const meetLink =
    event.hangoutLink ||
    event.conferenceData?.entryPoints?.find((ep) => ep.entryPointType === "video")?.uri ||
    "";

  const startTime = new Date(event.start.dateTime || event.start.date);
  const minutesLeft = Math.round((startTime - Date.now()) / 60000);

  chrome.notifications.create(`meet-${event.id}`, {
    type: "basic",
    iconUrl: "icons/icon128.png",
    title: `Meeting in ~${minutesLeft} min`,
    message: title,
    buttons: meetLink ? [{ title: "Join Now" }] : [],
    requireInteraction: true,
    priority: 2,
  });

  // Store link so we can open it on button click
  if (meetLink) {
    chrome.storage.session.set({ [`link-meet-${event.id}`]: meetLink });
  }
}

// --- Dedup: track which events we've already notified ---

async function getNotified() {
  const { notified = {} } = await chrome.storage.session.get("notified");
  return notified;
}

async function markNotified(eventId) {
  const notified = await getNotified();
  notified[eventId] = Date.now();
  // Prune entries older than 2 hours
  for (const [id, ts] of Object.entries(notified)) {
    if (Date.now() - ts > 2 * 60 * 60 * 1000) delete notified[id];
  }
  await chrome.storage.session.set({ notified });
}

// --- Main check loop ---

async function checkMeetings() {
  let token;
  try {
    token = await getAuthToken();
  } catch {
    return; // user not signed in — silently skip
  }

  let events;
  try {
    // Fetch wide window for popup display (1 hour ahead)
    events = await fetchUpcomingMeetEvents(token, LOOKAHEAD_MS);
  } catch (e) {
    console.warn("GMeet Notifier: calendar error:", e.message);
    return;
  }

  // Cache slim event list for popup
  const popupEvents = events.map((e) => ({
    id: e.id,
    title: e.summary || "Meeting",
    startTime: e.start.dateTime || e.start.date,
    meetLink:
      e.hangoutLink ||
      e.conferenceData?.entryPoints?.find((ep) => ep.entryPointType === "video")?.uri ||
      "",
  }));
  chrome.storage.session.set({ popupEvents });

  const notified = await getNotified();

  for (const event of events) {
    if (notified[event.id]) continue;

    const startTime = new Date(event.start.dateTime || event.start.date);
    const msUntil = startTime - Date.now();

    if (msUntil <= NOTIFY_BEFORE_MS) {
      await markNotified(event.id);
      showNotification(event);
      playRing();
    }
  }
}

// --- Popup requests fresh data ---

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "GET_EVENTS") {
    chrome.storage.session.get("popupEvents", ({ popupEvents }) => {
      sendResponse({ events: popupEvents || [] });
    });
    return true; // keep channel open for async response
  }
  if (msg.type === "TEST_RING") {
    playRing();
  }
});

// --- Notification button click: open Meet ---

chrome.notifications.onButtonClicked.addListener(async (notifId, btnIdx) => {
  if (btnIdx === 0) {
    const { [`link-${notifId}`]: url } = await chrome.storage.session.get(`link-${notifId}`);
    if (url) chrome.tabs.create({ url });
  }
});

// --- Alarm setup ---

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "checkMeetings") checkMeetings();
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create("checkMeetings", {
    periodInMinutes: CHECK_INTERVAL_MINUTES,
  });
  checkMeetings(); // run immediately on install
});

chrome.runtime.onStartup.addListener(() => {
  checkMeetings();
});
