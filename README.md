# 森丘皮克球場地預約

Vue 3 單一 repo，包含公開品牌網站與 Firebase 場務後台。公開站提供場地、時段、附加服務與器材介紹；首版由訪客透過 LINE 洽詢，只有管理員與工作人員能建立預約。

## 主要功能

- `/`：沉浸式場地介紹、三時段價格、餐飲與器材、LINE 洽詢。
- `/admin`：Google 登入、三列月曆、預約抽屜、訂單篩選。
- 專案擁有者：可從「後台成員」新增、停用及恢復管理員或工作人員。
- admin：另可管理場地、附加項目、器材、封鎖場次與特殊日期。
- staff：可管理訂單與正常狀態流程，不能修改營運目錄或特殊日期。
- Firebase 未設定時會自動進入 localStorage 示範模式，方便直接驗收。

## 開始使用

```bash
npm install
cp .env.example .env.local
npm run dev
```

未填 Firebase 環境變數時，在管理登入頁選擇「以管理員進入」或「以工作人員進入」。要連線至 Firebase，請將 Web App 設定填入 `.env.local`、啟用 Google 登入，並在 Firebase Authentication 加入網站網域。

首次設定時，由有專案管理權限的人在 Firebase Console 建立 `adminMembers/{小寫 Google 帳號信箱}` 文件，欄位如下：

```json
{
  "role": "admin",
  "active": true,
  "owner": true
}
```

將上述欄位設為字串 `role` 與布林值 `active`、`owner`。擁有者首次登入後即可在後台管理其他成員。Firestore 會檢查登入來源、已驗證的 Google 信箱和成員狀態。擁有者資格只能由具專案管理權限的人在 Firebase 設定，任何成員皆無法在瀏覽器修改自己的權限。

正式訂單及場次僅供已授權的後台成員讀取。公開頁面顯示每日時段與 LINE 洽詢方式。

## 可替換品牌設定

品牌名稱、LINE 連結、電話與地址集中在 `src/config/site.js`。正式上線前請替換該檔案與 `src/assets/images/source` 內的示意圖片，再執行：

```bash
npm run images:optimize
```

## 價格與政府行事曆

- 場地標準價預設 NT$5,000。
- 平日早場及午場 75 折，平日晚場為標準價。
- 假日三個時段皆為標準價。
- 判定優先序：`calendarOverrides` > 行政院人事行政總處官方資料 > 週末備援。

`npm run holidays:sync` 會下載本年度與下一年度完整辦公日曆，保存於 `src/data/taiwan-holidays.json`。連線失敗時沿用 repo 內最後一次成功快照。GitHub Actions 每月 1 日會重新建置一次。

## Firebase 部署

先登入 Firebase CLI 並選擇專案，再分開部署規則與索引：

```bash
firebase login
firebase use your-project-id
firebase deploy --only firestore:rules,firestore:indexes
```

請在 Firestore 建立初始 `venues`、`addOns` 與 `equipment` 文件；欄位可參照 `src/services/demoData.js`。建立、改期、作廢、重新啟用與封鎖均以固定 occupancy ID 防止撞單。

## 驗證

```bash
npm run lint
npm test
npm run test:rules
npm run test:e2e
npm run build
```

規則測試需要 Java 及 Firebase Emulator。E2E 第一次執行前可先安裝 Chromium：`npx playwright install chromium`。

## GitHub Pages

將 repo 的 Pages Source 設為 **GitHub Actions**，並在 Repository Secrets 新增 `FIREBASE_WEB_CONFIG`，內容為 Firebase 的 Web App 設定 JSON。請把 GitHub Pages 網域，以及日後使用的正式網域，加入 Firebase Authentication 的授權網域清單。

網站建置時會採用 GitHub Pages 回傳的基礎路徑。網站使用 History Router，`public/404.html` 會在 GitHub Pages 重新整理深層路由時先保存路徑，再交回 Vue Router 還原。

公開頁面的部分圖片由 AI 產生，首版已在頁尾標示為情境示意；正式上線前建議替換為場地實拍。
