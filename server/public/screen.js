// Big-screen page. ?mode=board (desktop card), shout (overlay only), default both.
const params = new URLSearchParams(location.search);
const KEY = params.get('key') || '';
const MODE = params.get('mode') || 'both';
const ADJUST = params.has('adjust');
const host = window.boardHost; // provided by the Electron client's preload

const $ = (id) => document.getElementById(id);
let state = null;

document.body.classList.add(`mode-${MODE}`);
if (ADJUST) document.body.classList.add('adjust');
if (MODE === 'shout') $('board').hidden = true;
if (ADJUST) {
  const hint = document.createElement('div');
  hint.className = 'adjust-hint';
  hint.textContent = '拖动标题栏移动、拖边缘调整大小；调整好后关闭此窗口即可保存';
  document.body.append(hint);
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
  } else {
    try {
      collapsed = !!localStorage.getItem('board-collapsed');
    } catch {}
    applyCollapsed();
  }
}

// ---------- board ----------

function renderClock() {
  const now = new Date(clock.now());
  const hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $('date').textContent = `${now.getMonth() + 1}月${now.getDate()}日 ${WEEK[weekday(now)]}`;
  $('clock').textContent = hm;
  $('miniClock').textContent = hm;
}

function renderDuty() {
  const { text, table } = dutyFor(state.duty, new Date(clock.now()));
  $('dutyTag').textContent = state.duty.rotation ? TABLE_NAMES[table] : '';
  const lines = text.split('\n').filter((l) => l.trim());
  $('duty').innerHTML = lines.length
    ? lines
        .map((l) => {
          const m = /^(.{1,8}?)[：:](.*)$/.exec(l);
          if (!m) return `<p class="duty-plain">${esc(l)}</p>`;
          const names = m[2].split(/[、，,\s]+/).filter(Boolean);
          return `<div class="duty-row"><span class="duty-tag">${esc(m[1])}</span><div class="names">${names
            .map((n) => `<span>${esc(n)}</span>`)
            .join('')}</div></div>`;
        })
        .join('')
    : '<p class="empty">今日无值日安排</p>';
}

const activeNotices = () => {
  const now = clock.now();
  return state.notices.filter((n) => !n.expireAt || n.expireAt > now);
};

function renderNotices() {
  const now = clock.now();
  const list = activeNotices();
  $('noticeCount').textContent = list.length ? `${list.length} 条` : '';
  $('notices').innerHTML = list.length
    ? list
        .map(
          (n) =>
            `<div class="notice">${now - n.createdAt < 3600e3 ? '<b class="new">新</b>' : ''}${esc(n.text)}</div>`,
        )
        .join('')
    : '<p class="empty">暂无通知</p>';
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
    $('sched').innerHTML = '<p class="empty">今天没有课程安排</p>';
    return;
  }
  $('sched').innerHTML = rows
    .map((p) => {
      const tag =
        p.status === 'now' ? `<em>还剩 ${p.left} 分</em>` : p.status === 'next' ? '<em>下一节</em>' : `<span class="tm">${esc(p.start)}</span>`;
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
  if (cur) parts.push(`<b>${esc(cur.subject)}</b> 还剩 ${cur.left} 分`);
  else if (next) parts.push(`下一节 <b>${esc(next.subject)}</b> ${esc(next.start)}`);
  const n = activeNotices().length;
  if (n) parts.push(`<span class="mini-notice">${n} 条通知</span>`);
  $('miniInfo').innerHTML = parts.join('<i class="sep"></i>') || '今日课程已结束';
}

function renderBoard() {
  if (!state || MODE === 'shout') return;
  $('cls').textContent = state.className;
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
    $('shoutLeft').textContent = Math.max(1, Math.ceil((s.endAt - now) / 1000));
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
    const t = t0 + i * 1.6;
    tone(880, t, 1.2, 0.45);
    tone(1760, t, 0.5, 0.12);
    tone(659, t + 0.5, 1.4, 0.45);
    tone(1318, t + 0.5, 0.6, 0.12);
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

// ---------- wiring ----------

function setConn(ok) {
  $('conn').className = `conn ${ok ? 'ok' : 'bad'}`;
  $('conn').textContent = ok ? '' : '连接中断，正在重连…';
  if (ok) return;
  fetch(`/api/screen-check?key=${encodeURIComponent(KEY)}`).then(
    (r) => {
      if (r.status === 401) $('conn').textContent = '大屏密钥错误，请核对 config.json 里的 key';
    },
    () => ($('conn').textContent = '连不上服务器，正在重连…'),
  );
}

if (!KEY) {
  setConn(false);
  $('conn').textContent = '缺少大屏密钥（网址需带 ?key=…）';
} else {
  openStream(
    `/api/events?key=${encodeURIComponent(KEY)}`,
    (s) => {
      state = s;
      clock.sync(s.serverNow);
      renderClock();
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
renderClock();
