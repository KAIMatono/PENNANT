// ===== 特殊能力 =====（p.traits = { 代碼: 1 青特 | 2 金特 | -1 紅特 }）
const TRAIT_DEFS = {
  POWER: ['BAT', '怪力', '怪力無雙', '全壘打增加'], HITTER: ['BAT', '安打製造', '安打製造機', '安打率提高'],
  CLUTCH: ['BAT', '得點圈', '得點圈鬼神', '安打與勝利打點增加'], EYE: ['BAT', '選球眼', '神之選球眼', '保送增加'],
  SPEED: ['BAT', '盜壘好手', '電光石火', '盜壘增加'], GLOVE: ['BAT', '守備職人', '守備之神', '守備力提高'],
  K: ['PIT', '奪三振', '三振機器', '三振增加'], CONTROL: ['PIT', '精密控球', '針孔控球', '壓制力提高'],
  ESCAPE: ['PIT', '危機脫出', '銅牆鐵壁', '自責分減少'], IRON: ['PIT', '鐵腕', '橡膠手臂', '疲勞恢復快'],
  CLOSER: ['PIT', '守護神氣場', '絕對守護神', '救援失分減少'],
  KMAN: ['BAT', '三振王', '', '安打率下降', true], GLASS: ['ANY', '玻璃體質', '', '容易受傷', true],
  HRPRONE: ['PIT', '挨轟體質', '', '壓制力下降', true], WILD: ['PIT', '控球不穩', '', '保送與失分增加', true]
};
const TRAIT_MAX = 5;
const lv = (p, code) => Math.max(0, p?.traits?.[code] || 0);
const bad = (p, code) => (p?.traits?.[code] === -1 ? 1 : 0);
const traitPool = (p, red) => Object.keys(TRAIT_DEFS).filter(c => (TRAIT_DEFS[c][0] === p.type || TRAIT_DEFS[c][0] === 'ANY') && !!TRAIT_DEFS[c][4] === red && !p.traits?.[c]);

// 新增或升格一項青特
function addTrait(p, code) {
  p.traits = p.traits || {};
  if (!code) code = pickRandom(traitPool(p, false));
  if (!code || p.traits[code] === 2 || (!p.traits[code] && Object.keys(p.traits).length >= TRAIT_MAX)) return null;
  p.traits[code] = p.traits[code] ? 2 : 1;
  return TRAIT_DEFS[code][p.traits[code] === 2 ? 2 : 1];
}

// 依總評給初始特能
function rollTraits(p) {
  if (p.traits) return;
  p.traits = {};
  const ovr = getPlayerOVR(p), r = Math.random();
  const count = ovr >= 75 ? (r < 0.2 ? 2 : r < 0.7 ? 1 : 0) : ovr >= 60 ? (r < 0.3 ? 1 : 0) : r < 0.08 ? 1 : 0;
  for (let i = 0; i < count; i++) addTrait(p);
  if (Math.random() < 0.12) { const c = pickRandom(traitPool(p, true)); if (c) p.traits[c] = -1; }
}
function assignTraits() {
  state?.teams?.forEach(t => t.players.forEach(rollTraits));
  state?.prospects?.list?.forEach(rollTraits);
}
const traitChips = p => Object.entries(p.traits || {}).map(([c, v]) => `<span title="${TRAIT_DEFS[c][3]}" class="whitespace-nowrap text-xs font-bold rounded px-1.5 py-0.5 border ${v === 2 ? 'bg-amber-500/20 border-amber-400 text-amber-200' : v === 1 ? 'bg-blue-500/20 border-blue-400 text-blue-200' : 'bg-rose-500/20 border-rose-400 text-rose-200'}">${TRAIT_DEFS[c][v === 2 ? 2 : 1]}</span>`).join('');

const saveTraits = saveGameToStorage;
saveGameToStorage = function (...args) { assignTraits(); return saveTraits(...args); };
const enterTraits = enterGameScreen;
enterGameScreen = function (...args) { assignTraits(); enterTraits(...args); };

// ---- 實戰效果 ----
const fieldTraits = getEffectiveFielding;
getEffectiveFielding = (p, pos) => Math.min(99, fieldTraits(p, pos) + lv(p, 'GLOVE') * 6);
const injuryTraits = checkInjury;
checkInjury = function (p, ...args) {
  injuryTraits(p, ...args);
  if (bad(p, 'GLASS') && p.injuryDays === 0) injuryTraits(p, ...args);
};
const gameTraits = simulateSingleGame;
simulateSingleGame = function (home, away, isPlayoff = false) {
  const box = gameTraits(home, away, isPlayoff);
  [home, away].forEach(t => t.players.forEach(p => { if (lv(p, 'IRON') && p.fatigue > 0) p.fatigue = Math.max(0, p.fatigue - lv(p, 'IRON') * 4); }));
  return box;
};

