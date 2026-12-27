// ===== 新聞、里程碑、名人堂 =====
function addNews(tag, text, year = state.year) {
  state.news = [{ year, tag, text }, ...(state.news || [])].slice(0, 600);
}

const MILESTONES = {
  BAT: [['h', '安打', [1000, 2000, 3000]], ['hr', '全壘打', [100, 200, 300, 400, 500]], ['rbi', '打點', [1000, 1500]], ['sb', '盜壘', [200, 300]]],
  PIT: [['w', '勝', [100, 150, 200]], ['sv', '救援', [100, 200, 250, 300]], ['hld', '中繼', [100, 200]], ['so', '三振', [1000, 2000, 3000]]]
};
const careerTotal = (p, k) => (p.careerStats?.[k] || 0) + (p.stats?.[k] || 0);
// 名球會：2000 安打、200 勝或 250 救援
const isMeikyukai = p => (p.type === 'BAT' ? careerTotal(p, 'h') >= 2000 : careerTotal(p, 'w') >= 200 || careerTotal(p, 'sv') >= 250);

function checkMilestones() {
  state.teams.forEach(t => t.players.forEach(p => {
    const first = !p.milestones; // 舊存檔已達成的不補發
    p.milestones = p.milestones || {};
    MILESTONES[p.type].forEach(([k, label, marks]) => {
      const reached = marks.filter(m => careerTotal(p, k) >= m).pop();
      if (!reached || p.milestones[k] >= reached) return;
      p.milestones[k] = reached;
      if (first) return;
      const club = (k === 'h' && reached === 2000) || (k === 'w' && reached === 200) || (k === 'sv' && reached === 250);
      const text = `${t.short} ${p.name} 生涯 ${reached} ${label}達成${club ? '，加入名球會！' : ''}`;
      addNews('里程碑', text);
      if (t.id === state.userTeamId || club) showToast(text, 'success');
    });
  }));
}

function retireCeremony(t, p) {
  const awards = (p.awards || []).length;
  const great = isMeikyukai(p) || awards >= 4 || careerTotal(p, 'h') >= 800 || careerTotal(p, 'hr') >= 150
    || careerTotal(p, 'w') >= 60 || careerTotal(p, 'sv') >= 100;
  if (!great) return null;
  const line = p.type === 'BAT'
    ? `${careerTotal(p, 'g')} 場・${careerTotal(p, 'h')} 安・${careerTotal(p, 'hr')} 轟・${careerTotal(p, 'rbi')} 打點`
    : `${careerTotal(p, 'g')} 場・${careerTotal(p, 'w')} 勝 ${careerTotal(p, 'l')} 敗・${careerTotal(p, 'sv')} 救援・${careerTotal(p, 'so')} 三振`;
  const entry = { number: p.number, name: p.name, teamId: t.id, team: t.short, year: state.year, age: p.age, line, awards, club: isMeikyukai(p) };
  state.hallOfFame = [...(state.hallOfFame || []), entry];
  if (entry.club && t.id !== state.userTeamId) retireNumber(t.id, p.number, p.name);
  addNews('引退', `${t.short} ${p.name} 引退，列入球團名人堂`);
  return entry;
}

const retireBase = processRetirementsAndAIReleases;
processRetirementsAndAIReleases = function () {
  checkMilestones();
  const before = state.teams.flatMap(t => t.players.map(p => ({ t, p })));
  retireBase();
  const left = new Set(state.teams.flatMap(t => t.players.map(p => p.id)).concat((state.offseason.releasedPool || []).map(p => p.id)));
  const mine = before.filter(x => !left.has(x.p.id))
    .map(x => ({ e: retireCeremony(x.t, x.p), id: x.t.id }))
    .filter(x => x.e && x.id === state.userTeamId);
  if (mine.length) setTimeout(() => openModal('🎌 引退儀式', mine.map(({ e }) => `<div class="text-center bg-slate-800 border border-amber-500/40 rounded-xl p-4 mb-3">
    <div class="text-2xl font-black text-amber-300">${e.name}</div><div class="text-xs text-slate-400">${e.age} 歲引退${e.club ? '・名球會' : ''}</div>
    <div class="text-sm font-bold mt-2">${e.line}</div><div class="text-xs text-slate-300 mt-1">個人獎項 ${e.awards} 座</div>
    <p class="text-sm mt-3">全場球迷起立鼓掌，感謝多年的付出。</p>
    ${Number.isInteger(e.number) ? `<button onclick="retireNumber('${e.teamId}',${e.number},'${e.name}');this.disabled=true;this.textContent='已列為永久欠番'" class="mt-2 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-black whitespace-nowrap">永久欠番 ${e.number} 號</button>` : ''}</div>`).join('')), 400);
};

const userRecords = () => getLiveTeamRecords(getUserTeam());
const snapshotRecords = () => {
  const r = userRecords();
  state.recordSnapshot = JSON.parse(JSON.stringify({ batSeason: r.batSeason, pitSeason: r.pitSeason }));
};

