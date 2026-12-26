function setupOffseasonFANotice() {
  state.phase = PHASES.OFF_FA_NOTICE;
  const os = state.offseason;
  os.releasedPool = []; os.userReleasedIds = []; os.retiredByTeam = {}; os.faPool = []; os.trainingPoints = {}; os.pendingTraining = {};
  state.teams.forEach(t => {
    os.retiredByTeam[t.id] = [];
    t.players.forEach(p => {
      if (p.serviceYears >= 7 && Math.random() < 0.35) {
        const ovr = getPlayerOVR(p), faRank = ovr >= 76 ? 'A' : (ovr >= 60 ? 'B' : 'C');
        os.faPool.push({ player: JSON.parse(JSON.stringify(p)), origTeamId: t.id, origTeamName: t.name, faRank, askSalary: Math.max(500, Math.round(p.salary * 1.15)), compMoney: faRank === 'A' ? Math.round(p.salary * 0.8) : (faRank === 'B' ? Math.round(p.salary * 0.5) : 0), signed: false });
      }
    });
  });
  switchTab('offseason');
}

function advanceOffseasonPhase() {
  if (state.phase === PHASES.PLAYOFF_FIRST || state.phase === PHASES.PLAYOFF_FINAL || state.phase === PHASES.CHAMPIONSHIP) {
    const pf = state.playoffs;
    const keys = state.phase === PHASES.PLAYOFF_FIRST ? ['centralFirst', 'pacificFirst']
      : state.phase === PHASES.PLAYOFF_FINAL ? ['centralFinal', 'pacificFinal']
      : ['championship'];
    let playedAny = false;
    keys.forEach(k => {
      const s = pf[k];
      if (s && !s.winnerId) {
        while (!s.winnerId) playNextPlayoffGame(k);
        playedAny = true;
      }
    });
    if (!playedAny) checkPlayoffProgression();
    saveGameToStorage(false);
    renderAll();
    return;
  }
  if (state.phase === PHASES.OFF_FA_NOTICE) { state.phase = PHASES.OFF_CONTRACT_RELEASE; processRetirementsAndAIReleases(); }
  else if (state.phase === PHASES.OFF_CONTRACT_RELEASE) setupDraftPhase();
  else if (state.phase === PHASES.OFF_DRAFT) state.phase = PHASES.OFF_FA;
  else if (state.phase === PHASES.OFF_FA) { processAIFASigning(); state.phase = PHASES.OFF_CLAIMS; }
  else if (state.phase === PHASES.OFF_CLAIMS) { processAIClaims(); setupOffseasonTraining(); state.phase = PHASES.OFF_TRAINING; }
  else if (state.phase === PHASES.OFF_TRAINING) {
    const pend = getTotalPendingTrainingStats();
    if (pend.points > 0) {
      showToast(`尚有 ${pend.points} 點訓練分配未送出！請先點擊「確定送出訓練結果」或「全部取消」。`, 'error');
      switchTab('offseason');
      return;
    }
    startNextSeason();
    return;
  }
  saveGameToStorage(false); renderAll();
}

function processRetirementsAndAIReleases() {
  const os = state.offseason;
  state.teams.forEach(t => {
    const keep = [];
    t.players.forEach(p => {
      const peak = GROWTH_PEAK_AGE[p.growth] || GROWTH_PEAK_AGE['普通'];
      if (p.age >= 33 && Math.random() < (p.age >= peak.retire ? 0.65 : (p.age >= peak.retire - 2 ? 0.18 : 0.01))) {
        updateTeamRecordsWithPlayer(t, p, state.year);
        os.retiredByTeam[t.id].push({ name: p.name, age: p.age, pos: p.pos });
      } else keep.push(p);
    });
    t.players = keep;
    if (t.id !== state.userTeamId) {
      [...t.players].sort((a, b) => getPlayerOVR(a) - getPlayerOVR(b)).slice(0, 2).forEach(p => {
        updateTeamRecordsWithPlayer(t, p, state.year);
        t.players = t.players.filter(x => x.id !== p.id);
        os.releasedPool.push({ ...JSON.parse(JSON.stringify(p)), prevTeamId: t.id, prevTeamName: t.name, askSalary: Math.max(400, Math.round(p.salary * 0.6)) });
      });
    }
  });
}

function userReleasePlayer(playerId) {
  const team = getUserTeam();
  if (team.players.length <= 24) { showToast('球隊人數不能少於 24 人', 'error'); return; }
  const p = team.players.find(x => x.id === playerId); if (!p) return;
  updateTeamRecordsWithPlayer(team, p, state.year);
  team.players = team.players.filter(x => x.id !== playerId);
  if (!Array.isArray(state.offseason.userReleasedIds)) state.offseason.userReleasedIds = [];
  state.offseason.userReleasedIds.push(playerId);
  state.offseason.releasedPool.push({ ...JSON.parse(JSON.stringify(p)), prevTeamId: team.id, prevTeamName: team.name, askSalary: Math.max(400, Math.round(p.salary * 0.6)) });
  saveGameToStorage(false);
  renderAll();
}

function adjustUserSalary(playerId, delta) {
  const team = getUserTeam(), p = team.players.find(x => x.id === playerId); if (!p) return;
  const nextSal = Math.max(400, p.salary + delta), diff = nextSal - p.salary;
  if (diff > 0 && team.funds < diff) { showToast('資金不足', 'error'); return; }
  p.salary = nextSal; team.funds -= diff; saveGameToStorage(false); renderAll();
}

