// ===== 選秀情報獎勵、弱隊補償、選秀大年 =====
const draftPerk = () => (state.draftPerk?.year === state.year ? state.draftPerk : { coverage: 0, gems: 0 });

// 季末：依目標達成數與名次，決定隔年的球探加成；記錄各隊連續墊底年數
const settlePerks = settleSeasonRevenue;
settleSeasonRevenue = function () {
  settlePerks();
  if (state.draftPerk?.year === state.year + 1) return;
  const me = getUserTeam();
  state.teams.forEach(t => {
    const table = getStandings(t.league);
    t.lastStreak = table.findIndex(x => x.id === t.id) === table.length - 1 ? (t.lastStreak || 0) + 1 : 0;
  });
  const met = state.goals?.year === state.year ? state.goals.list.filter(g => g.done).length : 0;
  const table = getStandings(me.league);
  const weak = table.findIndex(x => x.id === me.id) >= table.length - 2;
  const perk = { year: state.year + 1, coverage: (met ? 15 : 0) + (weak ? 15 : 0), gems: met >= 2 ? 2 : 0 };
  state.draftPerk = perk;
  if (perk.coverage || perk.gems) addNews('球探', `明年選秀情報加成：多掌握 ${perk.coverage} 人${perk.gems ? '，並發現更多潛力股' : ''}`);
};

// 連續兩年墊底：25 歲以下球員多 3 點成長
const trainingPerks = setupOffseasonTraining;
setupOffseasonTraining = function (...args) {
  const result = trainingPerks(...args), points = state.offseason.trainingPoints;
  state.teams.filter(t => t.lastStreak >= 2).forEach(t => t.players.forEach(p => {
    if (p.age <= 25) points[p.id] = (points[p.id] || 0) + 3;
  }));
  if (getUserTeam().lastStreak >= 2) renderOffseason();
  return result;
};

const prospectPerks = ensureProspects;
ensureProspects = function () {
  if (state.prospects?.year === state.year) return;
  prospectPerks();
  const list = state.prospects.list;
  // 選秀大年：約每六、七年一次，整屆素質提高
  if (Math.random() < 0.15) {
    state.prospects.big = true;
    list.forEach(p => (p.type === 'BAT' ? ['meet', 'power', 'speed', 'field'] : ['control', 'breaking', 'stamina'])
      .forEach(k => { p[k] = Math.min(99, p[k] + randInt(3, 8)); }));
    addNews('選秀大年', `${state.year} 年的新人素質特別高，球探圈一致看好`);
    showToast('今年是選秀大年！', 'success');
  }
  [...list].filter(p => !p.gem).sort(() => Math.random() - 0.5).slice(0, draftPerk().gems).forEach(p => { p.gem = true; });
};

// 選秀畫面：本隊各守位人數
function rosterCountHtml() {
  const players = getUserTeam().players;
  const groups = [['SP', '先發'], ['RP', '中繼'], ['CP', '守護神'], ['C', '捕手'], ['1B', '一壘'], ['2B', '二壘'], ['3B', '三壘'], ['SS', '游擊'], ['OF', '外野']];
  const cells = groups.map(([code, name]) => {
    const list = players.filter(p => (p.type === 'PIT' ? p.pos === code : posGroup(p.pos) === code));
    return `<span class="whitespace-nowrap bg-slate-800 rounded px-1.5 py-0.5">${name} <b class="text-white">${list.length}</b><span class="text-emerald-300">(${list.filter(p => p.age <= 25).length})</span></span>`;
  }).join('');
  return `<div class="flex flex-wrap items-center gap-1 mb-2 text-[11px] text-slate-400">${cells}<span class="whitespace-nowrap">共 ${players.length} 人・( ) 為 25 歲以下</span></div>`;
}
const draftRoster = renderOffseasonBody;
renderOffseasonBody = function () {
  draftRoster();
  if (state.phase === PHASES.OFF_DRAFT) document.getElementById('view-offseason').insertAdjacentHTML('afterbegin', rosterCountHtml());
};

// ===== 契約更改／戰力外名單排序 =====
let listSort = 'default';
const POS_ORDER = ['SP', 'RP', 'CP', 'C', '1B', '2B', '3B', 'SS', 'OF'];
const posRank = p => POS_ORDER.indexOf(p.type === 'PIT' ? p.pos : posGroup(p.pos));
const SORTERS = {
  ovr: (a, b) => getPlayerOVR(b) - getPlayerOVR(a),
  young: (a, b) => a.age - b.age || getPlayerOVR(b) - getPlayerOVR(a),
  old: (a, b) => b.age - a.age || getPlayerOVR(b) - getPlayerOVR(a),
  pos: (a, b) => posRank(a) - posRank(b) || getPlayerOVR(b) - getPlayerOVR(a)
};
function setListSort(key) { listSort = key; renderOffseason(); }

const sortedBody = renderOffseasonBody;
renderOffseasonBody = function () {
  if (state.phase !== PHASES.OFF_CONTRACT_RELEASE && state.phase !== PHASES.OFF_CLAIMS) return sortedBody();
  const team = getUserTeam(), os = state.offseason;
  const roster = team.players, pool = os.releasedPool;
  // 只在繪製時換順序，畫完還原
  if (SORTERS[listSort]) {
    team.players = [...roster].sort(SORTERS[listSort]);
    if (pool) os.releasedPool = [...pool].sort(SORTERS[listSort]);
  }
  try { sortedBody(); } finally { team.players = roster; os.releasedPool = pool; }
  const card = document.querySelector('#view-offseason .pawa-card');
  card?.firstElementChild.insertAdjacentHTML('afterend', `<div class="flex flex-wrap items-center gap-1.5">
    <span class="text-xs font-bold text-slate-400">排序：</span>${[['default', '預設'], ['ovr', '總評'], ['young', '年齡小'], ['old', '年齡大'], ['pos', '守位']]
      .map(([k, t]) => `<button onclick="setListSort('${k}')" class="whitespace-nowrap px-2.5 py-1 rounded-lg text-xs font-black ${listSort === k ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'}">${t}</button>`).join('')}</div>`);
};
