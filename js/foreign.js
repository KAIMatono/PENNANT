// ===== 洋將 =====
const FOREIGN_LIMIT = 4; // 一軍登錄上限
const FOREIGN_TYPE_LIMIT = 3; // 不能全是投手或全是野手
const AGE_BANDS = { young: ['年輕（20-25）', 20, 25, 12], prime: ['成熟（26-30）', 26, 30, 8], vet: ['具經驗（31-36）', 31, 36, 4] };
const F_POS = { C: '捕手', '1B': '一壘', '2B': '二壘', '3B': '三壘', SS: '游擊', OF: '外野', SP: '先發', RP: '中繼', CP: '守護神' };
const F_FIRST = ['麥可', '約翰', '大衛', '卡洛斯', '荷西', '路易斯', '布萊恩', '泰勒', '安東尼', '賈斯汀', '佩德羅', '柯瑞'];
const F_LAST = ['強森', '史密斯', '羅德里奎茲', '馬丁尼茲', '威廉斯', '岡薩雷茲', '米勒', '安德森', '佩雷斯', '戴維斯', '拉米瑞茲', '華克'];
const BAT_KEYS = [['meet', '巧打'], ['power', '力量'], ['speed', '跑力'], ['arm', '肩力'], ['field', '守備'], ['catch', '捕球']];
const PIT_KEYS = [['velocity', '球速'], ['control', '控球'], ['stamina', '體力'], ['breaking', '變化']];
const grade = v => (v >= 90 ? 'S' : v >= 80 ? 'A' : v >= 70 ? 'B' : v >= 60 ? 'C' : v >= 50 ? 'D' : v >= 40 ? 'E' : 'F');

const gamesPlayed = () => { const t = getUserTeam(); return t.wins + t.losses + t.ties; };
const deadlineGames = () => { const i = state.dates ? state.dates.findIndex(d => d > `${state.year}-07-31`) : -1; return i > 0 ? i : Math.floor(setupOrSeasonGames() * 0.65); };
const setupOrSeasonGames = () => state.seasonGames || setupConfig.seasonGames;
const isOffseason = () => state.phase !== PHASES.REGULAR && Object.entries(PHASES).some(([k, v]) => k.startsWith('OFF') && v === state.phase);
const marketOpen = () => isOffseason() || (state.phase === PHASES.REGULAR && gamesPlayed() < deadlineGames());
const marketYear = () => (isOffseason() ? state.year + 1 : state.year);
const foreignOf = t => t.players.filter(p => p.foreign);

function makeForeign(pos, band) {
  const [, lo, hi, width] = AGE_BANDS[band];
  const type = ['SP', 'RP', 'CP'].includes(pos) ? 'PIT' : 'BAT';
  const roll = Math.random();
  const tier = roll < 0.15 ? 'STAR' : roll < 0.7 ? 'NORMAL' : 'DEPTH';
  const p = generatePlayer(type, tier, pos === 'OF' ? pickRandom(['LF', 'CF', 'RF']) : pos, randInt(lo, hi));
  p.name = `${pickRandom(F_FIRST)}・${pickRandom(F_LAST)}`;
  Object.assign(p, { foreign: true, adapt: Math.random() * 2 - 1, contract: randInt(1, 2), serviceYears: 0 });
  p.salary = Math.round(p.salary * (band === 'vet' ? 1.6 : band === 'prime' ? 1.3 : 1));
  const keys = type === 'BAT' ? BAT_KEYS : PIT_KEYS;
  const ranges = keys.map(([k, label]) => {
    const low = p[k] - randInt(0, width), high = low + width;
    if (k === 'velocity') return `${label} ${low}～${high}km`;
    const a = grade(low), b = grade(high);
    return `${label} ${a === b ? a : a + '～' + b}`;
  });
  // 短評偶爾失準
  const sorted = [...keys].filter(([k]) => k !== 'velocity').sort((a, b) => p[b[0]] - p[a[0]]);
  const praised = Math.random() < 0.2 ? sorted[sorted.length - 1] : sorted[0];
  return { player: p, ranges, note: `球探：「${praised[1]}是他最大的賣點」` };
}

