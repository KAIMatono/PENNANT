// ===== 教練團、球探、挑戰大聯盟 =====
const ROLES = { bat: '打擊教練', pit: '投手教練', def: '守備教練', fit: '體能教練', scout: '球探' };
const ROLE_FX = { bat: '野手休季可能多 1 點成長', pit: '投手休季可能多 1 點成長', def: '年輕野手守備可能成長', fit: '降低受傷機率', scout: '決定選秀情報的多寡與清晰度' };
const PAY = [0, 1500, 3000, 6000, 12000, 24000];
const ORIGINS = ['高校生', '大學生', '社會人'];
const stars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
const myTeam = p => getUserTeam().players.some(x => x.id === p.id);
const btnHtml = (fn, text, c = 'bg-slate-700') => `<button onclick="${fn}" class="whitespace-nowrap px-3 py-1.5 rounded-lg ${c} text-white text-xs font-black">${text}</button>`;

function makeStaff(role, star, name) {
  const s = { name: name || pickRandom('佐藤 鈴木 高橋 田中 渡邊 伊藤 山本 中村 小林 加藤'.split(' ')) + pickRandom('一郎 健二 誠 浩 隆 修 博之 達也'.split(' ')), star };
  if (role === 'scout') Object.assign(s, { area: pickRandom(ORIGINS), pos: pickRandom(['投手', '捕手', '內野', '外野']) });
  return s;
}
function staff() {
  if (!state.staff) state.staff = Object.fromEntries(Object.keys(ROLES).map(r => [r, makeStaff(r, 1)]));
  return state.staff;
}
const scoutTag = s => (s.area ? `・擅長${s.area}／${s.pos}` : '');

// ---- 球探 ----
function addNote(p) {
  if (p.scoutNote) return;
    p.gem = Math.random() < 0.06; // 表面普通、潛力很高
    const high = p.type === 'BAT' ? (p.power > p.meet ? '長打力' : p.speed > 65 ? '腳程' : '打擊技巧') : (p.breaking > p.control ? '變化球' : '控球');
    p.scoutNote = `${pickRandom(['身材還在長', '比賽態度很好', '大賽型選手', '練習量驚人', '動作仍需打磨'])}，${high}是看點`;
}

function ensureProspects() {
  if (state.prospects?.year === state.year) return;
  const phase = state.phase, os = state.offseason;
  state.offseason = {};
  setupDraftPhase();
  const list = state.offseason.draftPool;
  state.phase = phase; state.offseason = os;
  list.forEach(addNote);
  state.prospects = { year: state.year, list };
}
const specialty = (p, s) => p.origin === s.area && (s.pos === '投手' ? p.type === 'PIT' : p.type === 'BAT' && (s.pos === '捕手' ? p.pos === 'C' : s.pos === '外野' ? posGroup(p.pos) === 'OF' : ['1B', '2B', '3B', 'SS'].includes(p.pos)));

// 依球季進度與球探星級決定每人的情報等級 0～2
function scoutLevels(list) {
  const s = staff().scout;
  const frac = state.phase === PHASES.REGULAR ? (getUserTeam().wins + getUserTeam().losses + getUserTeam().ties) / state.seasonGames : 1;
  const order = [...list].sort((a, b) => specialty(b, s) - specialty(a, s) || (b.origin === s.area) - (a.origin === s.area) || a.id.localeCompare(b.id));
  const covered = new Set(order.slice(0, 30 + s.star * 15).map(p => p.id));
  return p => {
    if (!covered.has(p.id)) return 0;
    const sp = specialty(p, s);
    if (frac >= (sp ? 0.6 : 0.9) && (sp || s.star >= 3)) return 2;
    return frac >= (sp ? 0.2 : 0.4) ? 1 : 0;
  };
}
// 球探估值：固定落在實際值附近，開箱後評級可能上下差一階
function estimate(p, k, level) {
  const width = level === 2 ? Math.max(3, 7 - staff().scout.star) : 10;
  const seed = [...(p.id + k)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7);
  const mid = p[k] + (seed % (width * 2 + 1)) - width;
  const max = k === 'velocity' ? 165 : 99;
  return { mid: clamp(mid, 1, max), lo: clamp(mid - width, 1, max), hi: clamp(mid + width, 1, max) };
}
const keysOf = p => (p.type === 'BAT' ? BAT_KEYS : PIT_KEYS);
function noteHtml(p, level) {
  return `<div class="text-xs text-slate-400">球探短評：${p.scoutNote || '-'}${level && p.gem && staff().scout.star >= 2 ? '　<b class="text-emerald-400">潛力股！</b>' : ''}</div>`;
}
// 所有能力一次列出：名稱＋評級
function abilityLine(p, level) {
  const chip = (label, value) => `<span class="inline-flex items-center gap-1 whitespace-nowrap text-xs text-slate-400">${label}${value}</span>`;
  const traj = p.type === 'BAT' ? chip('彈道', `<b class="text-emerald-300">${p.traj}</b>`) : '';
  return `<div class="flex flex-wrap gap-x-3 gap-y-1">${traj}${keysOf(p).map(([k, label]) => {
    const v = estimate(p, k, level).mid;
    return chip(label, k === 'velocity' ? `<b class="text-white">${v}km</b>` : `<span class="grade-badge grade-${getGrade(v)}">${getGrade(v)}</span>`);
  }).join('')}</div>`;
}
function report(p, level) {
  return `<div class="text-xs text-slate-300 overflow-x-auto whitespace-nowrap">${keysOf(p).map(([k, label]) => {
    const e = estimate(p, k, level);
    return `${label}${k === 'velocity' ? e.mid : getGrade(e.mid)}`;
  }).join(' ')}</div>${noteHtml(p, level)}`;
}
const prospectHead = p => `<b>${p.name}</b> <span class="text-xs text-slate-400">${p.origin}・${p.age}歲・${getUniquePosLabels(p).join('/')}</span>`;

