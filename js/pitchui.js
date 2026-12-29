// ===== 投手顏色與適性：深紅＝先發、淺紅＝中繼後援 =====
// 回傳投手具備的適性，適性高的排前面；同分時原本的主要位置（先取得）優先
function pitcherRoles(p) {
  const { sp, rp } = getPitcherAptitudes(p);
  const primary = p.pos === 'SP' ? 'SP' : 'RP';
  const roles = [];
  if (primary === 'SP' || (p.pos !== 'CP' && sp >= 65)) roles.push({ role: 'SP', apt: sp });
  if (primary === 'RP' || rp >= 65) roles.push({ role: 'RP', apt: rp });
  return roles.sort((a, b) => b.apt - a.apt || (b.role === primary) - (a.role === primary)).map(r => r.role);
}
const isPitcher = p => p && (p.type === 'PIT' || ['SP', 'RP', 'CP'].includes(p.pos));
const DEEP = ['#b91c1c', '#991b1b'], LIGHT = ['#fecdd3', '#fda4af'];

const pillStyleBase = getPosPillStyle;
getPosPillStyle = function (p) {
  if (!isPitcher(p)) return pillStyleBase(p);
  const [first, second] = pitcherRoles(p).map(r => (r === 'SP' ? DEEP : LIGHT));
  const bg = second ? `linear-gradient(135deg, ${first[0]} 0%, ${first[1]} 58%, ${second[0]} 58%, ${second[1]} 100%)`
    : `linear-gradient(135deg, ${first[0]} 0%, ${first[1]} 100%)`;
  return `background: ${bg}; color: ${first === DEEP ? '#fff' : '#0f172a'}; border-color: rgba(255,255,255,0.85);`;
};
const pillClassBase = getPosPillClass;
getPosPillClass = p => (isPitcher(p) ? (pitcherRoles(p)[0] === 'SP' ? 'pawa-pill-SP' : 'pawa-pill-RP') : pillClassBase(p));

// 沒有先發適性的投手不能排進輪值
const roleBase = canPitchRole;
canPitchRole = (p, roleType) => (roleType === 'SP' ? p?.type === 'PIT' && pitcherRoles(p).includes('SP') : roleBase(p, roleType));
