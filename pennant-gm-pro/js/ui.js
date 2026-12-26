function openModal(title, bodyHtml, footerHtml = '') {
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHtml;
  document.getElementById('modal-footer').innerHTML = footerHtml || `<button onclick="closeModal()" class="btn-primary text-xs font-black px-4 py-2 rounded-lg">關閉</button>`;
  const ov = document.getElementById('modal-overlay');
  ov.classList.remove('hidden'); ov.classList.add('flex');
}
function closeModal() {
  const ov = document.getElementById('modal-overlay');
  ov.classList.add('hidden'); ov.classList.remove('flex');
}
function openPlayerModal(playerId) {
  const found = findPlayerById(playerId); if (!found) return;
  const { player: p, team } = found;
  const body = p.type === 'BAT'
    ? `<div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div><div class="text-xl font-black text-white">${p.name}</div><div class="text-xs text-slate-400">${team.name} · ${p.age}歲 · ${getUniquePosLabels(p).join('/')} · 成長：${p.growth}</div></div>
          <div class="text-right"><div class="text-xs text-slate-400">年薪</div><div class="text-lg font-black text-amber-300 tabular-nums">${formatMoney(p.salary)} 萬</div></div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">彈道</span>${trajBadgeHtml(p.traj)}</div>
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">巧打</span>${gradeBadgeHtml(p.meet)}</div>
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">力量</span>${gradeBadgeHtml(p.power)}</div>
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">跑力</span>${gradeBadgeHtml(p.speed)}</div>
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">肩力</span>${gradeBadgeHtml(p.arm)}</div>
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">守備</span>${gradeBadgeHtml(p.field)}</div>
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">捕球</span>${gradeBadgeHtml(p.catch)}</div>
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">總評</span><span class="font-black text-yellow-300 text-sm">${getPlayerOVR(p)}</span></div>
        </div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-xs tabular-nums">
          <div class="font-black text-slate-300 mb-1">本季成績</div>
          <div class="text-emerald-300 font-bold">${getPlayerStatSummary(p)}</div>
        </div>
      </div>`
    : `<div class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div><div class="text-xl font-black text-white">${p.name}</div><div class="text-xs text-slate-400">${team.name} · ${p.age}歲 · ${getPitcherRoleLabel(p)} · 成長：${p.growth}</div></div>
          <div class="text-right"><div class="text-xs text-slate-400">年薪</div><div class="text-lg font-black text-amber-300 tabular-nums">${formatMoney(p.salary)} 萬</div></div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">球速</span><span class="font-black text-rose-300">${p.velocity} km/h</span></div>
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">控球</span>${gradeBadgeHtml(p.control)}</div>
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">體力</span>${gradeBadgeHtml(p.stamina)}</div>
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">變化</span>${gradeBadgeHtml(p.breaking)}</div>
          <div class="bg-slate-800/80 p-2 rounded-lg flex items-center justify-between"><span class="text-slate-400">總評</span><span class="font-black text-yellow-300 text-sm">${getPlayerOVR(p)}</span></div>
        </div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl p-3 text-xs tabular-nums">
          <div class="font-black text-slate-300 mb-1">本季成績</div>
          <div class="text-cyan-300 font-bold">${getPlayerStatSummary(p)}</div>
        </div>
      </div>`;
  openModal(`球員資料卡｜${p.name}`, body);
}

function openBoxScoreModal(logIdx) {
  const l = state.logs[logIdx]; if (!l || !l.box) return;
  const b = l.box;
  openModal(
    `📊 Box Score｜${b.awayName} vs ${b.homeName}`,
    `<div class="space-y-3 text-xs sm:text-sm tabular-nums">
      <div class="flex items-center justify-between bg-slate-800 rounded-xl p-4 font-black text-base">
        <div>${b.awayName}</div>
        <div class="text-2xl text-yellow-300">${b.awayScore} : ${b.homeScore}</div>
        <div>${b.homeName}</div>
      </div>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5"><span class="text-slate-400">先發：</span>${b.awaySP} vs ${b.homeSP}</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5"><span class="text-slate-400">局數：</span>${b.innings} 局</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5"><span class="text-slate-400">勝投：</span><span class="text-emerald-400 font-bold">${b.winPitcher}</span></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5"><span class="text-slate-400">敗投：</span><span class="text-red-400 font-bold">${b.losePitcher}</span></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5"><span class="text-slate-400">救援：</span><span class="text-pink-400 font-bold">${b.savePitcher}</span></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5"><span class="text-slate-400">中繼：</span>${(b.holdPitchers || []).join('、') || '-'}</div>
      </div>
      <div class="bg-slate-950/70 border border-slate-800 rounded-lg p-2.5 text-xs"><span class="text-slate-400">全壘打：</span>${(b.homeRuns || []).join('、') || '無'}</div>
    </div>`
  );
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  const cls = type === 'success' ? 'bg-emerald-900/95 border-emerald-500 text-emerald-100'
    : type === 'error' ? 'bg-red-900/95 border-red-500 text-red-100'
    : 'bg-slate-900/95 border-blue-500 text-blue-100';
  el.className = `${cls} border px-4 py-2.5 rounded-xl shadow-2xl text-xs font-bold fade-in`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity 0.25s'; setTimeout(() => el.remove(), 260); }, 2800);
}

