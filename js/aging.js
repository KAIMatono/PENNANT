// ===== 老化衰退（溫和版）與退休挽留 =====
const DECLINE_KEYS = { // 重複出現代表掉得比較快
  BAT: ['speed', 'speed', 'speed', 'field', 'field', 'arm', 'power', 'catch', 'meet'],
  PIT: ['velocity', 'velocity', 'velocity', 'stamina', 'stamina', 'breaking', 'control']
};
const DECLINE_NAME = { speed: '跑力', field: '守備', arm: '肩力', power: '力量', catch: '捕球', meet: '巧打', velocity: '球速', stamina: '體力', breaking: '變化', control: '控球' };

function ageDecline(p, fitStar) {
  delete p.lastDecline;
  const past = p.age - (GROWTH_PEAK_AGE[p.growth] || GROWTH_PEAK_AGE['普通']).end;
  if (past < 1) return 0;
  if (p.evergreen === undefined) p.evergreen = Math.random() < 0.1; // 常青樹：衰退減半
  const chance = (past <= 2 ? 0.35 : past <= 5 ? 0.65 : 0.85) * (p.evergreen ? 0.5 : 1) * (1 - (fitStar - 1) * 0.08);
  if (Math.random() > chance) return 0;
  const count = past <= 2 ? 1 : past <= 5 ? randInt(1, 2) : randInt(2, 3), max = past <= 2 ? 1 : past <= 5 ? 2 : 3;
  const lost = {};
  for (let i = 0; i < count; i++) {
    const k = pickRandom(DECLINE_KEYS[p.type]);
    if (typeof p[k] !== 'number') continue;
    const n = randInt(1, max);
    p[k] = Math.max(k === 'velocity' ? 120 : 20, p[k] - n);
    lost[k] = (lost[k] || 0) + n;
  }
  p.lastDecline = Object.entries(lost).map(([k, n]) => `${DECLINE_NAME[k]}−${n}`).join(' ');
  return Object.values(lost).reduce((s, n) => s + n, 0);
}

const seasonAging = startNextSeason;
startNextSeason = function (...args) {
  const result = seasonAging(...args), mine = [];
  state.teams.forEach(t => t.players.forEach(p => {
    const me = t.id === state.userTeamId;
    const total = ageDecline(p, me ? staff().fit.star : 2);
    if (me && total) mine.push(`${p.name} ${p.lastDecline}`);
    if (total >= 5 && getPlayerOVR(p) >= 65) addNews('衰退', `${t.short} ${p.name} 明顯衰退：${p.lastDecline}`);
  }));
  if (mine.length) addNews('衰退', `本季能力下滑：${mine.join('、')}`);
  saveGameToStorage();
  return result;
};

