// ===== 電腦球隊經營 =====
function teamStrength(t, type) {
  const top = t.players.filter(p => p.type === type).map(getPlayerOVR).sort((a, b) => b - a).slice(0, type === 'BAT' ? 9 : 10);
  return top.reduce((s, v) => s + v, 0) / (type === 'BAT' ? 9 : 10);
}

// 需要該類球員、且付得起的球隊中，戰力最弱的優先
function aiPickTeam(f) {
  const cost = f.askSalary + f.compMoney;
  return state.teams
    .filter(t => t.id !== state.userTeamId && t.id !== f.origTeamId && canAddPlayerToTeam(t, 1) && t.funds >= cost)
    .sort((a, b) => teamStrength(a, f.player.type) - teamStrength(b, f.player.type))
    .find(t => getPlayerOVR(f.player) > teamStrength(t, f.player.type) - 3);
}

function aiPrepareSeason() {
  foreignNewSeason();
  const points = state.offseason?.trainingPoints || {};
  state.teams.filter(t => t.id !== state.userTeamId).forEach(t => {
    t.players.forEach(p => {
      const keys = p.type === 'BAT' ? ['meet', 'power', 'speed', 'arm', 'field', 'catch'] : ['control', 'stamina', 'breaking'];
      for (let i = points[p.id] || 0; i > 0; i--) {
        const k = pickRandom(keys);
        if (typeof p[k] === 'number') p[k] = Math.min(99, p[k] + 1);
      }
      points[p.id] = 0;
      p.rosterTier = '1軍'; // 全員重新競爭一軍
    });
    autoOptimizeTeam(t);
  });
}

// ===== 怪物球季：偶爾有球員打出超乎常理的一年 =====
function ensureSeasonStars() {
  if (state.starYear === state.year) return;
  state.starYear = state.year;
  const all = state.teams.flatMap(t => t.players).filter(p => p.age >= 21 && p.age <= 33);
  const starting = new Set(state.teams.flatMap(t => (t.lineup || []).map(s => s.playerId)));
  const boom = (chance, filter, type) => {
    if (Math.random() > chance) return;
    const pool = all.filter(p => p.boom?.year !== state.year && (p.type === 'PIT' || starting.has(p.id)) && filter(p));
    // 能力越高越有機會覺醒
    const weights = pool.map(p => Math.pow(getPlayerOVR(p) / 70, 6));
    let r = Math.random() * weights.reduce((s, w) => s + w, 0);
    const p = pool.find((_, i) => (r -= weights[i]) <= 0);
    if (p) p.boom = { year: state.year, type, v: Math.random() };
  };
  boom(0.65, p => p.type === 'BAT' && p.power >= 70, 'slug');
  boom(0.12, p => p.type === 'BAT' && p.power >= 75, 'slug');
  boom(0.4, p => p.type === 'BAT' && p.meet >= 70, 'hit');
  boom(0.1, p => p.type === 'PIT' && state.teams.some(t => (t.rotation || []).includes(p.id)), 'ace');
  boom(0.65, p => p.type === 'PIT' && state.teams.some(t => (t.rotation || []).includes(p.id)), 'ace');
}
const boomOf = p => (p && p.boom?.year === state.year ? p.boom : null);

// ===== 野手疲勞與輪休 =====
function gameLineup(team, isPlayoff) {
  const byId = new Map(team.players.map(p => [p.id, p]));
  const used = new Set(team.lineup.map(s => s.playerId));
  const slots = team.lineup.map(slot => {
    const p = byId.get(slot.playerId);
    if (!p) return slot;
    if (p.ironBody === undefined) p.ironBody = p.pos !== 'C' && Math.random() < 0.25; // 全勤型體質（約四分之一）
    const hurt = p.injuryDays > 0;
    const rest = !isPlayoff && !p.ironBody && (p.tired || 0) >= 60;
    if (!hurt && !rest) return slot;
    let sub = team.players
      .filter(b => b.type === 'BAT' && (b.rosterTier === '1軍' || !b.foreign) && b.injuryDays === 0 && !used.has(b.id)
        && (slot.defPos === 'DH' || canPlayerPlayDefPos(b, slot.defPos)))
      .sort((a, b) => (b.rosterTier === '1軍') - (a.rosterTier === '1軍') || getPlayerOVR(b) - getPlayerOVR(a))[0];
    if (!sub && slot.defPos === 'C') { // 連二軍都沒有可用捕手時，補一名育成捕手
      sub = generatePlayer('BAT', 'DEPTH', 'C', randInt(19, 24));
      sub.rosterTier = '2軍';
      team.players.push(sub);
      byId.set(sub.id, sub);
    }
    if (!sub) return slot; // 沒有能守的替補就硬撐
    used.add(sub.id);
    return { ...slot, playerId: sub.id };
  });
  if (!isPlayoff) {
    const playing = new Set(slots.map(s => s.playerId));
    slots.forEach(s => {
      const p = byId.get(s.playerId);
      // 捕手消耗最大，老將其次
      if (p && !p.ironBody) p.tired = Math.min(100, (p.tired || 0) + (s.defPos === 'C' ? 12 : 2) + (p.age >= 34 ? 1 : 0));
    });
    team.players.forEach(p => { if (p.type === 'BAT' && !playing.has(p.id)) p.tired = Math.max(0, (p.tired || 0) - 45); });
  }
  return slots;
}