function openScoutReport() {
  ensureProspects();
  const list = state.prospects.list, level = scoutLevels(list);
  openModal('🔭 球探報告', list.filter(p => level(p) > 0).map(p => `<div class="border-t border-slate-800 py-1.5 text-sm">${prospectHead(p)}${report(p, level(p))}</div>`).join('')
    || '<p class="text-sm text-slate-400">球季進行一段時間後才會有報告。</p>', btnHtml('openStaff()', '← 返回'));
}

const draftBase = setupDraftPhase;
setupDraftPhase = function () {
  draftBase();
  if (state.prospects?.year === state.year && state.offseason.draftPool) state.offseason.draftPool = state.prospects.list;
};

// 沿用原本的選秀排版：暫時換成「球探眼中」的資料來畫
const bodyBase = renderOffseasonBody;
renderOffseasonBody = function () {
  if (state.phase !== PHASES.OFF_DRAFT) return bodyBase();
  const os = state.offseason, real = os.draftPool, level = scoutLevels(real);
  real.forEach(addNote);
  os.draftPool = real.filter(p => p.draftedBy || level(p) > 0).map(p => {
    const copy = { ...p, isGenius: p.isGenius && level(p) === 2 };
    keysOf(p).forEach(([k]) => { copy[k] = estimate(p, k, level(p)).mid; });
    return copy;
  });
  try { bodyBase(); } finally { os.draftPool = real; }
  const box = document.getElementById('view-offseason');
  box.querySelectorAll('b.text-yellow-300').forEach(el => { if (el.parentElement.textContent.includes('總評')) el.parentElement.innerHTML = el.parentElement.innerHTML.replace(/ · 總評 <b[^>]*>\d+<\/b>/, ''); });
  box.querySelectorAll('button[onclick^="userDraftPlayer"]').forEach(btn => {
    const p = real.find(x => btn.getAttribute('onclick').includes(`'${x.id}'`));
    if (!p) return;
    const info = btn.closest('.rounded-xl').firstElementChild;
    while (info.children.length > 1) info.lastElementChild.remove();
    info.insertAdjacentHTML('beforeend', abilityLine(p, level(p)) + noteHtml(p, level(p)));
  });
  // 右側指名結果：點開看實際數值
  const t = getUserTeam(), results = os.draftResults[t.id] || [];
  const panel = [...box.querySelectorAll('h4')].find(h => h.textContent.includes('本隊指名結果'));
  if (panel) [...panel.nextElementSibling.children].forEach((row, i) => {
    const p = results[i] && t.players.find(x => x.name === results[i].name);
    if (!p) return;
    row.style.cursor = 'pointer';
    row.onclick = () => openPlayerModal(p.id);
  });
};

const cardScout = openPlayerModal;
openPlayerModal = function (id) {
  const p = state.phase === PHASES.OFF_DRAFT && state.offseason.draftPool.find(x => x.id === id && !x.draftedBy);
  if (!p) return cardScout(id);
  const level = scoutLevels(state.offseason.draftPool)(p);
  openModal(`球探資料｜${p.name}`, `<div class="mb-2">${prospectHead(p)}</div><div class="grid grid-cols-2 gap-2">${keysOf(p).map(([k, label]) => {
    const e = estimate(p, k, level);
    return `<div class="flex justify-between gap-2 bg-slate-800 rounded-lg px-3 py-2 text-sm whitespace-nowrap"><span class="text-slate-400">${label}</span><b>${k === 'velocity' ? '' : getGrade(e.mid) + ' '}${e.lo}～${e.hi}</b></div>`;
  }).join('')}</div><div class="mt-2">${noteHtml(p, level)}</div>`);
};

