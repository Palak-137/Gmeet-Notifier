const statusDot      = document.getElementById("statusDot");
const authSection    = document.getElementById("authSection");
const meetingsSection= document.getElementById("meetingsSection");
const meetingList    = document.getElementById("meetingList");
const signInBtn      = document.getElementById("signInBtn");
const signOutBtn     = document.getElementById("signOutBtn");
const testBtn        = document.getElementById("testBtn");

// Card accent colors (cycles through meetings)
const COLORS = ["#1a73e8", "#34a853", "#fbbc04", "#ea4335", "#a142f4"];

let countdownTimer = null;
let cachedEvents   = [];

// ── Auth state ──

function showSignedIn(yes) {
  statusDot.className = "status-dot" + (yes ? " active" : "");
  authSection.style.display    = yes ? "none"  : "block";
  meetingsSection.style.display = yes ? "block" : "none";
}

chrome.identity.getAuthToken({ interactive: false }, (token) => {
  const ok = !!token && !chrome.runtime.lastError;
  showSignedIn(ok);
  if (ok) loadMeetings();
});

signInBtn.addEventListener("click", () => {
  chrome.identity.getAuthToken({ interactive: true }, (token) => {
    const ok = !!token && !chrome.runtime.lastError;
    showSignedIn(ok);
    if (ok) loadMeetings();
  });
});

signOutBtn.addEventListener("click", () => {
  chrome.identity.getAuthToken({ interactive: false }, (token) => {
    if (!token) return;
    chrome.identity.removeCachedAuthToken({ token }, () => {
      fetch(`https://accounts.google.com/o/oauth2/revoke?token=${token}`);
      clearInterval(countdownTimer);
      showSignedIn(false);
    });
  });
});

testBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "TEST_RING" });
});

// ── Load + render meetings ──

function loadMeetings() {
  chrome.runtime.sendMessage({ type: "GET_EVENTS" }, (res) => {
    cachedEvents = res?.events || [];
    renderMeetings();

    // Refresh countdown display every second
    clearInterval(countdownTimer);
    countdownTimer = setInterval(renderMeetings, 1000);
  });
}

function renderMeetings() {
  const now = Date.now();

  // Filter to events still in the future (or just started within 5 min)
  const upcoming = cachedEvents.filter((e) => {
    const start = new Date(e.startTime).getTime();
    return start > now - 5 * 60 * 1000;
  });

  if (upcoming.length === 0) {
    meetingList.innerHTML = `<div class="no-meetings">No upcoming Meet sessions<br>in the next hour</div>`;
    return;
  }

  meetingList.innerHTML = "";

  upcoming.forEach((event, i) => {
    const startMs   = new Date(event.startTime).getTime();
    const msLeft    = startMs - now;
    const color     = COLORS[i % COLORS.length];

    const card = document.createElement("div");
    card.className = "meeting-card";

    // Color bar
    const bar = document.createElement("div");
    bar.className = "meeting-color";
    bar.style.background = color;

    // Info
    const info = document.createElement("div");
    info.className = "meeting-info";

    const titleEl = document.createElement("div");
    titleEl.className = "meeting-title";
    titleEl.textContent = event.title;

    const timeEl = document.createElement("div");
    timeEl.className = "meeting-time";
    timeEl.textContent = formatTime(new Date(event.startTime));

    info.appendChild(titleEl);
    info.appendChild(timeEl);

    // Countdown badge
    const badge = document.createElement("span");
    badge.className = "countdown " + countdownClass(msLeft);
    badge.textContent = formatCountdown(msLeft);

    card.appendChild(bar);
    card.appendChild(info);
    card.appendChild(badge);

    // Join button (only if Meet link available)
    if (event.meetLink) {
      const btn = document.createElement("button");
      btn.className = "join-btn";
      btn.textContent = "Join";
      btn.addEventListener("click", () => chrome.tabs.create({ url: event.meetLink }));
      card.appendChild(btn);
    }

    meetingList.appendChild(card);
  });
}

// ── Helpers ──

function formatTime(date) {
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatCountdown(ms) {
  if (ms <= 0)      return "Now";
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;

  if (h > 0)  return `${h}h ${m}m`;
  if (m >= 1) return `${m}m ${s}s`;
  return `${s}s`;
}

function countdownClass(ms) {
  const min = ms / 60000;
  if (min <= 5)  return "soon";
  if (min <= 15) return "medium";
  return "later";
}