function openForeignMarket() {
  const mine = foreignOf(getUserTeam());
  const opt = o => Object.entries(o).map(([k, v]) => `<option value="${k}">${Array.isArray(v) ? v[0] : v}</option>`).join('');
  const sel = 'bg-slate-800 border border-slate-600 rounded-lg px-2 py-1.5 text-sm text-white';
  const roster = mine.map(p => `<div class="flex justify-between items-center gap-2 border-t border-slate-800 py-1.5 text-sm">
    <span><b>${p.name}</b>（${F_POS[p.pos] || '外野'}・${p.age}歲・合約剩 ${p.contract} 年）</span>
    <button onclick="cutForeign('${p.id}')" class="px-2 py-1 rounded bg-red-600 text-white text-xs font-bold">解約</button></div>`).join('');
  openModal('🌏 洋將市場', `<div class="space-y-3">
    <p class="text-xs text-slate-400">${marketOpen() ? `登錄期限：7 月 31 日` : '登錄期限已過，休季再開放'}・洋將 ${mine.length} 人・一軍 ${mine.filter(p => p.rosterTier === '1軍').length}/${FOREIGN_LIMIT}（投手、野手各最多 ${FOREIGN_TYPE_LIMIT}）・資金 ${formatMoney(getUserTeam().funds)} 萬</p>
    ${marketOpen() ? `<div class="flex flex-wrap gap-2"><select id="f-pos" class="${sel}">${opt(F_POS)}</select><select id="f-band" class="${sel}">${opt(AGE_BANDS)}</select>
      <button onclick="searchForeign()" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-black">搜尋（每個位置每年一次）</button></div>` : ''}
    <div id="f-list" class="space-y-2"></div><div>${roster}</div></div>`,
    '<button onclick="closeModal()" class="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs font-bold">關閉</button>');
}

function searchForeign() {
  if (!marketOpen()) return;
  const pos = document.getElementById('f-pos').value, year = marketYear();
  if (state.foreign?.year !== year) state.foreign = { year, lists: {} };
  if (!state.foreign.lists[pos]) {
    const band = document.getElementById('f-band').value;
    state.foreign.lists[pos] = Array.from({ length: randInt(6, 10) }, () => makeForeign(pos, band));
    saveGameToStorage();
  }
  document.getElementById('f-list').innerHTML = state.foreign.lists[pos].map((c, i) => `<div class="bg-slate-800 border border-slate-700 rounded-lg p-2 text-sm">
    <div class="flex justify-between items-center gap-2"><span><b>${c.player.name}</b> ${c.player.age}歲・年薪 ${formatMoney(c.player.salary)} 萬</span>
    ${c.signed ? '<span class="text-xs text-emerald-400">已簽約</span>' : `<button onclick="signForeign('${pos}',${i})" class="px-3 py-1 rounded bg-amber-500 text-slate-950 text-xs font-black">簽約</button>`}</div>
    <div class="text-xs text-slate-300 mt-1">${c.ranges.join('　')}</div><div class="text-xs text-slate-400">${c.note}</div></div>`).join('') || '';
}

function signForeign(pos, i) {
  const team = getUserTeam(), c = state.foreign?.lists[pos]?.[i];
  if (!c || c.signed || !marketOpen()) return;
  if (!canAddPlayerToTeam(team, 1)) return showToast('球隊人數已滿', 'error');
  if (team.funds < c.player.salary) return showToast('資金不足', 'error');
  c.signed = true;
  team.funds -= c.player.salary;
  const p = c.player;
  p.signedYear = marketYear();
  team.players.push({ ...p, rosterTier: '2軍' });
  saveGameToStorage();
  unbox(p);
}

function unbox(p) {
  const keys = p.type === 'BAT' ? BAT_KEYS : PIT_KEYS;
  openModal(`開箱！${p.name}`, `<div class="space-y-2">${keys.map(([k, label]) => `<div class="flex justify-between bg-slate-800 rounded-lg px-3 py-2"><span class="text-slate-400">${label}</span><b class="unbox-v text-slate-500" data-v="${k === 'velocity' ? p[k] + 'km' : grade(p[k]) + ' ' + p[k]}">？</b></div>`).join('')}
    <p class="text-xs text-slate-400">已放在二軍，記得到陣容頁升上一軍。能不能適應日本球界，打了才知道。</p></div>`,
    '<button onclick="closeModal();switchTab(currentTab)" class="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-black">完成</button>');
  document.querySelectorAll('.unbox-v').forEach((el, i) => setTimeout(() => {
    el.textContent = el.dataset.v;
    el.className = 'unbox-v text-amber-300';
  }, 700 * (i + 1)));
}

function cutForeign(id) {
  const team = getUserTeam();
  openModal('解約確認', '<p class="text-sm">解約後不退薪資，確定嗎？</p>',
    `<button onclick="openForeignMarket()" class="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs font-bold">取消</button><button id="cut-yes" class="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-black">解約</button>`);
  document.getElementById('cut-yes').onclick = () => {
    team.players = team.players.filter(p => p.id !== id);
    autoOptimizeTeam(team);
    saveGameToStorage();
    openForeignMarket();
  };
}

// 季初：合約到期處理、電腦球隊補洋將
function foreignNewSeason() {
  state.teams.forEach(t => {
    t.players = t.players.filter(p => {
      if (!p.foreign || p.signedYear === state.year || --p.contract > 0) return true;
      if (getPlayerOVR(p) >= 72 && Math.random() < 0.3) {
        if (t.id === state.userTeamId) showToast(`${p.name} 被大聯盟挖走了`, 'info');
        return false;
      }
      p.contract = 1;
      p.salary = Math.round(p.salary * (getPlayerOVR(p) >= 65 ? 1.25 : 1));
      return true;
    });
    if (t.id === state.userTeamId) return;
    while (foreignOf(t).length < 3 && canAddPlayerToTeam(t, 1)) {
      const c = makeForeign(pickRandom(Object.keys(F_POS)), 'prime').player;
      if (t.funds < c.salary) break;
      t.funds -= c.salary;
      c.signedYear = state.year;
      t.players.push(c);
    }
  });
}

// 模擬時停在登錄期限前提醒
const simulateDaysBase = simulateDays;
simulateDays = function (count) {
  const left = deadlineGames() - gamesPlayed();
  if (state.phase === PHASES.REGULAR && left > 0 && state.deadlineWarned !== state.year) {
    if (count > left) count = left;
    if (left - count <= 3) {
      state.deadlineWarned = state.year;
      setTimeout(() => showToast('洋將登錄期限快到了！到「球團資料」補強', 'info'), 300);
    }
  }
  simulateDaysBase(count);
};

const renderFinanceForeign = renderFinance;
renderFinance = function () {
  renderFinanceForeign();
  document.getElementById('view-finance').insertAdjacentHTML('afterbegin',
    '<button onclick="openForeignMarket()" class="w-full mb-3 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-600 text-white font-black">🌏 洋將市場</button>');
};

// ===== 洋將一軍登錄限制 =====
const canRegister = (list, p) => list.length < FOREIGN_LIMIT && list.filter(x => x.type === p.type).length < FOREIGN_TYPE_LIMIT;

// 回傳超額的洋將；keepCurrent 時優先保留目前已在一軍的人
function excessForeign(team, keepCurrent) {
  const ok = [], over = [];
  foreignOf(team).filter(p => p.injuryDays === 0)
    .sort((a, b) => (keepCurrent ? (b.rosterTier === '1軍') - (a.rosterTier === '1軍') : 0) || getPlayerOVR(b) - getPlayerOVR(a))
    .forEach(p => (canRegister(ok, p) ? ok : over).push(p));
  return over;
}

// 自動排陣時先把超額洋將藏起來，排完再還原
let maskingForeign = false;
function withForeignMask(base, keepCurrent) {
  return function (team, ...args) {
    if (maskingForeign || !team?.players) return base(team, ...args);
    const over = excessForeign(team, keepCurrent).map(p => [p, p.demotionCooldownDays]);
    maskingForeign = true;
    over.forEach(([p]) => { p.injuryDays = 999; });
    try { return base(team, ...args); } finally {
      over.forEach(([p, cooldown]) => { p.injuryDays = 0; p.demotionCooldownDays = cooldown; p.rosterTier = '2軍'; });
      maskingForeign = false;
    }
  };
}
autoOptimizeTeam = withForeignMask(autoOptimizeTeam, false);
autoOptimizeLineup = withForeignMask(autoOptimizeLineup, true);
autoOptimizePitching = withForeignMask(autoOptimizePitching, true);

const toggleTierBase = toggleRosterTier;
toggleRosterTier = function (id) {
  const t = getUserTeam(), p = t.players.find(x => x.id === id);
  if (p?.foreign && p.rosterTier !== '1軍' && !canRegister(foreignOf(t).filter(x => x.rosterTier === '1軍'), p)) {
    return showToast(`一軍洋將最多 ${FOREIGN_LIMIT} 人，投手或野手最多 ${FOREIGN_TYPE_LIMIT} 人`, 'error');
  }
  return toggleTierBase(id);
};

// 開打前檢查：交易或舊存檔造成的超額，下放能力較低的
function enforceForeign() {
  state.teams.forEach(t => {
    const over = excessForeign(t, true).filter(p => p.rosterTier === '1軍');
    if (!over.length) return;
    const ids = new Set(over.map(p => p.id));
    over.forEach(p => { p.rosterTier = '2軍'; });
    t.lineup = t.lineup.filter(s => !ids.has(s.playerId));
    t.rotation = t.rotation.filter(x => !ids.has(x));
    t.relievers = t.relievers.filter(r => !ids.has(r.playerId));
    if (ids.has(t.closerId)) t.closerId = null;
    autoOptimizeLineup(t);
    if (t.id !== state.userTeamId || !t.closerId || t.rotation.length < 5) autoOptimizePitching(t);
    if (t.id === state.userTeamId) showToast(`洋將超額，${over.map(p => p.name).join('、')} 改放二軍`, 'info');
  });
}
const simulateDaysRegister = simulateDays;
simulateDays = function (count) {
  if (state.phase === PHASES.REGULAR) enforceForeign();
  simulateDaysRegister(count);
};
