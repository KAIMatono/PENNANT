// ===== 投手適性訓練：先發／中繼／守護神 =====
const PITCH_ROLES = { SP: '先發', RP: '中繼', CP: '守護神' };
const PITCH_POINT_RATE = 0.65; // 投手能力項目少，成長點數按比例減少

const posLevelBase = getPosLevel;
getPosLevel = function (p, g) {
  if (p.type !== 'PIT') return posLevelBase(p, g);
  if (p.pos === g) return 2;
  const { sp, rp } = getPitcherAptitudes(p);
  const natural = g === 'CP' ? 0 : (g === 'SP' ? sp : rp) >= 65 ? 2 : (g === 'SP' ? sp : rp) >= 55 ? 1 : 0;
  return Math.max(natural, p.posLevel?.[g] || 0);
};

const trainRoleBase = canPitchRole;
canPitchRole = (p, role) => (p?.type === 'PIT' && getPosLevel(p, role) >= 1) || trainRoleBase(p, role);
const rolesBase = pitcherRoles;
pitcherRoles = p => {
  const roles = rolesBase(p);
  // 半熟（天生或訓練）也顯示該顏色，排在主要適性後面
  if (getPosLevel(p, 'SP') >= 1 && !roles.includes('SP')) roles.push('SP');
  if ((getPosLevel(p, 'RP') >= 1 || getPosLevel(p, 'CP') >= 1) && !roles.includes('RP')) roles.push('RP');
  return roles;
};

// 上場角色不熟練時壓制力下降
function rolePenalty(p, role) {
  return [8, 4, 0][getPosLevel(p, role)];
}

// 練成後同步適性數值，名條與陣容才會跟著改
function syncAptitude(p) {
  if (p.type !== 'PIT' || !p.posLevel) return;
  const apt = getPitcherAptitudes(p);
  p.spApt = apt.sp;
  p.rpApt = apt.rp;
  const best = Math.max(apt.sp, apt.rp, 65);
  [['SP', 'spApt'], ['RP', 'rpApt'], ['CP', 'rpApt']].forEach(([role, key]) => {
    if (p.posLevel[role]) p[key] = Math.max(p[key], p.posLevel[role] >= 2 ? best : 60); // 半熟停在 55～64
  });
}
const commitPitch = commitAllPendingTraining;
commitAllPendingTraining = function (...args) {
  const result = commitPitch(...args);
  getUserTeam().players.forEach(syncAptitude);
  saveGameToStorage();
  renderOffseason();
  return result;
};

const pointsPitch = setupOffseasonTraining;
setupOffseasonTraining = function (...args) {
  const result = pointsPitch(...args), points = state.offseason.trainingPoints;
  state.teams.forEach(t => t.players.forEach(p => {
    if (p.type === 'PIT' && points[p.id]) points[p.id] = Math.round(points[p.id] * PITCH_POINT_RATE);
  }));
  renderOffseason();
  return result;
};
