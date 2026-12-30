function selectLeagueSize(size) {
  setupConfig.leagueSize = size;
  document.querySelectorAll('.league-size-btn').forEach(btn => btn.className = 'league-size-btn px-3 py-2 rounded-lg border font-bold text-sm bg-slate-900 border-slate-700 text-slate-300');
  document.getElementById(`size-btn-${size}`).className = 'league-size-btn px-3 py-2 rounded-lg border font-bold text-sm bg-blue-600 border-blue-400 text-white shadow';
  const validIds = [...CENTRAL_TEAMS.slice(0, size), ...PACIFIC_TEAMS.slice(0, size)].map(t => t.id);
  if (!validIds.includes(setupConfig.selectedTeamId)) setupConfig.selectedTeamId = 'C1';
  renderTeamSelectGrid();
}
function selectSeasonGames(games) {
  setupConfig.seasonGames = games;
  document.querySelectorAll('.season-games-btn').forEach(btn => btn.className = 'season-games-btn px-3 py-2 rounded-lg border font-bold text-sm bg-slate-900 border-slate-700 text-slate-300');
  document.getElementById(`games-btn-${games}`).className = 'season-games-btn px-3 py-2 rounded-lg border font-bold text-sm bg-blue-600 border-blue-400 text-white shadow';
}
function selectUserTeam(id) { setupConfig.selectedTeamId = id; renderTeamSelectGrid(); }
function renderTeamSelectGrid() {
  const container = document.getElementById('team-select-grid');
  const cTeams = CENTRAL_TEAMS.slice(0, setupConfig.leagueSize);
  const pTeams = PACIFIC_TEAMS.slice(0, setupConfig.leagueSize);
  const renderLeague = (title, teams, badgeColor) => `
    <div class="border border-slate-700 rounded-xl p-3 bg-slate-800/50">
      <div class="flex items-center gap-2 mb-2.5"><span class="px-2 py-0.5 rounded text-xs font-black text-white ${badgeColor}">${title}</span><span class="text-xs text-slate-400 font-bold">${teams.length} 隊</span></div>
      <div class="grid grid-cols-2 gap-2">
        ${teams.map(t => `<button type="button" onclick="selectUserTeam('${t.id}')" class="flex items-center gap-2 p-2.5 rounded-lg border text-left transition ${setupConfig.selectedTeamId === t.id ? 'border-yellow-400 bg-blue-900/50 ring-2 ring-yellow-400/30 shadow' : 'border-slate-700 bg-slate-900/70 hover:bg-slate-800'}"><span class="w-4 h-4 rounded-full flex-shrink-0 border border-white/20" style="background:${t.color}"></span><div class="min-w-0"><div class="font-bold text-sm text-white truncate">${t.name}</div><div class="text-[11px] text-slate-400">${t.city}</div></div></button>`).join('')}
      </div>
    </div>`;
  container.innerHTML = renderLeague('中央聯盟', cTeams, 'bg-emerald-600') + renderLeague('太平洋聯盟', pTeams, 'bg-blue-600');
}

