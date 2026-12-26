# 實況野球 賽季模式模擬器 Pennant GM Pro

純靜態網站，Vercel 匯入 repo 即可（Framework 選 Other，不用 build）。

## Firebase 設定
1. 建立專案並新增「網頁應用程式」，把設定值貼到 `js/firebase-config.js`
2. Authentication → 登入方式 → 啟用 Google
3. Authentication → 設定 → 授權網域 → 加入 Vercel 網址
4. Firestore Database → 建立 → 規則貼上 `firestore.rules` 內容並發布

## 修改樣式後
若使用了新的 Tailwind class，要重新產生 `css/tailwind.css`：

    npx tailwindcss@3 -o css/tailwind.css --content "./index.html,./js/*.js" --minify
