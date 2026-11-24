const $ = (id) => document.getElementById(id);
let state = null;
let streaming = false;

// ---------- helpers ----------

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && url !== '/api/login') {
    showLogin();
    throw new Error('登录已过期，请重新登录');
  }
  if (!res.ok) throw new Error(data.error || '请求失败');
  return data;
}

let toastTimer;
function toast(msg, bad = false) {
  const t = $('toast');
  t.textContent = msg;
  t.className = `toast show${bad ? ' bad' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = 'toast'), 2200);
}

// Run an async action with button lock + toast.
async function act(btn, fn, okMsg) {
  if (btn) btn.disabled = true;
  try {
    await fn();
    if (okMsg) toast(okMsg);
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
  el.innerHTML = WEEK.map(
    (w, i) => `<button type="button" data-v="${i}" class="${i === current ? 'on' : ''}">${w}${i === today ? '<i>今</i>' : ''}</button>`,
  ).join('');
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) onPick(Number(b.dataset.v));
  };
}

const fmtTime = (ms) => {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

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
      $('online').textContent = '连接中断';
      // A 401 closes the stream; find out whether we were logged out.
      fetch('/api/state').then((r) => r.status === 401 && showLogin(), () => {});
    }
  });
}

fetch('/api/state').then((r) => (r.ok ? start() : showLogin()), showLogin);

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
  $('clsName').textContent = s.className;
  $('online').className = `pill ${s.screenOnline ? 'ok' : 'off'}`;
  $('online').textContent = s.screenOnline ? '大屏在线' : '大屏离线';
  renderShoutStatus();
  if (!duty.dirty) loadDuty();
  renderNotices();
  if (!sched.dirty) loadSchedule();
  if (!settingsDirty) loadSettings();
}

// ---------- shout ----------

let shoutMode = 'now';
function setShoutMode(v) {
  shoutMode = v;
  segment($('shoutMode'), v, setShoutMode);
  $('shoutAtWrap').hidden = v !== 'later';
  $('shoutGo').textContent = v === 'now' ? '📢 立即喊话' : '⏰ 定时喊话';
  if (v === 'later' && !$('shoutAt').value) {
    const d = new Date(Date.now() + 10 * 60000);
    $('shoutAt').value = `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
}
setShoutMode('now');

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
        if (!$('shoutAt').value) throw new Error('请选择喊话时间');
        // datetime-local is phone-local time; convert to server clock.
        body.at = new Date($('shoutAt').value).getTime() + clock.offset;
      }
      await api('POST', '/api/shout', body);
      $('shoutText').value = '';
    },
    shoutMode === 'now' ? '已发送到大屏' : '已加入定时喊话',
  ),
);

function renderShoutStatus() {
  if (!state) return;
  const a = state.shout;
  const left = a ? Math.ceil((a.endAt - clock.now()) / 1000) : 0;
  $('shoutActive').innerHTML =
    a && left > 0
      ? `<div class="live">📢 喊话中：「${esc(a.text)}」· 剩余约 ${left} 秒</div>
         <button type="button" class="btn outline-danger" id="shoutCancel">撤销当前喊话</button>`
      : '';
  const list = state.scheduledShouts;
  $('shoutScheduled').innerHTML = list.length
    ? `<h3>待执行的定时喊话</h3>${list
        .map(
          (x) => `<div class="item"><div><b>${fmtTime(x.at)}</b> · ${x.duration} 秒 · 响 ${x.rings} 次<br>${esc(x.text)}</div>
            <button type="button" class="btn ghost sm" data-cancel="${x.id}">取消</button></div>`,
        )
        .join('')}`
    : '';
}
setInterval(renderShoutStatus, 1000);

