// ===== FA 資格與年資 =====
const faNeed = p => (p.origin === '大學生' || p.origin === '社會人' ? 7 : 8);
// 舊球員沒有紀錄，依年資估算一次
function faSeasons(p) {
  if (p.faSeasons === undefined) p.faSeasons = Math.floor((p.serviceYears || 0) * 0.75);
  return p.faSeasons;
}
const faEligible = p => !p.foreign && faSeasons(p) >= faNeed(p) && faSeasons(p) - (p.faUsedAt ?? -99) >= 4;

// 一季要出賽夠多才算年資：野手半數場次；投手 29 場或 100 局（以 143 場為準）
function countFaSeasons() {
  const games = Math.max(...state.teams.map(t => t.wins + t.losses + t.ties));
  state.teams.flatMap(t => t.players).forEach(p => {
    faSeasons(p);
    if (p.faYear === state.year) return;
    const s = p.stats || {};
    const full = p.type === 'BAT' ? s.g >= games * 0.5 : s.g >= games * 0.2 || s.ipOuts >= games * 2.1;
    if (full) { p.faSeasons++; p.faYear = state.year; }
  });
}

// 有資格的人多數選擇留隊，全聯盟每年最多 3～7 人宣告
function declaredFA() {
  return state.teams.flatMap(t => t.players)
    .filter(p => faEligible(p) && getPlayerOVR(p) >= 55 && Math.random() < 0.15)
    .sort(() => Math.random() - 0.5).slice(0, randInt(3, 7))
    .map(p => { p.faUsedAt = p.faSeasons; return p.id; });
}

// 沒出賽的年度補成 0，才看得出打了幾年
function fillHistory() {
  state.teams.forEach(t => t.players.forEach(p => {
    if (p.histFilled || p.foreign) return;
    p.histFilled = true;
    const from = Math.max(2026, state.year - (p.serviceYears || 0));
    const have = new Set((p.history || []).map(h => h.year));
    for (let y = from; y < state.year; y++) if (!have.has(y)) (p.history = p.history || []).push({ year: y, teamShort: '-', stats: {} });
    p.history?.sort((a, b) => a.year - b.year);
  }));
}
const enterFa = enterGameScreen;
enterGameScreen = function (...args) { fillHistory(); enterFa(...args); };

const cardFa = openPlayerModal;
openPlayerModal = function (id) {
  cardFa(id);
  const p = state.teams.flatMap(t => t.players).find(x => x.id === id);
  if (!p) return;
  const fa = p.foreign ? '洋將合約' : `FA 年資 ${faSeasons(p)}/${faNeed(p)}${faEligible(p) ? '（具資格）' : ''}`;
  document.getElementById('modal-body').insertAdjacentHTML('afterbegin',
    `<div class="mb-2 text-xs font-bold text-slate-300 whitespace-nowrap">職業第 ${(p.serviceYears || 0) + 1} 年目・${fa}</div>`);
};

// 補出來的年度沒有球隊紀錄時，沿用之後最近一次的球隊（沒有就用目前球隊）
function fillHistoryTeams() {
  state.teams.forEach(t => t.players.forEach(p => {
    const h = p.history || [];
    let next = p.seasonTeam || t.short;
    for (let i = h.length - 1; i >= 0; i--) {
      if (!h[i].teamShort || h[i].teamShort === '-') h[i].teamShort = next.split('→')[0];
      else next = h[i].teamShort;
    }
  }));
}
const enterFaTeams = enterGameScreen;
enterGameScreen = function (...args) { fillHistory(); fillHistoryTeams(); enterFaTeams(...args); };
const cardFaTeams = openPlayerModal;
openPlayerModal = function (id) { fillHistoryTeams(); cardFaTeams(id); };