function evaluateSalaryBySeasonStats(p) {
  const ovr = getPlayerOVR(p);
  const base = Math.max(400, Math.round(Math.pow(ovr / 42, 3.2) * 1200));
  if (p.type === 'BAT') {
    const s = p.stats || emptyBatStats();
    const m = calcBatMetrics(s);
    const paFactor = clamp((s.pa || 0) / 350, 0.25, 1.35);
    const opsBonus = (m.ops - 0.68) * 18000 * paFactor;
    const hrBonus = (s.hr || 0) * 160 + (s.rbi || 0) * 35 + (s.sb || 0) * 50;
    const suggested = Math.max(400, Math.round((base * 0.55 + opsBonus + hrBonus) / 100) * 100);
    let verdict = '普通';
    if ((s.pa || 0) < 40) verdict = '樣本不足';
    else if (m.ops >= 0.900 || (s.hr || 0) >= 25) verdict = 'MVP級';
    else if (m.ops >= 0.780 || (s.hr || 0) >= 12) verdict = '主力表現';
    else if (m.ops < 0.600) verdict = '低迷';
    return {
      summary: `${s.g || 0}場 · ${m.avgStr} · ${s.hr || 0}轟 · ${s.rbi || 0}打點 · 攻擊指數 ${m.opsStr}`,
      suggested,
      verdict
    };
  }
  const s = p.stats || emptyPitStats();
  const m = calcPitMetrics(s);
  const ipFactor = clamp(m.ip / 90, 0.2, 1.35);
  const eraDelta = m.ip >= 15 ? (3.60 - m.era) * 3200 * ipFactor : 0;
  const roleBonus = (s.w || 0) * 280 + (s.sv || 0) * 360 + (s.hld || 0) * 200;
  const suggested = Math.max(400, Math.round((base * 0.55 + eraDelta + roleBonus) / 100) * 100);
  let verdict = '普通';
  if (s.ipOuts < 18) verdict = '樣本不足';
  else if ((m.era <= 2.30 && m.ip >= 60) || (s.sv || 0) >= 25) verdict = '王牌/守護神';
  else if (m.era <= 3.40 || (s.hld || 0) >= 15) verdict = '稱職輪值/牛棚';
  else if (m.era >= 5.00) verdict = '偏高';
  return {
    summary: `${s.g || 0}登 · 防禦率 ${m.eraStr} · ${s.w || 0}勝${s.l || 0}敗 · 中繼 ${s.hld || 0} · 救援 ${s.sv || 0}`,
    suggested,
    verdict
  };
}

function applySuggestedSalary(playerId) {
  const team = getUserTeam(), p = team.players.find(x => x.id === playerId); if (!p) return;
  const ev = evaluateSalaryBySeasonStats(p);
  const diff = ev.suggested - p.salary;
  if (diff > 0 && team.funds < diff) { showToast('資金不足，無法套用建議年薪', 'error'); return; }
  p.salary = ev.suggested;
  team.funds -= diff;
  showToast(`已依 ${state.year} 成績更新 ${p.name} 年薪為 ${formatMoney(p.salary)} 萬`, 'success');
  saveGameToStorage(false);
  renderAll();
}

function getBatchSalaryPlan(scope = batchSalaryScope) {
  const team = getUserTeam();
  const changes = [];
  let totalDelta = 0;
  team.players.forEach(p => {
    const ev = evaluateSalaryBySeasonStats(p);
    const diff = ev.suggested - p.salary;
    if (diff === 0) return;
    if (scope === 'RAISE' && diff <= 0) return;
    if (scope === 'CUT' && diff >= 0) return;
    changes.push({ player: p, oldSalary: p.salary, newSalary: ev.suggested, diff, verdict: ev.verdict });
    totalDelta += diff;
  });
  return { changes, totalDelta, scope };
}

function setBatchSalaryScope(scope) {
  batchSalaryScope = scope;
  renderOffseason();
}

function openBatchSalaryModal() {
  const team = getUserTeam();
  const plan = getBatchSalaryPlan(batchSalaryScope);
  if (plan.changes.length === 0) {
    showToast('目前篩選條件下沒有需要調整年薪的球員', 'info');
    return;
  }
  const scopeLabel = batchSalaryScope === 'RAISE' ? '僅套用加薪' : batchSalaryScope === 'CUT' ? '僅套用減薪' : '全部套用';
  const netText = plan.totalDelta > 0 ? `<span class="text-red-400">支出 ${formatMoney(plan.totalDelta)} 萬</span>` : `<span class="text-emerald-400">節省 ${formatMoney(Math.abs(plan.totalDelta))} 萬</span>`;
  const enough = team.funds >= plan.totalDelta;
  const rowsHtml = plan.changes.slice(0, 40).map(c => `
    <tr>
      <td class="p-1.5 font-bold text-white">${c.player.name}</td>
      <td class="p-1.5 text-right text-slate-300">${formatMoney(c.oldSalary)}萬</td>
      <td class="p-1.5 text-right font-black text-cyan-300">${formatMoney(c.newSalary)}萬</td>
      <td class="p-1.5 text-right font-black ${c.diff > 0 ? 'text-red-400' : 'text-emerald-400'}">${c.diff > 0 ? '+' : ''}${formatMoney(c.diff)}萬</td>
    </tr>`).join('');
  openModal(
    `⚡ 一鍵套用建議年薪確認（${scopeLabel}）`,
    `<div class="space-y-3 text-xs sm:text-sm">
      <div class="bg-slate-800/80 border border-slate-700 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 tabular-nums">
        <div>影響人數：<span class="font-black text-white">${plan.changes.length}</span> 人</div>
        <div>資金淨變動：${netText}</div>
        <div>套用後資金：<span class="font-black ${enough ? 'text-amber-300' : 'text-red-400'}">${formatMoney(team.funds - plan.totalDelta)} 萬</span></div>
      </div>
      ${!enough ? `<div class="bg-red-950/80 border border-red-500 text-red-200 rounded-lg p-2.5 font-bold">⚠️ 目前資金不足以負擔本次淨加薪支出！請改選「僅套用減薪」或先釋出球員。</div>` : ''}
      <div class="max-h-72 overflow-y-auto border border-slate-700 rounded-lg">
        <table class="w-full text-xs text-left tabular-nums">
          <thead class="bg-slate-800 text-slate-400 sticky top-0"><tr><th class="p-1.5">球員</th><th class="p-1.5 text-right">原年薪</th><th class="p-1.5 text-right">建議年薪</th><th class="p-1.5 text-right">差額</th></tr></thead>
          <tbody class="divide-y divide-slate-800">${rowsHtml}</tbody>
        </table>
      </div>
    </div>`,
    `<button onclick="closeModal()" class="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold">取消</button>
     ${enough ? `<button onclick="confirmBatchSuggestedSalary()" class="btn-gold px-4 py-2 rounded-lg text-xs font-black">✅ 確認套用（${plan.changes.length} 人）</button>` : ''}`
  );
}

