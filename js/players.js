function getFirstRosterPlayerIds(team) {
  const ids = new Set();
  const validIds = new Set((team.players || []).map(p => p.id));
  const lineupIds = new Set();
  (team.lineup || []).forEach(slot => {
    if (slot && slot.playerId && validIds.has(slot.playerId)) {
      ids.add(slot.playerId);
      lineupIds.add(slot.playerId);
    }
  });
  (team.players || []).forEach(p => {
    if (p.type === 'BAT' && p.rosterTier === '1軍' && !lineupIds.has(p.id) && ids.size < FIRST_ROSTER_LIMIT) {
      ids.add(p.id);
    }
  });
  (team.rotation || []).forEach(pid => {
    if (pid && validIds.has(pid) && ids.size < FIRST_ROSTER_LIMIT) ids.add(pid);
  });
  (team.relievers || []).forEach(r => {
    if (r && r.playerId && validIds.has(r.playerId) && ids.size < FIRST_ROSTER_LIMIT) ids.add(r.playerId);
  });
  if (team.closerId && validIds.has(team.closerId) && ids.size < FIRST_ROSTER_LIMIT) {
    ids.add(team.closerId);
  }
  return ids;
}
function getFirstRosterCount(team) { return getFirstRosterPlayerIds(team).size; }
function syncRosterTierFlags(team) {
  const firstIds = getFirstRosterPlayerIds(team);
  team.players.forEach(p => { p.rosterTier = firstIds.has(p.id) ? '1軍' : '2軍'; });
}

function toggleRosterTier(playerId) {
  const team = getUserTeam();
  const p = team.players.find(x => x.id === playerId);
  if (!p) return;
  if (p.rosterTier === '1軍') {
    p.rosterTier = '2軍';
    p.demotionCooldownDays = DEMOTION_COOLDOWN_DAYS;
    if (p.type === 'BAT') {
      team.lineup = team.lineup.filter(s => s.playerId !== p.id);
    } else {
      team.rotation = team.rotation.filter(id => id !== p.id);
      team.relievers = team.relievers.filter(r => r.playerId !== p.id);
      if (team.closerId === p.id) team.closerId = null;
    }
    showToast(`${p.name} 已下放二軍（${DEMOTION_COOLDOWN_DAYS} 天冷卻）`, 'info');
  } else {
    if ((p.demotionCooldownDays || 0) > 0) {
      showToast(`${p.name} 仍在下二軍冷卻中（剩餘 ${p.demotionCooldownDays} 天）`, 'error');
      return;
    }
    if (p.injuryDays > 0) {
      showToast(`${p.name} 受傷中，無法升上一軍`, 'error');
      return;
    }
    if (getFirstRosterCount(team) >= FIRST_ROSTER_LIMIT) {
      showToast(`一軍登錄上限為 ${FIRST_ROSTER_LIMIT} 人！`, 'error');
      return;
    }
    p.rosterTier = '1軍';
    if (p.type === 'BAT' && team.lineup.length < 9) {
      team.lineup.push({ playerId: p.id, defPos: canPlayerPlayDefPos(p, p.pos) ? p.pos : 'DH' });
    } else if (p.type === 'PIT') {
      if (p.pos === 'SP' && team.rotation.length < 6) team.rotation.push(p.id);
      else if (p.pos === 'CP' && !team.closerId) team.closerId = p.id;
      else if (team.relievers.length < 8) team.relievers.push({ playerId: p.id, role: 'MR' });
    }
    showToast(`${p.name} 已升上一軍`, 'success');
  }
  syncRosterTierFlags(team);
  selectedSwapSlot = null;
  saveGameToStorage(false);
  renderAll();
}

function canAddPlayerToTeam(team, count = 1) { return (team.players.length + count) <= TEAM_ROSTER_LIMIT; }

function findPlayerById(playerId) {
  if (state && state.teams) {
    for (const t of state.teams) {
      const p = t.players.find(x => x.id === playerId);
      if (p) return { player: p, team: t };
    }
  }
  if (state && state.offseason) {
    if (Array.isArray(state.offseason.faPool)) {
      const f = state.offseason.faPool.find(x => x.player && x.player.id === playerId);
      if (f) return { player: f.player, team: { name: `FA (${f.origTeamName})`, short: 'FA', color: '#f59e0b' } };
    }
    if (Array.isArray(state.offseason.releasedPool)) {
      const r = state.offseason.releasedPool.find(x => x.id === playerId);
      if (r) return { player: r, team: { name: `戰力外 (${r.prevTeamName || '-'})`, short: '自由', color: '#94a3b8' } };
    }
    if (Array.isArray(state.offseason.draftPool)) {
      const d = state.offseason.draftPool.find(x => x.id === playerId);
      if (d) return { player: d, team: { name: d.origin || '選秀候補', short: '新秀', color: '#38bdf8' } };
    }
  }
  return null;
}