// ---- 退休挽留 ----
const retireChance = p => (p.age >= (GROWTH_PEAK_AGE[p.growth] || GROWTH_PEAK_AGE['普通']).retire ? 0.35 : 0.65);
function openRetireWish() {
  const t = getUserTeam(), os = state.offseason;
  const id = (os.retireWishes || [])[0];
  if (!id || state.mlbRequest) return;
  const p = t.players.find(x => x.id === id);
  if (!p) { os.retireWishes.shift(); return openRetireWish(); }
  openModal('👋 引退意向', `<div class="text-center space-y-2"><div class="text-2xl font-black text-amber-300">${p.name}</div>
    <p class="text-sm">${p.age} 歲・總評 ${getPlayerOVR(p)}。「我想差不多該退下來了。」</p>
    <p class="text-xs text-slate-400">挽留成功率約 ${retireChance(p) * 100}%。成功的話年薪增加一成，再打一年。</p></div>`,
  '<button onclick="answerRetire(false)" class="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs font-black">尊重決定</button><button onclick="answerRetire(true)" class="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-black">挽留</button>');
}
function answerRetire(keep) {
  const t = getUserTeam(), os = state.offseason, id = os.retireWishes?.shift();
  const p = t.players.find(x => x.id === id);
  closeModal();
  if (p && keep && Math.random() < retireChance(p)) {
    p.salary = Math.round(p.salary * 1.1);
    showToast(`${p.name} 決定再拚一年！`, 'success');
  } else if (p) {
    updateTeamRecordsWithPlayer(t, p, state.year);
    os.retiredByTeam[t.id].push({ name: p.name, age: p.age, pos: p.pos });
    const entry = retireCeremony(t, p);
    t.players = t.players.filter(x => x.id !== id);
    os.faPool = os.faPool.filter(f => f.player.id !== id);
    autoOptimizeTeam(t);
    showToast(`${p.name} 引退了${entry ? '，列入球團名人堂' : ''}${keep ? '（挽留失敗）' : ''}`, 'info');
  }
  saveGameToStorage();
  renderOffseason();
  const hall = (state.hallOfFame || []).at(-1);
  if (hall && hall.name === p?.name && hall.year === state.year) return openFarewell(hall);
  openRetireWish();
}
// 名人堂級球星的引退儀式，可選擇永久欠番
function openFarewell(e) {
  openModal('🎌 引退儀式', `<div class="text-center bg-slate-800 border border-amber-500/40 rounded-xl p-4">
    <div class="text-2xl font-black text-amber-300">${e.name}</div><div class="text-xs text-slate-400">${e.age} 歲引退${e.club ? '・名球會' : ''}</div>
    <div class="text-sm font-bold mt-2">${e.line}</div><p class="text-sm mt-3">全場球迷起立鼓掌，感謝多年的付出。</p>
    ${Number.isInteger(e.number) ? `<button id="retire-num" class="mt-2 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-black whitespace-nowrap">永久欠番 ${e.number} 號</button>` : ''}</div>`,
  '<button onclick="closeModal();openRetireWish()" class="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-black">繼續</button>');
  const btn = document.getElementById('retire-num');
  if (btn) btn.onclick = () => {
    retireNumber(e.teamId, e.number, e.name);
    btn.disabled = true;
    btn.textContent = '已列為永久欠番';
  };
}
const noticeRetire = setupOffseasonFANotice;
setupOffseasonFANotice = function (...args) {
  const result = noticeRetire(...args);
  setTimeout(openRetireWish, 900);
  return result;
};
const mlbRetire = answerMlb;
answerMlb = function (...args) { mlbRetire(...args); openRetireWish(); };
const advanceRetire = advanceOffseasonPhase;
advanceOffseasonPhase = function (...args) {
  if (!state.mlbRequest && state.offseason?.retireWishes?.length) return openRetireWish();
  return advanceRetire(...args);
};
cardHooks.push({
  after(id) {
    const p = state.teams.flatMap(t => t.players).find(x => x.id === id);
    if (p?.lastDecline) document.getElementById('modal-body').insertAdjacentHTML('afterbegin',
      `<div class="mb-2 text-xs font-bold text-rose-300">本季衰退：${p.lastDecline}</div>`);
  }
});

// 引退機率：年齡決定基本值，能力越好、出賽越多越不想退
function retireOdds(p, peak) {
  const base = p.age >= peak.retire ? 0.65 : p.age >= peak.retire - 2 ? 0.18 : 0.01;
  const ovr = getPlayerOVR(p);
  const byAbility = ovr >= 75 ? 0.1 : ovr >= 65 ? 0.3 : ovr >= 55 ? 0.7 : 1.3;
  const s = p.stats || {};
  const regular = p.type === 'BAT' ? s.g >= 80 : s.g >= 30 || s.ipOuts >= 300;
  const floor = p.age >= 44 ? 0.6 : p.age >= 42 ? 0.25 : 0; // 年紀太大還是可能退
  return Math.max(floor, Math.min(0.9, base * byAbility * (regular ? 0.6 : 1)));
}