function confirmBatchSuggestedSalary() {
  const team = getUserTeam();
  const plan = getBatchSalaryPlan(batchSalaryScope);
  if (team.funds < plan.totalDelta) {
    showToast('資金不足，無法批次套用', 'error');
    closeModal();
    return;
  }
  plan.changes.forEach(c => { c.player.salary = c.newSalary; });
  team.funds -= plan.totalDelta;
  closeModal();
  showToast(`已批次更新 ${plan.changes.length} 名球員年薪！（資金淨變動 ${plan.totalDelta > 0 ? '-' : '+'}${formatMoney(Math.abs(plan.totalDelta))} 萬）`, 'success');
  saveGameToStorage(false);
  renderAll();
}

function setupDraftPhase() {
  state.phase = PHASES.OFF_DRAFT;
  const order = [...state.teams].sort((a, b) => {
    const pcta = (a.wins + a.losses) ? a.wins / (a.wins + a.losses) : 0.5;
    const pctb = (b.wins + b.losses) ? b.wins / (b.wins + b.losses) : 0.5;
    return pcta - pctb;
  }).map(t => t.id);

  const origins = [
    { label: '高校生', minAge: 18, maxAge: 18 },
    { label: '大學生', minAge: 21, maxAge: 22 },
    { label: '社會人', minAge: 23, maxAge: 27 }
  ];
  const regions = ['東京', '大阪', '愛知', '神奈川', '兵庫', '福岡', '北海道', '廣島', '宮城', '千葉', '埼玉', '靜岡', '岡山', '山梨', '大分', '和歌山', '青森', '石川', '新潟', '岐阜', '島根'];

  const poolCount = Math.max(85, state.teams.length * 10 + 15);
  const pool = [];
  const hasGenius = Math.random() < 0.30;
  const geniusIdx = hasGenius ? randInt(0, poolCount - 1) : -1;

  for (let i = 0; i < poolCount; i++) {
    const og = pickRandom(origins);
    let tier = 'ROOKIE';
    if (i === geniusIdx) tier = 'GENIUS';
    else if (og.label === '社會人') tier = Math.random() < 0.55 ? 'ROOKIE_READY' : 'ROOKIE';
    else if (og.label === '大學生') tier = Math.random() < 0.30 ? 'ROOKIE_READY' : 'ROOKIE';
    else tier = Math.random() < 0.12 ? 'ROOKIE_READY' : 'ROOKIE';

    const p = generatePlayer(i % 2 === 0 ? 'BAT' : 'PIT', tier, null, randInt(og.minAge, og.maxAge));
    p.rosterTier = '2軍'; p.draftedBy = null; p.draftedRound = null;
    p.origin = og.label; p.region = pickRandom(regions);
    p.isGenius = (tier === 'GENIUS');
    p.signBonus = Math.max(1500, Math.round(getPlayerOVR(p) * (p.isGenius ? 150 : randInt(60, 110))));
    pool.push(p);
  }
  pool.sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));

  state.offseason.draftOrder = order;
  state.offseason.draftRound = 1;
  state.offseason.draftPickIdx = 0;
  state.offseason.draftRound1Pending = [...order];
  state.offseason.draftRound1Sub = 1;
  state.offseason.draftRound1Picks = {};
  state.offseason.draftLotteryLogs = [];
  state.offseason.draftResults = Object.fromEntries(state.teams.map(t => [t.id, []]));
  state.offseason.draftPassedTeams = [];
  state.offseason.draftPool = pool;
  draftSelectedId = pool[0] ? pool[0].id : null;
  draftFilterPos = 'ALL';
  draftSortKey = 'ovr';
}

function getCurrentSnakeOrder(round) {
  return round % 2 === 0 ? state.offseason.draftOrder : [...state.offseason.draftOrder].reverse();
}
function isTeamDraftDone(teamId) {
  const os = state.offseason;
  return (os.draftPassedTeams || []).includes(teamId) || (os.draftResults[teamId] || []).length >= 10;
}
function advanceSnakeToUserTurn() {
  const os = state.offseason;
  if (os.draftRound < 2) return;
  let safety = 0;
  while (os.draftRound <= 10 && safety < 200) {
    safety++;
    const order = getCurrentSnakeOrder(os.draftRound);
    if (order.filter(tid => !isTeamDraftDone(tid)).length === 0) { os.draftRound = 11; break; }
    if (os.draftPickIdx >= order.length) { os.draftPickIdx = 0; os.draftRound++; continue; }
    const tid = order[os.draftPickIdx];
    if (isTeamDraftDone(tid)) { os.draftPickIdx++; continue; }
    if (tid === state.userTeamId) break;
    const aiTeam = getTeamById(tid);
    const avail = os.draftPool.filter(p => !p.draftedBy);
    if (!avail.length || !canAddPlayerToTeam(aiTeam, 1) || aiTeam.funds < 2000) {
      if (!os.draftPassedTeams.includes(tid)) os.draftPassedTeams.push(tid);
      os.draftPickIdx++; continue;
    }
    const pick = pickRandom(avail.slice(0, Math.min(6, avail.length)));
    if (pick) {
      pick.draftedBy = tid; pick.draftedRound = os.draftRound;
      aiTeam.players.push(JSON.parse(JSON.stringify(pick)));
      aiTeam.funds -= Math.min(aiTeam.funds, pick.salary + Math.round(pick.signBonus * 0.2));
      os.draftResults[tid].push({ round: os.draftRound, name: pick.name, pos: pick.pos, ovr: getPlayerOVR(pick), note: `第${os.draftRound}輪` });
    }
    os.draftPickIdx++;
  }
}

function openDraftLotteryModal(targetPlayer, contendingTeamIds, nextPendingBase, roundLogsBase) {
  const envelopeCount = contendingTeamIds.length;
  const winIndex = randInt(0, envelopeCount - 1);
  pendingLotteryState = {
    targetPlayer, contendingTeamIds, nextPendingBase, roundLogsBase,
    winIndex, opened: false, chosenIdx: null, userWon: false, winnerTeamId: null
  };
  renderLotteryModal();
  const ov = document.getElementById('lottery-overlay');
  ov.classList.remove('hidden');
  ov.classList.add('flex');
}