function startNewGame(confirmed = false) {
  if (confirmed !== true && localStorage.getItem(SAVE_KEY)) {
    openModal('開始全新賽季', '<p class="text-sm text-slate-300">目前的存檔（含雲端同步中的存檔）會被覆蓋，確定嗎？</p>',
      `<button onclick="closeModal()" class="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs font-bold">取消</button>
       <button onclick="startNewGame(true)" class="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-black">覆蓋並開始</button>`);
    return;
  }
  usedPlayerNames.clear();
  const size = setupConfig.leagueSize;
  const teams = [...CENTRAL_TEAMS.slice(0, size).map(t => ({ ...t, league: '中央聯盟' })), ...PACIFIC_TEAMS.slice(0, size).map(t => ({ ...t, league: '太平洋聯盟' }))].map(meta => {
    const players = generateTeamRoster();
    const payroll = players.reduce((sum, p) => sum + p.salary, 0);
    const baseBuffer = randInt(25000, 40000);
    const initialFunds = Math.max(95000, Math.round((payroll * (1.25 + Math.random() * 0.25) + baseBuffer) / 1000) * 1000);
    const team = { ...meta, wins: 0, losses: 0, ties: 0, runsScored: 0, runsAllowed: 0, funds: initialFunds, players, lineup: [], rotation: [], relievers: [], closerId: null, rotationIdx: 0, seasonHistory: [], records: createEmptyTeamRecords() };
    autoOptimizeTeam(team);
    return team;
  });
  pendingLotteryState = null;
  currentTab = 'schedule';
  const lotteryOv = document.getElementById('lottery-overlay');
  if (lotteryOv) { lotteryOv.classList.add('hidden'); lotteryOv.classList.remove('flex'); }
  closeModal();
  const offView = document.getElementById('view-offseason');
  if (offView) offView.innerHTML = '';
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  state = {
    year: 2026, phase: PHASES.REGULAR, leagueSize: size, seasonGames: setupConfig.seasonGames, userTeamId: setupConfig.selectedTeamId,
    teams, schedule: [], currentDay: 0, logs: [],
    leagueEnv: rollLeagueEnvironment(2026),
    playoffs: { centralFirst: null, pacificFirst: null, centralFinal: null, pacificFinal: null, championship: null },
    offseason: {
      draftPool: [], draftOrder: [], draftRound: 1, draftPickIdx: 0,
      draftRound1Pending: [], draftRound1Sub: 1, draftRound1Picks: {},
      draftLotteryLogs: [], draftResults: {}, draftPassedTeams: [],
      faPool: [], releasedPool: [], userReleasedIds: [], retiredByTeam: {},
      trainingOrderIds: [], summaryReport: null, trainingPoints: {}, pendingTraining: {}
    },
    championsHistory: []
  };
  generateSchedule();
  saveGameToStorage(false);
  enterGameScreen();
  showToast('新賽季正式開幕！祝你奪得總冠軍！', 'success');
}

function rollLeagueEnvironment(year) {
  const presets = [
    { key: 'SLIGHT_PITCHER', label: '微投高（均衡偏守）', runBase: 3.55, hitMod: -0.006, hrMod: 0.88, bbRate: 0.075 },
    { key: 'BALANCED', label: '投打均衡', runBase: 3.68, hitMod: -0.002, hrMod: 0.96, bbRate: 0.078 },
    { key: 'STANDARD_BALANCED', label: '標準均衡', runBase: 3.74, hitMod: 0.000, hrMod: 1.00, bbRate: 0.080 },
    { key: 'SLIGHT_HITTER', label: '微打高（均衡偏攻）', runBase: 3.82, hitMod: 0.004, hrMod: 1.06, bbRate: 0.082 }
  ];
  const base = pickRandom(presets);
  const jitter = (Math.random() - 0.5) * 0.08;
  return {
    year, key: base.key, label: base.label,
    runBase: Number(clamp(base.runBase + jitter, 3.45, 3.92).toFixed(2)),
    hitMod: Number(clamp(base.hitMod + (Math.random() - 0.5) * 0.004, -0.010, 0.008).toFixed(4)),
    hrMod: Number(clamp(base.hrMod + (Math.random() - 0.5) * 0.05, 0.80, 1.12).toFixed(3)),
    bbRate: Number(clamp(base.bbRate + (Math.random() - 0.5) * 0.004, 0.070, 0.086).toFixed(3))
  };
}

