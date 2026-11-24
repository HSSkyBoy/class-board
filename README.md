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

## 大屏客戶端（Windows 10/11）

```powershell
cd client
npm install
copy config.example.json config.json   # 填入老師端「設置 → 大屏連接」裡的內容
npm start
```

- 系統匣圖示可以重新載入、切換開機自動啟動、退出
- 嵌入桌布失敗時，會改成置底的全螢幕視窗
- 只想先看效果的話，用瀏覽器打開 `http://伺服器IP:8080/screen?key=…` 也可以（瀏覽器需要先點一下頁面才會響鈴）