function renderLotteryModal() {
  if (!pendingLotteryState) return;
  const ls = pendingLotteryState;
  const p = ls.targetPlayer;
  const teamNames = ls.contendingTeamIds.map(id => getTeamById(id)?.name || '').join('、');
  document.getElementById('lottery-title').textContent = `✉️ 第一輪交涉權抽籤｜${p.name}`;
  document.getElementById('lottery-subtitle').textContent = `共 ${ls.contendingTeamIds.length} 隊重複指名：${teamNames}`;

  const envHtml = Array.from({ length: ls.contendingTeamIds.length }).map((_, idx) => {
    const isWin = idx === ls.winIndex;
    if (!ls.opened) {
      return `
        <button onclick="pickDraftEnvelope(${idx})" class="draft-envelope w-24 h-32 sm:w-32 sm:h-40 flex flex-col items-center justify-center p-2 sm:p-3">
          <div class="text-3xl sm:text-4xl mb-1 sm:mb-2">✉️</div>
          <div class="font-black text-xs sm:text-sm tracking-widest">第 ${idx + 1} 封</div>
          <div class="text-[10px] sm:text-[11px] font-bold opacity-80 mt-0.5 sm:mt-1">點擊抽籤</div>
        </button>`;
    }
    if (isWin) {
      return `
        <div class="draft-envelope draft-envelope-win w-24 h-32 sm:w-32 sm:h-40 flex flex-col items-center justify-center p-2 sm:p-3">
          <div class="text-3xl sm:text-4xl mb-1">🎉</div>
          <div class="font-black text-xs sm:text-sm tracking-wider">交涉權獲得</div>
          <div class="text-[10px] sm:text-[11px] font-black mt-1 bg-black/25 px-1.5 sm:px-2 py-0.5 rounded">${idx === ls.chosenIdx ? '你抽中了！' : '中籤信封'}</div>
        </div>`;
    }
    return `
      <div class="draft-envelope draft-envelope-lose w-24 h-32 sm:w-32 sm:h-40 flex flex-col items-center justify-center p-2 sm:p-3">
        <div class="text-2xl sm:text-3xl mb-1">⬜</div>
        <div class="font-black text-xs sm:text-sm">空白</div>
        <div class="text-[10px] sm:text-[11px] font-bold mt-1">${idx === ls.chosenIdx ? '你抽到空白' : '未中籤'}</div>
      </div>`;
  }).join('');

  let resultBanner = `<div class="text-center text-sm text-amber-200 font-bold">請親手點擊一個信封，決定 <span class="text-white font-black">${p.name}</span> 的交涉權歸屬！</div>`;
  if (ls.opened) {
    const wt = getTeamById(ls.winnerTeamId);
    resultBanner = ls.userWon
      ? `<div class="bg-emerald-950/80 border border-emerald-500 text-emerald-200 rounded-xl p-3 text-center font-black text-sm sm:text-base">🎊 恭喜！你抽中了「交涉權獲得」，成功獲得 ${p.name}！</div>`
      : `<div class="bg-red-950/80 border border-red-500 text-red-200 rounded-xl p-3 text-center font-black text-sm sm:text-base">😢 遺憾抽到空白！交涉權由 <span class="text-yellow-300">${wt ? wt.name : '其他球團'}</span> 獲得，請進行再指名。</div>`;
  }

  document.getElementById('lottery-body').innerHTML = `${resultBanner}<div class="flex flex-wrap items-center justify-center gap-3 sm:gap-4 py-2">${envHtml}</div>`;
  document.getElementById('lottery-footer').innerHTML = ls.opened
    ? `<button onclick="finalizeDraftLottery()" class="btn-gold font-black px-6 py-2.5 rounded-xl text-sm shadow-lg">確認結果並繼續選秀 ▶</button>`
    : `<span class="text-xs text-slate-400 font-bold py-2">內含 1 封「中籤」與 ${ls.contendingTeamIds.length - 1} 封「空白」</span>`;
}

function pickDraftEnvelope(idx) {
  if (!pendingLotteryState || pendingLotteryState.opened) return;
  const ls = pendingLotteryState;
  ls.opened = true;
  ls.chosenIdx = idx;
  ls.userWon = (idx === ls.winIndex);
  ls.winnerTeamId = ls.userWon ? state.userTeamId : pickRandom(ls.contendingTeamIds.filter(id => id !== state.userTeamId));
  renderLotteryModal();
}

function finalizeDraftLottery() {
  if (!pendingLotteryState || !pendingLotteryState.opened) return;
  const os = state.offseason;
  const t = getUserTeam();
  const ls = pendingLotteryState;
  const ov = document.getElementById('lottery-overlay');
  ov.classList.add('hidden');
  ov.classList.remove('flex');

  const tp = ls.targetPlayer, winTid = ls.winnerTeamId, wt = getTeamById(winTid);
  const nextPending = [...ls.nextPendingBase], roundLogs = [...ls.roundLogsBase];
  if (wt && canAddPlayerToTeam(wt, 1)) {
    tp.draftedBy = winTid; tp.draftedRound = 1;
    wt.players.push(JSON.parse(JSON.stringify(tp)));
    if (winTid === t.id) wt.funds -= Math.min(wt.funds, tp.salary + Math.round((tp.signBonus || 0) * 0.2));
    os.draftResults[winTid].push({ round: 1, name: tp.name, pos: tp.pos, ovr: getPlayerOVR(tp), note: `抽中(${ls.contendingTeamIds.length}搶1)` });
    roundLogs.unshift(`🎲 ${tp.name} → ${wt.name} 中籤！`);
  }
  ls.contendingTeamIds.filter(id => id !== winTid).forEach(lid => nextPending.push(lid));
  os.draftLotteryLogs = [...roundLogs, ...(os.draftLotteryLogs || [])].slice(0, 12);
  pendingLotteryState = null;
  finishRound1Step(nextPending, tp.name);
}

