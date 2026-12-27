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

function rosterProblem(me, other, give, get) {
  for (const [t, out, inc] of [[me, give, get], [other, get, give]]) {
    const after = t.players.filter(p => !out.includes(p)).concat(inc);
    const bats = after.filter(p => p.type === 'BAT');
    if (inc.length > out.length && !canAddPlayerToTeam(t, inc.length - out.length)) return `${t.short}的球員人數會超過上限`;
    if (bats.length < 12 || after.length - bats.length < 10) return `${t.short}的野手或投手會不夠用`;
    if (bats.filter(p => p.pos === 'C').length < Math.min(2, t.players.filter(p => p.pos === 'C').length)) return `${t.short}不能沒有替補捕手`;
    if (after.filter(p => p.foreign).length > Math.max(FOREIGN_LIMIT, t.players.filter(p => p.foreign).length)) return `${t.short}的洋將名額不足`;
  }
  return null;
}

function evaluateTrade(me, other, give, get, cash) {
  if (!marketOpen()) return '交易期限已過';
  if (!give.length || !get.length || give.length > 3 || get.length > 3) return '雙方各選 1～3 人';
  if (cash < 0 || cash > me.funds) return '金額超過你的資金';
  const problem = rosterProblem(me, other, give, get);
  if (problem) return problem;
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
      <span><b>${p.name}</b>${p.foreign ? '（洋）' : ''} ${posText(p)}・${p.age}歲・總評${getPlayerOVR(p)}・${formatMoney(p.salary)}萬 ${why}</span>
      <button type="button" onclick="event.preventDefault();viewTradeCard('${p.id}')" class="ml-auto shrink-0 px-2 py-1 rounded bg-slate-700 hover:bg-blue-700 text-white font-bold">卡</button></label>`;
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

// 看球員卡，返回時保留勾選與捲動位置
function viewTradeCard(id) {
  const lists = () => [...document.querySelectorAll('#modal-body .overflow-y-auto.max-h-56')];
  const tops = lists().map(el => el.scrollTop);
  openPlayerModal(id);
  document.getElementById('modal-body').scrollTop = 0;
  document.getElementById('modal-footer').innerHTML = '<button id="back-trade" class="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-black">← 返回交易</button>';
  document.getElementById('back-trade').onclick = () => {
    openTradeModal(false);
    lists().forEach((el, i) => { el.scrollTop = tops[i] || 0; });
  };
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
  const view = document.getElementById('view-finance');
  const foreignBtn = view.firstElementChild; // 洋將市場按鈕
  const row = document.createElement('div');
  row.className = 'grid grid-cols-2 gap-3 mb-3';
  row.innerHTML = '<button onclick="openTradeModal()" class="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black">🔁 球員交易</button>';
  foreignBtn.classList.remove('mb-3');
  view.prepend(row);
  row.appendChild(foreignBtn);
};

// ===== 電腦主動提案與電腦間交易 =====
const offerPlayers = (team, ids) => ids.map(id => team.players.find(p => p.id === id)).filter(p => p && !tradeBlock(p));

function liveOffers() {
  if (!state?.teams || !marketOpen()) return [];
  const me = getUserTeam();
  return (state.tradeOffers || []).filter(o => {
    const other = getTeamById(o.partner);
    const give = offerPlayers(me, o.give), get = offerPlayers(other, o.get);
    return o.year === marketYear() && give.length === o.give.length && get.length === o.get.length
      && o.cash <= me.funds && -o.cash <= other.funds && !rosterProblem(me, other, give, get);
  });
}

function makeOffer() {
  const me = getUserTeam();
  const other = pickRandom(state.teams.filter(t => t.id !== me.id));
  // 想要能補強自己的球員
  const wanted = me.players.filter(p => !tradeBlock(p) && getPlayerOVR(p) > teamStrength(other, p.type));
  if (!wanted.length) return false;
  const target = pickRandom(wanted);
  const goal = playerValue(target) * (0.92 + Math.random() * 0.2);
  const cores = [...other.players].sort((a, b) => playerValue(b) - playerValue(a)).slice(0, 4);
  const pool = other.players.filter(p => !tradeBlock(p) && !cores.includes(p))
    .sort((a, b) => Math.abs(playerValue(a) - goal) - Math.abs(playerValue(b) - goal));
  const main = pickRandom(pool.slice(0, 5));
  if (!main) return false;
  const get = [main];
  let short = goal - playerValue(main);
  if (short > goal * 0.3) {
    const extra = pool.find(p => p !== main && playerValue(p) * 0.65 <= short * 1.2);
    if (extra) { get.push(extra); short -= playerValue(extra) * 0.65; }
  }
  if (short > goal * 0.3) return false;
  const cash = -Math.min(other.funds, Math.max(0, Math.round(short * 25 / 500) * 500));
  if (rosterProblem(me, other, [target], get)) return false;
  state.tradeOffers = [...liveOffers(), { year: marketYear(), partner: other.id, give: [target.id], get: get.map(p => p.id), cash }].slice(-3);
  return true;
}

function aiTrade() {
  const [a, b] = state.teams.filter(t => t.id !== state.userTeamId).sort(() => Math.random() - 0.5);
  const need = t => (teamStrength(t, 'BAT') < teamStrength(t, 'PIT') ? 'BAT' : 'PIT');
  const offered = new Set((state.tradeOffers || []).flatMap(o => o.get));
  const spare = (t, type) => [...t.players].sort((x, y) => getPlayerOVR(y) - getPlayerOVR(x)).slice(4, 20)
    .filter(p => p.type === type && !tradeBlock(p) && !offered.has(p.id));
  if (need(a) === need(b)) return;
  const fromB = spare(b, need(a));
  for (const x of spare(a, need(b))) {
    const y = fromB.find(p => Math.abs(playerValue(p) - playerValue(x)) <= playerValue(x) * 0.12);
    if (!y || rosterProblem(a, b, [x], [y])) continue;
    executeTrade(a, b, [x], [y], 0);
    autoOptimizeTeam(a);
    showToast(`交易快訊：${a.short}的${x.name} ⇄ ${b.short}的${y.name}`, 'info');
    return;
  }
}

function tradeTick(days) {
  if (!marketOpen()) return updateOfferBadge();
  let added = false;
  for (let i = 0; i < days; i++) {
    if (Math.random() < 0.06) added = makeOffer() || added;
    if (Math.random() < 0.2) aiTrade();
  }
  if (added) showToast('收到新的交易提案！', 'info');
  saveGameToStorage();
  updateOfferBadge();
}

function updateOfferBadge() {
  let el = document.getElementById('offer-badge');
  if (!el) {
    el = document.createElement('button');
    el.id = 'offer-badge';
    el.onclick = () => openOffers();
    el.style.cssText = 'position:fixed;right:1rem;bottom:calc(1rem + env(safe-area-inset-bottom,0px));z-index:40';
    el.className = 'px-4 py-3 rounded-full bg-amber-500 text-slate-950 text-sm font-black shadow-2xl';
    document.body.appendChild(el);
  }
  const n = document.getElementById('game-screen').classList.contains('hidden') ? 0 : liveOffers().length;
  el.style.display = n ? '' : 'none';
  el.textContent = `📨 交易提案 ${n}`;
}

function openOffers() {
  const me = getUserTeam(), offers = liveOffers();
  state.tradeOffers = offers;
  updateOfferBadge();
  const line = p => `<div class="flex justify-between items-center gap-2 py-0.5"><span><b>${p.name}</b> ${posText(p)}・${p.age}歲・總評${getPlayerOVR(p)}</span>
    <button onclick="viewOfferCard('${p.id}')" class="px-2 py-1 rounded bg-slate-700 text-white font-bold">卡</button></div>`;
  openModal('📨 交易提案', offers.map((o, i) => {
    const other = getTeamById(o.partner);
    return `<div class="bg-slate-800 border border-slate-700 rounded-lg p-3 mb-2 text-xs">
      <div class="font-black text-amber-300 text-sm">${other.name}</div>
      <div class="text-slate-400 mt-1">想要我方</div>${offerPlayers(me, o.give).map(line).join('')}
      <div class="text-slate-400 mt-1">願意送出</div>${offerPlayers(other, o.get).map(line).join('')}
      ${o.cash < 0 ? `<div class="text-emerald-300">外加 ${formatMoney(-o.cash)} 萬</div>` : ''}
      <div class="flex gap-2 justify-end mt-2"><button onclick="answerOffer(${i},false)" class="px-3 py-1.5 rounded bg-slate-600 text-white font-bold">拒絕</button>
      <button onclick="answerOffer(${i},true)" class="px-3 py-1.5 rounded bg-amber-500 text-slate-950 font-black">接受</button></div></div>`;
  }).join('') || '<p class="text-sm text-slate-400">目前沒有提案。</p>');
}

function viewOfferCard(id) {
  openPlayerModal(id);
  document.getElementById('modal-footer').innerHTML = '<button onclick="openOffers()" class="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-black">← 返回提案</button>';
}

function answerOffer(i, accept) {
  const offers = liveOffers(), o = offers[i];
  if (!o) return openOffers();
  state.tradeOffers = offers.filter((_, k) => k !== i);
  if (accept) {
    const me = getUserTeam(), other = getTeamById(o.partner);
    const changed = executeTrade(me, other, offerPlayers(me, o.give), offerPlayers(other, o.get), o.cash);
    showToast(`交易成立！${changed ? '打線與投手陣容已重新安排' : '新球員請到陣容頁確認'}`, 'success');
    switchTab(currentTab);
  }
  saveGameToStorage();
  updateOfferBadge();
  if (state.tradeOffers.length) openOffers(); else closeModal();
}

const simulateDaysTrade = simulateDays;
simulateDays = function (count) {
  const before = state.currentDay;
  simulateDaysTrade(count);
  if (state.currentDay > before) { tradeTick(state.currentDay - before); switchTab(currentTab); }
};
const advanceOffseasonTrade = advanceOffseasonPhase;
advanceOffseasonPhase = function (...args) {
  const result = advanceOffseasonTrade(...args);
  if (isOffseason()) tradeTick(8);
  else updateOfferBadge();
  return result;
};
const enterGameScreenTrade = enterGameScreen;
enterGameScreen = function (...args) { enterGameScreenTrade(...args); updateOfferBadge(); };
const resetScreenTrade = resetToSetupScreen;
resetToSetupScreen = function (...args) { resetScreenTrade(...args); updateOfferBadge(); };
