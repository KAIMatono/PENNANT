// ===== 背號與永久欠番 =====
const NUMBER_POOL = {
  PIT: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 28, 29, 30, ...Array.from({ length: 16 }, (_, i) => 34 + i)],
  BAT: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 22, 23, 24, 25, 26, 27, 31, 32, 33, ...Array.from({ length: 19 }, (_, i) => 50 + i)]
};
const retiredNums = teamId => (state.retiredNumbers || []).filter(r => r.teamId === teamId);

// 原本就在隊上的人優先保留背號；新加入者撞號或撞到欠番就換號
function assignNumbers() {
  if (!state?.teams) return;
  state.teams.forEach(t => {
    const used = new Set(retiredNums(t.id).map(r => r.num));
    const ordered = [...t.players].sort((a, b) => (b.numberTeam === t.id) - (a.numberTeam === t.id));
    ordered.forEach(p => {
      if (!Number.isInteger(p.number) || used.has(p.number)) {
        let free = NUMBER_POOL[p.type].filter(n => !used.has(n));
        if (!free.length) free = Array.from({ length: 200 }, (_, n) => n).filter(n => !used.has(n));
        p.number = pickRandom(free.slice(0, 8));
      }
      used.add(p.number);
      p.numberTeam = t.id;
    });
  });
}

function retireNumber(teamId, num, name) {
  if (!Number.isInteger(num) || retiredNums(teamId).some(r => r.num === num)) return;
  state.retiredNumbers = [...(state.retiredNumbers || []), { teamId, num, name, year: state.year }];
  addNews('永久欠番', `${getTeamById(teamId).short} 將 ${num} 號（${name}）列為永久欠番`);
  saveGameToStorage();
}

function changeNumber(id) {
  const t = getUserTeam(), p = t.players.find(x => x.id === id);
  const raw = document.getElementById('num-input').value, num = Number(raw);
  if (!p || raw === '' || !Number.isInteger(num) || num < 0 || num > 199) return showToast('背號請填 0～199', 'error');
  const holder = t.players.find(x => x !== p && x.number === num);
  if (retiredNums(t.id).some(r => r.num === num)) return showToast(`${num} 號是永久欠番`, 'error');
  if (holder) return showToast(`${num} 號是 ${holder.name} 在用`, 'error');
  p.number = num;
  saveGameToStorage();
  openPlayerModal(id);
}

const saveNumbers = saveGameToStorage;
saveGameToStorage = function (...args) { assignNumbers(); return saveNumbers(...args); };
const enterNumbers = enterGameScreen;
enterGameScreen = function (...args) { assignNumbers(); enterNumbers(...args); };

const cardNumbers = openPlayerModal;
openPlayerModal = function (id) {
  assignNumbers();
  cardNumbers(id);
  const p = state.teams.flatMap(t => t.players).find(x => x.id === id);
  if (!p) return;
  document.getElementById('modal-title').textContent = `球員資料卡｜#${p.number} ${p.name}`;
  if (getUserTeam().players.includes(p)) {
    document.getElementById('modal-body').insertAdjacentHTML('beforeend',
      `<div class="flex items-center gap-2 mt-3 text-sm whitespace-nowrap"><span class="text-slate-400">背號</span>
      <input id="num-input" type="number" min="0" max="199" value="${p.number}" class="w-20 bg-slate-800 border border-slate-600 rounded-lg px-2 py-1 text-white">
      <button onclick="changeNumber('${p.id}')" class="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-black">更改</button></div>`);
  }
};

// 名人堂頁列出欠番，引退球星可在此設定
const historyNumbers = openHistory;
openHistory = function (tab = 'news') {
  historyNumbers(tab);
  if (tab !== 'hall') return;
  const mine = state.userTeamId;
  const pending = (state.hallOfFame || []).map((e, i) => ({ e, i }))
    .filter(({ e }) => e.teamId === mine && Number.isInteger(e.number) && !retiredNums(mine).some(r => r.num === e.number));
  document.getElementById('modal-body').insertAdjacentHTML('beforeend',
    `<div class="mt-3 text-sm"><div class="font-black text-amber-300">永久欠番</div>
    <div class="flex flex-wrap gap-2 mt-1">${retiredNums(mine).map(r => `<span class="whitespace-nowrap bg-slate-800 border border-amber-500/40 rounded-lg px-2 py-1"><b>${r.num}</b> ${r.name}</span>`).join('') || '<span class="text-slate-400">尚無</span>'}</div>
    ${pending.map(({ e, i }) => `<button onclick="retireHall(${i})" class="mt-2 mr-2 px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-black whitespace-nowrap">欠番 ${e.number} 號（${e.name}）</button>`).join('')}</div>`);
};
function retireHall(i) {
  const e = state.hallOfFame[i];
  retireNumber(e.teamId, e.number, e.name);
  openHistory('hall');
}
