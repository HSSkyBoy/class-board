import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Weekday arrays are indexed 0 = Monday ... 6 = Sunday.
const emptyWeek = () => Array.from({ length: 7 }, () => '');

const DEFAULT_PERIODS = [
  { name: '第1节', start: '08:00', end: '08:45' },
  { name: '第2节', start: '08:55', end: '09:40' },
  { name: '第3节', start: '10:00', end: '10:45' },
  { name: '第4节', start: '10:55', end: '11:40' },
  { name: '午休', start: '11:40', end: '14:00' },
  { name: '第5节', start: '14:00', end: '14:45' },
  { name: '第6节', start: '14:55', end: '15:40' },
  { name: '第7节', start: '15:50', end: '16:35' },
];

// Each day owns its periods, so editing one day never touches another.
const defaultDay = () => DEFAULT_PERIODS.map((p) => ({ ...p, subject: p.name === '午休' ? '午休' : '' }));

// Older data shared one period list across the week: { periods, days: [[subject]] }.
function migrateSchedule({ periods, days }) {
  return { days: days.map((subjects) => periods.map((p, i) => ({ ...p, subject: subjects[i] || '' }))) };
}

function defaults() {
  return {
    className: '我的班级',
    lang: 'zh-CN',
    roster: [],
    screenKey: crypto.randomBytes(12).toString('hex'),
    auth: { passwordHash: null, sessions: {} },
    duty: {
      rotation: false,
      oddAnchor: null, // 'YYYY-MM-DD' of a Monday whose week counts as 单周
      tables: { common: emptyWeek(), odd: emptyWeek(), even: emptyWeek() },
    },
    notices: [], // { id, text, createdAt, expireAt|null }
    schedule: { days: Array.from({ length: 7 }, defaultDay) }, // days[d] = [{ name, start, end, subject }]
    shout: { active: null, scheduled: [] },
  };
}

export class Store {
  constructor(file) {
    this.file = file;
    this.timer = null;
    this.data = this.#load();
  }

  #load() {
    const base = defaults();
    try {
      const data = { ...base, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) };
      if (data.schedule.periods) data.schedule = migrateSchedule(data.schedule);
      return data;
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      return base;
    }
  }

  save() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 200);
  }

  flush() {
    clearTimeout(this.timer);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
  }
}
