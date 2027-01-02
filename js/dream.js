// ===== 球團歷史最佳陣容（從永久欠番球員挑選） =====
const DREAM_SLOTS = [
  ['先發打線', [['C', '捕手'], ['1B', '一壘'], ['2B', '二壘'], ['3B', '三壘'], ['SS', '游擊'], ['LF', '左外'], ['CF', '中外'], ['RF', '右外'], ['DH', '指打']], 'BAT'],
  ['先發投手', [1, 2, 3, 4, 5].map(i => ['SP' + i, '先發' + i]), 'PIT'],
  ['牛棚', [['RP1', '中繼1'], ['RP2', '中繼2'], ['CL', '守護神']], 'PIT']
];

// 記下守位，之後挑人時看得到
const ceremonyDream = retireCeremony;
retireCeremony = function (t, p) {
  const entry = ceremonyDream(t, p);
  if (entry) { entry.type = p.type; entry.posText = getUniquePosLabels(p).join('/'); }
  return entry;
};

// 各格需要的守位標籤（指名打擊任何野手皆可）
const DREAM_NEED = { C: '捕', '1B': '一', '2B': '二', '3B': '三', SS: '遊', LF: '外', CF: '外', RF: '外', DH: '', SP: '先', RP: '中終', CL: '終' };
const dreamFits = (p, key) => {
  const need = DREAM_NEED[key.replace(/\d$/, '')];
  return need === '' || p.posText.split('/').some(x => x && need.includes(x));
};
// 舊資料沒記守位時，先從金手套／最佳十人獎項推回
function posFromAwards(e) {
  const text = (e?.record?.awards || []).map(a => a.name).join('');
  return [['捕手', '捕'], ['一壘', '一'], ['二壘', '二'], ['三壘', '三'], ['游擊', '遊'], ['外野', '外']]
    .filter(([name]) => text.includes(`（${name}）`)).map(x => x[1]).join('/');
}

// 本隊永久欠番球員
function dreamPool() {
  return retiredNums(state.userTeamId).map(r => {
    const i = (state.hallOfFame || []).findIndex(e => e.name === r.name && e.teamId === r.teamId);
    const e = state.hallOfFame?.[i];
    const type = e?.type || e?.record?.type || (/勝/.test(e?.line || '') ? 'PIT' : 'BAT');
    return { num: r.num, name: r.name, i, type, posText: e?.posText || posFromAwards(e), line: e?.line || '' };
  });
}

function openDreamTeam() {
  const pool = dreamPool(), team = state.dreamTeam || {};
  const html = DREAM_SLOTS.map(([title, slots]) => `<div class="font-black text-amber-300 text-sm mt-3 mb-1">${title}</div>${slots.map(([key, label]) => {
    const found = pool.find(x => x.num === team[key]), p = found && dreamFits(found, key) ? found : null;
    return `<div class="flex items-center gap-2 border-t border-slate-800 py-1.5 text-sm"><span class="w-12 shrink-0 text-xs text-slate-400 whitespace-nowrap">${label}</span>
      <span class="flex-1 min-w-0 truncate">${p ? `<b class="text-amber-300">${p.num}</b> ${p.i >= 0 ? `<button onclick="retiredCard(${p.i})" class="font-bold underline decoration-dotted underline-offset-2">${p.name}</button>` : `<b>${p.name}</b>`} <span class="text-xs text-slate-400">${p.line}</span>` : '<span class="text-slate-600">—</span>'}</span>
      <button onclick="pickDream('${key}')" class="shrink-0 whitespace-nowrap px-2 py-1 rounded bg-slate-700 hover:bg-blue-700 text-white text-xs font-bold">${p ? '更換' : '選擇'}</button></div>`;
  }).join('')}`).join('');
  openModal(`🏟️ ${getUserTeam().short} 歷史最佳陣容`, `${pool.length ? '' : '<p class="text-sm text-slate-400">還沒有永久欠番球員。球星引退時列為欠番後，就能放進來。</p>'}${html}`,
    '<button onclick="openHistory(\'hall\')" class="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs font-bold">← 返回名人堂</button>');
}

function pickDream(key) {
  const type = /^(SP|RP|CL)/.test(key) ? 'PIT' : 'BAT', team = state.dreamTeam || {};
  const label = DREAM_SLOTS.flatMap(s => s[1]).find(s => s[0] === key)[1];
  const pool = dreamPool().filter(p => p.type === type);
  const list = pool.filter(p => dreamFits(p, key)), unknown = pool.filter(p => !p.posText && p.i >= 0 && !dreamFits(p, key));
  openModal(`選擇${label}`, list.map(p => {
    const used = Object.entries(team).find(([k, n]) => k !== key && n === p.num);
    const at = used ? DREAM_SLOTS.flatMap(s => s[1]).find(s => s[0] === used[0])?.[1] : '';
    return `<button onclick="setDream('${key}',${p.num})" class="w-full text-left border-t border-slate-800 py-2 text-sm hover:bg-slate-800">
      <b class="text-amber-300">${p.num}</b> <b>${p.name}</b> <span class="text-xs text-slate-400">${p.posText}${at ? `・目前在${at}` : ''}</span><div class="text-xs text-slate-400">${p.line}</div></button>`;
  }).join('') + unknown.map(p => `<div class="border-t border-slate-800 py-2 text-sm"><b class="text-amber-300">${p.num}</b> <b>${p.name}</b> <span class="text-xs text-slate-400">守位未記錄，請補上</span>
    <div class="flex flex-wrap gap-1 mt-1">${(type === 'PIT' ? ['先', '中', '終'] : ['捕', '一', '二', '三', '遊', '外']).map(x => `<button onclick="recordDreamPos(${p.i},'${x}','${key}')" class="px-2 py-1 rounded bg-slate-700 text-white text-xs font-bold">${x}</button>`).join('')}</div></div>`).join('')
  || '<p class="text-sm text-slate-400">沒有能守這個位置的欠番球員。</p>',
  `<button onclick="setDream('${key}',null)" class="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs font-bold">清空</button><button onclick="openDreamTeam()" class="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-bold">返回</button>`);
}

function setDream(key, num) {
  const team = { ...(state.dreamTeam || {}) };
  // 一人只能放一個位置
  Object.keys(team).forEach(k => { if (team[k] === num) delete team[k]; });
  if (num === null) delete team[key]; else team[key] = num;
  state.dreamTeam = team;
  saveGameToStorage();
  openDreamTeam();
}

// 舊球員的守位只能補記一次
function recordDreamPos(i, label, key) {
  const e = state.hallOfFame[i];
  if (!e.posText) { e.posText = label; saveGameToStorage(); }
  pickDream(key);
}

const historyDream = openHistory;
openHistory = function (tab = 'news') {
  historyDream(tab);
  if (tab === 'hall') document.getElementById('modal-body').firstElementChild.insertAdjacentHTML('afterend',
    '<button onclick="openDreamTeam()" class="w-full my-2 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-black whitespace-nowrap">🏟️ 歷史最佳陣容</button>');
};