function generatePlayer(type, tier = 'NORMAL', fixedPos = null, fixedAge = null) {
  const isRookie = tier === 'ROOKIE';
  const age = fixedAge !== null ? fixedAge : (isRookie ? randInt(18, 22) : randInt(20, 35));
  const growth = pickRandom(GROWTH_TYPES);
  const name = generateUniqueName();
  let baseMin = 42, baseMax = 72;
  if (tier === 'STAR') { baseMin = 68; baseMax = 92; }
  else if (tier === 'DEPTH') { baseMin = 28; baseMax = 55; }
  else if (tier === 'ROOKIE') { baseMin = 24; baseMax = 50; }
  else if (tier === 'ROOKIE_READY') { baseMin = 38; baseMax = 62; }
  else if (tier === 'GENIUS') { baseMin = 62; baseMax = 84; }
  const stat = () => clamp(randInt(baseMin, baseMax), 15, 99);
  const p = {
    id: uid(), name, type, age, growth, rosterTier: '1軍', demotionCooldownDays: 0,
    condition: randInt(-1, 2), fatigue: 0, injuryDays: 0, injuryLabel: '',
    serviceYears: isRookie ? 0 : clamp(age - randInt(19, 22), 0, 12), salary: 0,
    stats: type === 'BAT' ? emptyBatStats() : emptyPitStats(),
    careerStats: type === 'BAT' ? emptyBatStats() : emptyPitStats(), history: []
  };
  if (type === 'BAT') {
    p.pos = fixedPos || pickRandom(POSITIONS);
    p.subPositions = []; p.subPosRatings = {};
    const isMainOF = ['LF', 'CF', 'RF'].includes(p.pos);
    const subCount = Math.random() < 0.25 ? 2 : (Math.random() < 0.50 ? 1 : 0);
    for (let s = 0; s < subCount; s++) {
      const candidates = POSITIONS.filter(pos => {
        if (pos === p.pos || p.subPositions.includes(pos)) return false;
        if (isMainOF && ['LF', 'CF', 'RF'].includes(pos)) return false;
        if (p.subPositions.some(sp => ['LF', 'CF', 'RF'].includes(sp)) && ['LF', 'CF', 'RF'].includes(pos)) return false;
        return true;
      });
      if (candidates.length) p.subPositions.push(pickRandom(candidates));
    }
    p.traj = randInt(1, 4); p.meet = stat(); p.power = stat(); p.speed = stat(); p.arm = stat(); p.field = stat();
    p.catch = clamp(stat() + (p.pos === 'C' ? 8 : 0), 15, 99);
    p.subPositions.forEach(sp => { p.subPosRatings[sp] = clamp(p.field - randInt(10, 22), 20, p.field); });
  } else {
    p.pos = fixedPos || pickRandom(['SP', 'SP', 'SP', 'RP', 'RP', 'CP']);
    const velMin = tier === 'STAR' ? 148 : (tier === 'GENIUS' ? 147 : (tier === 'ROOKIE' ? 136 : 138));
    const velMax = tier === 'STAR' ? 162 : (tier === 'GENIUS' ? 158 : (tier === 'ROOKIE' ? 148 : 154));
    p.velocity = clamp(randInt(velMin, velMax), 130, 165);
    p.control = stat(); p.stamina = p.pos === 'SP' ? clamp(stat() + 12, 30, 99) : clamp(stat() - 10, 20, 80); p.breaking = stat();
    if (p.pos === 'SP') {
      const dual = Math.random() < 0.35;
      p.spApt = clamp(randInt(70, 95), 50, 100);
      p.rpApt = dual ? clamp(p.spApt + randInt(-10, 16), 40, 95) : randInt(25, 55);
    } else if (p.pos === 'CP') {
      p.rpApt = clamp(randInt(75, 98), 60, 100);
      p.spApt = Math.random() < 0.2 ? randInt(45, 65) : randInt(15, 40);
    } else {
      const dual = Math.random() < 0.45;
      p.rpApt = clamp(randInt(65, 94), 45, 100);
      p.spApt = dual ? clamp(p.rpApt + randInt(-8, 18), 40, 95) : randInt(25, 60);
    }
  }
  const ovr = getPlayerOVR(p);
  p.salary = (isRookie || tier === 'ROOKIE_READY') ? randInt(500, 1400) : (tier === 'GENIUS' ? randInt(1200, 1800) : Math.max(400, Math.round(Math.pow(ovr / 42, 3.2) * 1200)));
  return p;
}

