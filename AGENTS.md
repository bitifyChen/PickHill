# Pickleball booking repository

Vue 3、Vite、JavaScript、Pinia、Firebase Auth、Cloud Firestore 與 GitHub Pages 的單一 repo。公開站位於 `/`，管理後台位於 `/admin`，採 History Router 並由 `public/404.html` 處理 GitHub Pages 深層路由。

## Skills

- 編輯公開品牌頁、`src/views/HomeView.vue`、公開版型、品牌內容、攝影、響應式或動效時，使用 `.agents/skills/pickleball-public-uiux/SKILL.md`。
- 新增或調整公開網站動效時，使用 `.agents/skills/animate-ui/SKILL.md`，只保留能幫助理解層級與操作回饋的動畫。
- 編輯公開文案、按鈕文字、說明或品牌敘事時，使用 `.agents/skills/humanizer/SKILL.md`，保留原始事實並移除模板化、空泛或過度對仗的句型。
- 編輯 `src/layouts/AdminLayout.vue`、`src/views/admin` 或 `src/components/admin` 時，使用 `.agents/skills/pickleball-admin-uiux/SKILL.md`。

## Project rules

- 所有使用者可見文字、文件與程式註解使用 UTF-8 繁體中文，不可將繁中轉成跳脫碼或簡體中文。
- 日期以 `Asia/Taipei` 理解，金額使用 TWD 整數。
- 訂單只能對應一個場地、日期與時段。非作廢狀態必須持有固定 ID 的 occupancy。
- 修改建立、改期、作廢、重新啟用或封鎖流程時，必須保留 Firestore transaction 與衝突檢查。
- 訂單內的價格快照不得隨目錄或行事曆後續變更而回溯更新。
- 公開網站不得曝光 Firestore 營運資料、客戶個資或即時空檔。
- 客戶端不得建立或修改自己的角色；安全性變更需同步檢查 `firestore.rules` 與規則測試。
- 不得在 source 或 README 放入 Firebase secrets、真實客戶資料或私人 LINE token。

## Commands

- `npm run dev`：本機開發。
- `npm run lint`：ESLint。
- `npm test`：價格、狀態與示範資料單元測試。
- `npm run test:rules`：Firebase Emulator 規則測試。
- `npm run test:e2e`：桌面與手機 E2E。
- `npm run build`：同步官方日曆、優化圖片並建置。
- `npm run holidays:sync`：更新本年度與下一年度官方日曆快照。
