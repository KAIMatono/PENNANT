// ===== 交易 =====
const tradePick = { partner: null, give: new Set(), get: new Set(), cash: 0, msg: '' };
const posText = p => getUniquePosLabels(p).join('/');

function playerValue(p) {
  let v = Math.pow(Math.max(getPlayerOVR(p) - 40, 3), 2);
  v *= p.age <= 23 ? 1.25 : p.age <= 27 ? 1.15 : p.age <= 31 ? 1 : p.age <= 34 ? 0.75 : 0.5;
  if ((p.awards || []).some(a => a.year >= state.year - 1)) v *= 1.2;
  if (p.foreign) v *= (p.careerStats?.g || p.stats?.g) ? 0.8 : 0.5; // 合約短；沒打過的洋將行情更低
  return Math.max(10, v - (p.salary || 0) / 60);
}

// 多名球員打折計算，避免用三個板凳換走王牌
const packageValue = values => values.sort((a, b) => b - a).reduce((s, v, i) => s + v * [1, 0.65, 0.4][i], 0);

// 不能交易的原因
function tradeBlock(p) {
  if (p.signedYear === marketYear()) return '剛加盟';
  if (isOffseason() && (state.offseason?.faPool || []).some(f => !f.signed && f.player.id === p.id)) return 'FA 中';
  return '';
}

function evaluateTrade(me, other, give, get, cash) {
  if (!marketOpen()) return '交易期限已過';
  if (!give.length || !get.length || give.length > 3 || get.length > 3) return '雙方各選 1～3 人';
  if (cash < 0 || cash > me.funds) return '金額超過你的資金';
  for (const [t, out, inc] of [[me, give, get], [other, get, give]]) {
    const after = t.players.filter(p => !out.includes(p)).concat(inc);
    const bats = after.filter(p => p.type === 'BAT');
    if (inc.length > out.length && !canAddPlayerToTeam(t, inc.length - out.length)) return `${t.short}的球員人數會超過上限`;
    if (bats.length < 12 || after.length - bats.length < 10) return `${t.short}的野手或投手會不夠用`;
    if (bats.filter(p => p.pos === 'C').length < Math.min(2, t.players.filter(p => p.pos === 'C').length)) return `${t.short}不能沒有替補捕手`;
    if (after.filter(p => p.foreign).length > Math.max(FOREIGN_LIMIT, t.players.filter(p => p.foreign).length)) return `${t.short}的洋將名額不足`;
  }
  const cores = [...other.players].sort((a, b) => playerValue(b) - playerValue(a)).slice(0, 4);
  const asked = packageValue(get.map(p => playerValue(p) * (cores.includes(p) ? 1.35 : 1)));
  const offered = packageValue(give.map(p => {
    const weak = getPlayerOVR(p) > teamStrength(other, p.type) + 2;
    return playerValue(p) * (weak ? 1.15 : getPlayerOVR(p) < teamStrength(other, p.type) - 8 ? 0.8 : 1);
  })) + Math.min(cash / 25, asked * 0.35); // 金錢最多補足約三分之一
  const ratio = offered / (asked * 1.08);
  if (ratio >= 1) return null;
  if (get.some(p => cores.includes(p)) && ratio < 0.8) return '對方：「他是我們的核心，這個條件不可能放人。」';
  if (ratio >= 0.85) return '對方：「很接近了，再加一點誠意。」';
  if (give.every(p => getPlayerOVR(p) < teamStrength(other, p.type) - 5)) return '對方：「你開的球員我們用不上。」';
  return '對方：「條件差太多了。」';
}

function executeTrade(me, other, give, get, cash) {
  const usedByMe = give.some(p => JSON.stringify({ ...me, players: 0 }).includes(p.id));
  const tiers = give.map(p => p.rosterTier);
  [[me, other, give], [other, me, get]].forEach(([from, to, list]) => list.forEach(p => {
    // 季中交易：年度成績標示兩隊
    if (state.phase === PHASES.REGULAR && p.stats?.g) p.fromTeam = { year: state.year, short: from.short };
    p.signedYear = marketYear();
    from.players = from.players.filter(x => x.id !== p.id);
    to.players.push(p);
  }));
  get.forEach((p, i) => { p.rosterTier = tiers[i] || '2軍'; });
  give.forEach(p => { p.rosterTier = '1軍'; });
  me.funds -= cash;
  other.funds += cash;
  autoOptimizeTeam(other);
  if (usedByMe) autoOptimizeTeam(me);
  saveGameToStorage();
  return usedByMe;
}

