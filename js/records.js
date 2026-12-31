// ===== 獎項彙整、打線檢查、名球會與退役球員卡 =====
// 同一個獎合併成一個標籤：MVP(2026,2027)
function awardChips(awards) {
  const byName = new Map();
  [...(awards || [])].sort((a, b) => a.year - b.year).forEach(a => byName.set(a.name, [...(byName.get(a.name) || []), a.year]));
  if (!byName.size) return '';
  return `<div class="flex flex-wrap gap-1.5">${[...byName].map(([name, years]) => `<span class="text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded px-2 py-0.5">${name}(${years.join(',')})</span>`).join('')}</div>`;
}

// ---- 打線守位檢查 ----
function lineupProblem() {
  const t = getUserTeam(), slots = t.lineup.filter(s => t.players.some(p => p.id === s.playerId));
  const count = pos => slots.filter(s => s.defPos === pos).length;
  const name = pos => ({ C: '捕手', '1B': '一壘', '2B': '二壘', '3B': '三壘', SS: '游擊', LF: '左外野', CF: '中外野', RF: '右外野', DH: '指定打擊' })[pos];
  const extra = DEF_POS_OPTIONS.filter(p => count(p) > 1).map(name), missing = DEF_POS_OPTIONS.filter(p => !count(p)).map(name);
  if (!extra.length && !missing.length) return '';
  return `打線守位有問題，無法比賽。${extra.length ? `重複：${extra.join('、')}。` : ''}${missing.length ? `缺少：${missing.join('、')}。` : ''}`;
}
function lineupOk() {
  const problem = lineupProblem();
  if (problem) showToast(problem, 'error');
  return !problem;
}
const simulateLineup = simulateDays;
simulateDays = function (count) {
  if (state.phase === PHASES.REGULAR && !lineupOk()) return;
  return simulateLineup(count);
};
const playoffLineup = playNextPlayoffGame;
playNextPlayoffGame = function (...args) {
  if (lineupOk()) return playoffLineup(...args);
};

// ---- 退役球員資料 ----
const ceremonyRecords = retireCeremony;
retireCeremony = function (t, p) {
  const entry = ceremonyRecords(t, p);
  if (!entry) return entry;
  const history = [...(p.history || [])], total = { ...(p.careerStats || {}) };
  // 最後一季還沒併入生涯，這裡補上
  if (p.stats?.g && !history.some(h => h.year === state.year)) {
    history.push({ year: state.year, teamShort: t.short, stats: { ...p.stats } });
    Object.entries(p.stats).forEach(([k, v]) => { total[k] = (total[k] || 0) + v; });
  }
  entry.record = { type: p.type, history, total, awards: p.awards || [] };
  return entry;
};

function retiredCard(i) {
  const e = state.hallOfFame[i], r = e.record;
  const bat = r?.type === 'BAT';
  const cols = bat ? ['出賽', '打擊率', '安打', '全壘打', '打點', '盜壘'] : ['登板', '局數', '防禦率', '勝', '敗', '救援', '中繼', '三振'];
  const cells = s => (bat ? [s.g, (s.ab ? s.h / s.ab : 0).toFixed(3).replace(/^0/, ''), s.h, s.hr, s.rbi, s.sb]
    : [s.g, `${Math.floor((s.ipOuts || 0) / 3)}.${(s.ipOuts || 0) % 3}`, (s.ipOuts ? s.er * 27 / s.ipOuts : 0).toFixed(2), s.w, s.l, s.sv, s.hld, s.so])
    .map(v => `<td class="p-2 text-right">${v || 0}</td>`).join('');
  const table = r ? `<div class="stats-scroll overflow-x-auto"><table class="w-full text-xs tabular-nums"><tr class="text-slate-400"><th class="p-2 text-left">年度</th><th class="p-2 text-left">球隊</th>${cols.map(c => `<th class="p-2 text-right">${c}</th>`).join('')}</tr>
    ${r.history.map(h => `<tr class="border-t border-slate-800"><td class="p-2">${h.year}</td><td class="p-2">${h.teamShort}</td>${cells(h.stats)}</tr>`).join('')}
    <tr class="border-t border-slate-700 text-amber-300 font-black"><td class="p-2" colspan="2">生涯合計</td>${cells(r.total)}</tr></table></div>`
    : `<p class="text-sm">${e.line}</p><p class="text-xs text-slate-400">舊版引退的球員沒有保留逐年成績。獎項 ${e.awards} 座。</p>`;
  openModal(`${e.name}（${e.year} 年引退）`, `<div class="space-y-2">${awardChips(r?.awards)}${table}</div>`,
    '<button onclick="openHistory(\'club\')" class="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs font-bold">← 返回</button>');
}

