// ===== 春訓事件與球團目標 =====
const SPRING_FOCUS = {
  hit: ['打擊強化', 'BAT', ['meet', 'power']], pitch: ['投手強化', 'PIT', ['control', 'breaking']],
  defense: ['守備走壘', 'BAT', ['field', 'speed', 'catch']], rest: ['調整保養', null, []]
};
const STAT_NAME = { meet: '巧打', power: '力量', speed: '跑力', field: '守備', catch: '捕球', control: '控球', breaking: '變化', stamina: '體力' };
const bump = (p, k, n) => { p[k] = clamp((p[k] || 50) + n, 20, 99); return `${STAT_NAME[k]} ${n > 0 ? '+' : ''}${n}`; };
const springPending = () => state.phase === PHASES.REGULAR && state.currentDay === 0 && state.spring?.year !== state.year;

// 依戰力給目標
function makeGoals() {
  const me = getUserTeam();
  const power = t => teamStrength(t, 'BAT') + teamStrength(t, 'PIT');
  const rank = state.teams.filter(t => t.league === me.league).sort((a, b) => power(b) - power(a)).indexOf(me) + 1;
  const main = rank <= 2 ? { type: 'rank', target: 1, text: '拿下聯盟第 1 名', reward: 25000, fine: 12000 }
    : rank <= 4 ? { type: 'rank', target: 3, text: '打進聯盟前 3 名', reward: 18000, fine: 8000 }
      : { type: 'rank', target: state.leagueSize - 1, text: '擺脫聯盟墊底', reward: 15000, fine: 5000 };
  const cap = Math.round(me.players.reduce((s, p) => s + p.salary, 0) * 1.05 / 1000) * 1000;
  const side = Math.random() < 0.5 ? { type: 'payroll', target: cap, text: `季末年薪總額不超過 ${formatMoney(cap)} 萬`, reward: 10000, fine: 5000 }
    : { type: 'youth', text: '讓一名 23 歲以下球員成為主力（野手 60 場或投手 20 場）', reward: 12000, fine: 5000 };
  state.goals = { year: state.year, list: [main, side] };
}
function goalMet(g) {
  const me = getUserTeam();
  if (g.type === 'rank') return getStandings(me.league).findIndex(t => t.id === me.id) + 1 <= g.target;
  if (g.type === 'payroll') return me.players.reduce((s, p) => s + p.salary, 0) <= g.target;
  return me.players.some(p => p.age <= 23 && (p.type === 'BAT' ? p.stats.g >= 60 : p.stats.g >= 20));
}
const goalsHtml = () => state.goals.list.map(g => `<div class="flex justify-between gap-2 border-t border-slate-800 py-1.5 text-sm"><span>${g.text}</span><span class="whitespace-nowrap text-xs font-black ${g.done === false ? 'text-rose-300' : 'text-emerald-300'}">${g.done === undefined ? (goalMet(g) ? '目前達成' : '進行中') : g.done ? '達成' : '未達成'}</span></div>
  <div class="text-xs text-slate-400">達成 +${formatMoney(g.reward)} 萬・未達成 −${formatMoney(g.fine)} 萬</div>`).join('');

const settleGoals = settleSeasonRevenue;
settleSeasonRevenue = function () {
  settleGoals();
  if (state.goals?.year !== state.year || state.goals.settled) return;
  state.goals.settled = true;
  const me = getUserTeam();
  state.goals.list.forEach(g => {
    g.done = goalMet(g);
    me.funds = Math.max(0, me.funds + (g.done ? g.reward : -g.fine));
    addNews('球團目標', `${g.done ? '達成' : '未達成'}「${g.text}」，預算 ${g.done ? '+' : '−'}${formatMoney(g.done ? g.reward : g.fine)} 萬`);
    showToast(`球團目標${g.done ? '達成' : '未達成'}：${g.text}`, g.done ? 'success' : 'error');
  });
};

function openSpring() {
  if (!state.goals || state.goals.year !== state.year) makeGoals();
  openModal(`🌸 ${state.year} 春訓`, `<div class="font-black text-amber-300 text-sm">本季球團目標</div>${goalsHtml()}
    <p class="text-sm font-black text-amber-300 mt-3">選擇全隊春訓方針</p>
    <div class="grid grid-cols-2 gap-2 mt-1">${Object.entries(SPRING_FOCUS).map(([k, [name]]) => `<button onclick="runSpring('${k}')" class="whitespace-nowrap rounded-lg bg-slate-800 hover:bg-blue-700 py-3 text-sm font-black text-white">${name}</button>`).join('')}</div>`);
}