// ---- 獎項與單季成績解鎖 ----
const AWARD_TRAIT = { 打擊王: 'HITTER', 全壘打王: 'POWER', 盜壘王: 'SPEED', 勝投王: 'CONTROL', 防禦率王: 'ESCAPE', 救援王: 'CLOSER', MVP: null, 澤村賞: null };
function grantSeasonTraits() {
  if (state.traitYear === state.year) return;
  state.traitYear = state.year;
  assignTraits();
  const got = new Map();
  const give = (t, p, code) => {
    if (got.has(p.id)) return; // 每人每年最多一項
    const name = addTrait(p, code);
    if (!name) return;
    got.set(p.id, name);
    addNews('特能', `${t.short} ${p.name} 習得「${name}」`);
    if (t.id === state.userTeamId) showToast(`${p.name} 習得「${name}」！`, 'success');
  };
  const list = (state.awards || []).find(a => a.year === state.year)?.list || [];
  state.teams.forEach(t => t.players.forEach(p => {
    const won = list.find(a => a.player === p.name && a.team === t.short && Object.keys(AWARD_TRAIT).some(k => a.award.endsWith(k)));
    if (won) give(t, p, AWARD_TRAIT[Object.keys(AWARD_TRAIT).find(k => won.award.endsWith(k))]);
    const s = p.stats || {};
    if (p.type === 'BAT' && s.hr >= 30) give(t, p, 'POWER');
    if (p.type === 'PIT' && s.w >= 15) give(t, p, 'CONTROL');
    if (p.type === 'PIT' && s.sv >= 40) give(t, p, 'CLOSER');
  }));
}
const settleTraits = settleSeasonRevenue;
settleSeasonRevenue = function () { settleTraits(); grantSeasonTraits(); };

// ---- 季後特訓 ----
const CAMP = { clear: ['消除紅特', 5000, 0.65], blue: ['取得青特', 8000, 0.4], gold: ['升格金特', 20000, 0.2] };
const campSlots = () => (Math.max(staff().bat.star, staff().pit.star) >= 4 ? 3 : 2);
const campUsed = () => (state.camp?.year === state.year ? state.camp.used : 0);
const campTargets = (p, mode) => Object.entries(p.traits || {}).filter(([, v]) => v === (mode === 'clear' ? -1 : 1)).map(([c]) => c);

function openCamp(msg = '') {
  assignTraits();
  const t = getUserTeam(), left = campSlots() - campUsed();
  const rows = [...t.players].sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a)).map(p => `<div class="border-t border-slate-800 py-2">
    <div class="flex flex-wrap items-center gap-1 text-sm"><b>${p.name}</b><span class="text-xs text-slate-400">${p.age}歲・${getUniquePosLabels(p).join('/')}</span>${traitChips(p)}</div>
    <div class="flex gap-1.5 mt-1">${Object.entries(CAMP).map(([mode, [label]]) => {
      const off = left < 1 || (mode === 'blue' ? !traitPool(p, false).length || Object.keys(p.traits).length >= TRAIT_MAX : !campTargets(p, mode).length);
      return `<button onclick="runCamp('${p.id}','${mode}')" ${off ? 'disabled' : ''} class="whitespace-nowrap px-2 py-1 rounded bg-slate-700 text-white text-xs font-bold ${off ? 'opacity-30' : 'hover:bg-blue-700'}">${label}</button>`;
    }).join('')}</div></div>`).join('');
  openModal('🏕️ 特訓營', `<p class="text-xs text-slate-400">剩餘名額 ${left}/${campSlots()}・資金 ${formatMoney(t.funds)} 萬<br>${Object.values(CAMP).map(([l, c, r]) => `${l} ${formatMoney(c)}萬（${r * 100}%）`).join('・')}<br>失敗時能力 +1～2。</p>
    ${msg ? `<p class="text-sm font-black text-amber-300 mt-1">${msg}</p>` : ''}${rows}`);
}

function runCamp(id, mode) {
  const t = getUserTeam(), p = t.players.find(x => x.id === id), [label, cost, rate] = CAMP[mode];
  if (!p || campUsed() >= campSlots()) return;
  if (t.funds < cost) return openCamp('資金不足');
  t.funds -= cost;
  state.camp = { year: state.year, used: campUsed() + 1 };
  let msg;
  if (Math.random() < rate) {
    if (mode === 'clear') { const c = campTargets(p, mode)[0]; delete p.traits[c]; msg = `成功！${p.name} 消除了「${TRAIT_DEFS[c][1]}」`; }
    else msg = `成功！${p.name} 獲得「${addTrait(p, mode === 'gold' ? pickRandom(campTargets(p, mode)) : null)}」`;
  } else {
    const key = pickRandom(p.type === 'BAT' ? BAT_KEYS : PIT_KEYS.filter(([k]) => k !== 'velocity')), add = randInt(1, 2);
    p[key[0]] = Math.min(99, p[key[0]] + add);
    msg = `${label}失敗，${p.name} 的${key[1]} +${add}`;
  }
  saveGameToStorage();
  openCamp(msg);
}

// ---- 畫面 ----
const offseasonTraits = renderOffseasonBody;
renderOffseasonBody = function () {
  offseasonTraits();
  if (state.phase === PHASES.OFF_TRAINING) document.getElementById('view-offseason').insertAdjacentHTML('afterbegin',
    '<button onclick="openCamp()" class="w-full mb-3 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black">🏕️ 特訓營（特殊能力）</button>');
};
const cardTraits = openPlayerModal;
openPlayerModal = function (id) {
  cardTraits(id);
  const p = state.teams.flatMap(t => t.players).find(x => x.id === id);
  if (p && Object.keys(p.traits || {}).length) document.getElementById('modal-body').insertAdjacentHTML('afterbegin', `<div class="flex flex-wrap gap-1.5 mb-2">${traitChips(p)}</div>`);
};
// 選秀：球探查得夠清楚才看得到特能
const noteTraits = noteHtml;
noteHtml = (p, level) => { rollTraits(p); return noteTraits(p, level) + (level === 2 ? `<div class="flex flex-wrap gap-1 mt-1">${traitChips(p)}</div>` : ''); };
