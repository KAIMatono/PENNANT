const SAVE_KEY = 'pawapuro_pennant_pro_v2';
const UI_MODE_KEY = 'pawapuro_ui_mode_v1';
const FIRST_ROSTER_LIMIT = 29;
const TEAM_ROSTER_LIMIT = 70;
const DEMOTION_COOLDOWN_DAYS = 10;

const CENTRAL_TEAMS = [
  { id: 'C1', name: '東京巨龍', short: '巨龍', city: '東京', color: '#f97316' },
  { id: 'C2', name: '阪神猛虎', short: '猛虎', city: '大阪', color: '#eab308' },
  { id: 'C3', name: '中日龍魂', short: '龍魂', city: '名古屋', color: '#2563eb' },
  { id: 'C4', name: '橫濱海星', short: '海星', city: '橫濱', color: '#0284c7' },
  { id: 'C5', name: '廣島赤鯉', short: '赤鯉', city: '廣島', color: '#dc2626' },
  { id: 'C6', name: '養樂多燕', short: '燕子', city: '東京', color: '#16a34a' }
];
const PACIFIC_TEAMS = [
  { id: 'P1', name: '軟體飛鷹', short: '飛鷹', city: '福岡', color: '#facc15' },
  { id: 'P2', name: '歐力士牛', short: '猛牛', city: '大阪', color: '#1e3a8a' },
  { id: 'P3', name: '羅德海鷗', short: '海鷗', city: '千葉', color: '#475569' },
  { id: 'P4', name: '東北金鷲', short: '金鷲', city: '仙台', color: '#991b1b' },
  { id: 'P5', name: '西武雄獅', short: '雄獅', city: '所澤', color: '#1d4ed8' },
  { id: 'P6', name: '火腿鬥士', short: '鬥士', city: '北海道', color: '#0ea5e9' }
];

let setupConfig = { leagueSize: 6, seasonGames: 120, selectedTeamId: 'C1' };
let state = null;
let currentTab = 'schedule';
let statsScope = 'LEAGUE';
let statsType = 'BAT';
let statsLeaderKey = 'avg';
let statsSortDir = 'desc';
let statsQualOnly = false;
let selectedSwapSlot = null;
let draftFilterPos = 'ALL';
let draftSortKey = 'ovr';
let draftSelectedId = null;
let pendingLotteryState = null;
let batchSalaryScope = 'ALL';
let uiMode = 'mobile';

function getPreferredUIMode() {
  try {
    const saved = localStorage.getItem(UI_MODE_KEY);
    if (saved === 'mobile' || saved === 'desktop') return saved;
  } catch (e) {}
  return (typeof window !== 'undefined' && window.innerWidth <= 768) ? 'mobile' : 'desktop';
}

function applyUIMode(mode, notify = false) {
  uiMode = mode === 'desktop' ? 'desktop' : 'mobile';
  document.body.classList.toggle('ui-mode-mobile', uiMode === 'mobile');
  document.body.classList.toggle('ui-mode-desktop', uiMode === 'desktop');
  try { localStorage.setItem(UI_MODE_KEY, uiMode); } catch (e) {}
  const btn = document.getElementById('ui-mode-toggle-btn');
  if (btn) {
    btn.textContent = uiMode === 'mobile' ? '📱 手機版' : '🖥️ 電腦版';
    btn.title = uiMode === 'mobile' ? '目前為直式手機版（點此切換電腦版）' : '目前為電腦版（點此切換手機版）';
  }
  if (notify) {
    showToast(uiMode === 'mobile' ? '已切換為直式手機版 UI（無橫向捲動）' : '已切換為電腦版 UI', 'info');
  }
}

function toggleUIMode() {
  applyUIMode(uiMode === 'mobile' ? 'desktop' : 'mobile', true);
  if (state) renderAll();
}

