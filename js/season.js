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

function simulateSingleGame(home, away, isPlayoff = false) {
  const env = state.leagueEnv || { runBase: 3.68, hitMod: -0.002, hrMod: 0.96, bbRate: 0.078, label: '投打均衡' };
  ensureSeasonStars();
  const hSP = pickStartingPitcher(home), aSP = pickStartingPitcher(away);
  const hLineup = gameLineup(home, isPlayoff), aLineup = gameLineup(away, isPlayoff);
  const lineupOf = t => (t === home ? hLineup : aLineup);
  const calcOff = (t) => { let s = 0, c = 0; lineupOf(t).forEach(sl => { const p = t.players.find(x => x.id === sl.playerId); if (p) { s += (p.meet * 0.52 + p.power * 0.48) * getCondObj(p.condition).mod; c++; } }); return c ? s / c : 50; };
  const calcDef = (t) => { let s = 0, c = 0; lineupOf(t).forEach(sl => { const p = t.players.find(x => x.id === sl.playerId); if (p) { s += getEffectiveFielding(p, sl.defPos) * 0.5 + (p.catch ?? p.field) * 0.5; c++; } }); return c ? s / c : 50; };
  const hPitR = hSP ? getEffectivePitcherOVR(hSP, 'SP') * getCondObj(hSP.condition).mod * (1 - hSP.fatigue * 0.002) + (boomOf(hSP) ? 10 + hSP.boom.v * 8 : 0) + (hSP.adapt || 0) * 8 : 50;
  const aPitR = aSP ? getEffectivePitcherOVR(aSP, 'SP') * getCondObj(aSP.condition).mod * (1 - aSP.fatigue * 0.002) + (boomOf(aSP) ? 10 + aSP.boom.v * 8 : 0) + (aSP.adapt || 0) * 8 : 50;
  const hExp = clamp(env.runBase + 0.08 + (calcOff(home) - aPitR) * 0.032 - (calcDef(away) - 55) * 0.014, 1.5, 7.6);
  const aExp = clamp(env.runBase - 0.06 + (calcOff(away) - hPitR) * 0.032 - (calcDef(home) - 55) * 0.014, 1.4, 7.4);
  const sampleRuns = (exp) => { const L = Math.exp(-clamp(exp, 0.5, 9.5)); let k = 0, p = 1; do { k++; p *= Math.random(); } while (p > L && k < 18); return k - 1; };
  let hScore = sampleRuns(hExp), aScore = sampleRuns(aExp), innings = 9;
  // 例行賽最多打到 12 局
  if (!isPlayoff) { while (hScore === aScore && innings < 12) { innings++; if (Math.random() < hExp / 16) hScore++; if (Math.random() < aExp / 16) aScore++; } }
  else if (isPlayoff) { while (hScore === aScore && innings < 15) { innings++; if (Math.random() < hExp / 10) hScore++; if (Math.random() < aExp / 10) aScore++; } if (hScore === aScore) hScore++; }
  if (!isPlayoff) {
    home.runsScored += hScore; home.runsAllowed += aScore; away.runsScored += aScore; away.runsAllowed += hScore;
    if (hScore > aScore) { home.wins++; away.losses++; } else if (aScore > hScore) { away.wins++; home.losses++; } else { home.ties++; away.ties++; }
  }
  const box = { homeName: home.name, awayName: away.name, homeScore: hScore, awayScore: aScore, innings, homeSP: hSP ? hSP.name : '-', awaySP: aSP ? aSP.name : '-', winPitcher: '-', losePitcher: '-', savePitcher: '-', holdPitchers: [], homeRuns: [] };
  const applyTeam = (team, sp, oppSP, rf, ra, isW, isL) => {
    const used = new Set(sp ? [sp.id] : []);
    const oppPitFactor = oppSP ? clamp((oppSP.control + oppSP.breaking) / 2, 30, 99) : 55;
    let rem = rf;
    lineupOf(team).forEach((slot, idx) => {
      const p = team.players.find(x => x.id === slot.playerId);
      if (!p || p.injuryDays > 0) return;
      const pa = idx < 5 ? randInt(3, 5) : randInt(3, 4);
      const hitP = clamp(0.188 + env.hitMod + p.meet * getCondObj(p.condition).mod * 0.00115 - (oppPitFactor - 55) * 0.00055, 0.145, 0.335)
        + (boomOf(p)?.type === 'hit' ? 0.035 + p.boom.v * 0.035 : 0) + (p.adapt || 0) * 0.025;
      let ab = 0, h = 0, d = 0, t = 0, hr = 0, rbi = 0, r = 0, bb = 0, so = 0, sb = 0;
      for (let i = 0; i < pa; i++) {
        if (Math.random() < env.bbRate) { bb++; continue; }
        ab++;
        if (Math.random() < hitP) {
          h++;
          const elite = p.traj >= 3 ? Math.max(0, p.power - 80) * 0.003 : 0;
          const hrProb = clamp(clamp((p.power * 0.00115 + (p.traj - 1) * 0.011 + elite) * env.hrMod * (1 + (p.adapt || 0) * 0.25), 0.008, 0.18)
            * (boomOf(p)?.type === 'slug' ? 1.6 + p.boom.v * 0.8 : 1), 0.008, 0.38);
          if (Math.random() < hrProb) {
            hr++; r++; rbi += Math.min(Math.max(1, rem), randInt(1, 3)); rem = Math.max(0, rem - 1); box.homeRuns.push(`${p.name} (${team.short})`);
          } else {
            if (Math.random() < 0.035 && p.speed >= 70) t++; else if (Math.random() < 0.20) d++;
            if (rem > 0 && Math.random() < 0.30) { rbi++; rem--; }
          }
          if (Math.random() < clamp(p.speed * 0.0020, 0.008, 0.14)) sb++;
        } else if (Math.random() < 0.24) so++;
      }
      if (rem > 0 && Math.random() < 0.22) { r++; rem--; }
      if (!isPlayoff) { p.stats.g++; p.stats.pa += pa; p.stats.ab += ab; p.stats.h += h; p.stats.d += d; p.stats.t += t; p.stats.hr += hr; p.stats.rbi += rbi; p.stats.r += r; p.stats.bb += bb; p.stats.so += so; p.stats.sb += sb; checkInjury(p, team.id === state.userTeamId); }
    });
    const ace = !!boomOf(sp);
    const spDecision = Math.random() < (ace ? 0.92 : 0.72);
    const spOuts = ace ? randInt(19, 24) : randInt(15, 21), spER = Math.min(ra, Math.round(ra * (spOuts / 27) * (0.75 + Math.random() * 0.5) * (ace ? 0.55 : 1)));
    if (sp) {
      if (!isPlayoff) { sp.stats.g++; sp.stats.gs++; sp.stats.ipOuts += spOuts; sp.stats.h += clamp(spER + randInt(2, 5) - (ace ? 1 : 0), 1, 10); sp.stats.er += spER; sp.stats.bb += randInt(0, 3); sp.stats.so += clamp(Math.round(sp.breaking * 0.05) + randInt(1, 5) + (ace ? 2 + Math.round(sp.boom.v * 3) : 0), 1, ace ? 16 : 11); if (spDecision) { if (isW) sp.stats.w++; if (isL) sp.stats.l++; } sp.fatigue = clamp(sp.fatigue + randInt(28, 42), 0, 100); checkInjury(sp, team.id === state.userTeamId); }
      if (isW) box.winPitcher = `${sp.name} (${team.short})`; if (isL) box.losePitcher = `${sp.name} (${team.short})`;
    }
    const diff = rf - ra;
    const midP = pickRelieverByRole(team, (isW && diff <= 3) ? 'SU' : (spOuts < 18 ? 'LR' : 'MR'), used);
    if (midP) {
      used.add(midP.id);
      if (!spDecision && !isPlayoff) { if (isW) { midP.stats.w++; box.winPitcher = `${midP.name} (${team.short})`; } if (isL) { midP.stats.l++; box.losePitcher = `${midP.name} (${team.short})`; } }
      if (!isPlayoff) { midP.stats.g++; midP.stats.ipOuts += Math.max(3, 24 - spOuts); midP.stats.h += randInt(0, 2); midP.stats.er += Math.max(0, Math.round((ra - spER) * (0.7 + Math.random() * 0.3))); midP.stats.bb += randInt(0, 1); midP.stats.so += randInt(0, 3); if (isW && diff > 0 && diff <= 3) { midP.stats.hld++; box.holdPitchers.push(midP.name); } midP.fatigue = clamp(midP.fatigue + randInt(14, 24), 0, 100); }
    }
    const clRaw = team.closerId ? team.players.find(x => x.id === team.closerId && x.injuryDays === 0) : null;
    const clP = clRaw && clRaw.fatigue < 60 && Math.random() < 0.72 ? clRaw : null;
    if (isW && diff >= 1 && diff <= 3 && clP && !used.has(clP.id)) {
      if (!isPlayoff) {
        const clER = Math.random() < 0.12 ? 1 : 0;
        const clH = clamp(clER + (Math.random() < 0.35 ? 1 : 0), 0, 2);
        const clBB = Math.random() < 0.22 ? 1 : 0;
        clP.stats.g++; clP.stats.ipOuts += 3; clP.stats.h += clH; clP.stats.er += clER; clP.stats.bb += clBB; clP.stats.so += randInt(0, 2); clP.stats.sv++;
        clP.fatigue = clamp(clP.fatigue + randInt(15, 25), 0, 100);
      }
      box.savePitcher = `${clP.name} (${team.short})`;
    }
  };
  applyTeam(home, hSP, aSP, hScore, aScore, hScore > aScore, hScore < aScore);
  applyTeam(away, aSP, hSP, aScore, hScore, aScore > hScore, aScore < hScore);
  return box;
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
    const revenue = 32000 + t.wins * 550 + (state.leagueSize + 1 - rank) * 4500 + (t.id === champId ? 20000 : 0);
    const payroll = t.players.reduce((s, p) => s + p.salary, 0);
    t.funds += revenue - Math.round(payroll * 0.40);
  });
}