// ---- 教練團頁面 ----
const offNow = () => state.phase !== PHASES.REGULAR && isOffseason();
function staffMarket() {
  if (state.staffMarket?.year !== state.year) {
    const legends = (state.hallOfFame || []).filter(e => e.teamId === state.userTeamId).slice(-2);
    state.staffMarket = { year: state.year, list: Object.fromEntries(Object.keys(ROLES).map(r => [r,
      [makeStaff(r, randInt(1, 3)), makeStaff(r, randInt(2, 4)), makeStaff(r, randInt(3, 5))]
        .concat(r !== 'fit' && r !== 'scout' ? legends.map(e => makeStaff(r, 4, e.name)) : [])])) };
  }
  return state.staffMarket.list;
}
function openStaff() {
  openModal('🧢 教練團', Object.entries(ROLES).map(([r, label]) => {
    const s = staff()[r];
    return `<div class="border-t border-slate-800 py-2 flex justify-between items-center gap-2"><div class="text-sm min-w-0"><div class="whitespace-nowrap"><span class="text-slate-400">${label}</span> <b>${s.name}</b> <span class="text-amber-300">${stars(s.star)}</span></div>
      <div class="text-xs text-slate-400">${ROLE_FX[r]}・年薪 ${formatMoney(PAY[s.star])} 萬${scoutTag(s)}</div></div>${offNow() ? btnHtml(`openHire('${r}')`, '更換') : ''}</div>`;
  }).join('') + `<p class="text-xs text-slate-400 mt-2">休季期間才能更換，年薪在開季時支付。</p>`, btnHtml('openScoutReport()', '🔭 球探報告', 'bg-blue-600') + btnHtml('closeModal()', '關閉'));
}
function openHire(role) {
  openModal(`更換${ROLES[role]}`, staffMarket()[role].map((s, i) => `<div class="border-t border-slate-800 py-2 flex justify-between items-center gap-2 text-sm"><div><b>${s.name}</b> <span class="text-amber-300">${stars(s.star)}</span>
    <div class="text-xs text-slate-400">年薪 ${formatMoney(PAY[s.star])} 萬${scoutTag(s)}</div></div>${btnHtml(`hire('${role}',${i})`, '聘用', 'bg-amber-600')}</div>`).join(''), btnHtml('openStaff()', '← 返回'));
}
function hire(role, i) {
  const s = staffMarket()[role][i];
  staff()[role] = s;
  addNews('教練', `${getUserTeam().short} 聘請 ${s.name} 擔任${ROLES[role]}`);
  saveGameToStorage();
  openStaff();
}

const financeStaff = renderFinance;
renderFinance = function () {
  financeStaff();
  const card = [...document.querySelectorAll('#view-finance .grid > *')].find(el => el.textContent.includes('得失分'));
  if (!card) return;
  card.innerHTML = `<div class="text-xs text-slate-400">🧢 教練團（點擊管理）</div>${Object.entries(ROLES).map(([r, l]) => `<div class="flex justify-between gap-1 text-xs whitespace-nowrap"><span>${l}</span><span class="text-amber-300">${stars(staff()[r].star)}</span></div>`).join('')}`;
  card.style.cursor = 'pointer';
  card.onclick = openStaff;
};

// ---- 教練效果 ----
const injuryBase = checkInjury;
checkInjury = function (p, ...args) {
  if (state.staff && myTeam(p) && Math.random() < (state.staff.fit.star - 1) * 0.12) return;
  return injuryBase(p, ...args);
};
const trainingBase = setupOffseasonTraining;
setupOffseasonTraining = function (...args) {
  const r = trainingBase(...args), points = state.offseason.trainingPoints;
  getUserTeam().players.forEach(p => {
    if (points && Math.random() < staff()[p.type === 'BAT' ? 'bat' : 'pit'].star * 0.15) points[p.id] = (points[p.id] || 0) + 1;
  });
  if (typeof renderOffseason === 'function') renderOffseason();
  return r;
};