function openTradeModal(reset = true) {
  const me = getUserTeam();
  if (reset) Object.assign(tradePick, { partner: state.teams.find(t => t.id !== me.id).id, give: new Set(), get: new Set(), cash: 0, msg: '' });
  if (!marketOpen()) return showToast('交易期限已過，休季再開放', 'info');
  const other = getTeamById(tradePick.partner);
  const list = (team, side) => [...team.players].sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a)).map(p => {
    const why = tradeBlock(p);
    return `<label class="flex gap-2 items-center border-t border-slate-800 py-1 text-xs ${why ? 'opacity-40' : ''}">
      <input type="checkbox" ${why ? 'disabled' : ''} ${tradePick[side].has(p.id) ? 'checked' : ''} onchange="toggleTrade('${side}','${p.id}',this)">
      <span><b>${p.name}</b>${p.foreign ? '（洋）' : ''} ${posText(p)}・${p.age}歲・總評${getPlayerOVR(p)}・${formatMoney(p.salary)}萬 ${why}</span></label>`;
  }).join('');
  const box = (title, team, side) => `<div><div class="font-black text-amber-300 text-sm mb-1">${title}</div><div class="max-h-56 overflow-y-auto bg-slate-900 rounded-lg px-2">${list(team, side)}</div></div>`;
  openModal('🔁 球員交易', `<div class="space-y-3">
    <select onchange="tradePick.partner=this.value;tradePick.get.clear();tradePick.msg='';openTradeModal(false)" class="bg-slate-800 border border-slate-600 rounded-lg px-2 py-1.5 text-sm text-white w-full">
      ${state.teams.filter(t => t.id !== me.id).map(t => `<option value="${t.id}" ${t.id === other.id ? 'selected' : ''}>${t.name}</option>`).join('')}</select>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">${box('我方送出', me, 'give')}${box('想換來', other, 'get')}</div>
    <label class="block text-xs text-slate-400">附加金錢（萬）<input type="number" min="0" step="1000" value="${tradePick.cash}" onchange="tradePick.cash=Math.max(0,Number(this.value)||0)" class="ml-2 w-32 bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white"></label>
    <p class="text-sm font-bold text-rose-300">${tradePick.msg}</p></div>`,
    '<button onclick="closeModal()" class="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs font-bold">關閉</button><button onclick="submitTrade()" class="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-black">提出交易</button>');
}

function toggleTrade(side, id, box) {
  if (box.checked && tradePick[side].size >= 3) { box.checked = false; return showToast('最多 3 人', 'info'); }
  tradePick[side][box.checked ? 'add' : 'delete'](id);
}

function submitTrade() {
  const me = getUserTeam(), other = getTeamById(tradePick.partner);
  const pick = (t, set) => t.players.filter(p => set.has(p.id) && !tradeBlock(p));
  const give = pick(me, tradePick.give), get = pick(other, tradePick.get);
  const refusal = evaluateTrade(me, other, give, get, tradePick.cash);
  if (refusal) { tradePick.msg = refusal; return openTradeModal(false); }
  const changed = executeTrade(me, other, give, get, tradePick.cash);
  closeModal();
  switchTab(currentTab);
  showToast(`交易成立！獲得 ${get.map(p => p.name).join('、')}${changed ? '（打線與投手陣容已重新安排）' : ''}`, 'success');
}

const renderFinanceTrade = renderFinance;
renderFinance = function () {
  renderFinanceTrade();
  document.getElementById('view-finance').insertAdjacentHTML('afterbegin',
    '<button onclick="openTradeModal()" class="w-full mb-3 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black">🔁 球員交易</button>');
};