function switchTab(tab) {
  currentTab = tab;
  ['schedule', 'lineup', 'pitching', 'stats', 'finance', 'offseason'].forEach(k => {
    document.getElementById(`view-${k}`).classList.toggle('hidden', k !== tab);
    document.getElementById(`tab-${k}`).classList.toggle('active', k === tab);
  });
  renderAll();
}

function renderHeader() {
  const t = getUserTeam();
  document.getElementById('hdr-year').textContent = state.year;
  document.getElementById('hdr-phase').textContent = state.phase;
  document.getElementById('hdr-team-dot').style.background = t.color;
  document.getElementById('hdr-team-name').textContent = t.name;
  document.getElementById('hdr-record').textContent = `${t.wins}勝${t.losses}敗${t.ties}和`;
  const rank = getStandings(t.league).findIndex(x => x.id === t.id) + 1;
  document.getElementById('hdr-rank').textContent = `第 ${rank} 名`;
  document.getElementById('hdr-funds').textContent = formatMoney(t.funds);

  const isRegular = state.phase === PHASES.REGULAR;
  document.getElementById('sim-buttons-group').classList.toggle('hidden', !isRegular);
  document.getElementById('hdr-advance-btn').classList.toggle('hidden', isRegular);
  document.getElementById('budget-warning').classList.toggle('hidden', t.funds >= 10000);

  const injured = t.players.filter(p => p.injuryDays > 0);
  const injBox = document.getElementById('injury-warning');
  if (injured.length > 0 && isRegular) {
    injBox.classList.remove('hidden');
    document.getElementById('injury-warning-text').textContent = `⚠️ 目前有 ${injured.length} 名球員受傷休養中：${injured.slice(0, 3).map(p => `${p.name}(${p.injuryDays}天)`).join('、')}`;
  } else {
    injBox.classList.add('hidden');
  }
}

function renderAll() {
  if (!state) return;
  renderHeader();
  if (currentTab === 'schedule') renderScheduleAndStandings();
  else if (currentTab === 'lineup') renderLineup();
  else if (currentTab === 'pitching') renderPitching();
  else if (currentTab === 'stats') renderStats();
  else if (currentTab === 'finance') renderFinance();
  else if (currentTab === 'offseason') renderOffseason();
}

function saveGameToStorage(notify = false) {
  try {
    if (!state) return;
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    window.onLocalSave?.();
    if (notify) showToast('已手動儲存進度 💾', 'success');
  } catch (e) {
    if (notify) showToast('存檔失敗（可能空間不足）', 'error');
  }
}
function loadGameFromStorage() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!data || !Array.isArray(data.teams)) throw new Error('bad save');
    state = data;
    pendingLotteryState = null;
    selectedSwapSlot = null;
    resetUsedNames();
    currentTab = 'schedule';
    enterGameScreen();
    switchTab('schedule');
  } catch (e) {
    console.error(e);
    showToast('讀取存檔失敗', 'error');
  }
}

function resetToSetupScreen() {
  pendingLotteryState = null;
  currentTab = 'schedule';
  const lotteryOv = document.getElementById('lottery-overlay');
  if (lotteryOv) { lotteryOv.classList.add('hidden'); lotteryOv.classList.remove('flex'); }
  closeModal();
  ['schedule', 'lineup', 'pitching', 'stats', 'finance', 'offseason'].forEach(k => {
    const el = document.getElementById(`view-${k}`);
    if (el) el.innerHTML = '';
    const tab = document.getElementById(`tab-${k}`);
    if (tab) tab.classList.toggle('active', k === 'schedule');
  });
  if (state) {
    state.offseason = {
      draftPool: [], draftOrder: [], draftRound: 1, draftPickIdx: 0,
      draftRound1Pending: [], draftRound1Sub: 1, draftRound1Picks: {},
      draftLotteryLogs: [], draftResults: {}, draftPassedTeams: [],
      faPool: [], releasedPool: [], userReleasedIds: [], retiredByTeam: {},
      trainingOrderIds: [], summaryReport: null, trainingPoints: {}, pendingTraining: {}
    };
  }
  document.getElementById('game-screen').classList.add('hidden');
  document.getElementById('setup-screen').classList.remove('hidden');
}

function confirmResetGame() {
  openModal(
    '返回開局畫面',
    '<p class="text-sm text-slate-300">確定要返回開局畫面嗎？（目前的存檔仍會保留，除非你開始全新賽季）</p>',
    `<button onclick="closeModal()" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold">取消</button>
     <button onclick="resetToSetupScreen()" class="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-black">確定返回</button>`
  );
}

window.addEventListener('DOMContentLoaded', () => {
  applyUIMode(getPreferredUIMode(), false);
  document.getElementById('modal-close').addEventListener('click', closeModal);
  document.getElementById('modal-overlay').addEventListener('click', (e) => {
    if (e.target.id === 'modal-overlay') closeModal();
  });
  renderTeamSelectGrid();
  if (localStorage.getItem(SAVE_KEY)) {
    document.getElementById('continue-save-box').classList.remove('hidden');
  }
});