function generateTeamRoster() {
  const players = [];
  POSITIONS.forEach(pos => {
    players.push(generatePlayer('BAT', Math.random() < 0.28 ? 'STAR' : 'NORMAL', pos));
    players.push(generatePlayer('BAT', Math.random() < 0.22 ? 'NORMAL' : 'DEPTH', pos));
    players.push(generatePlayer('BAT', 'DEPTH', pos, randInt(18, 25)));
  });
  for (let i = 0; i < 4; i++) players.push(generatePlayer('BAT', 'DEPTH', pickRandom(POSITIONS), randInt(18, 24)));
  for (let i = 0; i < 10; i++) players.push(generatePlayer('PIT', i < 2 ? 'STAR' : (i < 6 ? 'NORMAL' : 'DEPTH'), 'SP'));
  for (let i = 0; i < 8; i++) players.push(generatePlayer('PIT', i < 3 ? 'NORMAL' : 'DEPTH', 'RP'));
  for (let i = 0; i < 4; i++) players.push(generatePlayer('PIT', i === 0 ? 'STAR' : 'NORMAL', 'CP'));
  const batters = players.filter(p => p.type === 'BAT').sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));
  const pitchers = players.filter(p => p.type === 'PIT').sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));
  batters.forEach((p, idx) => p.rosterTier = idx < 15 ? '1軍' : '2軍');
  pitchers.forEach((p, idx) => p.rosterTier = idx < 13 ? '1軍' : '2軍');
  return players;
}

function autoOptimizeTeam(team) {
  const healthy = team.players.filter(p => p.injuryDays === 0);
  team.players.filter(p => p.injuryDays > 0).forEach(p => {
    if (p.rosterTier === '1軍') p.demotionCooldownDays = Math.max(p.demotionCooldownDays || 0, DEMOTION_COOLDOWN_DAYS);
    p.rosterTier = '2軍';
  });
  let firstCount = 0;
  [...healthy].sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a)).forEach((p) => {
    if (firstCount < FIRST_ROSTER_LIMIT && (p.demotionCooldownDays || 0) === 0) { p.rosterTier = '1軍'; firstCount++; }
    else p.rosterTier = '2軍';
  });
  // Ensure at least 9 healthy batters are on the 1-軍 active roster so a full 1-9 lineup can always be fielded.
  const healthyBatters = healthy
    .filter(p => p.type === 'BAT')
    .sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));
  const firstBatters = team.players.filter(p => p.type === 'BAT' && p.rosterTier === '1軍');
  if (firstBatters.length < 9) {
    for (const b of healthyBatters) {
      if (firstBatters.length >= 9) break;
      if (b.rosterTier === '1軍') continue;
      if (team.players.filter(p => p.rosterTier === '1軍').length >= FIRST_ROSTER_LIMIT) {
        const demoteCandidate = [...team.players]
          .filter(p => p.rosterTier === '1軍' && !(p.type === 'BAT' && firstBatters.length <= 9))
          .sort((a, b) => getPlayerOVR(a) - getPlayerOVR(b))[0];
        if (demoteCandidate) {
          demoteCandidate.rosterTier = '2軍';
          demoteCandidate.demotionCooldownDays = Math.max(demoteCandidate.demotionCooldownDays || 0, DEMOTION_COOLDOWN_DAYS);
        }
      }
      b.rosterTier = '1軍';
      b.demotionCooldownDays = 0;
      firstBatters.push(b);
    }
  }
  // 先排投手：否則排打線時會把不在舊輪值裡的投手下放
  autoOptimizePitching(team);
  autoOptimizeLineup(team);
  syncRosterTierFlags(team);
}

function ensureNineBattersLineup(team) {
  if (!team || !Array.isArray(team.players)) return;
  const playerMap = new Map(team.players.map(p => [p.id, p]));
  const seenIds = new Set();
  const cleaned = [];

  (team.lineup || []).forEach(slot => {
    if (!slot || !slot.playerId || seenIds.has(slot.playerId)) return;
    const p = playerMap.get(slot.playerId);
    if (!p || p.type !== 'BAT') return;
    seenIds.add(p.id);
    cleaned.push({
      playerId: p.id,
      defPos: DEF_POS_OPTIONS.includes(slot.defPos) ? slot.defPos : (canPlayerPlayDefPos(p, p.pos) ? p.pos : 'DH')
    });
  });

  if (cleaned.length < 9) {
    const candidatePools = [
      team.players.filter(p => p.type === 'BAT' && p.rosterTier === '1軍' && p.injuryDays === 0),
      team.players.filter(p => p.type === 'BAT' && p.injuryDays === 0),
      team.players.filter(p => p.type === 'BAT')
    ];
    for (const pool of candidatePools) {
      const sorted = [...pool].sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));
      for (const p of sorted) {
        if (cleaned.length >= 9) break;
        if (seenIds.has(p.id)) continue;
        seenIds.add(p.id);
        p.rosterTier = '1軍';
        p.demotionCooldownDays = 0;
        const fallbackPos = canPlayerPlayDefPos(p, p.pos) ? p.pos : 'DH';
        cleaned.push({ playerId: p.id, defPos: fallbackPos });
      }
      if (cleaned.length >= 9) break;
    }
  }

  team.lineup = cleaned.slice(0, 9);
  syncRosterTierFlags(team);
}