function generateSchedule() {
  const days = [];
  ['中央聯盟', '太平洋聯盟'].forEach(lg => {
    const lTeams = state.teams.filter(t => t.league === lg);
    const n = lTeams.length;
    for (let d = 0; d < state.seasonGames; d++) {
      if (!days[d]) days[d] = [];
      const shift = d % (n - 1);
      const arranged = [lTeams[0], ...lTeams.slice(1).slice(shift), ...lTeams.slice(1).slice(0, shift)];
      for (let i = 0; i < Math.floor(n / 2); i++) {
        const homeFirst = (d + i) % 2 === 0;
        const home = homeFirst ? arranged[i] : arranged[n - 1 - i];
        const away = homeFirst ? arranged[n - 1 - i] : arranged[i];
        days[d].push({ homeId: home.id, awayId: away.id, played: false, homeScore: 0, awayScore: 0, league: lg });
      }
    }
  });
  state.schedule = days;
  state.currentDay = 0;
}

function enterGameScreen() {
  document.getElementById('setup-screen').classList.add('hidden');
  document.getElementById('game-screen').classList.remove('hidden');
  renderAll();
}

function getStandings(league) {
  return state.teams.filter(t => t.league === league).sort((a, b) => {
    const pcta = (a.wins + a.losses) > 0 ? a.wins / (a.wins + a.losses) : 0.5;
    const pctb = (b.wins + b.losses) > 0 ? b.wins / (b.wins + b.losses) : 0.5;
    return pctb !== pcta ? pctb - pcta : (b.runsScored - b.runsAllowed) - (a.runsScored - a.runsAllowed);
  });
}

function pickStartingPitcher(team) {
  if (team.rotation && team.rotation.length > 0) {
    for (let i = 0; i < team.rotation.length; i++) {
      const idx = (team.rotationIdx + i) % team.rotation.length;
      const p = team.players.find(x => x.id === team.rotation[idx]);
      if (p && p.injuryDays === 0) { team.rotationIdx = (idx + 1) % team.rotation.length; return p; }
    }
  }
  return team.players.find(p => p.type === 'PIT' && p.rosterTier === '1軍' && p.injuryDays === 0) || team.players.find(p => p.type === 'PIT');
}

function pickRelieverByRole(team, preferredRole, excludeIds) {
  const relList = (team.relievers || []).filter(r => !excludeIds.has(r.playerId)).map(r => ({ role: r.role, p: team.players.find(x => x.id === r.playerId) })).filter(x => x.p && x.p.injuryDays === 0);
  const match = relList.filter(x => x.role === preferredRole).sort((a, b) => a.p.fatigue - b.p.fatigue);
  if (match.length > 0) return match[0].p;
  if (relList.length > 0) return relList.sort((a, b) => a.p.fatigue - b.p.fatigue)[0].p;
  return team.players.find(p => p.type === 'PIT' && p.rosterTier === '1軍' && !excludeIds.has(p.id) && p.injuryDays === 0) || null;
}

