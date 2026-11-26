// Big-screen page. ?mode=board (desktop card), shout (overlay only), default both.
const params = new URLSearchParams(location.search);
const KEY = params.get('key') || '';
const MODE = params.get('mode') || 'both';
const ADJUST = params.has('adjust');
const host = window.boardHost; // provided by the Electron client's preload

const $ = (id) => document.getElementById(id);
let state = null;
let connState = null; // true | false | null, so the message can be re-translated

try {
  const saved = localStorage.getItem('cb-lang');
  if (I18N[saved]) LANG = saved; // until the server tells us
} catch {}

document.body.classList.add(`mode-${MODE}`);
if (ADJUST) document.body.classList.add('adjust');
if (MODE === 'shout') $('board').hidden = true;

let adjustHint = null;
if (ADJUST) {
  adjustHint = document.createElement('div');
  adjustHint.className = 'adjust-hint';
  document.body.append(adjustHint);
}

// ---------- collapse ----------

let collapsed = false;

function applyCollapsed() {
  if (MODE === 'shout') return;
  $('board').hidden = collapsed;
  $('mini').hidden = !collapsed;
  renderMini();
}

function setCollapsed(v) {
  collapsed = v;
  if (host) host.setCollapsed(v);
  else {
    try {
      localStorage.setItem('board-collapsed', v ? '1' : '');
    } catch {}
  }
  applyCollapsed();
}

$('collapse').addEventListener('click', () => setCollapsed(true));
$('mini').addEventListener('click', () => setCollapsed(false));
$('collapse').hidden = ADJUST;

if (MODE !== 'shout' && !ADJUST) {
  if (host && host.getCollapsed) {
    host.getCollapsed().then((v) => {
      collapsed = !!v;
      applyCollapsed();
    });
    // The tray icon can collapse/expand the card too.
    host.onCollapsed((v) => {
      collapsed = v;
      applyCollapsed();
    });
  } else {
    try {
      collapsed = !!localStorage.getItem('board-collapsed');
    } catch {}
    applyCollapsed();
  }
}

// Desktop-client diagnostics: does the mouse reach the card at all?
if (host && host.log && MODE === 'board') {
  let n = 0;
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (n++ < 12) host.log(`pointerdown on ${e.target.id || e.target.className || e.target.tagName}`);
    },
    true,
  );
}

// ---------- board ----------

function renderClock() {
  const now = new Date(clock.now());
  const hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $('date').textContent =
    LANG === 'en'
      ? `${weekNames()[weekday(now)]}, ${now.toLocaleString('en-US', { month: 'short' })} ${now.getDate()}`
      : `${now.getMonth() + 1}月${now.getDate()}日 ${weekNames()[weekday(now)]}`;
  $('clock').textContent = hm;
  $('miniClock').textContent = hm;
}

function renderDuty() {
  const { text, table } = dutyFor(state.duty, new Date(clock.now()));
  $('dutyTag').textContent = state.duty.rotation ? tableName(table) : '';
  const lines = text.split('\n').filter((l) => l.trim());
  $('duty').innerHTML = lines.length
    ? lines
        .map((l) => {
          const m = /^(.{1,16}?)[：:](.*)$/.exec(l);
          if (!m) return `<p class="duty-plain">${esc(l)}</p>`;
          const names = splitNames(m[2]);
          return `<div class="duty-row"><span class="duty-tag">${esc(m[1].trim())}</span><div class="names">${names
            .map((n) => `<span>${esc(n)}</span>`)
            .join('')}</div></div>`;
        })
        .join('')
    : `<p class="empty">${esc(t('screen.noDuty'))}</p>`;
}

const activeNotices = () => {
  const now = clock.now();
  return state.notices.filter((n) => !n.expireAt || n.expireAt > now);
};

