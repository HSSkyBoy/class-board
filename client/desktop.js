// Pins a window to the desktop the way desktop widgets (Rainmeter, 360 桌面助手) do:
// the window is *owned* by the window that hosts the desktop icons, so it stays above
// the icons, below normal windows, keeps receiving clicks and survives Win+D.
const koffi = require('koffi');

const user32 = koffi.load('user32.dll');
const FindWindowW = user32.func('intptr_t __stdcall FindWindowW(const char16_t *cls, const char16_t *name)');
const FindWindowExW = user32.func(
  'intptr_t __stdcall FindWindowExW(intptr_t parent, intptr_t after, const char16_t *cls, const char16_t *name)',
);
const IsWindow = user32.func('int __stdcall IsWindow(intptr_t hwnd)');
const SetWindowPos = user32.func(
  'int __stdcall SetWindowPos(intptr_t hwnd, intptr_t after, int x, int y, int cx, int cy, uint32_t flags)',
);
const SetWindowLongPtrW = user32.func('intptr_t __stdcall SetWindowLongPtrW(intptr_t hwnd, int index, intptr_t value)');
const GetWindowLongPtrW = user32.func('intptr_t __stdcall GetWindowLongPtrW(intptr_t hwnd, int index)');

const GWLP_HWNDPARENT = -8; // the owner, for top-level windows
const HWND_BOTTOM = 1;
const SWP_NOSIZE = 0x1;
const SWP_NOMOVE = 0x2;
const SWP_NOACTIVATE = 0x10;

const hwndOf = (win) => Number(win.getNativeWindowHandle().readBigUInt64LE(0));

// Progman normally hosts the icons; once a wallpaper engine has spawned a WorkerW they move there.
function findDesktop() {
  const progman = FindWindowW('Progman', null);
  if (progman && FindWindowExW(progman, 0, 'SHELLDLL_DefView', null)) return progman;
  let w = 0;
  while ((w = FindWindowExW(0, w, 'WorkerW', null))) {
    if (FindWindowExW(w, 0, 'SHELLDLL_DefView', null)) return w;
  }
  return 0;
}

let desktop = 0;

/** Pin `win` to the desktop. Returns false if the desktop window wasn't found (it's then just kept at the bottom). */
function pin(win) {
  const hwnd = hwndOf(win);
  desktop = findDesktop();
  if (desktop) SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT, desktop);
  SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
  return !!desktop;
}

/** False once Explorer restarted and the desktop window we were pinned to is gone. */
function isPinned(win) {
  return !!desktop && !!IsWindow(desktop) && GetWindowLongPtrW(hwndOf(win), GWLP_HWNDPARENT) === desktop;
}

module.exports = { pin, isPinned };
