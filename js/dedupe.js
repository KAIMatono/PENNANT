// ===== 防止球員分身 =====
// 離隊（旅外、戰力外）的人同時從 FA 名單移除，避免被簽出一個複本
function dropOffers(id, keys) {
  const os = state.offseason;
  if (os) keys.forEach(k => { if (os[k]) os[k] = os[k].filter(x => (x.player || x).id !== id || x.signed); });
}
const leaveOnce = leaveForMlb;
leaveForMlb = function (t, p) {
  leaveOnce(t, p);
  dropOffers(p.id, ['faPool', 'releasedPool']);
};
const releaseOnce = userReleasePlayer;
userReleasePlayer = function (id, ...args) {
  const result = releaseOnce(id, ...args);
  if (!getUserTeam().players.some(p => p.id === id)) dropOffers(id, ['faPool']);
  return result;
};

// 清掉已經存在的分身：同一 id 只留最新加盟的那一個
function removeClones(silent) {
  if (!state?.teams) return;
  const score = (p, t) => (p.signedYear || 0) * 1000 + (p.history?.length || 0) * 10 + (t.id === state.userTeamId ? 1 : 0);
  const best = new Map(), changed = new Set(), names = new Set();
  state.teams.forEach(t => t.players.forEach(p => {
    const prev = best.get(p.id);
    if (!prev || score(p, t) > score(prev.p, prev.t)) best.set(p.id, { p, t });
  }));
  state.teams.forEach(t => {
    const kept = t.players.filter(p => best.get(p.id).p === p);
    const unique = [...new Set(kept)];
    if (unique.length === t.players.length) return;
    t.players.filter(p => !unique.includes(p) || best.get(p.id).p !== p).forEach(p => names.add(p.name));
    if (unique.length < t.players.length && !names.size) names.add(unique[0].name);
    t.players = unique;
    changed.add(t);
  });
  // 已經在隊上的人不該還在旅外名單
  if (state.mlb) state.mlb = state.mlb.filter(m => !best.has(m.player.id));
  changed.forEach(t => autoOptimizeTeam(t));
  if (changed.size && !silent) showToast(`已清除重複的球員：${[...names].join('、')}`, 'info');
}
enterHooks.push({ before() { removeClones(); } });
const seasonOnce = startNextSeason;
startNextSeason = function (...args) {
  const result = seasonOnce(...args);
  removeClones();
  saveGameToStorage();
  return result;
};
const signOnce = signFAPlayer;
signFAPlayer = function (...args) {
  const result = signOnce(...args);
  removeClones();
  return result;
};
