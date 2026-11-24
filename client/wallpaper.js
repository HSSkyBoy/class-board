// Puts a window behind the desktop icons (the WorkerW trick used by wallpaper engines).
const koffi = require('koffi');

const user32 = koffi.load('user32.dll');
const FindWindowW = user32.func('intptr_t __stdcall FindWindowW(const char16_t *cls, const char16_t *name)');
const FindWindowExW = user32.func(
  'intptr_t __stdcall FindWindowExW(intptr_t parent, intptr_t after, const char16_t *cls, const char16_t *name)',
);
const SendMessageTimeoutW = user32.func(
  'intptr_t __stdcall SendMessageTimeoutW(intptr_t hwnd, uint32_t msg, uintptr_t wp, intptr_t lp, uint32_t flags, uint32_t timeout, void *result)',
);
const SetParent = user32.func('intptr_t __stdcall SetParent(intptr_t child, intptr_t parent)');
const GetParent = user32.func('intptr_t __stdcall GetParent(intptr_t hwnd)');
const IsWindow = user32.func('int __stdcall IsWindow(intptr_t hwnd)');
const SetWindowPos = user32.func(
  'int __stdcall SetWindowPos(intptr_t hwnd, intptr_t after, int x, int y, int cx, int cy, uint32_t flags)',
);
const GetSystemMetrics = user32.func('int __stdcall GetSystemMetrics(int index)');

const SWP_NOSIZE = 0x1;
const SWP_NOMOVE = 0x2;
const SWP_NOZORDER = 0x4;
const SWP_NOACTIVATE = 0x10;
const SWP_SHOWWINDOW = 0x40;
const HWND_BOTTOM = 1;
const SM_XVIRTUALSCREEN = 76;
const SM_YVIRTUALSCREEN = 77;

const hwndOf = (win) => Number(win.getNativeWindowHandle().readBigUInt64LE(0));

// Returns { parent, after } describing where the wallpaper window should live, or null.
function findHost() {
  const progman = FindWindowW('Progman', null);
  if (!progman) return null;
  // Ask Explorer to spawn the WorkerW that sits behind the icons.
  SendMessageTimeoutW(progman, 0x052c, 0xd, 0x1, 0, 1000, null);
  SendMessageTimeoutW(progman, 0x052c, 0, 0, 0, 1000, null);

  // Windows 10 / early 11: icons live in a top-level WorkerW; the *next* WorkerW is the wallpaper layer.
  let w = 0;
  while ((w = FindWindowExW(0, w, 'WorkerW', null))) {
    if (FindWindowExW(w, 0, 'SHELLDLL_DefView', null)) {
      const behind = FindWindowExW(0, w, 'WorkerW', null);
      if (behind) return { parent: behind, after: 0 };
    }
  }
  // Windows 11 24H2+: icons and the wallpaper WorkerW are both children of Progman.
  const defView = FindWindowExW(progman, 0, 'SHELLDLL_DefView', null);
  if (defView && FindWindowExW(progman, 0, 'WorkerW', null)) return { parent: progman, after: defView };
  return null;
}

let host = null;

/** Embed `win` behind the icons covering `rect` (physical pixels, screen coords). Returns true on success. */
function attach(win, rect) {
  const hwnd = hwndOf(win);
  host = findHost();
  if (!host) return false;
  SetParent(hwnd, host.parent);
  // Child coordinates are relative to the parent, which spans the whole virtual screen.
  const ox = GetSystemMetrics(SM_XVIRTUALSCREEN);
  const oy = GetSystemMetrics(SM_YVIRTUALSCREEN);
  const flags = SWP_NOACTIVATE | SWP_SHOWWINDOW | (host.after ? 0 : SWP_NOZORDER);
  SetWindowPos(hwnd, host.after, rect.x - ox, rect.y - oy, rect.width, rect.height, flags);
  return true;
}

/** False once Explorer restarted and our host window is gone. */
function isAttached(win) {
  return !!host && !!IsWindow(host.parent) && GetParent(hwndOf(win)) === host.parent;
}

/** Fallback when embedding fails: keep the window at the bottom of the z-order. */
function sendToBottom(win) {
  SetWindowPos(hwndOf(win), HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
}

module.exports = { attach, isAttached, sendToBottom };
