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
  const found = findPlayerById(playerId);
  if (!found) return;
  const { player: p, team } = found;

  const tierBadge = p.rosterTier
    ? `<span class="px-2 py-0.5 rounded-md text-xs font-black ${p.rosterTier === '1軍' ? 'bg-emerald-700/80 text-emerald-200 border border-emerald-500/50' : 'bg-slate-700/80 text-slate-300 border border-slate-600'}">${p.rosterTier}</span>`
    : '';

  const historyRows = Array.isArray(p.history) ? p.history : [];
  const cs = p.careerStats || (p.type === 'BAT' ? emptyBatStats() : emptyPitStats());
  const older = { ...cs };
  historyRows.forEach(h => Object.entries(h.stats).forEach(([k, v]) => { older[k] = (older[k] || 0) - v; }));
  const allRows = (older.g > 0 ? [{ year: '更早合計', teamShort: '-', stats: older }] : [])
    .concat(historyRows.map(h => ({ ...h, stats: { ...(p.type === 'BAT' ? emptyBatStats() : emptyPitStats()), ...h.stats } })));

  let abilityGridHtml = '';
  let statsTableHtml = '';

  if (p.type === 'BAT') {
    const s = p.stats || emptyBatStats();
    const m = calcBatMetrics(s);
    const totalAB = (cs.ab || 0) + (s.ab || 0);
    const totalD = (cs.d || 0) + (s.d || 0);
    const totalT = (cs.t || 0) + (s.t || 0);
    const totalH = (cs.h || 0) + (s.h || 0);
    const totalHR = (cs.hr || 0) + (s.hr || 0);
    const totalRBI = (cs.rbi || 0) + (s.rbi || 0);
    const totalSB = (cs.sb || 0) + (s.sb || 0);
    const totalBB = (cs.bb || 0) + (s.bb || 0);
    const totalG = (cs.g || 0) + (s.g || 0);
    const careerAvg = totalAB > 0 ? (totalH / totalAB).toFixed(3).replace(/^0/, '') : '.000';
    const singles = Math.max(0, totalH - totalD - totalT - totalHR);
    const tb = singles + totalD * 2 + totalT * 3 + totalHR * 4;
    const obpDen = totalAB + totalBB;
    const careerOps = obpDen > 0 ? (((totalH + totalBB) / obpDen) + (totalAB > 0 ? tb / totalAB : 0)).toFixed(3).replace(/^0/, '') : '.000';

    abilityGridHtml = `
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-sm">
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">彈道</span>${trajBadgeHtml(p.traj)}</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">巧打</span>${gradeBadgeHtml(p.meet)}</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">力量</span>${gradeBadgeHtml(p.power)}</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">跑力</span>${gradeBadgeHtml(p.speed)}</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">肩力</span>${gradeBadgeHtml(p.arm)}</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">守備</span>${gradeBadgeHtml(p.field)}</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">捕球</span>${gradeBadgeHtml(p.catch)}</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">總評</span><span class="font-black text-yellow-300 text-base tabular-nums">${getPlayerOVR(p)}</span></div>
      </div>`;

    const pastRows = allRows.map(h => {
      const hm = calcBatMetrics(h.stats || emptyBatStats());
      return `<tr class="text-slate-200"><td class="py-2 px-3 font-bold whitespace-nowrap">${h.year}</td><td class="py-2 px-3 text-slate-400 whitespace-nowrap">${h.teamShort || '-'}</td><td class="py-2 px-3 text-right whitespace-nowrap">${h.stats?.g || 0}</td><td class="py-2 px-3 text-right text-emerald-400 font-bold whitespace-nowrap">${hm.avgStr}</td><td class="py-2 px-3 text-right text-orange-400 font-bold whitespace-nowrap">${h.stats?.h || 0}</td><td class="py-2 px-3 text-right text-orange-400 font-bold whitespace-nowrap">${h.stats?.hr || 0}</td><td class="py-2 px-3 text-right whitespace-nowrap">${h.stats?.rbi || 0}</td><td class="py-2 px-3 text-right whitespace-nowrap">${h.stats?.sb || 0}</td><td class="py-2 px-3 text-right whitespace-nowrap">${hm.opsStr}</td></tr>`;
    }).join('');

    statsTableHtml = `
      <div class="stats-scroll overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
        <table class="w-full text-xs sm:text-sm text-left tabular-nums">
          <thead class="bg-slate-900/90 text-slate-400 border-b border-slate-800">
            <tr><th class="py-2 px-3">年度</th><th class="py-2 px-3">球隊</th><th class="py-2 px-3 text-right">出賽</th><th class="py-2 px-3 text-right">打擊率</th><th class="py-2 px-3 text-right">安打</th><th class="py-2 px-3 text-right">全壘打</th><th class="py-2 px-3 text-right">打點</th><th class="py-2 px-3 text-right">盜壘</th><th class="py-2 px-3 text-right">OPS</th></tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${pastRows}
            <tr class="text-white"><td class="py-2 px-3 font-black whitespace-nowrap">${state.year} (本季)</td><td class="py-2 px-3 text-slate-400 whitespace-nowrap">${p.seasonTeam || team.short || team.name}</td><td class="py-2 px-3 text-right whitespace-nowrap">${s.g || 0}</td><td class="py-2 px-3 text-right text-emerald-400 font-bold whitespace-nowrap">${m.avgStr}</td><td class="py-2 px-3 text-right text-orange-400 font-bold whitespace-nowrap">${s.h || 0}</td><td class="py-2 px-3 text-right text-orange-400 font-bold whitespace-nowrap">${s.hr || 0}</td><td class="py-2 px-3 text-right whitespace-nowrap">${s.rbi || 0}</td><td class="py-2 px-3 text-right whitespace-nowrap">${s.sb || 0}</td><td class="py-2 px-3 text-right whitespace-nowrap">${m.opsStr}</td></tr>
            <tr class="bg-slate-900/70 text-amber-300 font-black"><td class="py-2 px-3 whitespace-nowrap">生涯合計</td><td class="py-2 px-3 whitespace-nowrap"></td><td class="py-2 px-3 text-right whitespace-nowrap">${totalG}</td><td class="py-2 px-3 text-right whitespace-nowrap">${careerAvg}</td><td class="py-2 px-3 text-right whitespace-nowrap">${totalH}</td><td class="py-2 px-3 text-right whitespace-nowrap">${totalHR}</td><td class="py-2 px-3 text-right whitespace-nowrap">${totalRBI}</td><td class="py-2 px-3 text-right whitespace-nowrap">${totalSB}</td><td class="py-2 px-3 text-right whitespace-nowrap">${careerOps}</td></tr>
          </tbody>
        </table>
      </div>`;
  } else {
    const s = p.stats || emptyPitStats();
    const m = calcPitMetrics(s);
    const totalG = (cs.g || 0) + (s.g || 0);
    const totalW = (cs.w || 0) + (s.w || 0);
    const totalL = (cs.l || 0) + (s.l || 0);
    const totalHLD = (cs.hld || 0) + (s.hld || 0);
    const totalSV = (cs.sv || 0) + (s.sv || 0);
    const totalOuts = (cs.ipOuts || 0) + (s.ipOuts || 0);
    const totalER = (cs.er || 0) + (s.er || 0);
    const totalH = (cs.h || 0) + (s.h || 0);
    const totalBB = (cs.bb || 0) + (s.bb || 0);
    const totalIP = totalOuts / 3;
    const careerERA = totalIP > 0 ? ((totalER * 9) / totalIP).toFixed(2) : '0.00';
    const careerWHIP = totalIP > 0 ? ((totalH + totalBB) / totalIP).toFixed(2) : '0.00';

    abilityGridHtml = `
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-sm">
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">球速</span><span class="font-black text-rose-300 tabular-nums">${p.velocity} km</span></div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">控球</span>${gradeBadgeHtml(p.control)}</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">體力</span>${gradeBadgeHtml(p.stamina)}</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">變化</span>${gradeBadgeHtml(p.breaking)}</div>
        <div class="bg-slate-950/70 border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-center justify-between"><span class="text-slate-300 font-bold">總評</span><span class="font-black text-yellow-300 text-base tabular-nums">${getPlayerOVR(p)}</span></div>
      </div>`;

    const pastRows = allRows.map(h => {
      const hm = calcPitMetrics(h.stats || emptyPitStats());
      return `<tr class="text-slate-200"><td class="py-2 px-3 font-bold">${h.year}</td><td class="py-2 px-3 text-slate-400">${h.teamShort || '-'}</td><td class="py-2 px-3 text-right">${h.stats?.g || 0}</td><td class="py-2 px-3 text-right">${hm.ipStr}</td><td class="py-2 px-3 text-right text-cyan-400 font-bold">${hm.eraStr}</td><td class="py-2 px-3 text-right">${h.stats?.w || 0}</td><td class="py-2 px-3 text-right">${h.stats?.l || 0}</td><td class="py-2 px-3 text-right">${h.stats?.hld || 0}</td><td class="py-2 px-3 text-right text-pink-400 font-bold">${h.stats?.sv || 0}</td><td class="py-2 px-3 text-right">${hm.whipStr}</td></tr>`;
    }).join('');

    statsTableHtml = `
      <div class="stats-scroll overflow-x-auto rounded-xl border border-slate-800 bg-slate-950/60">
        <table class="w-full text-xs sm:text-sm text-left tabular-nums">
          <thead class="bg-slate-900/90 text-slate-400 border-b border-slate-800">
            <tr><th class="py-2 px-3">年度</th><th class="py-2 px-3">球隊</th><th class="py-2 px-3 text-right">登</th><th class="py-2 px-3 text-right">局數</th><th class="py-2 px-3 text-right">防禦率</th><th class="py-2 px-3 text-right">勝</th><th class="py-2 px-3 text-right">敗</th><th class="py-2 px-3 text-right">中繼</th><th class="py-2 px-3 text-right">救援</th><th class="py-2 px-3 text-right">WHIP</th></tr>
          </thead>
          <tbody class="divide-y divide-slate-800/80">
            ${pastRows}
            <tr class="text-white"><td class="py-2 px-3 font-black">${state.year} (本季)</td><td class="py-2 px-3 text-slate-400">${p.seasonTeam || team.short || team.name}</td><td class="py-2 px-3 text-right">${s.g || 0}</td><td class="py-2 px-3 text-right">${m.ipStr}</td><td class="py-2 px-3 text-right text-cyan-400 font-bold">${m.eraStr}</td><td class="py-2 px-3 text-right">${s.w || 0}</td><td class="py-2 px-3 text-right">${s.l || 0}</td><td class="py-2 px-3 text-right">${s.hld || 0}</td><td class="py-2 px-3 text-right text-pink-400 font-bold">${s.sv || 0}</td><td class="py-2 px-3 text-right">${m.whipStr}</td></tr>
            <tr class="bg-slate-900/70 text-amber-300 font-black"><td class="py-2 px-3">生涯合計</td><td class="py-2 px-3"></td><td class="py-2 px-3 text-right">${totalG}</td><td class="py-2 px-3 text-right">${formatIP(totalOuts)}</td><td class="py-2 px-3 text-right">${careerERA}</td><td class="py-2 px-3 text-right">${totalW}</td><td class="py-2 px-3 text-right">${totalL}</td><td class="py-2 px-3 text-right">${totalHLD}</td><td class="py-2 px-3 text-right">${totalSV}</td><td class="py-2 px-3 text-right">${careerWHIP}</td></tr>
          </tbody>
        </table>
      </div>`;
  }

  const body = `
    <div class="space-y-4">
      <div class="bg-slate-950/70 border border-slate-800 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-3">
        <div class="space-y-1 min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-xl font-black text-white">${p.name}</span>
            <span class="px-2 py-0.5 rounded-md text-xs font-black bg-slate-800 text-slate-200 border border-slate-600">${p.type === 'PIT' ? getPitcherRoleLabel(p) : getUniquePosLabels(p).join('/')}</span>
            ${tierBadge}
          </div>
          <div class="text-xs text-slate-400">所屬：${team.name} · ${p.age}歲 · 成長：${p.growth}</div>
        </div>
        <div class="text-right flex-shrink-0">
          <div class="text-xs text-slate-400">年薪</div>
          <div class="text-xl font-black text-amber-300 tabular-nums">${formatMoney(p.salary)} 萬</div>
        </div>
      </div>
      <div class="space-y-2">
        <div class="text-sm font-black text-white flex items-center gap-1.5"><span>📊</span><span>能力數值</span></div>
        ${abilityGridHtml}
      </div>
      <div class="space-y-2">
        <div class="text-sm font-black text-white flex items-center gap-1.5"><span>📜</span><span>歷年成績與生涯統計</span></div>
        ${(p.awards || []).length ? `<div class="flex flex-wrap gap-1.5">${p.awards.map(a => `<span class="text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 rounded px-2 py-0.5">${a.year} ${a.name}</span>`).join('')}</div>` : ''}
        ${statsTableHtml}
      </div>
    </div>`;

  openModal(
    `球員卡 | ${p.name}`,
    body,
    `<button onclick="closeModal()" class="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700">關閉</button>`
  );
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
// 修復舊版 FA 簽約造成的重複球員與遺失的當季成績
function repairRoster() {
  state.teams.forEach(t => {
    const byId = new Map(t.players.map(p => [p.id, p]));
    t.players = [...byId.values()];
  });
  const os = state.offseason;
  if (!os) return;
  if (Array.isArray(os.trainingOrderIds)) os.trainingOrderIds = [...new Set(os.trainingOrderIds)];
  // 依 FA／戰力外紀錄，把成績的球隊改回原球隊
  const players = state.teams.flatMap(t => t.players);
  const offseason = Object.entries(PHASES).some(([k, v]) => k.startsWith('OFF') && v === state.phase);
  (os.faPool || []).filter(f => f.signed).forEach(f => {
    const p = players.find(x => x.id === f.player.id);
    const orig = getTeamById(f.origTeamId)?.short;
    if (!p || !orig) return;
    if (offseason) {
      p.seasonTeam = orig;
      if (!p.stats?.g && f.player.stats?.g) p.stats = { ...f.player.stats };
    } else {
      const last = (p.history || []).find(h => h.year === state.year - 1);
      if (last) last.teamShort = orig;
    }
  });
  if (offseason) players.forEach(p => {
    if (!p.seasonTeam && p.prevTeamId) p.seasonTeam = getTeamById(p.prevTeamId)?.short;
  });
}

function loadGameFromStorage() {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!data || !Array.isArray(data.teams)) throw new Error('bad save');
    state = data;
    repairRoster();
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