const settleBase = settleSeasonRevenue;
settleSeasonRevenue = function () {
  settleBase();
  const champ = (state.championsHistory || []).find(c => c.year === state.year);
  if (champ) addNews('冠軍', `${champ.teamName} 奪得日本一`);
  (state.awards || []).find(a => a.year === state.year)?.list.filter(a => a.award.endsWith('MVP'))
    .forEach(a => addNews('獎項', `${a.award}：${a.team} ${a.player}`));
  state.teams.forEach(t => t.players.forEach(p => {
    if (!p.stats?.g || !isMonsterSeason(p)) return;
    const s = p.stats;
    addNews('怪物球季', p.type === 'BAT'
      ? `${t.short} ${p.name}：${s.hr} 轟、${s.rbi} 打點、打擊率 ${calcBatMetrics(s).avgStr}`
      : `${t.short} ${p.name}：${s.w} 勝、${s.so} 次三振、防禦率 ${(s.er * 27 / Math.max(1, s.ipOuts)).toFixed(2)}`);
  }));
  const old = state.recordSnapshot, now = userRecords();
  if (old) ['batSeason', 'pitSeason'].forEach(group => Object.entries(now[group]).forEach(([k, rec]) => {
    const prev = old[group]?.[k];
    if (prev && rec && rec.value !== prev.value) addNews('隊史紀錄', `${rec.name} 刷新單季紀錄：${rec.label}`);
  }));
  checkMilestones();
};

const simulateDaysHistory = simulateDays;
simulateDays = function (count) {
  if (!state.recordSnapshot) snapshotRecords();
  checkMilestones();
  simulateDaysHistory(count);
  checkMilestones();
  saveGameToStorage();
};
const startSeasonHistory = startNextSeason;
startNextSeason = function (...args) {
  const result = startSeasonHistory(...args);
  snapshotRecords();
  saveGameToStorage();
  return result;
};

const executeTradeHistory = executeTrade;
executeTrade = function (me, other, give, get, cash) {
  addNews('交易', `${me.short}的${give.map(p => p.name).join('、')} ⇄ ${other.short}的${get.map(p => p.name).join('、')}`, marketYear());
  return executeTradeHistory(me, other, give, get, cash);
};
const unboxHistory = unbox;
unbox = function (p) {
  addNews('洋將', `${getUserTeam().short} 簽下洋將 ${p.name}`, marketYear());
  saveGameToStorage();
  unboxHistory(p);
};

let historyYear = null;
function openHistory(tab = 'news') {
  const esc = s => String(s).replace(/[&<>]/g, c => `&#${c.charCodeAt(0)};`);
  const tabBtn = (id, text) => `<button onclick="openHistory('${id}')" class="px-3 py-1.5 rounded-lg text-xs font-black ${tab === id ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'}">${text}</button>`;
  const hall = (state.hallOfFame || []).filter(e => e.teamId === state.userTeamId).reverse();
  const source = tab === 'news' ? state.news || [] : hall;
  const years = [...new Set(source.map(x => x.year))].sort((a, b) => b - a);
  const year = years.includes(historyYear) ? historyYear : years[0];
  const picker = years.length ? `<select onchange="historyYear=Number(this.value);openHistory('${tab}')" class="ml-auto bg-slate-800 border border-slate-600 rounded-lg px-2 py-1.5 text-xs font-bold text-white">
    ${years.map(y => `<option value="${y}" ${y === year ? 'selected' : ''}>${y} 年</option>`).join('')}</select>` : '';
  const body = tab === 'news'
    ? source.filter(n => n.year === year).map(n => `<div class="border-t border-slate-800 py-1.5 text-sm"><span class="text-xs text-amber-300 font-bold mr-2">${n.year}・${n.tag}</span>${esc(n.text)}</div>`).join('') || '<p class="text-sm text-slate-400">還沒有新聞。</p>'
    : hall.filter(e => e.year === year).map(e => `<div class="border-t border-slate-800 py-2 text-sm"><b class="text-amber-300">${esc(e.name)}</b>　${e.year} 年引退（${e.age} 歲）${e.club ? '・名球會' : ''}<div class="text-xs text-slate-400">${e.line}・獎項 ${e.awards} 座</div></div>`).join('') || '<p class="text-sm text-slate-400">名人堂目前還是空的。</p>';
  openModal('📰 球團新聞與名人堂', `<div class="flex gap-2 mb-2">${tabBtn('news', '新聞')}${tabBtn('hall', '名人堂')}${picker}</div>${body}`);
}

const renderFinanceHistory = renderFinance;
renderFinance = function () {
  renderFinanceHistory();
  const row = document.getElementById('view-finance').firstElementChild;
  row.classList.replace('grid-cols-2', 'grid-cols-3');
  row.insertAdjacentHTML('beforeend', '<button onclick="openHistory()" class="w-full py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-black">📰 新聞</button>');
};

// 成績夠誇張才算怪物球季（以 143 場為基準）
function monsterStats(type, a, b, rate, qualified, k) {
  return type === 'BAT'
    ? a >= 38 * k || b >= 110 * k || (qualified && rate >= 0.35)
    : a >= 17 * k || b >= 230 * k || (qualified && rate <= 1.6);
}
function isMonsterSeason(p) {
  const games = Math.max(...state.teams.map(t => t.wins + t.losses + t.ties)), k = games / 143, s = p.stats;
  return p.type === 'BAT'
    ? monsterStats('BAT', s.hr, s.rbi, s.h / Math.max(1, s.ab), s.pa >= games * 3.1, k)
    : monsterStats('PIT', s.w, s.so, s.er * 27 / Math.max(1, s.ipOuts), s.ipOuts >= games * 3, k);
}

// 清掉舊版誤記的怪物球季新聞
const enterNewsClean = enterGameScreen;
enterGameScreen = function (...args) {
  const k = state.seasonGames / 143;
  state.news = (state.news || []).filter(n => {
    if (n.tag !== '怪物球季') return true;
    const bat = n.text.match(/(\d+) 轟、(\d+) 打點、打擊率 (\.?[\d.]+)/);
    const pit = n.text.match(/(\d+) 勝、(\d+) 次三振、防禦率 ([\d.]+)/);
    const m = bat || pit;
    return !m || monsterStats(bat ? 'BAT' : 'PIT', +m[1], +m[2], +m[3], true, k);
  });
  enterNewsClean(...args);
};
