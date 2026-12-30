// ===== 新人年資與大聯盟經歷 =====
const DRAFT_AGE = { 高校生: 18, 大學生: 22, 社會人: 25 };

// 選秀球員從 rookieYear 起算：之前沒有成績、年目與 FA 年資
function fixRookie(p) {
  if (!p.rookieYear) {
    if (!p.draftedBy) return;
    // 舊資料沒記加盟年，依年齡推算；有出賽的紀錄優先
    const played = (p.history || []).filter(h => h.stats?.g).map(h => h.year);
    const guess = clamp(state.year - (p.age - (DRAFT_AGE[p.origin] || 22)), 2027, state.year);
    p.rookieYear = Math.min(guess, ...played);
  }
  const years = Math.max(0, state.year - p.rookieYear);
  p.serviceYears = years;
  p.faSeasons = Math.min(p.faSeasons || 0, years);
  p.histFilled = true;
  if (p.history) p.history = p.history.filter(h => h.year >= p.rookieYear);
}

// 把尚未結算的球季寫進歷年與生涯成績
function recordSeason(p, teamShort) {
  if (!p.seasonTeam || !p.stats) return;
  p.history = p.history || [];
  if (!p.history.some(h => h.year === state.year)) {
    p.history.push({ year: state.year, teamShort: p.seasonTeam || teamShort, stats: Object.fromEntries(Object.entries(p.stats).filter(([, v]) => v)) });
    accumulateCareerStats(p);
  }
  p.stats = p.type === 'BAT' ? emptyBatStats() : emptyPitStats();
  delete p.seasonTeam;
}

// 旅外的年度標示為大聯盟
function fillMlbYears(p, from, to) {
  p.history = p.history || [];
  for (let y = from; y <= to; y++) if (!p.history.some(h => h.year === y)) p.history.push({ year: y, teamShort: '大聯盟', stats: {} });
  p.history.sort((a, b) => a.year - b.year);
}

function repairCareers() {
  state.teams.forEach(t => t.players.forEach(fixRookie));
  // 仍在旅外、去年的成績還沒記下的球員
  (state.mlb || []).forEach(m => recordSeason(m.player, getTeamById(m.teamId)?.short));
  // 已經歸國、中間年度缺漏的球員
  const left = new Set((state.news || []).filter(n => n.tag === '大聯盟' && n.text.includes('挑戰大聯盟')).map(n => n.text.split(' ')[1]));
  state.teams.forEach(t => t.players.forEach(p => {
    const h = p.history || [];
    if (!left.has(p.name) || !h.length) return;
    for (let i = h.length - 1; i > 0; i--) if (h[i].year - h[i - 1].year > 1) fillMlbYears(p, h[i - 1].year + 1, h[i].year - 1);
  }));
}

const leaveBase = leaveForMlb;
leaveForMlb = function (t, p) {
  p.seasonTeam = p.seasonTeam || t.short;
  recordSeason(p, t.short);
  p.mlbFrom = state.year + 1;
  leaveBase(t, p);
};

const noticeCareer = setupOffseasonFANotice;
setupOffseasonFANotice = function (...args) {
  const result = noticeCareer(...args);
  (state.offseason.faPool || []).filter(f => f.origTeamName?.startsWith('大聯盟歸來')).forEach(f => {
    if (f.player.mlbFrom) fillMlbYears(f.player, f.player.mlbFrom, state.year);
    f.fromMlb = true;
  });
  return result;
};

const seasonCareer = startNextSeason;
startNextSeason = function (...args) {
  // 歸國後沒人簽下的球員回到原球隊，避免資料消失
  const owned = new Set(state.teams.flatMap(t => t.players.map(p => p.id)));
  const lost = (state.offseason?.faPool || []).filter(f => f.fromMlb && !f.signed && !owned.has(f.player.id));
  const result = seasonCareer(...args);
  lost.forEach(f => {
    getTeamById(f.origTeamId)?.players.push({ ...f.player, rosterTier: '2軍', salary: f.askSalary });
    addNews('大聯盟', `${f.player.name} 無人簽約，回歸原球隊`);
  });
  state.teams.forEach(t => t.players.forEach(fixRookie));
  saveGameToStorage();
  return result;
};

// 選秀名單一產生就標記為新人
function markRookies(list, year) {
  (list || []).forEach(p => Object.assign(p, { rookieYear: year, serviceYears: 0, faSeasons: 0, histFilled: true }));
}
const prospectCareer = ensureProspects;
ensureProspects = function () {
  if (state.prospects?.year === state.year) return;
  prospectCareer();
  markRookies(state.prospects.list, state.year + 1);
};
const draftCareer = setupDraftPhase;
setupDraftPhase = function () {
  draftCareer();
  markRookies(state.offseason.draftPool, state.year + 1);
};

enterHooks.push({ before() { repairCareers(); } });
cardHooks.push({
  before() { state.teams.forEach(t => t.players.forEach(fixRookie)); },
  after(id) {
    const p = state.teams.flatMap(t => t.players).find(x => x.id === id);
    if (!p?.rookieYear || p.rookieYear <= state.year) return;
    // 剛指名、還沒開季：不顯示本季成績列
    document.querySelectorAll('#modal-body tbody tr').forEach(row => { if (row.textContent.includes('本季')) row.remove(); });
  }
});

// 依新聞的出走／歸國年份，把旅外期間沒出賽的年度（含舊版誤記成本隊的）改標大聯盟
function labelMlbYears() {
  const spans = new Map();
  [...(state.news || [])].sort((a, b) => a.year - b.year).forEach(n => {
    if (n.tag !== '大聯盟') return;
    const words = n.text.split(' ');
    if (n.text.includes('挑戰大聯盟')) spans.set(words[1], [...(spans.get(words[1]) || []), { from: n.year + 1 }]);
    else if (n.text.includes('歸國')) {
      const span = spans.get(words[0])?.at(-1);
      if (span) span.to = n.year;
    }
  });
  const all = state.teams.flatMap(t => t.players);
  // 同名球員無法分辨是誰出走：只處理有旅外紀錄的那位，沒有紀錄時僅限姓名唯一
  const isHim = p => p.mlbFrom || all.filter(x => x.name === p.name).length === 1;
  state.teams.forEach(t => t.players.forEach(p => (isHim(p) ? spans.get(p.name) || [] : []).forEach(({ from, to }) => {
    const end = Math.min(to ?? state.year - 1, state.year - 1);
    // 本季剛歸國、尚未結算的年度也算旅外
    const last = to === state.year && !p.stats?.g ? state.year : end;
    if (last < from) return;
    (p.history || []).forEach(h => { if (h.year >= from && h.year <= last && !h.stats?.g) h.teamShort = '大聯盟'; });
    fillMlbYears(p, from, last);
    if (to === state.year) delete p.seasonTeam; // 避免開季時又記一列本隊 0 成績
  })));
}
enterHooks.push({ before() { labelMlbYears(); } });
cardHooks.push({
  before() { labelMlbYears(); },
  after(id) {
    const p = state.teams.flatMap(t => t.players).find(x => x.id === id);
    // 歸國的那個休季：已有該年的大聯盟列，就不再顯示本季列
    if (!p?.history?.some(h => h.year === state.year && h.teamShort === '大聯盟')) return;
    document.querySelectorAll('#modal-body tbody tr').forEach(row => { if (row.textContent.includes('本季')) row.remove(); });
  }
});
const seasonMlbLabel = startNextSeason;
startNextSeason = function (...args) {
  labelMlbYears();
  return seasonMlbLabel(...args);
};