const RUN_BOOST = 1.09; // 配合打擊調整提高得分，投手防禦率同步上升
const HIT_ADJ = -0.03, HR_ADJ = 0.98; // 全聯盟打擊環境微調
function simulateSingleGame(home, away, isPlayoff = false) {
  const env = state.leagueEnv || { runBase: 3.68, hitMod: -0.002, hrMod: 0.96, bbRate: 0.078 };
  ensureSeasonStars();
  const mine = t => t.id === state.userTeamId;
  const blank = () => ({ ab: 0, pa: 0, h: 0, d: 0, t: 0, hr: 0, rbi: 0, r: 0, bb: 0, so: 0, sb: 0, ipOuts: 0, er: 0, w: 0, l: 0, sv: 0, hld: 0, gs: 0 });
  const line = new Map(); // 本場個人成績
  const rec = p => line.get(p) || line.set(p, blank()).get(p);
  const side = (team, isHome) => {
    const slots = gameLineup(team, isPlayoff);
    const batters = slots.map(s => ({ p: team.players.find(x => x.id === s.playerId), pos: s.defPos })).filter(b => b.p && b.p.injuryDays === 0);
    batters.forEach(b => rec(b.p));
    const def = batters.reduce((s, b) => s + getEffectiveFielding(b.p, b.pos) * 0.5 + (b.p.catch ?? b.p.field) * 0.5, 0) / (batters.length || 1);
    const sp = pickStartingPitcher(team);
    rec(sp).gs = 1;
    const ace = !!boomOf(sp);
    return { team, isHome, batters, def, sp, ace, next: 0, runs: 0, line: [], pitcher: sp, used: new Set([sp.id]), entries: [{ p: sp, lead: 0 }],
      limit: ace ? randInt(19, 25) : randInt(15, 21) + (sp.stamina >= 80 ? 2 : 0) };
  };
  const H = side(home, true), A = side(away, false);
  const rating = p => getEffectivePitcherOVR(p, p.pos) * getCondObj(p.condition).mod * (1 - (p === H.sp || p === A.sp ? p.fatigue * 0.002 : p.fatigue * 0.001))
    + (boomOf(p) ? 10 + p.boom.v * 8 : 0) + (p.adapt || 0) * 8 + lv(p, 'CONTROL') * 3 + lv(p, 'CLOSER') * 2 - bad(p, 'HRPRONE') * 4 - bad(p, 'WILD') * 3
    - rolePenalty(p, p === H.sp || p === A.sp ? 'SP' : p.id === H.team.closerId || p.id === A.team.closerId ? 'CP' : 'RP');
  let lead = null, winP = null, loseP = null, gwBatter = null, inning = 0;
  const homeRuns = [];

  // 換投
  function changePitcher(def, off) {
    const margin = def.runs - off.runs, save = margin >= 1 && margin <= 3;
    const current = def.pitcher;
    const starting = current === def.sp;
    const spDone = rec(current).ipOuts >= def.limit || rec(current).er >= (def.ace ? 6 : 5);
    if (starting && !spDone) return;
    const closer = def.team.players.find(x => x.id === def.team.closerId && x.injuryDays === 0 && !def.used.has(x.id) && x.fatigue < 70);
    const next = inning >= 9 && save && closer && Math.random() < 0.72 ? closer
      : pickRelieverByRole(def.team, inning >= 7 && save ? 'SU' : inning <= 6 ? 'LR' : 'MR', new Set([...def.used, def.team.closerId]));
    if (!next) return;
    def.pitcher = next;
    def.used.add(next.id);
    def.entries.push({ p: next, lead: margin });
  }

  function score(off, def, runner, batter) {
    off.runs++;
    off.line[inning - 1]++;
    rec(runner.p).r++;
    if (runner.earned) rec(runner.pitcher).er++;
    if (batter) rec(batter).rbi++;
    const now = H.runs > A.runs ? H : A.runs > H.runs ? A : null;
    if (now !== lead) {
      lead = now;
      winP = now ? now.pitcher : null;
      loseP = now ? runner.pitcher : null;
      gwBatter = now ? batter || runner.p : null;
    }
  }

  function halfInning(off, def) {
    off.line.push(0);
    const walkOff = () => off.isHome && inning >= 9 && H.runs > A.runs;
    if (inning > 1 || def.pitcher !== def.sp) changePitcher(def, off);
    let outs = 0, bases = [null, null, null];
    while (outs < 3 && !walkOff()) {
      const b = off.batters[off.next++ % off.batters.length].p, p = def.pitcher, s = rec(b), ps = rec(p);
      const runner = (who, earned = true) => ({ p: who, pitcher: p, earned });
      const out = n => { const k = Math.min(n, 3 - outs); outs += k; ps.ipOuts += k; };
      const pr = rating(p) - 68, cond = getCondObj(b.condition).mod;
      s.pa++;
      ps.faced = (ps.faced || 0) + 1;
      const bbP = clamp(env.bbRate - 0.012 + (68 - (p.control || 68)) * 0.0006 + lv(b, 'EYE') * 0.025 + bad(p, 'WILD') * 0.02, 0.03, 0.18);
      if (Math.random() < bbP) {
        s.bb++; ps.bb = (ps.bb || 0) + 1;
        if (bases[0]) {
          if (bases[1]) { if (bases[2]) score(off, def, bases[2], b); bases[2] = bases[1]; }
          bases[1] = bases[0];
        }
        bases[0] = runner(b);
        continue;
      }
      const scoring = bases[1] || bases[2];
      const hitP = clamp(0.199 + HIT_ADJ + env.hitMod + b.meet * cond * 0.00115 - pr * 0.0016 - (def.def - 65) * 0.0006
        + (boomOf(b)?.type === 'hit' ? 0.035 + b.boom.v * 0.035 : 0) + (b.adapt || 0) * 0.025 + lv(b, 'HITTER') * 0.016
        + (scoring ? lv(b, 'CLUTCH') * 0.03 : 0) - bad(b, 'KMAN') * 0.018 - (inning > 9 ? 0.06 : 0), 0.1, 0.4);
      if (Math.random() < hitP) {
        s.ab++; s.h++; ps.h = (ps.h || 0) + 1;
        const elite = b.traj >= 3 ? Math.max(0, b.power - 80) * 0.003 : 0;
        const hrP = clamp(clamp((b.power * 0.00115 + (b.traj - 1) * 0.011 + elite) * env.hrMod * (1 + (b.adapt || 0) * 0.25) * (1 + lv(b, 'POWER') * 0.18) * 1.17 * HR_ADJ, 0.009, 0.23)
          * (boomOf(b)?.type === 'slug' ? 1.6 + b.boom.v * 0.8 : 1) * clamp(1 - pr * 0.009, 0.5, 1.4), 0.005, 0.38);
        if (Math.random() < hrP) {
          s.hr++;
          homeRuns.push(`${b.name} (${off.team.short})`);
          [bases[2], bases[1], bases[0], runner(b)].forEach(r => r && score(off, def, r, b));
          bases = [null, null, null];
          continue;
        }
        const roll = Math.random();
        const size = roll < 0.03 && b.speed >= 70 ? 3 : roll < 0.21 ? 2 : 1;
        if (size === 2) s.d++;
        if (size === 3) s.t++;
        const nextBases = [null, null, null];
        for (let i = 2; i >= 0; i--) {
          const r = bases[i];
          if (!r) continue;
          let to = i + size;
          if (size === 1 && i === 1 && Math.random() < 0.5) to = 3;
          if (size === 1 && i === 0 && !nextBases[2] && Math.random() < 0.28) to = 2;
          if (size === 2 && i === 0 && Math.random() < 0.45) to = 3;
          if (to >= 3) score(off, def, r, b);
          else nextBases[to] = r;
          if (walkOff()) break;
        }
        nextBases[size - 1] = runner(b);
        bases = nextBases;
      } else if (Math.random() < 0.015) { // 失誤上壘：不算自責分
        s.ab++;
        if (bases[2]) score(off, def, bases[2], null);
        bases = [runner(b, false), bases[0], bases[1]];
      } else {
        const kP = clamp(0.25 + pr * 0.003 - (b.meet - 65) * 0.003 + lv(p, 'K') * 0.06 + (boomOf(p) ? 0.06 : 0), 0.08, 0.55);
        if (Math.random() < kP) { s.ab++; s.so++; ps.so++; out(1); }
        else if (bases[2] && outs < 2 && Math.random() < 0.2) { out(1); const r = bases[2]; bases[2] = null; score(off, def, r, b); } // 高飛犧牲打
        else if (bases[0] && outs < 2 && Math.random() < 0.22) { s.ab++; bases[0] = null; out(2); } // 雙殺
        else {
          s.ab++; out(1);
          if (outs < 3 && bases[1] && !bases[2] && Math.random() < 0.3) { bases[2] = bases[1]; bases[1] = null; }
        }
      }
      // 盜壘
      const r1 = bases[0];
      if (r1 && !bases[1] && outs < 3 && Math.random() < clamp((r1.p.speed - 55) * 0.0035 * (1 + lv(r1.p, 'SPEED')), 0, 0.3)) {
        if (Math.random() < 0.72) { rec(r1.p).sb++; bases[1] = r1; bases[0] = null; }
        else { bases[0] = null; out(1); }
      }
    }
  }

  const maxInning = isPlayoff ? 30 : 12;
  while (inning < maxInning) {
    inning++;
    halfInning(A, H);
    if (inning >= 9 && H.runs > A.runs) { H.line.push('X'); break; }
    halfInning(H, A);
    if (inning >= 9 && H.runs !== A.runs) break;
  }
  if (isPlayoff && H.runs === A.runs) { H.runs++; H.line[H.line.length - 1]++; lead = H; winP = H.pitcher; loseP = A.pitcher; }

  // 勝敗投、救援、中繼
  const winner = lead, loser = lead === H ? A : H;
  let save = null;
  const holds = [];
  if (winner) {
    if (winP === winner.sp && rec(winner.sp).ipOuts < 15) winP = winner.entries[1]?.p || winP;
    rec(winP).w = 1;
    rec(loseP).l = 1;
    const last = winner.entries.at(-1);
    if (last.p !== winP && last.p !== winner.sp && last.lead >= 1 && last.lead <= 3) { save = last.p; rec(save).sv = 1; }
  }
  [H, A].forEach(t => t.entries.slice(1).forEach((e, i, arr) => {
    const finished = i === arr.length - 1;
    if (!finished && e.p !== winP && e.p !== loseP && e.lead >= 1 && e.lead <= 3 && rec(e.p).ipOuts > 0) { rec(e.p).hld = 1; holds.push(e.p.name); }
  }));

  if (!isPlayoff) {
    home.runsScored += H.runs; home.runsAllowed += A.runs; away.runsScored += A.runs; away.runsAllowed += H.runs;
    if (H.runs > A.runs) { home.wins++; away.losses++; } else if (A.runs > H.runs) { away.wins++; home.losses++; } else { home.ties++; away.ties++; }
    [H, A].forEach(t => {
      const pitchers = t.entries.map(e => e.p);
      [...t.batters.map(b => b.p), ...pitchers].forEach(p => {
        const s = rec(p);
        p.stats.g++;
        Object.keys(p.stats).forEach(k => { if (k !== 'g' && typeof s[k] === 'number') p.stats[k] += s[k]; });
        if (pitchers.includes(p)) p.fatigue = clamp(p.fatigue + (p === t.sp ? randInt(28, 42) : randInt(14, 24)), 0, 100);
        checkInjury(p, mine(t.team));
      });
    });
  }
  const tag = (p, t) => (p ? `${p.name} (${t.team.short})` : '-');
  return {
    homeName: home.name, awayName: away.name, homeScore: H.runs, awayScore: A.runs, innings: inning, homeLine: H.line, awayLine: A.line,
    homeSP: H.sp.name, awaySP: A.sp.name, winPitcher: winner ? tag(winP, winner) : '-', losePitcher: winner ? tag(loseP, loser) : '-',
    savePitcher: tag(save, winner || H), gwRbi: winner && gwBatter ? tag(gwBatter, winner) : undefined, holdPitchers: holds, homeRuns
  };
}

