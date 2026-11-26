const $ = (id) => document.getElementById(id);
let state = null;
let streaming = false;

// ---------- icons (inline SVG so they look the same in every browser) ----------

const ICONS = {
  megaphone: '<path d="M3 11v2a1 1 0 0 0 1 1h2l5 4V6L6 10H4a1 1 0 0 0-1 1z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
  clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6M9 16h4"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  external: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><path d="M15 3h6v6M10 14 21 3"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  board: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 9h8M8 13h8M8 17h4"/>',
};

function injectIcons(root = document) {
  root.querySelectorAll('[data-ico]').forEach((el) => {
    if (!el.firstChild) el.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[el.dataset.ico] || ''}</svg>`;
  });
}
const icon = (name) => `<i class="ico">${`<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`}</i>`;

// ---------- helpers ----------

// Before the server has told us the language: what this browser used last, else its own language.
(function initLang() {
  let saved = null;
  try {
    saved = localStorage.getItem('cb-lang');
  } catch {}
  LANG = I18N[saved] ? saved : /^zh/i.test(navigator.language) ? 'zh-CN' : 'en';
})();

// The server sends error codes ("err.password"); show them in the current language.
const errText = (code) => (code && (I18N[LANG][code] || I18N['zh-CN'][code]) ? t(code) : code || t('err.request'));

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/api/login') {
    showLogin();
    throw new Error(t('err.loginExpired'));
  }
  if (!res.ok) throw new Error(errText(data.error));
  return data;
}

let toastTimer;
function toast(msg, bad = false) {
  const el = $('toast');
  el.textContent = msg;
  el.className = `toast show${bad ? ' bad' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = 'toast'), 2200);
}

// Run an async action with button lock + toast. `okKey` is a translation key.
async function act(btn, fn, okKey) {
  if (btn) btn.disabled = true;
  try {
    await fn();
    if (okKey) toast(t(okKey));
  } catch (e) {
    toast(e.message, true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

function segment(el, value, onPick) {
  el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === value));
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) onPick(b.dataset.v);
  };
}

function dayTabs(el, current, onPick) {
  const today = weekday(new Date());
  el.innerHTML = weekNames()
    .map((w, i) => `<button type="button" data-v="${i}" class="${i === current ? 'on' : ''}${i === today ? ' today' : ''}">${esc(w)}<i></i></button>`)
    .join('');
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) onPick(Number(b.dataset.v));
  };
}

const fmtTime = (ms) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

// navigator.clipboard needs HTTPS; this site is plain HTTP, so fall back to execCommand.
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch {}
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.cssText = 'position:fixed;opacity:0';
  document.body.append(ta);
  ta.select();
  document.execCommand('copy');
  ta.remove();
}

// ---------- language ----------

let langBusy = false;

function rememberLang() {
  try {
    localStorage.setItem('cb-lang', LANG);
  } catch {}
}

function onLangChanged() {
  rememberLang();
  applyI18n();
  document.title = `${t('app.name')} · ${t('app.teacher')}`;
  $('loginLang').textContent = LANG === 'en' ? LANGS['zh-CN'] : LANGS.en;
  buildSelects();
  buildPresets();
  setShoutMode(shoutMode);
  if (state) renderAll();
}

$('loginLang').addEventListener('click', () => {
  LANG = LANG === 'en' ? 'zh-CN' : 'en';
  onLangChanged();
});

// ---------- login / boot ----------

function showLogin() {
  $('app').hidden = true;
  $('login').hidden = false;
  $('loginPw').focus();
}

$('loginForm').addEventListener('submit', (e) => {
  e.preventDefault();
  $('loginErr').textContent = '';
  act(e.submitter, async () => {
    try {
      await api('POST', '/api/login', { password: $('loginPw').value });
    } catch (err) {
      $('loginErr').textContent = err.message;
      return;
    }
    $('loginPw').value = '';
    start();
  });
});

$('logout').addEventListener('click', () =>
  act(null, async () => {
    await api('POST', '/api/logout');
    location.reload();
  }),
);

function start() {
  $('login').hidden = true;
  $('app').hidden = false;
  if (streaming) return;
  streaming = true;
  openStream('/api/events', onState, (ok) => {
    if (!ok) {
      $('online').className = 'pill bad';
      $('online').textContent = t('status.lost');
      // A 401 closes the stream; find out whether we were logged out.
      fetch('/api/state').then((r) => r.status === 401 && showLogin(), () => {});
    }
  });
}

// ---------- tabs ----------