function finishRound1Step(nextPending, pickedName) {
  const os = state.offseason, t = getUserTeam();
  if (nextPending.length > 0 && !nextPending.includes(t.id)) {
    let rem = [...nextPending], safety = 0;
    while (rem.length > 0 && safety < 10) {
      safety++; const remAvail = os.draftPool.filter(p => !p.draftedBy); if (!remAvail.length) break;
      const subMap = {}; rem.forEach(lid => { const ap = pickRandom(remAvail.slice(0, Math.min(4, remAvail.length))); if (!subMap[ap.id]) subMap[ap.id] = []; subMap[ap.id].push(lid); });
      const still = [];
      Object.entries(subMap).forEach(([pid, tids]) => {
        const tp = os.draftPool.find(x => x.id === pid), winTid = pickRandom(tids), wt = getTeamById(winTid);
        if (tp && wt && canAddPlayerToTeam(wt, 1)) { tp.draftedBy = winTid; tp.draftedRound = 1; wt.players.push(JSON.parse(JSON.stringify(tp))); os.draftResults[winTid].push({ round: 1, name: tp.name, pos: tp.pos, ovr: getPlayerOVR(tp), note: '候補1位' }); }
        tids.filter(id => id !== winTid).forEach(lid => still.push(lid));
      });
      rem = still;
    }
    os.draftRound1Pending = []; os.draftRound = 2; os.draftPickIdx = 0; advanceSnakeToUserTurn();
    showToast(`第 1 輪抽籤結果出爐！您已獲得 ${pickedName}`, 'success');
  } else if (nextPending.includes(t.id)) {
    os.draftRound1Pending = nextPending; os.draftRound1Sub = (os.draftRound1Sub || 1) + 1;
    showToast(`很遺憾未抽中 ${pickedName}！請進行第 ${os.draftRound1Sub} 次再指名`, 'error');
  } else {
    os.draftRound1Pending = []; os.draftRound = 2; os.draftPickIdx = 0; advanceSnakeToUserTurn();
    showToast(`第 1 輪指名完成！進入第 2 輪 S 型選秀`, 'success');
  }
  const nextAvail = os.draftPool.find(p => !p.draftedBy);
  draftSelectedId = nextAvail ? nextAvail.id : null;
  saveGameToStorage(false);
  renderAll();
}

function userDraftPlayer(playerId) {
  const os = state.offseason, t = getUserTeam();
  if (os.draftRound > 10 || isTeamDraftDone(t.id)) { showToast('選秀已結束或已達 10 人上限', 'info'); return; }
  const pick = os.draftPool.find(p => p.id === playerId && !p.draftedBy);
  if (!pick) return;
  if (!canAddPlayerToTeam(t, 1)) { showToast(`全隊人數已達上限 ${TEAM_ROSTER_LIMIT} 人！`, 'error'); return; }
  if (os.draftRound === 1) {
    const pending = [...(os.draftRound1Pending || [])];
    const picksMap = {}, teamPickMap = {};
    const avail = os.draftPool.filter(p => !p.draftedBy);
    teamPickMap[t.id] = pick.id; picksMap[pick.id] = [t.id];
    const topPool = avail.slice(0, Math.min(Math.max(4, pending.length + 1), avail.length));
    pending.forEach(tid => {
      if (tid === t.id) return;
      const target = Math.random() < 0.35 ? avail[0] : (Math.random() < 0.25 ? pick : pickRandom(topPool)) || avail[0];
      teamPickMap[tid] = target.id;
      if (!picksMap[target.id]) picksMap[target.id] = [];
      picksMap[target.id].push(tid);
    });
    os.draftRound1Picks = teamPickMap;
    const nextPending = [], roundLogs = [];
    let userLotteryTarget = null, userLotteryTeams = null;

    Object.entries(picksMap).forEach(([pid, teamIds]) => {
      const targetPlayer = os.draftPool.find(x => x.id === pid);
      if (!targetPlayer) return;
      if (teamIds.length === 1) {
        const winTid = teamIds[0], wt = getTeamById(winTid);
        if (wt && canAddPlayerToTeam(wt, 1)) {
          targetPlayer.draftedBy = winTid; targetPlayer.draftedRound = 1; wt.players.push(JSON.parse(JSON.stringify(targetPlayer)));
          if (winTid === t.id) wt.funds -= Math.min(wt.funds, targetPlayer.salary + Math.round((targetPlayer.signBonus || 0) * 0.2));
          os.draftResults[winTid].push({ round: 1, name: targetPlayer.name, pos: targetPlayer.pos, ovr: getPlayerOVR(targetPlayer), note: '1位單獨' });
          roundLogs.push(`✅ ${wt.name} 單獨指名 ${targetPlayer.name}`);
        }
      } else if (teamIds.includes(t.id)) {
        userLotteryTarget = targetPlayer;
        userLotteryTeams = teamIds;
      } else {
        const winTid = pickRandom(teamIds), wt = getTeamById(winTid);
        if (wt && canAddPlayerToTeam(wt, 1)) {
          targetPlayer.draftedBy = winTid; targetPlayer.draftedRound = 1; wt.players.push(JSON.parse(JSON.stringify(targetPlayer)));
          os.draftResults[winTid].push({ round: 1, name: targetPlayer.name, pos: targetPlayer.pos, ovr: getPlayerOVR(targetPlayer), note: `抽中(${teamIds.length}搶1)` });
          roundLogs.push(`🎲 ${targetPlayer.name} → ${wt.name} 中籤！`);
        }
        teamIds.filter(id => id !== winTid).forEach(lid => nextPending.push(lid));
      }
    });

    if (userLotteryTarget && userLotteryTeams) {
      openDraftLotteryModal(userLotteryTarget, userLotteryTeams, nextPending, roundLogs);
      return;
    }
    os.draftLotteryLogs = [...roundLogs, ...(os.draftLotteryLogs || [])].slice(0, 12);
    finishRound1Step(nextPending, pick.name);
  } else {
    pick.draftedBy = t.id; pick.draftedRound = os.draftRound; t.players.push(JSON.parse(JSON.stringify(pick)));
    t.funds -= Math.min(t.funds, pick.salary + Math.round((pick.signBonus || 0) * 0.2));
    os.draftResults[t.id].push({ round: os.draftRound, name: pick.name, pos: pick.pos, ovr: getPlayerOVR(pick), note: `第${os.draftRound}輪` });
    os.draftPickIdx++; advanceSnakeToUserTurn();
    showToast(`已指名 ${pick.name}（第 ${pick.draftedRound} 輪）`, 'success');
    const nextAvail = os.draftPool.find(p => !p.draftedBy);
    draftSelectedId = nextAvail ? nextAvail.id : null;
    saveGameToStorage(false); renderAll();
  }
}