function renderNotices() {
  const now = clock.now();
  const list = activeNotices();
  $('noticeCount').textContent = list.length ? t('screen.count', { n: list.length }) : '';
  $('notices').innerHTML = list.length
    ? list
        .map(
          (n) =>
            `<div class="notice">${now - n.createdAt < 3600e3 ? `<b class="new">${esc(t('screen.new'))}</b>` : ''}${esc(n.text)}</div>`,
        )
        .join('')
    : `<p class="empty">${esc(t('screen.noNotice'))}</p>`;
  $('notices').scrollTop = 0;
  scrollPause = 60;
}

const toMin = (t) => (t ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : NaN);

// Today's non-empty periods with status: done / now / next / ''.
function todayPeriods() {
  const now = new Date(clock.now());
  const mins = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const subjects = state.schedule.days[weekday(now)] || [];
  let nextMarked = false;
  return state.schedule.periods
    .map((p, i) => ({ ...p, subject: subjects[i] || '' }))
    .filter((p) => p.subject)
    .map((p) => {
      const s = toMin(p.start);
      const e = toMin(p.end);
      let status = '';
      if (mins >= e) status = 'done';
      else if (mins >= s) status = 'now';
      else if (!nextMarked) status = 'next';
      if (status === 'now' || status === 'next') nextMarked = true;
      return { ...p, status, left: Math.ceil(e - mins), progress: e > s ? (mins - s) / (e - s) : 0 };
    });
}

function renderSchedule() {
  const rows = todayPeriods();
  if (!rows.length) {
    $('sched').innerHTML = `<p class="empty">${esc(t('screen.noClass'))}</p>`;
    return;
  }
  $('sched').innerHTML = rows
    .map((p) => {
      const tag =
        p.status === 'now'
          ? `<em>${esc(t('screen.left', { n: p.left }))}</em>`
          : p.status === 'next'
            ? `<em>${esc(t('screen.next'))}</em>`
            : `<span class="tm">${esc(p.start)}</span>`;
      const bar = p.status === 'now' ? `<i class="bar" style="width:${(p.progress * 100).toFixed(1)}%"></i>` : '';
      return `<li class="${p.status}">${bar}<span class="pn">${esc(p.name)}</span><span class="sub">${esc(p.subject)}</span>${tag}</li>`;
    })
    .join('');
}

function renderMini() {
  if (!state || !collapsed) return;
  $('miniCls').textContent = state.className;
  const rows = todayPeriods();
  const cur = rows.find((p) => p.status === 'now');
  const next = rows.find((p) => p.status === 'next');
  const parts = [];
  if (cur) parts.push(`<b>${esc(cur.subject)}</b> ${esc(t('screen.left', { n: cur.left }))}`);
  else if (next) parts.push(`${esc(t('screen.next'))} <b>${esc(next.subject)}</b> ${esc(next.start)}`);
  const n = activeNotices().length;
  if (n) parts.push(`<span class="mini-notice">${esc(t('screen.miniNotices', { n }))}</span>`);
  $('miniInfo').innerHTML = parts.join('<i class="sep"></i>') || esc(t('screen.done'));
}

function renderBoard() {
  if (!state || MODE === 'shout') return;
  $('cls').textContent = state.className;
  renderClock();
  renderDuty();
  renderNotices();
  renderSchedule();
  renderMini();
}

// Notices that don't fit scroll slowly, pausing at both ends.
let scrollPause = 60;
setInterval(() => {
  const el = $('notices');
  if (collapsed || el.scrollHeight <= el.clientHeight + 2) {
    el.classList.remove('overflow');
    return;
  }
  el.classList.add('overflow');
  if (scrollPause > 0) {
    scrollPause--;
    return;
  }
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) {
    el.scrollTop = 0;
    scrollPause = 80;
  } else {
    el.scrollTop += 1;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) scrollPause = 60;
  }
}, 50);

// ---------- shout overlay ----------

const rung = new Set();
const dismissed = new Set();
let overlayShown = false;

function fitText(text) {
  const n = [...text].length;
  return n <= 8 ? '9vw' : n <= 16 ? '6.5vw' : n <= 30 ? '5vw' : n <= 60 ? '3.8vw' : '3vw';
}

