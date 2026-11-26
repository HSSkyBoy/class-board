#!/usr/bin/env bash
# Installs the class board server as a systemd service: starts on boot, restarts on crash.
# Usage:  sudo NODE_BIN="$(command -v node)" bash deploy/install-systemd.sh
# Re-running it is safe (e.g. after uploading a new version).
set -euo pipefail

SERVICE=class-board
SERVER_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PORT:-8080}"
NODE_BIN="${NODE_BIN:-$(command -v node || true)}"

die() { echo "错误：$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "请用 sudo 运行"
[[ -f "$SERVER_DIR/src/server.js" ]] || die "找不到 $SERVER_DIR/src/server.js"
[[ -n "$NODE_BIN" && -x "$NODE_BIN" ]] ||
  die "找不到 node。如果是用 nvm 安装的，请这样运行：sudo NODE_BIN=\"\$(command -v node)\" bash $0"
NODE_MAJOR="$("$NODE_BIN" -p 'process.versions.node.split(".")[0]')"
(( NODE_MAJOR >= 18 )) || die "node 版本太旧（$("$NODE_BIN" -v)），需要 18 以上"

# A manually started `npm start` would hold the port and make the service crash-loop.
if ! systemctl is-active --quiet "$SERVICE" && ss -ltnH "sport = :$PORT" | grep -q .; then
  die "端口 $PORT 已被占用，请先停掉手动运行的服务器（在那个终端按 Ctrl+C），再重新运行本脚本"
fi

# Run as whoever owns the server folder, so data/db.json stays writable.
RUN_USER="$(stat -c %U "$SERVER_DIR")"
mkdir -p "$SERVER_DIR/data"
chown -R "$RUN_USER": "$SERVER_DIR/data"

cat > "/etc/systemd/system/$SERVICE.service" <<EOF
[Unit]
Description=Class board server (班级看板)
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$RUN_USER
WorkingDirectory=$SERVER_DIR
ExecStart=$NODE_BIN $SERVER_DIR/src/server.js
Environment=PORT=$PORT
Environment=NODE_ENV=production
Restart=always
RestartSec=3
# server.js flushes data/db.json on SIGTERM
KillSignal=SIGTERM
TimeoutStopSec=10
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable "$SERVICE" >/dev/null
systemctl restart "$SERVICE"
sleep 2

if systemctl is-active --quiet "$SERVICE"; then
  echo "✅ 已安装并启动：$SERVICE（用户 $RUN_USER，端口 $PORT，开机自动启动）"
else
  echo "❌ 服务没有启动成功，最近日志：" >&2
  journalctl -u "$SERVICE" -n 20 --no-pager >&2
  exit 1
fi

cat <<EOF

常用命令：
  查看状态   systemctl status $SERVICE
  实时日志   journalctl -u $SERVICE -f
  重启       sudo systemctl restart $SERVICE   （上传新版本后执行）
  停止       sudo systemctl stop $SERVICE
  卸载       sudo systemctl disable --now $SERVICE && sudo rm /etc/systemd/system/$SERVICE.service
EOF
