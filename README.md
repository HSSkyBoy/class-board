# Class Board · 班级看板

[English](#english) · [简体中文](#简体中文) · <https://github.com/HSSkyBoy/class-board>

---

## English

A classroom dashboard for the big screen. Teachers post from their phones, the screen updates in real time.

- **Emergency shout** – full-screen pop-up with a bell, sent now or scheduled. Duration, bell count and cancel are all adjustable. Scheduled shouts run on the server, so they fire even if the screen was off when you set them.
- **Duty rota** – Monday to Sunday, optional odd/even-week rotation, names picked from the class roster.
- **Notices / to-dos** – expire automatically after 1–30 days, or stay until removed.
- **Timetable** – highlights the current and next period, with a progress bar.
- **Desktop card** – a small, movable card pinned to the Windows desktop. Collapses into a one-line bar; the school wallpaper and icons stay untouched.
- **Simplified Chinese / English** – a server-wide setting that switches the teacher page, the screen and the desktop client together.

### How it works

```
 teacher's phone ──HTTP──►  server  ◄──SSE──  desktop client (Electron, Windows)
  (web page)              Node.js, one JSON file   card on the desktop + full-screen shout
```

The server has **no npm dependencies** (Node 18+). Real-time updates use Server-Sent Events over plain HTTP, so they work on school networks that block WebSockets. The desktop client only makes outgoing connections, so the classroom PC needs no open ports.

```
server/   Node server: API, SSE push, teacher page and big-screen page (server/public)
client/   Electron client: desktop card, shout overlay, tray menu
```

### Run the server

```bash
git clone https://github.com/HSSkyBoy/class-board.git
cd class-board/server
npm start            # listens on 0.0.0.0:8080
```

On first start the terminal prints an **initial password** and the **screen key**. Open `http://<server-ip>:8080/` on a phone and sign in; change the password under *Settings*. Data is kept in `server/data/db.json`.

| Environment variable | Meaning |
|---|---|
| `PORT`, `HOST` | listen address (default `8080`, `0.0.0.0`) |
| `DATA_FILE` | path of the JSON data file |
| `RESET_PASSWORD` | set a new password at startup (use it if you forget the old one) |

**Start on boot (Linux, systemd):**

```bash
cd class-board/server
sudo NODE_BIN="$(command -v node)" bash deploy/install-systemd.sh
```

Update later with `cd class-board && git pull && sudo systemctl restart class-board`. Logs: `journalctl -u class-board -f`.

### Run the desktop client (Windows 10/11)

```powershell
cd client
npm install
copy config.example.json config.json    # then paste the snippet from Settings → Big-screen connection
npm start
```

To build a folder you can copy to the classroom PC:

```powershell
npm run pack        # → dist/ClassBoard-win32-x64/ ; put config.json next to ClassBoard.exe
```

Tray icon: **click** = collapse / expand the card; right-click = move/resize, reset position, reload, start with Windows, quit. In *move/resize* mode the card becomes a normal window; close it to save the position. The menu follows the system language.

### Security notes

- The server speaks plain HTTP. On an untrusted network, passwords travel unencrypted – put it behind HTTPS (for example a reverse proxy) if that matters.
- Five wrong passwords lock that IP out for a minute.
- The screen key lets a device read the board; treat it like a password. `server/data/` and `client/config.json` are git-ignored – never commit them (they contain the roster and the key).

---

## 简体中文

教室大屏上的班级看板：教师用手机发布，大屏实时同步。

- **紧急喊话**：全屏弹窗加响铃，可立即或定时发送，持续时长、响铃次数可调，也能撤销。定时由服务器执行，大屏关机时设置的也不会漏。
- **值日表**：周一到周日，支持单双周轮值，名字可从花名册点选。
- **班级通知 / 待办**：1–30 天后自动下屏，也可以一直显示。
- **课表**：标出当前和下一节课，带进度条。
- **桌面卡片**：一张可移动的小卡片，固定在 Windows 桌面上，可折叠成一条；学校的桌布和桌面图标不受影响。
- **简体中文 / English**：服务器统一设置，教师端、大屏和桌面客户端一起切换。

### 工作方式

```
 教师手机 ──HTTP──►  服务器  ◄──SSE──  桌面客户端（Electron，Windows）
 （网页）           Node.js，单个 JSON 文件    桌面卡片 + 全屏喊话
```

服务器**不依赖任何 npm 包**（Node 18+）。实时推送用 SSE（普通 HTTP），学校网络封 WebSocket 也不受影响；桌面客户端只主动往外连，教室电脑不需要开放任何端口。

```
server/   Node 服务器：接口、SSE 推送、教师端页面和大屏页面（server/public）
client/   Electron 客户端：桌面卡片、喊话弹窗、托盘菜单
```

### 运行服务器

```bash
git clone https://github.com/HSSkyBoy/class-board.git
cd class-board/server
npm start            # 监听 0.0.0.0:8080
```

首次启动会在终端打印**初始密码**和**大屏密钥**。用手机打开 `http://服务器IP:8080/` 登录，并在「设置」里修改密码。数据保存在 `server/data/db.json`。

| 环境变量 | 说明 |
|---|---|
| `PORT`、`HOST` | 监听地址（默认 `8080`、`0.0.0.0`） |
| `DATA_FILE` | 数据文件路径 |
| `RESET_PASSWORD` | 启动时设置新密码（忘记密码时用） |

**开机自启（Linux，systemd）：**

```bash
cd class-board/server
sudo NODE_BIN="$(command -v node)" bash deploy/install-systemd.sh
```

之后更新：`cd class-board && git pull && sudo systemctl restart class-board`。查看日志：`journalctl -u class-board -f`。

### 运行桌面客户端（Windows 10/11）

```powershell
cd client
npm install
copy config.example.json config.json    # 把「设置 → 大屏连接」里的内容填进去
npm start
```

打包成可以复制到教室电脑的文件夹：

```powershell
npm run pack        # → dist/ClassBoard-win32-x64/ ；把 config.json 放在 ClassBoard.exe 旁边
```

系统托盘图标：**单击**＝收起 / 展开卡片；右键菜单有调整位置和大小、恢复默认位置、重新加载、开机自动启动、退出。「调整位置和大小」时卡片变成普通窗口，拖好后关闭窗口即可保存位置。菜单语言跟随系统。

### 安全说明

- 服务器使用明文 HTTP，在不可信的网络里密码是明文传输的；需要的话请放在 HTTPS（例如反向代理）后面。
- 密码连续输错 5 次，该 IP 锁定 1 分钟。
- 大屏密钥相当于看板的读取密码，请妥善保管。`server/data/` 和 `client/config.json` 已被 git 忽略，**不要提交**（里面有花名册和密钥）。
