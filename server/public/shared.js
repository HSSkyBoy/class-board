// Helpers shared by the teacher page and the big-screen page.

// ---------- i18n ----------

const I18N = {
  'zh-CN': {
    'app.name': '班级看板',
    'app.teacher': '教师端',
    week: '周一,周二,周三,周四,周五,周六,周日',

    'login.title': '教师端登录',
    'login.pw': '请输入密码',
    'login.go': '登录',
    'common.logout': '退出',
    'common.cancel': '取消',
    'common.cancelled': '已取消',
    'common.delete': '删除',
    'common.deleted': '已删除',
    'common.save': '保存',
    'common.saved': '已保存',
    'status.online': '大屏在线',
    'status.offline': '大屏离线',
    'status.lost': '连接中断',

    'tab.shout': '喊话',
    'tab.duty': '值日',
    'tab.notice': '通知',
    'tab.schedule': '课表',
    'tab.settings': '设置',

    'shout.title': '紧急喊话',
    'shout.hint': '立即 = 大屏马上全屏弹出；定时 = 到点由服务器自动弹出',
    'shout.ph': '例：全体同学立刻回教室！',
    'shout.presets': '全体同学立刻回教室|请保持安静，认真自习|课代表到办公室来一下|准备下课，整理好桌面',
    'shout.now': '立即喊话',
    'shout.later': '定时喊话',
    'shout.at': '喊话时间',
    'shout.duration': '持续时长',
    'shout.rings': '响铃次数',
    'shout.sec': '{n} 秒',
    'shout.min': '{n} 分钟',
    'shout.ring0': '不响铃',
    'shout.ringN': '响 {n} 次',
    'shout.sent': '已发送到大屏',
    'shout.queued': '已加入定时喊话',
    'shout.live': '喊话中',
    'shout.left': '剩余约 {n} 秒',
    'shout.cancel': '撤销当前喊话',
    'shout.pending': '待执行的定时喊话',
    'shout.pickTime': '请选择喊话时间',

    'duty.title': '值日表',
    'duty.rotation': '启用单双周轮值',
    'duty.rotationHint': '单周 / 双周排不同的人；某天没填会改用通用表',
    'table.common': '通用表',
    'table.odd': '单周',
    'table.even': '双周',
    'duty.thisWeek': '本周是{name}',
    'duty.notCalibrated': '还没校准（默认本周为单周）',
    'duty.calibrate': '设本周为单周',
    'duty.calibrated': '已校准：本周为单周',
    'duty.auto': '大屏按今天星期几自动显示',
    'duty.ph': '扫地：张三、李四\n倒垃圾：王五',
    'duty.editing': '正在编辑：{what}',
    'duty.rosterEmpty': '在「设置」里填好花名册后，可以点名字直接插入',
    'duty.save': '保存值日表',
    'duty.saved': '值日表已保存',
    'duty.nameSep': '、',

    'notice.newTitle': '发布通知 / 待办',
    'notice.ph': '例：明天带圆规和量角器',
    'notice.keep': '显示多久',
    'notice.days': '{n} 天',
    'notice.forever': '一直显示',
    'notice.publish': '发布到大屏',
    'notice.posted': '已发布',
    'notice.listTitle': '大屏上的通知',
    'notice.empty': '暂无通知',
    'notice.posted_at': '{time} 发布',
    'notice.until': '{time} 自动下屏',

    'sched.title': '课表',
    'sched.hint': '每天的节次与时间互相独立；科目留空的节次不在大屏显示',
    'sched.name': '节次',
    'sched.subjectPh': '{day}的科目',
    'sched.add': '添加节次',
    'sched.newName': '第{n}节',
    'sched.save': '保存课表',
    'sched.saved': '课表已保存',
    'sched.del': '删除节次',

    'set.title': '班级设置',
    'set.className': '班级名称',
    'set.roster': '花名册',
    'set.rosterHint': '一行一个，可直接从 Excel 复制一整列粘贴',
    'set.lang': '界面语言',
    'set.langHint': '教师端和大屏一起切换',
    'set.screen': '大屏连接',
    'set.screenHint': '把下面内容填进大屏客户端的 config.json；也可以用浏览器打开大屏页测试',
    'set.openScreen': '在浏览器打开大屏页',
    'set.copy': '复制',
    'set.copied': '已复制',
    'set.pwTitle': '修改密码',
    'set.pwCur': '当前密码',
    'set.pwNew': '新密码（至少 6 位）',
    'set.pwSave': '修改密码',
    'set.pwSaved': '密码已修改',

    'screen.duty': '今日值日',
    'screen.notices': '班级通知',
    'screen.schedule': '今日课表',
    'screen.noDuty': '今日无值日安排',
    'screen.noNotice': '暂无通知',
    'screen.count': '{n} 条',
    'screen.new': '新',
    'screen.left': '还剩 {n} 分',
    'screen.next': '下一节',
    'screen.noClass': '今天没有课程安排',
    'screen.done': '今日课程已结束',
    'screen.miniNotices': '{n} 条通知',
    'screen.collapse': '收起',
    'screen.expand': '点击展开',
    'screen.lost': '连接中断，正在重连…',
    'screen.badKey': '大屏密钥错误，请核对 config.json 里的 key',
    'screen.unreachable': '连不上服务器，正在重连…',
    'screen.noKey': '缺少大屏密钥（网址需带 ?key=…）',
    'screen.shout': '紧急喊话',
    'screen.closeIn': '{n} 秒后自动关闭',
    'screen.close': '关闭',
    'screen.sound': '🔔 点击页面任意处，启用喊话提示音',
    'screen.adjust': '拖动标题栏移动、拖边缘调整大小；调整好后关闭此窗口即可保存',

    'err.payload': '内容太大',
    'err.json': '数据格式错误',
    'err.tooMany': '尝试次数过多，请 1 分钟后再试',
    'err.password': '密码错误',
    'err.screenKey': '大屏密钥错误',
    'err.login': '请先登录',
    'err.loginExpired': '登录已过期，请重新登录',
    'err.curPassword': '当前密码错误',
    'err.newPassword': '新密码至少 6 位',
    'err.noticeEmpty': '请输入通知内容',
    'err.shoutEmpty': '请输入喊话内容',
    'err.shoutPast': '定时时间必须晚于现在',
    'err.shoutFar': '最多只能定时 30 天内',
    'err.notFound': '找不到接口',
    'err.server': '服务器错误',
    'err.request': '请求失败',
  },

  en: {
    'app.name': 'Class Board',
    'app.teacher': 'Teacher',
    week: 'Mon,Tue,Wed,Thu,Fri,Sat,Sun',

    'login.title': 'Teacher sign-in',
    'login.pw': 'Password',
    'login.go': 'Sign in',
    'common.logout': 'Sign out',
    'common.cancel': 'Cancel',
    'common.cancelled': 'Cancelled',
    'common.delete': 'Delete',
    'common.deleted': 'Deleted',
    'common.save': 'Save',
    'common.saved': 'Saved',
    'status.online': 'Screen online',
    'status.offline': 'Screen offline',
    'status.lost': 'Disconnected',

    'tab.shout': 'Shout',
    'tab.duty': 'Duty',
    'tab.notice': 'Notices',
    'tab.schedule': 'Timetable',
    'tab.settings': 'Settings',

    'shout.title': 'Emergency shout',
    'shout.hint': 'Now = pops up full-screen right away; Scheduled = the server pops it up on time',
    'shout.ph': 'e.g. Everyone back to the classroom now!',
    'shout.presets': 'Everyone back to class now|Quiet please, keep studying|Class reps, come to the office|Class is ending, tidy your desks',
    'shout.now': 'Shout now',
    'shout.later': 'Schedule',
    'shout.at': 'Time',
    'shout.duration': 'Duration',
    'shout.rings': 'Bell',
    'shout.sec': '{n} s',
    'shout.min': '{n} min',
    'shout.ring0': 'No bell',
    'shout.ringN': 'Ring {n}×',
    'shout.sent': 'Sent to the screen',
    'shout.queued': 'Shout scheduled',
    'shout.live': 'Live',
    'shout.left': 'about {n}s left',
    'shout.cancel': 'Cancel this shout',
    'shout.pending': 'Scheduled shouts',
    'shout.pickTime': 'Pick a time',

    'duty.title': 'Duty rota',
    'duty.rotation': 'Alternate odd / even weeks',
    'duty.rotationHint': 'Different people on odd and even weeks; empty days fall back to the common table',
    'table.common': 'Common',
    'table.odd': 'Odd week',
    'table.even': 'Even week',
    'duty.thisWeek': 'This week: {name}',
    'duty.notCalibrated': 'Not calibrated (this week counts as odd)',
    'duty.calibrate': 'Make this week odd',
    'duty.calibrated': 'Calibrated: this week is odd',
    'duty.auto': "The screen shows today's entry automatically",
    'duty.ph': 'Sweep: Alex, Sam\nTrash: Jordan',
    'duty.editing': 'Editing: {what}',
    'duty.rosterEmpty': 'Add a roster in Settings to insert names with one tap',
    'duty.save': 'Save duty rota',
    'duty.saved': 'Duty rota saved',
    'duty.nameSep': ', ',

    'notice.newTitle': 'New notice / to-do',
    'notice.ph': 'e.g. Bring a compass and protractor tomorrow',
    'notice.keep': 'Show for',
    'notice.days': '{n} day(s)',
    'notice.forever': 'Until removed',
    'notice.publish': 'Post to screen',
    'notice.posted': 'Posted',
    'notice.listTitle': 'On screen now',
    'notice.empty': 'No notices',
    'notice.posted_at': 'Posted {time}',
    'notice.until': 'until {time}',

    'sched.title': 'Timetable',
    'sched.hint': 'Each day has its own periods and times; periods without a subject are hidden on the screen',
    'sched.name': 'Period',
    'sched.subjectPh': 'Subject on {day}',
    'sched.add': 'Add period',
    'sched.newName': 'Period {n}',
    'sched.save': 'Save timetable',
    'sched.saved': 'Timetable saved',
    'sched.del': 'Remove period',

    'set.title': 'Class settings',
    'set.className': 'Class name',
    'set.roster': 'Roster',
    'set.rosterHint': 'One name per line — you can paste a whole column from Excel',
    'set.lang': 'Language',
    'set.langHint': 'Applies to this page and the big screen',
    'set.screen': 'Big-screen connection',
    'set.screenHint': "Put this into the screen client's config.json, or open the screen page in a browser to test",
    'set.openScreen': 'Open screen page',
    'set.copy': 'Copy',
    'set.copied': 'Copied',
    'set.pwTitle': 'Change password',
    'set.pwCur': 'Current password',
    'set.pwNew': 'New password (6+ characters)',
    'set.pwSave': 'Update password',
    'set.pwSaved': 'Password updated',

    'screen.duty': "Today's duty",
    'screen.notices': 'Notices',
    'screen.schedule': "Today's classes",
    'screen.noDuty': 'No duty today',
    'screen.noNotice': 'No notices',
    'screen.count': '{n}',
    'screen.new': 'NEW',
    'screen.left': '{n} min left',
    'screen.next': 'Next',
    'screen.noClass': 'No classes today',
    'screen.done': 'Classes are over for today',
    'screen.miniNotices': '{n} notice(s)',
    'screen.collapse': 'Collapse',
    'screen.expand': 'Click to expand',
    'screen.lost': 'Connection lost, reconnecting…',
    'screen.badKey': 'Wrong screen key — check "key" in config.json',
    'screen.unreachable': "Can't reach the server, retrying…",
    'screen.noKey': 'Missing screen key (add ?key=… to the URL)',
    'screen.shout': 'Attention',
    'screen.closeIn': 'Closing in {n}s',
    'screen.close': 'Close',
    'screen.sound': '🔔 Click anywhere to enable the alert sound',
    'screen.adjust': 'Drag the title bar to move, drag the edges to resize; close this window to save',

    'err.payload': 'Request too large',
    'err.json': 'Malformed request',
    'err.tooMany': 'Too many attempts, try again in a minute',
    'err.password': 'Wrong password',
    'err.screenKey': 'Wrong screen key',
    'err.login': 'Please sign in',
    'err.loginExpired': 'Session expired, please sign in again',
    'err.curPassword': 'Current password is wrong',
    'err.newPassword': 'The new password needs at least 6 characters',
    'err.noticeEmpty': 'Enter the notice text',
    'err.shoutEmpty': 'Enter what to shout',
    'err.shoutPast': 'The time must be in the future',
    'err.shoutFar': 'You can schedule up to 30 days ahead',
    'err.notFound': 'Not found',
    'err.server': 'Server error',
    'err.request': 'Request failed',
  },
};