function checkInjury(player, isUserTeam) {
  if (player.injuryDays > 0 || Math.random() >= 0.0020) return;
  const roll = Math.random();
  const [days, label] = roll < 0.55 ? [randInt(3, 7), '輕傷'] : roll < 0.85 ? [randInt(10, 30), '中傷'] : roll < 0.96 ? [randInt(45, 90), '重傷'] : [randInt(120, 160), '賽季報銷'];
  player.injuryDays = days; player.injuryLabel = label;
  if (isUserTeam) showToast(`⚠️ ${player.name} 受傷（${label}），休養 ${days} 天`, 'error');
  else { const owner = state.teams.find(t => t.players.some(p => p.id === player.id)); if (owner) autoOptimizeTeam(owner); }
}

function simulateDays(count) {
  if (state.phase !== PHASES.REGULAR) return;
  let simulated = 0;
  for (let i = 0; i < count && state.currentDay < state.schedule.length; i++) {
    const dayGames = state.schedule[state.currentDay];
    state.teams.forEach(t => t.players.forEach(p => {
      if (p.demotionCooldownDays > 0) p.demotionCooldownDays = Math.max(0, p.demotionCooldownDays - 1);
      if (p.injuryDays > 0) { p.injuryDays = Math.max(0, p.injuryDays - 1); if (p.injuryDays === 0) { p.injuryLabel = ''; if (t.id === state.userTeamId) showToast(`✨ ${p.name} 傷癒復出`, 'success'); } }
      if (p.fatigue > 0) p.fatigue = Math.max(0, p.fatigue - 9);
      if (Math.random() < 0.14) p.condition = clamp(p.condition + pickRandom([-1, 1]), -2, 2);
    }));
    dayGames.forEach(g => {
      const home = getTeamById(g.homeId), away = getTeamById(g.awayId);
      const box = simulateSingleGame(home, away, false);
      g.played = true; g.homeScore = box.homeScore; g.awayScore = box.awayScore; g.box = box;
      if (home.id === state.userTeamId || away.id === state.userTeamId) {
        const isHome = home.id === state.userTeamId;
        const myScore = isHome ? box.homeScore : box.awayScore, oppScore = isHome ? box.awayScore : box.homeScore;
        const opp = isHome ? away : home;
        const tag = myScore > oppScore ? '勝' : (myScore < oppScore ? '敗' : '和');
        state.logs.unshift({ day: state.currentDay + 1, text: `[第${state.currentDay + 1}戰] ${isHome ? '主' : '客'}場 vs ${opp.name}：${myScore} - ${oppScore} (${tag})`, tag, box });
      }
    });
    state.currentDay++; simulated++;
  }
  if (state.currentDay >= state.schedule.length) { setupPlayoffs(); switchTab('schedule'); }
  else if (simulated > 0) showToast(`已模擬 ${simulated} 天比賽`, 'info');
  saveGameToStorage(false); renderAll();
}