// 好事件：壞事件 = 8：2
function springEvent(me, used) {
  const pool = me.players.filter(p => !used.has(p.id) && !p.foreign);
  const p = pickRandom(pool);
  if (!p) return null;
  used.add(p.id);
  const keys = p.type === 'BAT' ? ['meet', 'power', 'field', 'speed'] : ['control', 'breaking', 'stamina'];
  if (Math.random() < 0.8) {
    const trait = Math.random() < 0.25 ? addTrait(p) : null;
    if (trait) return { good: true, text: `${p.name} 練成特能「${trait}」` };
    const big = p.age <= 24;
    return { good: true, text: `${p.name} ${big ? '脫胎換骨' : '狀態絕佳'}：${bump(p, pickRandom(keys), randInt(big ? 3 : 1, big ? 5 : 3))}` };
  }
  if (Math.random() < 0.5) { p.injuryDays = randInt(10, 20); return { good: false, text: `${p.name} 春訓受傷，缺陣 ${p.injuryDays} 天` }; }
  return { good: false, text: `${p.name} 調整不順：${bump(p, pickRandom(keys), -randInt(1, 3))}` };
}

function runSpring(focus) {
  if (!springPending()) return closeModal();
  const me = getUserTeam(), [name, type, keys] = SPRING_FOCUS[focus];
  state.spring = { year: state.year, focus };
  let grown = 0;
  if (type) me.players.filter(p => p.type === type).forEach(p => {
    const coach = staff()[focus === 'defense' ? 'def' : type === 'BAT' ? 'bat' : 'pit'].star;
    if (Math.random() < 0.2 + coach * 0.06) { bump(p, pickRandom(keys), 1); grown++; }
  });
  const used = new Set();
  const events = Array.from({ length: randInt(3, 5) }, () => springEvent(me, used)).filter(Boolean);
  events.forEach(e => addNews('春訓', e.text));
  // 偶爾需要球團決定
  const ask = Math.random() < 0.35 && pickRandom(me.players.filter(p => p.type === 'BAT' && p.age <= 28 && !used.has(p.id)));
  if (ask) state.spring.ask = ask.id;
  saveGameToStorage();
  openModal(`🌸 春訓結果：${name}`, `${type ? `<p class="text-sm text-slate-300">${grown} 人能力提升。</p>` : '<p class="text-sm text-slate-300">整季較不容易受傷。</p>'}
    ${events.map(e => `<div class="border-t border-slate-800 py-1.5 text-sm ${e.good ? 'text-emerald-300' : 'text-rose-300'}">${e.text}</div>`).join('')}
    ${ask ? `<div class="mt-3 bg-slate-800 rounded-lg p-3 text-sm"><b>${ask.name}</b> 想改打擊姿勢。<div class="flex gap-2 mt-2">
      <button onclick="answerSpring(true)" class="px-3 py-1.5 rounded bg-amber-500 text-slate-950 text-xs font-black">讓他改</button>
      <button onclick="answerSpring(false)" class="px-3 py-1.5 rounded bg-slate-600 text-white text-xs font-black">維持原樣</button></div></div>` : ''}`,
  '<button onclick="closeModal();switchTab(currentTab)" class="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-black">開季</button>');
}

function answerSpring(yes) {
  const p = getUserTeam().players.find(x => x.id === state.spring?.ask);
  delete state.spring.ask;
  let text = '維持原本的打擊姿勢';
  if (p && yes) text = Math.random() < 0.8 ? `${p.name} 改造成功：${bump(p, 'meet', randInt(3, 5))}` : `${p.name} 改造失敗：${bump(p, 'meet', -randInt(2, 4))}`;
  saveGameToStorage();
  showToast(text, 'info');
  closeModal();
  switchTab(currentTab);
}

const injurySpring = checkInjury;
checkInjury = function (p, ...args) {
  if (state.spring?.year === state.year && state.spring.focus === 'rest' && getUserTeam().players.includes(p) && Math.random() < 0.3) return;
  return injurySpring(p, ...args);
};
// 開季第一次模擬前先辦春訓
const simulateSpring = simulateDays;
simulateDays = function (count) {
  if (springPending()) return openSpring();
  return simulateSpring(count);
};

financeHooks.push({
  after() {
    if (state.goals?.year !== state.year) return;
    document.getElementById('view-finance').firstElementChild.insertAdjacentHTML('afterend',
      `<div class="pawa-card p-4 mb-3"><div class="font-black text-white text-sm mb-1">🎯 ${state.year} 球團目標</div>${goalsHtml()}</div>`);
  }
});