function userPassDraft() {
  const os = state.offseason, t = getUserTeam();
  if (!os.draftPassedTeams.includes(t.id)) os.draftPassedTeams.push(t.id);
  if (os.draftRound === 1) {
    (os.draftRound1Pending || []).filter(id => id !== t.id).forEach(lid => {
      const tp = os.draftPool.find(p => !p.draftedBy), lt = getTeamById(lid);
      if (tp && lt && canAddPlayerToTeam(lt, 1)) { tp.draftedBy = lid; tp.draftedRound = 1; lt.players.push(JSON.parse(JSON.stringify(tp))); os.draftResults[lid].push({ round: 1, name: tp.name, pos: tp.pos, ovr: getPlayerOVR(tp), note: '第1輪' }); }
    });
    os.draftRound1Pending = []; os.draftRound = 2; os.draftPickIdx = 0;
  }
  advanceSnakeToUserTurn();
  showToast('已結束本隊選秀指名，可點擊「進入下階段 ▶」', 'info');
  saveGameToStorage(false); renderAll();
}

function signFAPlayer(playerId) {
  const team = getUserTeam(), entry = state.offseason.faPool.find(f => f.player.id === playerId && !f.signed);
  if (!entry) return;
  const cost = entry.askSalary + (entry.origTeamId === team.id ? 0 : entry.compMoney);
  if (entry.origTeamId !== team.id && !canAddPlayerToTeam(team, 1)) { showToast(`全隊人數已達上限 ${TEAM_ROSTER_LIMIT} 人`, 'error'); return; }
  if (team.funds < cost) { showToast('資金不足', 'error'); return; }

  // 計算 FA 交涉成功率（依等級、是否母隊、競標熱度、年齡/總評與交涉次數）
  if (!entry.negotiationAttempts) entry.negotiationAttempts = 0;
  entry.negotiationAttempts++;
  const rankBase = entry.faRank === 'A' ? 0.45 : (entry.faRank === 'B' ? 0.68 : 0.86);
  const ownBonus = entry.origTeamId === team.id ? 0.25 : 0;
  const ageFactor = entry.player.age >= 33 ? 0.08 : (entry.player.age <= 29 ? -0.06 : 0);
  const ovrPenalty = getPlayerOVR(entry.player) >= 82 ? -0.10 : 0;
  const retryPenalty = Math.min(0.30, (entry.negotiationAttempts - 1) * 0.12);
  const fundsRatio = team.funds >= cost * 2.5 ? 0.08 : (team.funds < cost * 1.25 ? -0.08 : 0);
  const successRate = clamp(rankBase + ownBonus + ageFactor + ovrPenalty + fundsRatio - retryPenalty, 0.12, 0.96);

  if (Math.random() > successRate) {
    const ratePct = Math.round(successRate * 100);
    const rivalSteal = entry.origTeamId !== team.id && Math.random() < (entry.faRank === 'A' ? 0.45 : 0.28);
    if (rivalSteal) {
      const rival = state.teams.find(t => t.id !== team.id && t.id !== entry.origTeamId && canAddPlayerToTeam(t, 1) && t.funds >= cost);
      if (rival) {
        rival.funds -= cost;
        const orig = getTeamById(entry.origTeamId);
        const live = orig?.players.find(p => p.id === playerId) || entry.player;
        if (orig) {
          updateTeamRecordsWithPlayer(orig, entry.player, state.year);
          orig.players = orig.players.filter(p => p.id !== playerId);
          orig.funds += entry.compMoney;
        }
        entry.signed = true;
        entry.stolenBy = rival.name;
        rival.players.push({ ...JSON.parse(JSON.stringify(live)), salary: entry.askSalary, rosterTier: '2軍' });
        showToast(`交涉破裂（成功率 ${ratePct}%）！${entry.player.name} 已被 ${rival.name} 搶先簽走，未扣除資金。`, 'error');
        saveGameToStorage(false);
        renderAll();
        return;
      }
    }
    entry.failedAttempts = (entry.failedAttempts || 0) + 1;
    entry.lastFailRate = ratePct;
    showToast(`簽約失敗（成功率 ${ratePct}%）！${entry.player.name} 暫時保留條件，可稍後再試（資金未扣除）。`, 'error');
    saveGameToStorage(false);
    renderOffseason();
    return;
  }

  team.funds -= cost;
  const live = getTeamById(entry.origTeamId)?.players.find(p => p.id === playerId) || entry.player;
  if (entry.origTeamId === team.id) {
    team.players = team.players.filter(p => p.id !== playerId);
  } else {
    const orig = getTeamById(entry.origTeamId);
    if (orig) {
      updateTeamRecordsWithPlayer(orig, entry.player, state.year);
      orig.players = orig.players.filter(p => p.id !== playerId);
      orig.funds += entry.compMoney;
    }
  }
  entry.signed = true;
  team.players.push({ ...JSON.parse(JSON.stringify(live)), salary: entry.askSalary, rosterTier: '2軍' });
  showToast(`成功簽下 FA ${entry.player.name}！`, 'success');
  saveGameToStorage(false); renderAll();
}