document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
  document.querySelectorAll('main section').forEach((s) => (s.hidden = s.dataset.tab !== b.dataset.go));
  window.scrollTo(0, 0);
});

// ---------- state ----------

function onState(s) {
  state = s;
  clock.sync(s.serverNow);
  if (s.lang && s.lang !== LANG && !langBusy) {
    LANG = s.lang;
    onLangChanged(); // re-renders everything
    return;
  }
  renderAll();
}

function renderAll() {
  $('clsName').textContent = state.className;
  $('online').className = `pill ${state.screenOnline ? 'ok' : 'off'}`;
  $('online').textContent = t(state.screenOnline ? 'status.online' : 'status.offline');
  renderShoutStatus();
  if (!duty.dirty) loadDuty();
  else renderDuty();
  renderNotices();
  if (!sched.dirty) loadSchedule();
  else renderSchedule();
  if (!settingsDirty) loadSettings();
  else renderScreenInfo();
  segment($('setLang'), LANG, pickLang);
}

// ---------- shout ----------

const fillSelect = (el, items) => {
  const prev = el.value;
  el.innerHTML = items.map(([v, label]) => `<option value="${v}">${esc(label)}</option>`).join('');
  if ([...el.options].some((o) => o.value === prev)) el.value = prev;
};

function buildSelects() {
  const dur = $('shoutDur').value || '30';
  const rings = $('shoutRings').value || '3';
  fillSelect(
    $('shoutDur'),
    [10, 20, 30, 60, 120, 300].map((n) => [n, n < 60 ? t('shout.sec', { n }) : t('shout.min', { n: n / 60 })]),
  );
  fillSelect(
    $('shoutRings'),
    [0, 1, 3, 5].map((n) => [n, n === 0 ? t('shout.ring0') : t('shout.ringN', { n })]),
  );
  $('shoutDur').value = dur;
  $('shoutRings').value = rings;
  const keep = $('noticeDays').value || '3';
  fillSelect(
    $('noticeDays'),
    [1, 3, 7, 30, 0].map((n) => [n, n === 0 ? t('notice.forever') : t('notice.days', { n })]),
  );
  $('noticeDays').value = keep;
}

function buildPresets() {
  $('shoutPresets').innerHTML = t('shout.presets')
    .split('|')
    .map((p) => `<button type="button" class="chip">${esc(p)}</button>`)
    .join('');
}

$('shoutPresets').addEventListener('click', (e) => {
  if (!e.target.classList.contains('chip')) return;
  $('shoutText').value = e.target.textContent;
  $('shoutText').focus();
});