// ---- 名球會頁與可點的名字 ----
function findPerson(name, teamId) {
  const active = state.teams.flatMap(t => t.players).find(p => p.name === name);
  const i = (state.hallOfFame || []).findIndex(e => e.name === name && (!teamId || e.teamId === teamId));
  return i >= 0 ? `retiredCard(${i})` : active ? `openPlayerModal('${active.id}')` : '';
}
const link = (action, text) => (action ? `<button onclick="${action}" class="underline decoration-dotted underline-offset-2 font-bold whitespace-nowrap">${text}</button>` : `<b class="whitespace-nowrap">${text}</b>`);

function clubHtml() {
  const row = (action, name, info) => `<div class="flex justify-between gap-3 border-t border-slate-800 py-2 text-sm"><span class="text-amber-300">${link(action, name)}</span><span class="text-xs text-slate-400 text-right">${info}</span></div>`;
  const active = state.teams.flatMap(t => t.players.filter(isMeikyukai).map(p => row(`openPlayerModal('${p.id}')`, p.name,
    `現役・${t.short}・${p.type === 'BAT' ? `${careerTotal(p, 'h')} 安打` : `${careerTotal(p, 'w')} 勝 ${careerTotal(p, 'sv')} 救援`}`)));
  const retired = (state.hallOfFame || []).map((e, i) => ({ e, i })).filter(x => x.e.club)
    .map(({ e, i }) => row(`retiredCard(${i})`, e.name, `${e.year} 年引退・${e.team}・${e.line}`));
  return [...active, ...retired].join('') || '<p class="text-sm text-slate-400">目前還沒有名球會成員（2000 安打、200 勝或 250 救援）。</p>';
}

const historyRecords = openHistory;
openHistory = function (tab = 'news') {
  historyRecords(tab === 'club' ? 'news' : tab);
  const body = document.getElementById('modal-body'), tabs = body.firstElementChild;
  tabs.querySelector('select')?.classList.toggle('hidden', tab === 'club');
  (tabs.querySelector('select') || tabs.lastElementChild).insertAdjacentHTML(tabs.querySelector('select') ? 'beforebegin' : 'afterend',
    `<button onclick="openHistory('club')" class="px-3 py-1.5 rounded-lg text-xs font-black ${tab === 'club' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'}">名球會</button>`);
  if (tab === 'club') {
    [...tabs.querySelectorAll('button')].slice(0, 2).forEach(b => { b.classList.remove('bg-blue-600', 'text-white'); b.classList.add('bg-slate-800', 'text-slate-300'); });
    while (tabs.nextElementSibling) tabs.nextElementSibling.remove();
    tabs.insertAdjacentHTML('afterend', clubHtml());
    return;
  }
  if (tab !== 'hall') return;
  body.querySelectorAll('b.text-amber-300').forEach(b => {
    const action = findPerson(b.textContent, state.userTeamId);
    if (action) b.outerHTML = `<span class="text-amber-300">${link(action, b.textContent)}</span>`;
  });
  body.querySelectorAll('span.border-amber-500\\/40').forEach(span => {
    const num = Number(span.querySelector('b').textContent);
    const r = retiredNums(state.userTeamId).find(x => x.num === num);
    if (r) span.innerHTML = `<b>${num}</b> ${link(findPerson(r.name, r.teamId), r.name)}`;
  });
};