function randInt(min, max) { return Math.floor(Math.random() * (max - min + 1)) + min; }
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function pickRandom(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function uid() { return 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
function formatMoney(num) { return Number(Math.round(num)).toLocaleString('zh-Hant'); }

const SURNAMES = ['佐藤','鈴木','高橋','田中','伊藤','渡邊','中村','小林','加藤','吉田','山田','山口','松本','井上','木村','林','齋藤','清水','山崎','阿部','森','池田','橋本','石川','前田','藤田','小川','岡田','後藤','長谷川','村上','近藤','石井','坂本','遠藤','青木','藤井','西村','福田','太田','三浦','藤原','岡本','松田','中川','中野','原田','小野','田村','竹內','金子','和田','中山','石田','上田','森田','原','柴田','酒井','工藤','橫山','宮崎','宮本','內田','高木','安藤','島田','谷口','大野','丸山','今井','河野','藤本','村田','武田','上野','杉山','增田','平野','大塚','千葉','久保','松井','岩崎','櫻井','木下','野口','松尾','菊地','野村','佐野','杉本','大西','古川','市川','水野','吉川','山內','西田','小島'];
const GIVEN_NAMES = ['翔太','大輝','悠人','陽翔','誠','浩平','剛','健太','智也','直樹','哲平','悠斗','俊介','達也','一馬','和真','俊太','輝明','泰然','彥廷','家正','傑憲','凱威','正尚','秀悟','悠介','晃一','龍之介','慶太','遼','駿','拓海','優斗','陸','颯太','朝陽','湊','蒼','樹','翼','光希','航','瑛太','律','新','司','慎也','康平','祐樹','隆之','博之','雅人','正樹','淳','潤','學','豊','昇','進','清','修','實','毅','稔','悟','聰','薫','薫平','敬太','祐太','雄太','將太','啓太','敬一','賢一','洋一','良太','亮太','亮介','圭介','祐介','健介','康介','雄介','涼太','光太','晃太','大地','海斗','風太','空','晴','海'];

const usedPlayerNames = new Set();
function resetUsedNames() {
  usedPlayerNames.clear();
  if (state && state.teams) state.teams.forEach(t => t.players.forEach(p => usedPlayerNames.add(p.name)));
}
function generateUniqueName() {
  for (let i = 0; i < 60; i++) {
    const n = pickRandom(SURNAMES) + pickRandom(GIVEN_NAMES);
    if (!usedPlayerNames.has(n)) { usedPlayerNames.add(n); return n; }
  }
  const fallback = pickRandom(SURNAMES) + pickRandom(GIVEN_NAMES) + randInt(2, 9);
  usedPlayerNames.add(fallback);
  return fallback;
}

const POSITIONS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF'];
const DEF_POS_OPTIONS = ['C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'DH'];
const POS_ZH = { C: '捕', '1B': '一', '2B': '二', '3B': '三', SS: '遊', LF: '外', CF: '外', RF: '外', OF: '外', DH: 'DH', SP: '先', RP: '中', CP: '終' };
const DEF_POS_ZH = { C: '捕', '1B': '一', '2B': '二', '3B': '三', SS: '遊', LF: '左', CF: '中', RF: '右', OF: '外', DH: 'DH' };
const GROWTH_TYPES = ['早熟', '普通', '晚成', '爆發'];

function getPosShort(pos) {
  if (['LF', 'CF', 'RF', 'OF'].includes(pos)) return '外';
  return POS_ZH[pos] || pos;
}
function getDefPosOptionLabel(pos) {
  return DEF_POS_ZH[pos] || getPosShort(pos);
}

function getUniquePosLabels(p) {
  if (!p) return [];
  if (p.type === 'PIT') return [getPitcherRoleLabel(p)];
  const raw = [p.pos, ...(Array.isArray(p.subPositions) ? p.subPositions : [])].filter(Boolean);
  const labels = [];
  raw.forEach(pos => {
    const lbl = getPosShort(pos);
    if (!labels.includes(lbl)) labels.push(lbl);
  });
  return labels;
}

function getPitcherAptitudes(p) {
  if (!p || p.type !== 'PIT') return { sp: 0, rp: 0 };
  if (typeof p.spApt === 'number' && typeof p.rpApt === 'number') {
    return { sp: p.spApt, rp: p.rpApt };
  }
  const baseStamina = p.stamina ?? 50;
  if (p.pos === 'SP') {
    return {
      sp: clamp(Math.round(baseStamina * 0.65 + 32), 45, 100),
      rp: clamp(Math.round(100 - baseStamina * 0.35 + (p.breaking ?? 50) * 0.15), 25, 95)
    };
  }
  if (p.pos === 'CP') {
    return {
      sp: clamp(Math.round(baseStamina * 0.55), 15, 70),
      rp: clamp(Math.round(75 + (p.breaking ?? 50) * 0.25), 55, 100)
    };
  }
  return {
    sp: clamp(Math.round(baseStamina * 0.62 + 12), 20, 88),
    rp: clamp(Math.round(62 + (p.breaking ?? 50) * 0.32), 45, 100)
  };
}

function getPitcherRoleLabel(p) {
  if (!p) return '投';
  const { sp, rp } = getPitcherAptitudes(p);
  if (p.pos === 'CP') return '終';
  if (p.pos === 'SP') return rp >= 65 ? '先/中' : '先';
  if (p.pos === 'RP') return sp >= 65 ? '中/先' : '中';
  return POS_ZH[p.pos] || '投';
}

function getPosPillClass(p) {
  if (!p) return 'pawa-pill-EMPTY';
  if (p.type === 'PIT' || ['SP', 'RP', 'CP'].includes(p.pos)) {
    const { sp, rp } = getPitcherAptitudes(p);
    if (p.pos === 'CP') return 'pawa-pill-RP';
    return rp > sp ? 'pawa-pill-RP' : 'pawa-pill-SP';
  }
  if (p.pos === 'C') return 'pawa-pill-C';
  if (['1B', '2B', '3B', 'SS'].includes(p.pos)) return 'pawa-pill-IF';
  return 'pawa-pill-OF';
}

function getPosColorHex(pos) {
  if (pos === 'C') return '#7dd3fc';
  if (['1B', '2B', '3B', 'SS'].includes(pos)) return '#facc15';
  if (['LF', 'CF', 'RF', 'OF'].includes(pos)) return '#4ade80';
  return '#fda4af';
}

function getPosPillStyle(p) {
  if (!p) return '';
  if (p.type === 'PIT' || ['SP', 'RP', 'CP'].includes(p.pos)) {
    const { sp, rp } = getPitcherAptitudes(p);
    const pink = 'linear-gradient(135deg, #fecdd3 0%, #fda4af 100%)';
    const crimson = 'linear-gradient(135deg, #b91c1c 0%, #991b1b 100%)';
    if (p.pos === 'CP') {
      return `background: ${pink}; color: #0f172a; border-color: rgba(255,255,255,0.85);`;
    }
    if (rp > sp) {
      return `background: linear-gradient(135deg, #fda4af 0%, #fecdd3 50%, #b91c1c 50%, #991b1b 100%); color: #0f172a; border-color: rgba(255,255,255,0.85);`;
    }
    if (sp >= 65 && rp >= 65) {
      return `background: linear-gradient(135deg, #b91c1c 0%, #991b1b 50%, #fda4af 50%, #fecdd3 100%); color: #fff; border-color: rgba(254,202,202,0.85);`;
    }
    return `background: ${crimson}; color: #fff; border-color: rgba(254,202,202,0.85);`;
  }
  if (!Array.isArray(p.subPositions) || p.subPositions.length === 0) return '';
  const cats = [];
  const pushCat = (pos) => { const col = getPosColorHex(pos); if (!cats.includes(col)) cats.push(col); };
  pushCat(p.pos);
  p.subPositions.forEach(pushCat);
  if (cats.length <= 1) return '';
  const stops = cats.map((c, i) => `${c} ${Math.round((i / cats.length) * 100)}%, ${c} ${Math.round(((i + 1) / cats.length) * 100)}%`).join(', ');
  return `background: linear-gradient(135deg, ${stops});`;
}

const TRAIN_POSITIONS = ['C', '1B', '2B', '3B', 'SS', 'OF'];
const posGroup = pos => (['LF', 'CF', 'RF', 'OF'].includes(pos) ? 'OF' : pos);

// 守位熟練度：0 未學、1 半熟（守備力一半）、2 完全
function getPosLevel(p, g) {
  if (posGroup(p.pos) === g) return 2;
  return p.posLevel?.[g] ?? ((p.subPositions || []).some(sp => posGroup(sp) === g) ? 1 : 0);
}

function canPlayerPlayDefPos(p, pos) {
  if (!p || p.type !== 'BAT') return false;
  if (pos === 'DH' || p.pos === pos) return true;
  if (pos === 'OF' && ['LF', 'CF', 'RF', 'OF'].includes(p.pos)) return true;
  if (['LF', 'CF', 'RF'].includes(pos) && ['LF', 'CF', 'RF', 'OF'].includes(p.pos)) return true;
  const checkSub = (target) => Array.isArray(p.subPositions) && p.subPositions.includes(target);
  if (pos === 'OF') return ['LF', 'CF', 'RF', 'OF'].some(checkSub);
  if (['LF', 'CF', 'RF'].includes(pos)) return checkSub('OF') || ['LF', 'CF', 'RF'].some(checkSub);
  return checkSub(pos);
}

function getEffectiveFielding(p, pos) {
  if (p.type !== 'BAT') return 0;
  if (!pos || pos === p.pos || pos === 'DH') return p.field;
  if (pos === 'OF' && ['LF', 'CF', 'RF', 'OF'].includes(p.pos)) return p.field;
  if (['LF', 'CF', 'RF'].includes(pos) && ['LF', 'CF', 'RF'].includes(p.pos)) return Math.max(20, p.field - 8);
  const level = p.posLevel?.[posGroup(pos)];
  if (level === 2) return p.field;
  if (level === 1) return Math.ceil(p.field / 2);
  const matchSub = (p.subPositions || []).find(sp => sp === pos || (pos === 'OF' && ['LF', 'CF', 'RF', 'OF'].includes(sp)) || (['LF', 'CF', 'RF'].includes(pos) && ['LF', 'CF', 'RF'].includes(sp)));
  if (matchSub) {
    if (!p.subPosRatings) p.subPosRatings = {};
    if (typeof p.subPosRatings[matchSub] !== 'number') p.subPosRatings[matchSub] = clamp(p.field - randInt(10, 20), 20, p.field);
    return p.subPosRatings[matchSub];
  }
  return Math.max(10, Math.round(p.field * 0.3));
}

function canPitchRole(p, roleType) {
  if (!p || p.type !== 'PIT') return false;
  const { sp, rp } = getPitcherAptitudes(p);
  if (roleType === 'SP') return p.pos === 'SP' || sp >= 55;
  if (roleType === 'RP') return p.pos === 'RP' || p.pos === 'SP' || rp >= 55;
  if (roleType === 'CP') return p.pos === 'CP' || p.pos === 'RP' || rp >= 60;
  return false;
}

function getEffectivePitcherOVR(p, roleType) {
  const base = getPlayerOVR(p);
  if (!p || p.type !== 'PIT') return base;
  const { sp, rp } = getPitcherAptitudes(p);
  const apt = roleType === 'SP' ? sp : rp;
  if (canPitchRole(p, roleType)) {
    return Math.round(base * (0.85 + (apt / 100) * 0.2));
  }
  return Math.max(15, Math.round(base * 0.55));
}

const BULLPEN_ROLES = [
  { key: 'SU', label: '勝利組 SU' },
  { key: 'LR', label: '長中繼 LR' },
  { key: 'MR', label: '敗戰處理 MR' }
];
const CONDITIONS = [
  { key: 2, label: '絕好調', emoji: '😆', color: 'text-pink-300 bg-pink-950/70 border-pink-500/50', mod: 1.12 },
  { key: 1, label: '好調', emoji: '😊', color: 'text-orange-300 bg-orange-950/70 border-orange-500/50', mod: 1.05 },
  { key: 0, label: '普通', emoji: '😐', color: 'text-slate-300 bg-slate-800 border-slate-600', mod: 1.00 },
  { key: -1, label: '不調', emoji: '😟', color: 'text-sky-300 bg-sky-950/70 border-sky-500/50', mod: 0.94 },
  { key: -2, label: '絕不調', emoji: '😫', color: 'text-purple-300 bg-purple-950/70 border-purple-500/50', mod: 0.87 }
];
const PHASES = {
  REGULAR: '例行賽',
  PLAYOFF_FIRST: '季後賽第一輪',
  PLAYOFF_FINAL: '季後賽決勝輪',
  CHAMPIONSHIP: '日本一總冠軍賽',
  OFF_FA_NOTICE: '自由球員動向通知',
  OFF_CONTRACT_RELEASE: '契約更改與戰力外',
  OFF_DRAFT: '選秀會議',
  OFF_FA: '自由球員市場',
  OFF_CLAIMS: '戰力外補強',
  OFF_TRAINING: '季後能力與守位訓練'
};
const GROWTH_PEAK_AGE = {
  '早熟': { start: 23, end: 27, retire: 35 },
  '普通': { start: 26, end: 30, retire: 37 },
  '晚成': { start: 29, end: 33, retire: 39 },
  '爆發': { start: 25, end: 31, retire: 38 }
};

function emptyBatStats() { return { g: 0, pa: 0, ab: 0, h: 0, d: 0, t: 0, hr: 0, rbi: 0, r: 0, bb: 0, so: 0, sb: 0 }; }
function emptyPitStats() { return { g: 0, gs: 0, w: 0, l: 0, sv: 0, hld: 0, ipOuts: 0, h: 0, er: 0, bb: 0, so: 0 }; }
function createEmptyTeamRecords() {
  return {
    batCareer: { h: null, hr: null, rbi: null, sb: null },
    batSeason: { avg: null, hr: null },
    pitCareer: { w: null, so: null, sv: null, hld: null },
    pitSeason: { era: null }
  };
}
function ensureTeamHistoryFields(team) {
  if (!Array.isArray(team.seasonHistory)) team.seasonHistory = [];
  if (!Array.isArray(team.leagueChampYears)) team.leagueChampYears = [];
  if (!Array.isArray(team.japanSeriesChampYears)) team.japanSeriesChampYears = [];
  if (!team.records) team.records = createEmptyTeamRecords();
  if (!team.records.batCareer) team.records.batCareer = { h: null, hr: null, rbi: null, sb: null };
  if (!team.records.batSeason) team.records.batSeason = { avg: null, hr: null };
  if (!team.records.pitCareer) team.records.pitCareer = { w: null, so: null, sv: null, hld: null };
  if (!team.records.pitSeason) team.records.pitSeason = { era: null };
}

function getTeamLeagueChampCount(team) {
  ensureTeamHistoryFields(team);
  const yearSet = new Set(team.leagueChampYears);
  const histCount = team.seasonHistory.filter(h => h && h.isLeagueChamp).length;
  const historyListCount = (state && Array.isArray(state.leagueChampionsHistory))
    ? state.leagueChampionsHistory.filter(c => c && c.teamId === team.id).length
    : 0;
  return Math.max(yearSet.size, histCount, historyListCount);
}

function getTeamJapanSeriesCount(team) {
  ensureTeamHistoryFields(team);
  const yearSet = new Set(team.japanSeriesChampYears);
  const histCount = team.seasonHistory.filter(h => h && h.isChampion).length;
  const historyListCount = (state && Array.isArray(state.championsHistory))
    ? state.championsHistory.filter(c => c && c.teamId === team.id).length
    : 0;
  return Math.max(yearSet.size, histCount, historyListCount);
}

function updateTeamRecordsWithPlayer(team, p, seasonYear) {
  ensureTeamHistoryFields(team);
  const rec = team.records;
  if (p.type === 'BAT') {
    const cs = p.careerStats || emptyBatStats();
    const ss = p.stats || emptyBatStats();
    const totalH = (cs.h || 0) + (ss.h || 0);
    const totalHR = (cs.hr || 0) + (ss.hr || 0);
    const totalRBI = (cs.rbi || 0) + (ss.rbi || 0);
    const totalSB = (cs.sb || 0) + (ss.sb || 0);
    if (totalH > 0 && (!rec.batCareer.h || totalH > rec.batCareer.h.value)) rec.batCareer.h = { name: p.name, value: totalH, label: `${totalH} 安打` };
    if (totalHR > 0 && (!rec.batCareer.hr || totalHR > rec.batCareer.hr.value)) rec.batCareer.hr = { name: p.name, value: totalHR, label: `${totalHR} 轟` };
    if (totalRBI > 0 && (!rec.batCareer.rbi || totalRBI > rec.batCareer.rbi.value)) rec.batCareer.rbi = { name: p.name, value: totalRBI, label: `${totalRBI} 打點` };
    if (totalSB > 0 && (!rec.batCareer.sb || totalSB > rec.batCareer.sb.value)) rec.batCareer.sb = { name: p.name, value: totalSB, label: `${totalSB} 盜` };
    if (ss.ab >= 100) {
      const m = calcBatMetrics(ss);
      if (!rec.batSeason.avg || m.avg > rec.batSeason.avg.value) rec.batSeason.avg = { name: p.name, value: m.avg, year: seasonYear, label: `${m.avgStr} (${seasonYear})` };
    }
    if (ss.hr > 0 && (!rec.batSeason.hr || ss.hr > rec.batSeason.hr.value)) rec.batSeason.hr = { name: p.name, value: ss.hr, year: seasonYear, label: `${ss.hr} 轟 (${seasonYear})` };
  } else {
    const cs = p.careerStats || emptyPitStats();
    const ss = p.stats || emptyPitStats();
    const totalW = (cs.w || 0) + (ss.w || 0);
    const totalSO = (cs.so || 0) + (ss.so || 0);
    const totalSV = (cs.sv || 0) + (ss.sv || 0);
    const totalHLD = (cs.hld || 0) + (ss.hld || 0);
    if (totalW > 0 && (!rec.pitCareer.w || totalW > rec.pitCareer.w.value)) rec.pitCareer.w = { name: p.name, value: totalW, label: `${totalW} 勝` };
    if (totalSO > 0 && (!rec.pitCareer.so || totalSO > rec.pitCareer.so.value)) rec.pitCareer.so = { name: p.name, value: totalSO, label: `${totalSO} K` };
    if (totalSV > 0 && (!rec.pitCareer.sv || totalSV > rec.pitCareer.sv.value)) rec.pitCareer.sv = { name: p.name, value: totalSV, label: `${totalSV} 救援` };
    if (totalHLD > 0 && (!rec.pitCareer.hld || totalHLD > rec.pitCareer.hld.value)) rec.pitCareer.hld = { name: p.name, value: totalHLD, label: `${totalHLD} 中繼` };
    if (ss.w > 0 && (!rec.pitSeason.w || ss.w > rec.pitSeason.w.value)) rec.pitSeason.w = { name: p.name, value: ss.w, year: seasonYear, label: `${ss.w} 勝 (${seasonYear})` };
    if (ss.hld > 0 && (!rec.pitSeason.hld || ss.hld > rec.pitSeason.hld.value)) rec.pitSeason.hld = { name: p.name, value: ss.hld, year: seasonYear, label: `${ss.hld} 中繼 (${seasonYear})` };
    if (ss.sv > 0 && (!rec.pitSeason.sv || ss.sv > rec.pitSeason.sv.value)) rec.pitSeason.sv = { name: p.name, value: ss.sv, year: seasonYear, label: `${ss.sv} 救援 (${seasonYear})` };
    if (ss.ipOuts >= 90) {
      const m = calcPitMetrics(ss);
      if (!rec.pitSeason.era || m.era < rec.pitSeason.era.value) rec.pitSeason.era = { name: p.name, value: m.era, year: seasonYear, label: `${m.eraStr} (${seasonYear})` };
    }
  }
}

function getLiveTeamRecords(team) {
  ensureTeamHistoryFields(team);
  const rec = JSON.parse(JSON.stringify(team.records));
  (team.players || []).forEach(p => {
    if (p.type === 'BAT') {
      const cs = p.careerStats || emptyBatStats(), ss = p.stats || emptyBatStats();
      const totalH = (cs.h || 0) + (ss.h || 0);
      const totalHR = (cs.hr || 0) + (ss.hr || 0);
      const totalRBI = (cs.rbi || 0) + (ss.rbi || 0);
      const totalSB = (cs.sb || 0) + (ss.sb || 0);
      if (totalH > 0 && (!rec.batCareer.h || totalH > rec.batCareer.h.value)) rec.batCareer.h = { name: p.name, value: totalH, label: `${totalH} 安打` };
      if (totalHR > 0 && (!rec.batCareer.hr || totalHR > rec.batCareer.hr.value)) rec.batCareer.hr = { name: p.name, value: totalHR, label: `${totalHR} 轟` };
      if (totalRBI > 0 && (!rec.batCareer.rbi || totalRBI > rec.batCareer.rbi.value)) rec.batCareer.rbi = { name: p.name, value: totalRBI, label: `${totalRBI} 打點` };
      if (totalSB > 0 && (!rec.batCareer.sb || totalSB > rec.batCareer.sb.value)) rec.batCareer.sb = { name: p.name, value: totalSB, label: `${totalSB} 盜` };
      if (ss.ab >= 100) {
        const m = calcBatMetrics(ss);
        if (!rec.batSeason.avg || m.avg > rec.batSeason.avg.value) rec.batSeason.avg = { name: p.name, value: m.avg, year: state.year, label: `${m.avgStr} (${state.year})` };
      }
      if (ss.hr > 0 && (!rec.batSeason.hr || ss.hr > rec.batSeason.hr.value)) rec.batSeason.hr = { name: p.name, value: ss.hr, year: state.year, label: `${ss.hr} 轟 (${state.year})` };
    } else {
      const cs = p.careerStats || emptyPitStats(), ss = p.stats || emptyPitStats();
      const totalW = (cs.w || 0) + (ss.w || 0);
      const totalSO = (cs.so || 0) + (ss.so || 0);
      const totalSV = (cs.sv || 0) + (ss.sv || 0);
      const totalHLD = (cs.hld || 0) + (ss.hld || 0);
      if (totalW > 0 && (!rec.pitCareer.w || totalW > rec.pitCareer.w.value)) rec.pitCareer.w = { name: p.name, value: totalW, label: `${totalW} 勝` };
      if (totalSO > 0 && (!rec.pitCareer.so || totalSO > rec.pitCareer.so.value)) rec.pitCareer.so = { name: p.name, value: totalSO, label: `${totalSO} K` };
      if (totalSV > 0 && (!rec.pitCareer.sv || totalSV > rec.pitCareer.sv.value)) rec.pitCareer.sv = { name: p.name, value: totalSV, label: `${totalSV} 救援` };
      if (totalHLD > 0 && (!rec.pitCareer.hld || totalHLD > rec.pitCareer.hld.value)) rec.pitCareer.hld = { name: p.name, value: totalHLD, label: `${totalHLD} 中繼` };
      if (ss.w > 0 && (!rec.pitSeason.w || ss.w > rec.pitSeason.w.value)) rec.pitSeason.w = { name: p.name, value: ss.w, year: state.year, label: `${ss.w} 勝 (${state.year})` };
      if (ss.hld > 0 && (!rec.pitSeason.hld || ss.hld > rec.pitSeason.hld.value)) rec.pitSeason.hld = { name: p.name, value: ss.hld, year: state.year, label: `${ss.hld} 中繼 (${state.year})` };
      if (ss.sv > 0 && (!rec.pitSeason.sv || ss.sv > rec.pitSeason.sv.value)) rec.pitSeason.sv = { name: p.name, value: ss.sv, year: state.year, label: `${ss.sv} 救援 (${state.year})` };
      if (ss.ipOuts >= 90) {
        const m = calcPitMetrics(ss);
        if (!rec.pitSeason.era || m.era < rec.pitSeason.era.value) rec.pitSeason.era = { name: p.name, value: m.era, year: state.year, label: `${m.eraStr} (${state.year})` };
      }
    }
  });
  return rec;
}

function formatIP(ipOuts) { return `${Math.floor(ipOuts / 3)}.${ipOuts % 3}`; }
function calcBatMetrics(s) {
  const avg = s.ab > 0 ? s.h / s.ab : 0;
  const obpDen = s.ab + s.bb;
  const obp = obpDen > 0 ? (s.h + s.bb) / obpDen : 0;
  const singles = Math.max(0, s.h - s.d - s.t - s.hr);
  const tb = singles + s.d * 2 + s.t * 3 + s.hr * 4;
  const slg = s.ab > 0 ? tb / s.ab : 0;
  const ops = obp + slg;
  return {
    avg, obp, slg, ops,
    avgStr: s.ab > 0 ? avg.toFixed(3).replace(/^0/, '') : '.000',
    opsStr: obpDen > 0 ? ops.toFixed(3).replace(/^0/, '') : '.000'
  };
}
function calcPitMetrics(s) {
  const ip = s.ipOuts / 3;
  const era = ip > 0 ? (s.er * 9) / ip : 0;
  const whip = ip > 0 ? (s.h + s.bb) / ip : 0;
  return { ip, era, whip, ipStr: formatIP(s.ipOuts), eraStr: ip > 0 ? era.toFixed(2) : '0.00', whipStr: ip > 0 ? whip.toFixed(2) : '0.00' };
}
function getGrade(val) {
  if (val >= 90) return 'S'; if (val >= 80) return 'A'; if (val >= 70) return 'B'; if (val >= 60) return 'C';
  if (val >= 50) return 'D'; if (val >= 40) return 'E'; if (val >= 30) return 'F'; return 'G';
}
function gradeBadgeHtml(val) {
  const g = getGrade(val);
  return `<span class="inline-flex items-center gap-1"><span class="grade-badge grade-${g}">${g}</span><span class="text-xs font-bold text-slate-300 tabular-nums w-5">${val}</span></span>`;
}
function miniAbilityChip(label, val) {
  const g = getGrade(val);
  return `<span class="grade-badge grade-${g} !w-[1.2rem] !h-[1.2rem] !text-[10px]" title="${label} ${val}">${g}</span>`;
}
function trajBadgeHtml(t) {
  const arrows = { 1: '→', 2: '↗', 3: '⤤', 4: '⤴' };
  return `<span class="traj-badge traj-${t}" title="彈道 ${t}">${t}${arrows[t] || ''}</span>`;
}
function getCondObj(val) { return CONDITIONS.find(c => c.key === val) || CONDITIONS[2]; }
function getPlayerOVR(p) {
  if (p.type === 'BAT') return Math.round(p.meet * 0.25 + p.power * 0.25 + p.speed * 0.16 + p.arm * 0.1 + p.field * 0.14 + p.catch * 0.1);
  return Math.round(clamp((p.velocity - 130) * 2.7, 10, 99) * 0.28 + p.control * 0.28 + p.stamina * 0.2 + p.breaking * 0.24);
}
function getTeamById(id) { return state.teams.find(t => t.id === id); }
function getUserTeam() { return getTeamById(state.userTeamId); }

function getInlinePlayerBadges(p) {
  if (!p) return '';
  if (p.type === 'BAT') {
    const items = [['巧', p.meet], ['力', p.power], ['跑', p.speed], ['肩', p.arm], ['守', p.field], ['捕', p.catch]];
    return `<div class="inline-flex items-center gap-1 flex-wrap">${trajBadgeHtml(p.traj)}${items.map(([lbl, v]) => `<span class="grade-badge grade-${getGrade(v)} !w-[1.25rem] !h-[1.25rem] !text-[10px]" title="${lbl} ${v}">${getGrade(v)}</span>`).join('')}</div>`;
  }
  const items = [['控', p.control], ['體', p.stamina], ['變', p.breaking]];
  return `<div class="inline-flex items-center gap-1 flex-wrap"><span class="px-1.5 py-0.5 rounded bg-rose-950/80 border border-rose-500/50 text-rose-200 text-[11px] font-black tabular-nums">${p.velocity}km</span>${items.map(([lbl, v]) => `<span class="grade-badge grade-${getGrade(v)} !w-[1.25rem] !h-[1.25rem] !text-[10px]" title="${lbl} ${v}">${getGrade(v)}</span>`).join('')}</div>`;
}

function getPlayerStatSummary(p) {
  if (!p) return '';
  if (p.type === 'BAT') {
    const s = p.stats || emptyBatStats();
    const m = calcBatMetrics(s);
    return `${s.g || 0}場 · ${m.avgStr} · ${s.hr || 0}轟 · ${s.rbi || 0}打點 · 攻擊指數 ${m.opsStr}`;
  }
  const s = p.stats || emptyPitStats();
  const m = calcPitMetrics(s);
  return `${s.g || 0}登 · 防禦率 ${m.eraStr} · ${s.w || 0}勝${s.l || 0}敗 · 中繼 ${s.hld || 0} · 救援 ${s.sv || 0}`;
}