function setupPlayoffs() {
  state.phase = PHASES.PLAYOFF_FIRST;
  const cStand = getStandings('中央聯盟'), pStand = getStandings('太平洋聯盟');
  state.playoffs = {
    centralFirst: { name: '中央聯盟 季後賽第一輪 (三戰兩勝)', homeId: cStand[1].id, awayId: cStand[2].id, homeWins: 0, awayWins: 0, targetWins: 2, games: [], winnerId: null },
    pacificFirst: { name: '太平洋聯盟 季後賽第一輪 (三戰兩勝)', homeId: pStand[1].id, awayId: pStand[2].id, homeWins: 0, awayWins: 0, targetWins: 2, games: [], winnerId: null },
    centralFinal: null, pacificFinal: null, championship: null, cFirstPlaceId: cStand[0].id, pFirstPlaceId: pStand[0].id
  };
}

function playNextPlayoffGame(seriesKey) {
  const s = state.playoffs[seriesKey]; if (!s || s.winnerId) return;
  const box = simulateSingleGame(getTeamById(s.homeId), getTeamById(s.awayId), true);
  if (box.homeScore > box.awayScore) s.homeWins++; else s.awayWins++;
  s.games.push({ gameNo: s.games.length + 1, ...box });
  if (s.homeWins >= s.targetWins) s.winnerId = s.homeId; else if (s.awayWins >= s.targetWins) s.winnerId = s.awayId;
  checkPlayoffProgression(); saveGameToStorage(false); renderAll();
}