function processAIFASigning() {
  state.offseason.faPool.forEach(f => {
    if (f.signed) return;
    const ai = state.teams.find(t => t.id !== state.userTeamId && canAddPlayerToTeam(t, 1) && t.funds >= f.askSalary + f.compMoney);
    if (ai) {
      ai.funds -= (f.askSalary + f.compMoney);
      const orig = getTeamById(f.origTeamId);
      const live = orig?.players.find(p => p.id === f.player.id) || f.player;
      if (orig) {
        updateTeamRecordsWithPlayer(orig, f.player, state.year);
        orig.players = orig.players.filter(p => p.id !== f.player.id);
        orig.funds += f.compMoney;
      }
      f.signed = true;
      ai.players.push({ ...JSON.parse(JSON.stringify(live)), salary: f.askSalary, rosterTier: '2軍' });
    }
  });
}

function signReleasedPlayer(playerId) {
  const team = getUserTeam(), idx = state.offseason.releasedPool.findIndex(p => p.id === playerId);
  if (idx === -1) return;
  const p = state.offseason.releasedPool[idx];
  if (!canAddPlayerToTeam(team, 1)) { showToast(`全隊人數已達上限 ${TEAM_ROSTER_LIMIT} 人`, 'error'); return; }
  if (team.funds < p.askSalary) { showToast('資金不足', 'error'); return; }
  team.funds -= p.askSalary;
  state.offseason.releasedPool.splice(idx, 1);
  team.players.push({ ...JSON.parse(JSON.stringify(p)), salary: p.askSalary, rosterTier: '2軍' });
  showToast(`已簽下戰力外球員 ${p.name}`, 'success');
  saveGameToStorage(false); renderAll();
}

function processAIClaims() {
  const pool = state.offseason.releasedPool;
  for (let i = pool.length - 1; i >= 0; i--) {
    const p = pool[i];
    const ai = state.teams.find(t => t.id !== state.userTeamId && t.id !== p.prevTeamId && canAddPlayerToTeam(t, 1) && t.funds >= p.askSalary);
    if (ai) { ai.funds -= p.askSalary; ai.players.push({ ...JSON.parse(JSON.stringify(p)), salary: p.askSalary, rosterTier: '2軍' }); pool.splice(i, 1); }
  }
}

/* ===== 季後能力訓練（暫存分配、支援單項 +/- 取消、重設與確定送出） ===== */
function ensurePendingTrainingState() {
  if (!state.offseason.trainingPoints) state.offseason.trainingPoints = {};
  if (!state.offseason.pendingTraining) state.offseason.pendingTraining = {};
  if (!Array.isArray(state.offseason.trainingOrderIds)) state.offseason.trainingOrderIds = [];
}

function setupOffseasonTraining() {
  const pts = {};
  state.teams.forEach(t => t.players.forEach(p => {
    if (p.type === 'BAT' && typeof p.trajProgress !== 'number') p.trajProgress = 0;
    const peak = GROWTH_PEAK_AGE[p.growth] || GROWTH_PEAK_AGE['普通'];
    pts[p.id] = p.age <= peak.end ? randInt(4, 10) : randInt(0, 4);
  }));
  state.offseason.trainingPoints = pts;
  state.offseason.pendingTraining = {};
  const userTeam = getUserTeam();
  state.offseason.trainingOrderIds = [...userTeam.players]
    .sort((a, b) => (a.type === b.type ? getPlayerOVR(b) - getPlayerOVR(a) : (a.type === 'BAT' ? -1 : 1)))
    .map(p => p.id);
}

function getPendingMap(playerId) {
  ensurePendingTrainingState();
  return state.offseason.pendingTraining[playerId] || {};
}

function getTrainingStatCost(statKey) {
  return 1;
}

function getTrajPreview(p, addedPts = 0) {
  const baseTraj = p.traj || 1;
  const baseProg = baseTraj >= 4 ? 0 : (p.trajProgress || 0);
  const totalProg = baseProg + (addedPts || 0);
  const gainedTraj = Math.floor(totalProg / 10);
  const previewTraj = Math.min(4, baseTraj + gainedTraj);
  const previewProg = previewTraj >= 4 ? 0 : (totalProg % 10);
  const actualGained = previewTraj - baseTraj;
  return { baseTraj, baseProg, totalProg, gainedTraj: actualGained, previewTraj, previewProg };
}

function getPendingSpentForPlayer(playerId) {
  return Object.entries(getPendingMap(playerId)).reduce((s, [k, v]) => s + (v || 0) * getTrainingStatCost(k), 0);
}

function getRemainingTrainingPoints(playerId) {
  ensurePendingTrainingState();
  return Math.max(0, (state.offseason.trainingPoints[playerId] || 0) - getPendingSpentForPlayer(playerId));
}

function getTotalPendingTrainingStats() {
  ensurePendingTrainingState();
  let players = 0, points = 0;
  Object.values(state.offseason.pendingTraining).forEach(m => {
    const sum = Object.entries(m || {}).reduce((s, [k, v]) => s + (v || 0) * getTrainingStatCost(k), 0);
    if (sum > 0) { players++; points += sum; }
  });
  return { players, points };
}

function addPendingTrainingPoint(playerId, statKey) {
  const team = getUserTeam(), p = team.players.find(x => x.id === playerId);
  if (!p) return;
  const cost = getTrainingStatCost(statKey);
  if (getRemainingTrainingPoints(playerId) < cost) {
    showToast('該球員已無剩餘訓練點數', 'error');
    return;
  }
  ensurePendingTrainingState();
  if (!state.offseason.pendingTraining[playerId]) state.offseason.pendingTraining[playerId] = {};
  const currAdd = state.offseason.pendingTraining[playerId][statKey] || 0;
  if (statKey === 'traj') {
    const prev = getTrajPreview(p, currAdd);
    if (prev.previewTraj >= 4) { showToast('彈道已達最高等級 4！', 'info'); return; }
    state.offseason.pendingTraining[playerId][statKey] = currAdd + 1;
    renderOffseason();
    return;
  }
  if (statKey.startsWith('pos_')) {
    const g = statKey.slice(4), level = getPosLevel(p, g);
    const need = (2 - level) * 10 - (p.posProgress?.[g] || 0);
    if (currAdd >= need) { showToast('該守位已可達完全熟練', 'info'); return; }
    state.offseason.pendingTraining[playerId][statKey] = currAdd + 1;
    renderOffseason();
    return;
  }
  const maxVal = (p.type === 'PIT' && statKey === 'velocity') ? 165 : 99;
  const step = 1;
  const baseVal = p[statKey] || (p.type === 'PIT' && statKey === 'velocity' ? 140 : 50);
  if (baseVal + currAdd * step >= maxVal) { showToast('已達能力上限', 'info'); return; }
  state.offseason.pendingTraining[playerId][statKey] = currAdd + 1;
  renderOffseason();
}