let shoutMode = 'now';
function setShoutMode(v) {
  shoutMode = v;
  segment($('shoutMode'), v, setShoutMode);
  $('shoutAtWrap').hidden = v !== 'later';
  $('shoutGoText').textContent = t(v === 'now' ? 'shout.now' : 'shout.later');
  if (v === 'later' && !$('shoutAt').value) {
    const d = new Date(Date.now() + 10 * 60000);
    $('shoutAt').value = `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}

$('shoutGo').addEventListener('click', (e) =>
  act(
    e.currentTarget,
    async () => {
      const body = {
        text: $('shoutText').value,
        duration: Number($('shoutDur').value),
        rings: Number($('shoutRings').value),
      };
      if (shoutMode === 'later') {
        if (!$('shoutAt').value) throw new Error(t('shout.pickTime'));
        // datetime-local is phone-local time; convert to server clock.
        body.at = new Date($('shoutAt').value).getTime() + clock.offset;
      }
      await api('POST', '/api/shout', body);
      $('shoutText').value = '';
    },
    shoutMode === 'now' ? 'shout.sent' : 'shout.queued',
  ),
);

function renderShoutStatus() {
  if (!state) return;
  const a = state.shout;
  const left = a ? Math.ceil((a.endAt - clock.now()) / 1000) : 0;
  $('shoutActive').innerHTML =
    a && left > 0
      ? `<div class="live">${esc(t('shout.live'))}: “${esc(a.text)}” · ${esc(t('shout.left', { n: left }))}</div>
         <button type="button" class="btn outline-danger" id="shoutCancel">${esc(t('shout.cancel'))}</button>`
      : '';
  const list = state.scheduledShouts;
  $('shoutScheduledCard').hidden = !list.length;
  $('shoutScheduled').innerHTML = list
    .map(
      (x) => `<div class="item"><div><b>${fmtTime(x.at)}</b> · ${esc(t('shout.sec', { n: x.duration }))} · ${esc(t('shout.ringN', { n: x.rings }))}<br>${esc(x.text)}</div>
        <button type="button" class="btn ghost sm" data-cancel="${x.id}">${esc(t('common.cancel'))}</button></div>`,
    )
    .join('');
}
setInterval(renderShoutStatus, 1000);

$('shoutActive').addEventListener('click', (e) => {
  if (e.target.id === 'shoutCancel') act(e.target, () => api('DELETE', '/api/shout'), 'common.cancelled');
});
$('shoutScheduled').addEventListener('click', (e) => {
  const id = e.target.dataset.cancel;
  if (id) act(e.target, () => api('DELETE', `/api/shout/scheduled/${id}`), 'common.cancelled');
});

// ---------- duty ----------

const duty = { draft: null, table: 'common', day: weekday(new Date()), dirty: false };

function loadDuty() {
  duty.draft = structuredClone(state.duty);
  if (duty.draft.rotation && duty.table === 'common') duty.table = dutyParity(duty.draft, new Date());
  renderDuty();
}

function renderDuty() {
  const d = duty.draft;
  if (!d) return;
  if (!d.rotation) duty.table = 'common';
  $('dutyRot').checked = d.rotation;
  $('dutyRotBox').hidden = !d.rotation;
  $('dutyTable').querySelectorAll('button').forEach((b) => (b.textContent = tableName(b.dataset.v)));
  segment($('dutyTable'), duty.table, (v) => {
    duty.table = v;
    renderDuty();
  });
  $('dutyParity').textContent = d.oddAnchor
    ? t('duty.thisWeek', { name: tableName(dutyParity(d, new Date())) })
    : t('duty.notCalibrated');
  dayTabs($('dutyDays'), duty.day, (i) => {
    duty.day = i;
    renderDuty();
  });
  $('dutyText').value = d.tables[duty.table][duty.day];
  const what = `${d.rotation ? `${tableName(duty.table)} · ` : ''}${weekNames()[duty.day]}`;
  $('dutyEditing').textContent = t('duty.editing', { what });
  $('dutyRoster').innerHTML = state.roster.length
    ? state.roster.map((n) => `<button type="button" class="chip">${esc(n)}</button>`).join('')
    : `<span class="muted sm">${esc(t('duty.rosterEmpty'))}</span>`;
}

$('dutyRot').addEventListener('change', (e) => {
  duty.draft.rotation = e.target.checked;
  if (e.target.checked) duty.table = dutyParity(duty.draft, new Date());
  duty.dirty = true;
  renderDuty();
});

$('dutyText').addEventListener('input', (e) => {
  duty.draft.tables[duty.table][duty.day] = e.target.value;
  duty.dirty = true;
});

$('dutyRoster').addEventListener('click', (e) => {
  if (!e.target.classList.contains('chip')) return;
  const ta = $('dutyText');
  const pos = ta.selectionStart ?? ta.value.length;
  const before = ta.value.slice(0, pos);
  const sep = before !== '' && !/[\n：:、，,;；]\s*$/.test(before) ? t('duty.nameSep') : '';
  const ins = sep + e.target.textContent;
  ta.value = before + ins + ta.value.slice(ta.selectionEnd ?? pos);
  ta.selectionStart = ta.selectionEnd = pos + ins.length;
  ta.dispatchEvent(new Event('input'));
});

async function saveDuty() {
  await api('PUT', '/api/duty', duty.draft);
  duty.dirty = false;
}

$('dutyCalib').addEventListener('click', (e) => {
  duty.draft.oddAnchor = ymd(mondayOf(new Date()));
  act(e.currentTarget, saveDuty, 'duty.calibrated');
});
$('dutySave').addEventListener('click', (e) => act(e.currentTarget, saveDuty, 'duty.saved'));

// ---------- notices ----------

$('noticeGo').addEventListener('click', (e) =>
  act(
    e.currentTarget,
    async () => {
      await api('POST', '/api/notices', { text: $('noticeText').value, days: Number($('noticeDays').value) });
      $('noticeText').value = '';
    },
    'notice.posted',
  ),
);

function renderNotices() {
  const list = state.notices;
  $('noticeList').innerHTML = list.length
    ? list
        .map(
          (n) => `<div class="item"><div>${esc(n.text).replace(/\n/g, '<br>')}<br>
            <small class="muted">${esc(t('notice.posted_at', { time: fmtTime(n.createdAt) }))} · ${
              n.expireAt ? esc(t('notice.until', { time: fmtTime(n.expireAt) })) : esc(t('notice.forever'))
            }</small></div>
            <button type="button" class="icon-btn" data-del="${n.id}" title="${esc(t('common.delete'))}">${icon('x')}</button></div>`,
        )
        .join('')
    : `<p class="muted sm">${esc(t('notice.empty'))}</p>`;
}

$('noticeList').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-del]');
  if (btn) act(btn, () => api('DELETE', `/api/notices/${btn.dataset.del}`), 'common.deleted');
});

// ---------- timetable ----------

const sched = { draft: null, day: weekday(new Date()), dirty: false };

function loadSchedule() {
  sched.draft = structuredClone(state.schedule);
  renderSchedule();
}

function renderSchedule() {
  if (!sched.draft) return;
  const { periods, days } = sched.draft;
  dayTabs($('schedDays'), sched.day, (i) => {
    sched.day = i;
    renderSchedule();
  });
  $('schedRows').innerHTML = periods
    .map(
      (p, i) => `<div class="prow" data-i="${i}">
        <input data-f="name" value="${esc(p.name)}" placeholder="${esc(t('sched.name'))}">
        <input data-f="start" type="time" value="${esc(p.start)}">
        <span>–</span>
        <input data-f="end" type="time" value="${esc(p.end)}">
        <button type="button" class="del" data-del="${i}" title="${esc(t('sched.del'))}">${icon('x')}</button>
        <input data-f="subject" class="subj" value="${esc(days[sched.day][i])}" placeholder="${esc(t('sched.subjectPh', { day: weekNames()[sched.day] }))}">
      </div>`,
    )
    .join('');
}

$('schedRows').addEventListener('input', (e) => {
  const row = e.target.closest('.prow');
  if (!row) return;
  const i = Number(row.dataset.i);
  const f = e.target.dataset.f;
  if (f === 'subject') sched.draft.days[sched.day][i] = e.target.value;
  else sched.draft.periods[i][f] = e.target.value;
  sched.dirty = true;
});

$('schedRows').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-del]');
  if (!btn) return;
  const i = Number(btn.dataset.del);
  sched.draft.periods.splice(i, 1);
  sched.draft.days.forEach((d) => d.splice(i, 1));
  sched.dirty = true;
  renderSchedule();
});

$('schedAdd').addEventListener('click', () => {
  const ps = sched.draft.periods;
  const last = ps[ps.length - 1];
  ps.push({ name: t('sched.newName', { n: ps.length + 1 }), start: last ? last.end : '08:00', end: '' });
  sched.draft.days.forEach((d) => d.push(''));
  sched.dirty = true;
  renderSchedule();
});

$('schedSave').addEventListener('click', (e) =>
  act(
    e.currentTarget,
    async () => {
      await api('PUT', '/api/schedule', sched.draft);
      sched.dirty = false;
    },
    'sched.saved',
  ),
);

// ---------- settings ----------

let settingsDirty = false;

function renderScreenInfo() {
  $('setScreen').textContent = JSON.stringify({ serverUrl: location.origin, key: state.screenKey }, null, 2);
  $('setScreenLink').href = `${location.origin}/screen?key=${state.screenKey}`;
}

function loadSettings() {
  $('setName').value = state.className;
  $('setRoster').value = state.roster.join('\n');
  renderScreenInfo();
}

['setName', 'setRoster'].forEach((id) => $(id).addEventListener('input', () => (settingsDirty = true)));

async function pickLang(lang) {
  if (lang === LANG) return;
  langBusy = true;
  LANG = lang;
  onLangChanged();
  try {
    await api('PUT', '/api/settings', { lang });
  } catch (e) {
    toast(e.message, true);
  } finally {
    langBusy = false;
  }
}

$('setSave').addEventListener('click', (e) =>
  act(
    e.currentTarget,
    async () => {
      const raw = $('setRoster').value;
      await api('PUT', '/api/settings', {
        className: $('setName').value,
        roster: /\n/.test(raw) ? raw.split(/[\n、，,;；]+/) : splitNames(raw),
      });
      settingsDirty = false;
    },
    'common.saved',
  ),
);

$('setCopy').addEventListener('click', (e) =>
  act(
    e.currentTarget,
    async () => {
      await copyText($('setScreen').textContent);
    },
    'set.copied',
  ),
);

$('pwSave').addEventListener('click', (e) =>
  act(
    e.currentTarget,
    async () => {
      await api('POST', '/api/password', { current: $('pwCur').value, next: $('pwNew').value });
      $('pwCur').value = $('pwNew').value = '';
    },
    'set.pwSaved',
  ),
);

// ---------- boot ----------

injectIcons();
onLangChanged();
fetch('/api/state').then((r) => (r.ok ? start() : showLogin()), showLogin);