$('shoutActive').addEventListener('click', (e) => {
  if (e.target.id === 'shoutCancel') act(e.target, () => api('DELETE', '/api/shout'), '已撤销');
});
$('shoutScheduled').addEventListener('click', (e) => {
  const id = e.target.dataset.cancel;
  if (id) act(e.target, () => api('DELETE', `/api/shout/scheduled/${id}`), '已取消');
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
  if (!d.rotation) duty.table = 'common';
  $('dutyRot').checked = d.rotation;
  $('dutyRotBox').hidden = !d.rotation;
  segment($('dutyTable'), duty.table, (v) => {
    duty.table = v;
    renderDuty();
  });
  $('dutyParity').textContent = d.oddAnchor
    ? `本周是${TABLE_NAMES[dutyParity(d, new Date())]}`
    : '还没校准单双周（默认本周为单周）';
  dayTabs($('dutyDays'), duty.day, (i) => {
    duty.day = i;
    renderDuty();
  });
  $('dutyText').value = d.tables[duty.table][duty.day];
  $('dutyEditing').textContent = `正在编辑：${d.rotation ? `${TABLE_NAMES[duty.table]} · ` : ''}${WEEK[duty.day]}　可直接手打，回车换行`;
  $('dutyRoster').innerHTML = state.roster.length
    ? state.roster.map((n) => `<button type="button" class="chip">${esc(n)}</button>`).join('')
    : '<span class="muted sm">在「设置」里填好花名册后，可以点名字直接插入</span>';
}

function markDuty() {
  duty.dirty = true;
}

$('dutyRot').addEventListener('change', (e) => {
  duty.draft.rotation = e.target.checked;
  if (e.target.checked) duty.table = dutyParity(duty.draft, new Date());
  markDuty();
  renderDuty();
});

$('dutyText').addEventListener('input', (e) => {
  duty.draft.tables[duty.table][duty.day] = e.target.value;
  markDuty();
});

$('dutyRoster').addEventListener('click', (e) => {
  if (!e.target.classList.contains('chip')) return;
  const ta = $('dutyText');
  const pos = ta.selectionStart ?? ta.value.length;
  const before = ta.value.slice(0, pos);
  const sep = before === '' || /[\n：:、，,\s]$/.test(before) ? '' : '、';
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
  act(e.currentTarget, saveDuty, '已校准：本周为单周');
});
$('dutySave').addEventListener('click', (e) => act(e.currentTarget, saveDuty, '值日表已保存'));

// ---------- notices ----------

$('noticeGo').addEventListener('click', (e) =>
  act(
    e.currentTarget,
    async () => {
      await api('POST', '/api/notices', { text: $('noticeText').value, days: Number($('noticeDays').value) });
      $('noticeText').value = '';
    },
    '已发布',
  ),
);

function renderNotices() {
  const list = state.notices;
  $('noticeList').innerHTML = list.length
    ? list
        .map(
          (n) => `<div class="item"><div>${esc(n.text).replace(/\n/g, '<br>')}<br>
            <small class="muted">${fmtTime(n.createdAt)} 发布 · ${n.expireAt ? `${fmtTime(n.expireAt)} 自动下屏` : '一直显示'}</small></div>
            <button type="button" class="btn ghost sm" data-del="${n.id}">删除</button></div>`,
        )
        .join('')
    : '<p class="muted sm">暂无通知</p>';
}

$('noticeList').addEventListener('click', (e) => {
  const id = e.target.dataset.del;
  if (id) act(e.target, () => api('DELETE', `/api/notices/${id}`), '已删除');
});

// ---------- schedule ----------

const sched = { draft: null, day: weekday(new Date()), dirty: false };

function loadSchedule() {
  sched.draft = structuredClone(state.schedule);
  renderSchedule();
}

function renderSchedule() {
  const { periods, days } = sched.draft;
  dayTabs($('schedDays'), sched.day, (i) => {
    sched.day = i;
    renderSchedule();
  });
  $('schedRows').innerHTML = periods
    .map(
      (p, i) => `<div class="prow" data-i="${i}">
        <input data-f="name" value="${esc(p.name)}" placeholder="节次">
        <input data-f="start" type="time" value="${esc(p.start)}">
        <span>–</span>
        <input data-f="end" type="time" value="${esc(p.end)}">
        <button type="button" class="del" data-del="${i}" title="删除节次">×</button>
        <input data-f="subject" class="subj" value="${esc(days[sched.day][i])}" placeholder="${WEEK[sched.day]}的科目">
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
  const i = e.target.dataset.del;
  if (i == null) return;
  sched.draft.periods.splice(Number(i), 1);
  sched.draft.days.forEach((d) => d.splice(Number(i), 1));
  sched.dirty = true;
  renderSchedule();
});

$('schedAdd').addEventListener('click', () => {
  const ps = sched.draft.periods;
  const last = ps[ps.length - 1];
  ps.push({ name: `第${ps.length + 1}节`, start: last ? last.end : '08:00', end: '' });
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
    '课表已保存',
  ),
);

// ---------- settings ----------

let settingsDirty = false;

function loadSettings() {
  $('setName').value = state.className;
  $('setRoster').value = state.roster.join('\n');
  const url = `${location.origin}/screen?key=${state.screenKey}`;
  $('setScreen').textContent = JSON.stringify({ serverUrl: location.origin, key: state.screenKey }, null, 2);
  $('setScreenLink').href = url;
}

['setName', 'setRoster'].forEach((id) => $(id).addEventListener('input', () => (settingsDirty = true)));

$('setSave').addEventListener('click', (e) =>
  act(
    e.currentTarget,
    async () => {
      await api('PUT', '/api/settings', {
        className: $('setName').value,
        roster: $('setRoster').value.split(/[\n,，、\s]+/).filter(Boolean),
      });
      settingsDirty = false;
    },
    '已保存',
  ),
);

$('pwSave').addEventListener('click', (e) =>
  act(
    e.currentTarget,
    async () => {
      await api('POST', '/api/password', { current: $('pwCur').value, next: $('pwNew').value });
      $('pwCur').value = $('pwNew').value = '';
    },
    '密码已修改',
  ),
);
