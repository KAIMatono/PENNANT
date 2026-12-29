// ===== 畫面擴充點 =====
// 球員卡、球團資料頁、進入遊戲畫面只在這裡覆寫一次；
// 各功能用 push({ before, after }) 掛上自己的部分，依載入順序執行。
const cardHooks = [], enterHooks = [], financeHooks = [];
const withHooks = (base, hooks) => function (...args) {
  hooks.forEach(h => h.before?.(...args));
  const result = base(...args);
  hooks.forEach(h => h.after?.(...args));
  return result;
};
openPlayerModal = withHooks(openPlayerModal, cardHooks);
enterGameScreen = withHooks(enterGameScreen, enterHooks);
renderFinance = withHooks(renderFinance, financeHooks);
