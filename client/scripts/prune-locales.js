// Runs after electron-packager: keep only the Chromium locale packs this app needs.
// en-US is Chromium's fallback and must stay; zh-CN covers the Simplified Chinese UI.
const fs = require('fs');
const path = require('path');

const KEEP = new Set(['en-US.pak', 'zh-CN.pak']);
const dir = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist', 'ClassBoard-win32-x64', 'locales'));

if (!fs.existsSync(path.join(dir, 'en-US.pak'))) {
  console.error(`prune-locales: ${dir} has no en-US.pak, refusing to touch it`);
  process.exit(1);
}

let removed = 0;
let bytes = 0;
for (const name of fs.readdirSync(dir)) {
  if (!name.endsWith('.pak') || KEEP.has(name)) continue;
  const file = path.join(dir, name);
  bytes += fs.statSync(file).size;
  fs.unlinkSync(file);
  removed++;
}
console.log(`prune-locales: removed ${removed} locale packs (${(bytes / 1048576).toFixed(1)} MB), kept ${[...KEEP].join(', ')}`);