// ---- 挑戰大聯盟 ----
const mlbReady = p => !p.foreign && p.age >= 25 && p.age <= 31 && getPlayerOVR(p) >= 80 && ((p.history || []).length >= 3 || (p.awards || []).length >= 3);
const postingFee = p => Math.round(Math.pow(getPlayerOVR(p) / 80, 6) * 40000 / 1000) * 1000;
function leaveForMlb(t, p) {
  t.funds += postingFee(p);
  t.players = t.players.filter(x => x.id !== p.id);
  state.mlb = [...(state.mlb || []), { player: p, teamId: t.id, back: state.year + randInt(2, 4) }];
  addNews('大聯盟', `${t.short} ${p.name} 挑戰大聯盟`);
}
function mlbModal() {
  const t = getUserTeam(), p = t.players.find(x => x.id === state.mlbRequest);
  if (!p) { state.mlbRequest = null; return; }
  openModal('✈️ 挑戰大聯盟', `<div class="text-center space-y-2"><div class="text-2xl font-black text-amber-300">${p.name}</div>
    <p class="text-sm">${p.age} 歲・總評 ${getPlayerOVR(p)}。「我想挑戰大聯盟。」</p>
    <p class="text-xs text-slate-400">放行：收入札金 ${formatMoney(postingFee(p))} 萬。<br>慰留：年薪變為 ${formatMoney(Math.round(p.salary * 1.5))} 萬，下季狀態可能下滑。</p></div>`,
    btnHtml('answerMlb(false)', '慰留') + btnHtml('answerMlb(true)', '放行', 'bg-amber-600'));
}
function answerMlb(go) {
  const t = getUserTeam(), p = t.players.find(x => x.id === state.mlbRequest);
  state.mlbRequest = null;
  if (p && go) { leaveForMlb(t, p); autoOptimizeTeam(t); }
  else if (p) {
    p.salary = Math.round(p.salary * 1.5);
    if (Math.random() < 0.4) { p.adapt = -0.6; p.slumpYear = state.year + 1; }
  }
  saveGameToStorage();
  closeModal();
  renderOffseason();
}
const noticeBase = setupOffseasonFANotice;
setupOffseasonFANotice = function (...args) {
  const r = noticeBase(...args), os = state.offseason;
  // 歸國球員進 FA 名單
  (state.mlb || []).filter(m => m.back <= state.year).forEach(m => {
    const p = m.player, t = getTeamById(m.teamId), diff = randInt(-8, 4);
    p.age += state.year - (m.back - 2);
    (p.type === 'BAT' ? ['meet', 'power'] : ['control', 'breaking']).forEach(k => { p[k] = clamp(p[k] + diff, 30, 99); });
    p.stats = p.type === 'BAT' ? emptyBatStats() : emptyPitStats();
    os.faPool.push({ player: p, origTeamId: t.id, origTeamName: `大聯盟歸來（${t.short}）`, askSalary: Math.max(3000, p.salary), compMoney: 0, signed: false });
    addNews('大聯盟', `${p.name} 從大聯盟歸國，開放簽約`);
  });
  state.mlb = (state.mlb || []).filter(m => m.back > state.year);
  state.teams.forEach(t => {
    const p = t.players.filter(mlbReady).sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a))[0];
    if (!p) return;
    if (t.id === state.userTeamId) { if (Math.random() < 0.4) state.mlbRequest = p.id; }
    else if (Math.random() < 0.07) leaveForMlb(t, p);
  });
  if (state.mlbRequest) setTimeout(mlbModal, 600);
  saveGameToStorage();
  return r;
};
const advanceStaff = advanceOffseasonPhase;
advanceOffseasonPhase = function (...args) {
  if (state.mlbRequest) return mlbModal(); // 先回覆才能繼續
  return advanceStaff(...args);
};

// ---- 開季：付薪、教練異動、復原低潮、公布新人 ----
const seasonStaff = startNextSeason;
startNextSeason = function (...args) {
  const r = seasonStaff(...args), t = getUserTeam(), s = staff();
  Object.entries(s).forEach(([role, c]) => {
    if (c.star >= 4 && Math.random() < 0.1) {
      addNews('教練', `${c.name} 被其他球團挖角`);
      s[role] = makeStaff(role, 2);
    }
    t.funds -= PAY[s[role].star];
  });
  state.teams.flatMap(x => x.players).forEach(p => {
    if (p.slumpYear && p.slumpYear < state.year) { p.adapt = 0; delete p.slumpYear; }
  });
  // 潛力股：26 歲前每季額外成長
  state.teams.flatMap(x => x.players).filter(p => p.gem && p.age <= 26).forEach(p => {
    (p.type === 'BAT' ? ['meet', 'power', 'field'] : ['control', 'breaking', 'stamina']).forEach(k => { p[k] = Math.min(99, p[k] + randInt(2, 5)); });
  });
  t.players.forEach(p => { if (p.type === 'BAT' && p.age <= 29 && Math.random() < (s.def.star - 1) * 0.07) p.field = Math.min(99, p.field + 1); });
  ensureProspects();
  saveGameToStorage();
  return r;
};