function autoOptimizeLineup(team) {
  if (!team || !Array.isArray(team.players)) return;
  const firstBatters = team.players
    .filter(p => p.type === 'BAT' && p.rosterTier === '1軍' && p.injuryDays === 0)
    .sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));
  const usedIds = new Set();
  const lineup = [];
  ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'].forEach(pos => {
    let best = firstBatters.find(p => canPlayerPlayDefPos(p, pos) && !usedIds.has(p.id))
      || firstBatters.find(p => !usedIds.has(p.id));
    if (best) {
      usedIds.add(best.id);
      lineup.push({ playerId: best.id, defPos: canPlayerPlayDefPos(best, pos) ? pos : 'DH' });
    }
  });
  const dh = firstBatters.find(p => !usedIds.has(p.id));
  if (dh) lineup.push({ playerId: dh.id, defPos: 'DH' });
  lineup.sort((a, b) => {
    const pa = team.players.find(x => x.id === a.playerId);
    const pb = team.players.find(x => x.id === b.playerId);
    return (pb.meet + pb.power) - (pa.meet + pa.power);
  });
  team.lineup = lineup;
  ensureNineBattersLineup(team);
  syncRosterTierFlags(team);
  saveGameToStorage(false);
}

function autoOptimizePitching(team) {
  if (!team || !Array.isArray(team.players)) return;
  const firstPitchers = team.players
    .filter(p => p.type === 'PIT' && p.rosterTier === '1軍' && p.injuryDays === 0)
    .sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));

  // If fewer than 13 healthy 1軍 pitchers, pull healthy 2軍 pitchers (ignoring cooldown) to fill minimum slots
  let pool = [...firstPitchers];
  if (pool.length < 13) {
    const poolIds = new Set(pool.map(p => p.id));
    const farmHealthy = team.players
      .filter(p => p.type === 'PIT' && p.rosterTier !== '1軍' && p.injuryDays === 0 && !poolIds.has(p.id))
      .sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));
    for (const fp of farmHealthy) {
      if (pool.length >= 13) break;
      fp.rosterTier = '1軍';
      fp.demotionCooldownDays = 0;
      pool.push(fp);
      poolIds.add(fp.id);
    }
  }
  if (pool.length === 0) {
    pool = team.players.filter(p => p.type === 'PIT').sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));
  }

  const used = new Set();

  // 1. 先發輪值：最多 6 人（優先 SP，不足由剩餘健康投手補齊）
  const rotationCandidates = [...pool].sort((a, b) => {
    const aIsSP = a.pos === 'SP' ? 1 : 0;
    const bIsSP = b.pos === 'SP' ? 1 : 0;
    if (aIsSP !== bIsSP) return bIsSP - aIsSP;
    return getEffectivePitcherOVR(b, 'SP') - getEffectivePitcherOVR(a, 'SP');
  });
  team.rotation = rotationCandidates.slice(0, 6).map(p => p.id);
  team.rotation.forEach(id => used.add(id));

  // 2. 守護神：1 人（優先 CP，否則最佳剩餘 RP / 投手）
  const remainingForCP = pool.filter(p => !used.has(p.id));
  const cp = remainingForCP.find(p => p.pos === 'CP')
    || remainingForCP.filter(p => p.pos === 'RP').sort((a, b) => getEffectivePitcherOVR(b, 'CP') - getEffectivePitcherOVR(a, 'CP'))[0]
    || remainingForCP.sort((a, b) => getEffectivePitcherOVR(b, 'CP') - getEffectivePitcherOVR(a, 'CP'))[0];
  team.closerId = cp ? cp.id : null;
  if (team.closerId) used.add(team.closerId);

  // 3. 中繼投手：最多 8 人（優先 RP，分配 SU / LR / MR）
  const rest = pool.filter(p => !used.has(p.id)).sort((a, b) => {
    const aIsRP = a.pos === 'RP' ? 1 : 0;
    const bIsRP = b.pos === 'RP' ? 1 : 0;
    if (aIsRP !== bIsRP) return bIsRP - aIsRP;
    return getEffectivePitcherOVR(b, 'RP') - getEffectivePitcherOVR(a, 'RP');
  });
  team.relievers = rest.slice(0, 8).map((p, idx) => ({
    playerId: p.id,
    role: idx < 2 ? 'SU' : (idx === 2 ? 'LR' : 'MR')
  }));

  selectedSwapSlot = null;
  syncRosterTierFlags(team);
  saveGameToStorage(false);
}