function checkPlayoffProgression() {
  const pf = state.playoffs;
  if (state.phase === PHASES.PLAYOFF_FIRST && pf.centralFirst.winnerId && pf.pacificFirst.winnerId) {
    state.phase = PHASES.PLAYOFF_FINAL;
    pf.centralFinal = { name: '中央聯盟 季後賽決勝輪 (六戰四勝)', homeId: pf.cFirstPlaceId, awayId: pf.centralFirst.winnerId, homeWins: 1, awayWins: 0, targetWins: 4, games: [], winnerId: null, advantage: true };
    pf.pacificFinal = { name: '太平洋聯盟 季後賽決勝輪 (六戰四勝)', homeId: pf.pFirstPlaceId, awayId: pf.pacificFirst.winnerId, homeWins: 1, awayWins: 0, targetWins: 4, games: [], winnerId: null, advantage: true };
  } else if (state.phase === PHASES.PLAYOFF_FINAL && pf.centralFinal.winnerId && pf.pacificFinal.winnerId) {
    state.phase = PHASES.CHAMPIONSHIP;
    pf.championship = { name: '日本一 總冠軍賽 (七戰四勝)', homeId: pf.centralFinal.winnerId, awayId: pf.pacificFinal.winnerId, homeWins: 0, awayWins: 0, targetWins: 4, games: [], winnerId: null };
  } else if (state.phase === PHASES.CHAMPIONSHIP && pf.championship.winnerId) {
    const champ = getTeamById(pf.championship.winnerId);
    const cChampId = pf.cFirstPlaceId || (pf.centralFinal && pf.centralFinal.winnerId);
    const pChampId = pf.pFirstPlaceId || (pf.pacificFinal && pf.pacificFinal.winnerId);
    if (!Array.isArray(state.leagueChampionsHistory)) state.leagueChampionsHistory = [];
    [cChampId, pChampId].forEach(tid => {
      const lt = tid ? getTeamById(tid) : null;
      if (lt) {
        ensureTeamHistoryFields(lt);
        if (!lt.leagueChampYears.includes(state.year)) lt.leagueChampYears.push(state.year);
        if (!state.leagueChampionsHistory.some(x => x.year === state.year && x.teamId === lt.id)) {
          state.leagueChampionsHistory.push({ year: state.year, league: lt.league, teamId: lt.id, teamName: lt.name, color: lt.color });
        }
      }
    });
    if (champ) {
      ensureTeamHistoryFields(champ);
      if (!champ.japanSeriesChampYears.includes(state.year)) champ.japanSeriesChampYears.push(state.year);
      if (!state.championsHistory.some(x => x.year === state.year && x.teamId === champ.id)) {
        state.championsHistory.push({ year: state.year, teamId: champ.id, teamName: champ.name, color: champ.color });
      }
    }
    settleSeasonRevenue(); setupOffseasonFANotice();
  }
}

function settleSeasonRevenue() {
  state.teams.forEach(t => t.players.forEach(p => { p.seasonTeam = p.fromTeam?.year === state.year ? `${p.fromTeam.short}→${t.short}` : t.short; }));
  countFaSeasons();
  computeAwards();
  const champId = state.playoffs.championship.winnerId;
  state.teams.forEach(t => {
    const rank = getStandings(t.league).findIndex(x => x.id === t.id) + 1;
    // 基本收入（轉播與贊助）＋勝場票房＋名次＋季後賽與日本一獎金
    const revenue = 50000 + t.wins * 650 + (state.leagueSize + 1 - rank) * 5000 + (rank <= 3 ? 10000 : 0) + (t.id === champId ? 30000 : 0);
    const payroll = t.players.reduce((s, p) => s + p.salary, 0);
    t.funds += revenue - Math.round(payroll * 0.40);
    if (t.id === state.userTeamId) addNews('財務', `本季收入 ${formatMoney(revenue)} 萬，年薪支出 ${formatMoney(Math.round(payroll * 0.40))} 萬，結餘資金 ${formatMoney(t.funds)} 萬`);
  });
}