function undoPendingTrainingPoint(playerId, statKey) {
  ensurePendingTrainingState();
  const map = state.offseason.pendingTraining[playerId];
  if (!map || !map[statKey]) return;
  map[statKey]--;
  if (map[statKey] <= 0) delete map[statKey];
  if (Object.keys(map).length === 0) delete state.offseason.pendingTraining[playerId];
  renderOffseason();
}

function resetPlayerPendingTraining(playerId) {
  ensurePendingTrainingState();
  delete state.offseason.pendingTraining[playerId];
  renderOffseason();
}

function cancelAllPendingTraining() {
  ensurePendingTrainingState();
  state.offseason.pendingTraining = {};
  showToast('已取消所有尚未送出的訓練分配', 'info');
  renderOffseason();
}

function commitAllPendingTraining() {
  ensurePendingTrainingState();
  const team = getUserTeam();
  const { players, points } = getTotalPendingTrainingStats();
  if (points === 0) { showToast('目前沒有待送出的訓練分配', 'info'); return; }
  Object.entries(state.offseason.pendingTraining).forEach(([pid, map]) => {
    const p = team.players.find(x => x.id === pid);
    if (!p) return;
    let spent = 0;
    Object.entries(map).forEach(([statKey, cnt]) => {
      if (!cnt) return;
      spent += cnt * getTrainingStatCost(statKey);
      if (statKey.startsWith('pos_')) {
        const g = statKey.slice(4);
        let level = getPosLevel(p, g), prog = (p.posProgress?.[g] || 0) + cnt;
        while (level < 2 && prog >= 10) {
          level++; prog -= 10;
          p.posLevel = { ...p.posLevel, [g]: level };
          if (!(p.subPositions || []).some(sp => posGroup(sp) === g)) p.subPositions = [...(p.subPositions || []), g];
        }
        p.posProgress = { ...p.posProgress, [g]: level >= 2 ? 0 : prog };
      } else if (statKey === 'traj') {
        const res = getTrajPreview(p, cnt);
        p.traj = res.previewTraj;
        p.trajProgress = res.previewProg;
      } else if (p.type === 'PIT' && statKey === 'velocity') {
        p.velocity = clamp((p.velocity || 140) + cnt, 130, 165);
      } else {
        p[statKey] = clamp((p[statKey] || 50) + cnt, 15, 99);
      }
    });
    state.offseason.trainingPoints[pid] = Math.max(0, (state.offseason.trainingPoints[pid] || 0) - spent);
  });
  state.offseason.pendingTraining = {};
  showToast(`✅ 已成功套用 ${players} 名球員共 ${points} 點訓練成果！`, 'success');
  saveGameToStorage(false);
  renderOffseason();
}

function spendTrainingPoint(playerId, statKey) {
  addPendingTrainingPoint(playerId, statKey);
}

function accumulateCareerStats(p) {
  if (!p.careerStats) p.careerStats = p.type === 'BAT' ? emptyBatStats() : emptyPitStats();
  const s = p.stats || {}, cs = p.careerStats;
  Object.keys(s).forEach(k => { cs[k] = (cs[k] || 0) + (s[k] || 0); });
}

function startNextSeason() {
  const champId = state.playoffs && state.playoffs.championship ? state.playoffs.championship.winnerId : null;
  const cChampId = state.playoffs && (state.playoffs.cFirstPlaceId || (state.playoffs.centralFinal && state.playoffs.centralFinal.winnerId));
  const pChampId = state.playoffs && (state.playoffs.pFirstPlaceId || (state.playoffs.pacificFinal && state.playoffs.pacificFinal.winnerId));
  state.teams.forEach(t => {
    ensureTeamHistoryFields(t);
    const rank = getStandings(t.league).findIndex(x => x.id === t.id) + 1;
    const isLeagueChamp = rank === 1 || t.id === cChampId || t.id === pChampId;
    const isJapanSeriesChamp = t.id === champId;
    if (isLeagueChamp && !t.leagueChampYears.includes(state.year)) t.leagueChampYears.push(state.year);
    if (isJapanSeriesChamp && !t.japanSeriesChampYears.includes(state.year)) t.japanSeriesChampYears.push(state.year);
    t.seasonHistory.push({
      year: state.year, wins: t.wins, losses: t.losses, ties: t.ties, rank,
      isLeagueChamp, isChampion: isJapanSeriesChamp
    });
    t.players.forEach(p => {
      updateTeamRecordsWithPlayer(t, p, state.year);
      if (p.stats && p.stats.g > 0) {
        if (!Array.isArray(p.history)) p.history = [];
        p.history.push({ year: state.year, teamShort: p.seasonTeam || t.short, stats: Object.fromEntries(Object.entries(p.stats).filter(([, v]) => v)) });
      }
      delete p.seasonTeam;
      accumulateCareerStats(p);
    });
  });

  state.year++;
  state.phase = PHASES.REGULAR;
  state.leagueEnv = rollLeagueEnvironment(state.year);
  state.logs = [];
  state.teams.forEach(t => {
    t.wins = 0; t.losses = 0; t.ties = 0; t.runsScored = 0; t.runsAllowed = 0; t.rotationIdx = 0;
    t.players.forEach(p => {
      p.age++; p.serviceYears = (p.serviceYears || 0) + 1;
      p.demotionCooldownDays = 0; p.fatigue = 0; p.injuryDays = 0; p.injuryLabel = '';
      p.stats = p.type === 'BAT' ? emptyBatStats() : emptyPitStats();
    });
    autoOptimizeTeam(t);
  });
  generateSchedule();
  saveGameToStorage(false);
  switchTab('schedule');
  showToast(`${state.year} 年新賽季開始！`, 'success');
}

