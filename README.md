# 班级看板 class-board

教室大屏上的班級動態桌布：老師用手機發布，大屏即時同步。

- **緊急喊話**：可以立即或定時發送，設定持續秒數和響鈴次數，也能撤銷；大屏會全螢幕置頂彈窗並響鈴
- **值日表**：週一到週日，支援單雙週輪值，可從花名冊點名插入
- **班級通知／待辦**：到期後自動下屏
- **課表**：自動標示目前與下一節課
- **大屏在線狀態**

## 結構

```
server/   Node 伺服器（零依賴）：API + SSE 即時推播 + 老師端/大屏網頁
client/   Electron 大屏客戶端：把看板嵌到 Windows 桌面圖示後面，喊話時置頂彈窗
```

## 伺服器

```powershell
cd server
npm start                 # 預設 0.0.0.0:8080
```

- 首次啟動會在終端印出**初始密碼**和**大屏密鑰**，資料存在 `server/data/db.json`
- 環境變數：`PORT`、`HOST`、`DATA_FILE`、`RESET_PASSWORD=新密碼`（忘記密碼時用）
- 手機開 `http://伺服器IP:8080/` 就是老師端

### Linux 開機自啟（systemd）

```bash
cd server
sudo NODE_BIN="$(command -v node)" bash deploy/install-systemd.sh
```

腳本會以 server 資料夾的擁有者身份執行服務，崩潰後 3 秒自動重啟。上傳新版本後執行 `sudo systemctl restart class-board`；日誌用 `journalctl -u class-board -f` 查看。

## 大屏客戶端（Windows 10/11）

```powershell
cd client
npm install
copy config.example.json config.json   # 填入老師端「設置 → 大屏連接」裡的內容
npm start
```

- 看板是桌面上的一張卡片（預設放在右側），學校的桌布和桌面圖示不受影響，按 Win+D 也不會被收起
- 系統匣：「調整位置和大小」（或雙擊圖示）會讓卡片變成一般視窗，拖好後關閉視窗即可儲存；另有恢復預設位置、重新載入、開機自動啟動、退出
- 嵌入桌面失敗時，會改成置底的視窗

### 打包成 exe

```powershell
cd client
npm run pack     # 輸出 dist/ClassBoard-win32-x64/
```

把 `config.json` 放在 `ClassBoard.exe` 旁邊，然後複製整個資料夾到教室電腦即可。第一次執行後，在系統匣勾選「開機自動啟動」。
- 只想先看效果的話，用瀏覽器打開 `http://伺服器IP:8080/screen?key=…` 也可以（瀏覽器需要先點一下頁面才會響鈴）