function updateShout() {
  if (MODE === 'board') return;
  const s = state && state.shout;
  const now = clock.now();
  const active = !!(s && s.endAt > now && !dismissed.has(s.id));
  if (active) {
    if ($('shoutText').dataset.id !== s.id) {
      $('shoutText').dataset.id = s.id;
      $('shoutText').textContent = s.text;
      $('shoutText').style.fontSize = fitText(s.text);
    }
    $('shoutCd').textContent = t('screen.closeIn', { n: Math.max(1, Math.ceil((s.endAt - now) / 1000)) });
    if (!rung.has(s.id)) {
      rung.add(s.id);
      ring(s.rings);
    }
  }
  $('shout').hidden = !active;
  if (active !== overlayShown) {
    overlayShown = active;
    if (host) host.setShoutVisible(active);
  }
}

$('shoutClose').addEventListener('click', () => {
  if (state && state.shout) dismissed.add(state.shout.id);
  updateShout();
});

// ---------- bell (synthesised, no audio files) ----------

let audio;
function tone(freq, start, dur, gain) {
  const osc = audio.createOscillator();
  const g = audio.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(gain, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, start + dur);
  osc.connect(g).connect(audio.destination);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

function ring(times) {
  if (!times) return;
  audio ||= new AudioContext();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
  const t0 = audio.currentTime + 0.05;
  for (let i = 0; i < times; i++) {
    const at = t0 + i * 1.6;
    tone(880, at, 1.2, 0.45);
    tone(1760, at, 0.5, 0.12);
    tone(659, at + 0.5, 1.4, 0.45);
    tone(1318, at + 0.5, 0.6, 0.12);
  }
}

// Plain browsers block audio until a click; the Electron client doesn't.
if (MODE !== 'board' && !host) {
  audio = new AudioContext();
  if (audio.state === 'suspended') {
    $('soundHint').hidden = false;
    document.addEventListener(
      'click',
      () => {
        audio.resume();
        $('soundHint').hidden = true;
      },
      { once: true },
    );
  }
}

// ---------- language ----------

function relabel() {
  applyI18n();
  document.title = t('app.name');
  if (adjustHint) adjustHint.textContent = t('screen.adjust');
  renderClock();
  renderConn();
  renderBoard();
  updateShout();
}

// ---------- wiring ----------

let connDetail = null; // 'badKey' | 'unreachable' | null

function renderConn() {
  const el = $('conn');
  if (!KEY) {
    el.className = 'conn bad';
    el.textContent = t('screen.noKey');
    return;
  }
  el.className = `conn ${connState === false ? 'bad' : connState ? 'ok' : ''}`;
  el.textContent = connState === false ? t(connDetail ? `screen.${connDetail}` : 'screen.lost') : '';
}

function setConn(ok) {
  connState = ok;
  connDetail = null;
  renderConn();
  if (ok || !KEY) return;
  fetch(`/api/screen-check?key=${encodeURIComponent(KEY)}`).then(
    (r) => {
      if (r.status === 401) connDetail = 'badKey';
      renderConn();
    },
    () => {
      connDetail = 'unreachable';
      renderConn();
    },
  );
}

if (KEY) {
  openStream(
    `/api/events?key=${encodeURIComponent(KEY)}`,
    (s) => {
      state = s;
      clock.sync(s.serverNow);
      if (s.lang && s.lang !== LANG) {
        try {
          localStorage.setItem('cb-lang', s.lang);
        } catch {}
        LANG = s.lang;
        relabel();
        return;
      }
      renderBoard();
      updateShout();
    },
    setConn,
  );
}

let lastMinute = -1;
setInterval(() => {
  const m = Math.floor(clock.now() / 60000);
  if (m !== lastMinute) {
    lastMinute = m;
    renderClock();
    if (state && MODE !== 'shout') {
      // Refresh time-dependent parts without resetting the notice scroll.
      renderDuty();
      renderSchedule();
      renderMini();
      if (activeNotices().length !== $('notices').querySelectorAll('.notice').length) renderNotices();
    }
  }
  updateShout();
}, 500);

relabel();
