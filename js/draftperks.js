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
    const young = list.filter(p => p.age <= 25).length;
    return `<div class="bg-slate-800 rounded-lg px-2 py-1.5 text-center whitespace-nowrap"><div class="text-[11px] text-slate-400">${name}</div>
      <div class="text-lg font-black text-white">${list.length}</div><div class="text-[10px] text-emerald-300">25歲下 ${young}</div></div>`;
  }).join('');
  const pitchers = players.filter(p => p.type === 'PIT').length;
  return `<div class="pawa-card p-3 mb-3"><div class="text-xs font-black text-amber-300 mb-2">本隊陣容：共 ${players.length} 人（投手 ${pitchers}・野手 ${players.length - pitchers}）</div>
    <div class="grid grid-cols-3 sm:grid-cols-9 gap-1.5">${cells}</div></div>`;
}
const draftRoster = renderOffseasonBody;
renderOffseasonBody = function () {
  draftRoster();
  if (state.phase === PHASES.OFF_DRAFT) document.getElementById('view-offseason').insertAdjacentHTML('afterbegin', rosterCountHtml());
};
