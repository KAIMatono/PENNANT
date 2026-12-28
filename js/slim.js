// ===== 存檔瘦身 =====
const KEEP_OLD_NEWS = ['冠軍', '獎項', '引退', '永久欠番', '大聯盟', '里程碑', '隊史紀錄'];

// FA 名單裡還在原球隊的球員，不必重複存一份歷年成績
const noticeSlim = setupOffseasonFANotice;
setupOffseasonFANotice = function (...args) {
  const r = noticeSlim(...args);
  const onTeam = new Set(state.teams.flatMap(t => t.players.map(p => p.id)));
  (state.offseason.faPool || []).forEach(f => {
    if (onTeam.has(f.player.id)) f.player = { ...f.player, history: [], awards: [] };
  });
  saveGameToStorage();
  return r;
};

// 開新球季時清掉上一個休季用完的資料
function slimSave() {
  const os = state.offseason;
  if (os) ['faPool', 'releasedPool', 'draftPool'].forEach(k => { if (os[k]) os[k] = []; });
  Object.values(state.playoffs || {}).forEach(s => { if (s?.games) s.games = []; });
  // 五年前的新聞只留大事
  state.news = (state.news || []).filter(n => n.year > state.year - 5 || KEEP_OLD_NEWS.includes(n.tag));
}
const seasonSlim = startNextSeason;
startNextSeason = function (...args) {
  const r = seasonSlim(...args);
  slimSave();
  saveGameToStorage();
  return r;
};