const LANGS = { 'zh-CN': '简体中文', en: 'English' };
let LANG = 'zh-CN';

function t(key, vars) {
  const s = I18N[LANG][key] ?? I18N['zh-CN'][key] ?? key;
  return vars ? s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '') : s;
}

// Fills elements marked with data-i18n / data-i18n-ph / data-i18n-title.
function applyI18n(root = document) {
  document.documentElement.lang = LANG;
  root.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
  root.querySelectorAll('[data-i18n-ph]').forEach((el) => (el.placeholder = t(el.dataset.i18nPh)));
  root.querySelectorAll('[data-i18n-title]').forEach((el) => (el.title = t(el.dataset.i18nTitle)));
}

/** Returns true when the language actually changed. */
function setLang(lang) {
  const next = I18N[lang] ? lang : 'zh-CN';
  if (next === LANG && document.documentElement.lang === next) return false;
  LANG = next;
  applyI18n();
  return true;
}

const weekNames = () => t('week').split(',');

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Names are split on 、，,;； and newlines; on spaces too, but only in CJK text
// so that "John Smith" stays one name.
function splitNames(text) {
  const sep = /[㐀-鿿]/.test(text) ? /[\n、，,;；\s]+/ : /[\n、，,;；]+/;
  return text
    .split(sep)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ---------- dates ----------

const weekday = (d) => (d.getDay() + 6) % 7; // 0 = Monday

function mondayOf(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - weekday(x));
  return x;
}

const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// ---------- duty ----------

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

const tableName = (table) => t(`table.${table}`);

// ---------- server clock / stream ----------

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
