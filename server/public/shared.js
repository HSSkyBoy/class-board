// Helpers shared by the teacher page and the big-screen page.
const WEEK = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const weekday = (d) => (d.getDay() + 6) % 7; // 0 = Monday

function mondayOf(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - weekday(x));
  return x;
}

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// 'odd' (单周) or 'even' (双周) for the week containing `date`.
function dutyParity(duty, date) {
  if (!duty.oddAnchor) return 'odd';
  const [y, m, d] = duty.oddAnchor.split('-').map(Number);
  const weeks = Math.round((mondayOf(date) - new Date(y, m - 1, d)) / 6048e5);
  return ((weeks % 2) + 2) % 2 === 0 ? 'odd' : 'even';
}

// The duty text shown for `date`; rotation tables fall back to the common table when empty.
function dutyFor(duty, date) {
  const day = weekday(date);
  if (duty.rotation) {
    const p = dutyParity(duty, date);
    const text = duty.tables[p][day] || '';
    if (text.trim()) return { text, table: p };
  }
  return { text: duty.tables.common[day] || '', table: 'common' };
}

const TABLE_NAMES = { common: '通用表', odd: '单周', even: '双周' };

// Server-clock aware "now"; pages set `clock.offset` from serverNow.
const clock = {
  offset: 0,
  sync(serverNow) {
    this.offset = serverNow - Date.now();
  },
  now() {
    return Date.now() + this.offset;
  },
};

// EventSource that also reconnects after HTTP errors (which close it for good).
function openStream(url, onState, onStatus) {
  let es;
  const connect = () => {
    es = new EventSource(url);
    es.addEventListener('state', (e) => {
      onStatus(true);
      onState(JSON.parse(e.data));
    });
    es.onerror = () => {
      onStatus(false);
      if (es.readyState === EventSource.CLOSED) setTimeout(connect, 5000);
    };
  };
  connect();
}
