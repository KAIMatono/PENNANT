function moveLineupSlot(idx, delta) {
  const team = getUserTeam(), targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= team.lineup.length) return;
  const tmp = team.lineup[idx]; team.lineup[idx] = team.lineup[targetIdx]; team.lineup[targetIdx] = tmp;
  saveGameToStorage(false); renderLineup();
}
function updateLineupPos(idx, newPos) {
  const team = getUserTeam();
  if (!team.lineup[idx]) return;
  const p = team.players.find(x => x.id === team.lineup[idx].playerId);
  if (!canPlayerPlayDefPos(p, newPos)) showToast(`${p ? p.name : '該球員'}無該守位，守備能力將大幅降低`, 'error');
  team.lineup[idx].defPos = newPos;
  saveGameToStorage(false); renderLineup();
}
function handleLineupSwapClick(target) {
  const team = getUserTeam();
  if (!selectedSwapSlot) { selectedSwapSlot = target; renderLineup(); return; }
  if (selectedSwapSlot.playerId === target.playerId && selectedSwapSlot.kind === target.kind && selectedSwapSlot.idx === target.idx) { selectedSwapSlot = null; renderLineup(); return; }
  const a = team.players.find(p => p.id === selectedSwapSlot.playerId), b = team.players.find(p => p.id === target.playerId);
  if (!a || !b) { selectedSwapSlot = null; renderLineup(); return; }
  if (a.rosterTier !== b.rosterTier) {
    if (a.rosterTier === '2軍' && (a.demotionCooldownDays || 0) > 0) { showToast(`${a.name} 仍在下二軍冷卻中（剩餘 ${a.demotionCooldownDays} 天）`, 'error'); selectedSwapSlot = null; renderLineup(); return; }
    if (b.rosterTier === '2軍' && (b.demotionCooldownDays || 0) > 0) { showToast(`${b.name} 仍在下二軍冷卻中（剩餘 ${b.demotionCooldownDays} 天）`, 'error'); selectedSwapSlot = null; renderLineup(); return; }
    const oldA = a.rosterTier; a.rosterTier = b.rosterTier; b.rosterTier = oldA;
    if (a.rosterTier === '2軍') a.demotionCooldownDays = DEMOTION_COOLDOWN_DAYS;
    if (b.rosterTier === '2軍') b.demotionCooldownDays = DEMOTION_COOLDOWN_DAYS;
  }
  const idxA = team.lineup.findIndex(s => s.playerId === a.id), idxB = team.lineup.findIndex(s => s.playerId === b.id);
  if (idxA !== -1 && idxB !== -1) { team.lineup[idxA].playerId = b.id; team.lineup[idxB].playerId = a.id; }
  else if (idxA !== -1) team.lineup[idxA].playerId = b.id;
  else if (idxB !== -1) team.lineup[idxB].playerId = a.id;
  syncRosterTierFlags(team);
  selectedSwapSlot = null; saveGameToStorage(false); renderLineup();
}
function isSelectedSwap(kind, idx, playerId) { return selectedSwapSlot && selectedSwapSlot.kind === kind && selectedSwapSlot.idx === idx && selectedSwapSlot.playerId === playerId; }

function renderLineup() {
  const team = getUserTeam();
  ensureNineBattersLineup(team);
  const firstIds = getFirstRosterPlayerIds(team);
  const firstCount = firstIds.size, secondCount = Math.max(0, team.players.length - firstCount);
  const firstBatters = team.players.filter(p => p.type === 'BAT' && firstIds.has(p.id));
  const secondBatters = team.players.filter(p => p.type === 'BAT' && !firstIds.has(p.id)).sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));
  const starterIds = new Set(team.lineup.map(s => s.playerId));
  const bench1 = firstBatters.filter(p => !starterIds.has(p.id)).sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));

  const starterAbilities = (p) => `
    <div class="inline-flex items-center gap-1 flex-shrink-0">
      ${trajBadgeHtml(p.traj)}
      ${[['巧', p.meet], ['力', p.power], ['跑', p.speed], ['肩', p.arm], ['守', p.field], ['捕', p.catch]]
        .map(([lbl, v]) => `<span class="grade-badge grade-${getGrade(v)} !w-[1.25rem] !h-[1.25rem] !text-[10px]" title="${lbl} ${v}">${getGrade(v)}</span>`)
        .join('')}
    </div>`;

  const benchAbilities = (p) => `
    <div class="inline-flex items-center gap-0.5 flex-shrink-0">
      ${trajBadgeHtml(p.traj)}
      ${[['巧', p.meet], ['力', p.power], ['跑', p.speed]]
        .map(([lbl, v]) => `<span class="grade-badge grade-${getGrade(v)} !w-[1.15rem] !h-[1.15rem] !text-[10px]" title="${lbl} ${v}">${getGrade(v)}</span>`)
        .join('')}
    </div>`;

  document.getElementById('view-lineup').innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-8 pawa-panel p-3 space-y-2">
        <div class="pawa-header-bar text-sm">先發打線（1～9 棒）</div>
        <div class="space-y-1.5">
          ${team.lineup.map((slot, idx) => {
            const p = team.players.find(x => x.id === slot.playerId); if (!p) return '';
            const m = calcBatMetrics(p.stats), cond = getCondObj(p.condition), posOk = canPlayerPlayDefPos(p, slot.defPos);
            const selClass = isSelectedSwap('LINEUP_STARTER', idx, p.id) ? 'ring-4 ring-yellow-400 border-yellow-500 bg-white/85' : (!posOk ? 'border-red-500 bg-red-50/90' : 'border-slate-300 bg-white/75');
            return `<div class="lineup-slot-row rounded-lg px-2 py-1.5 border-2 ${selClass} flex items-center gap-1.5 overflow-x-auto">
              <span class="w-4 text-center font-black text-xs text-blue-900 flex-shrink-0">${idx + 1}</span>
              <div class="flex flex-col gap-0.5 flex-shrink-0">
                <button onclick="moveLineupSlot(${idx}, -1)" class="text-[8px] leading-none px-1 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-black ${idx === 0 ? 'opacity-30 pointer-events-none' : ''}">▲</button>
                <button onclick="moveLineupSlot(${idx}, 1)" class="text-[8px] leading-none px-1 py-0.5 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-black ${idx === team.lineup.length - 1 ? 'opacity-30 pointer-events-none' : ''}">▼</button>
              </div>
              <button onclick="handleLineupSwapClick({ kind: 'LINEUP_STARTER', idx: ${idx}, playerId: '${p.id}' })" class="pawa-pill ${getPosPillClass(p)} w-24 sm:w-28 flex-shrink-0 cursor-pointer text-xs" style="${getPosPillStyle(p)}"><span class="truncate">${p.name}</span><span class="text-[10px] opacity-80">${posOk ? '' : '⚠️'}</span></button>
              <button onclick="openPlayerModal('${p.id}')" class="px-1.5 py-0.5 rounded bg-slate-800 text-white text-[10px] font-bold flex-shrink-0">卡</button>
              <button onclick="toggleRosterTier('${p.id}')" title="下放二軍（10天冷卻）" class="px-1.5 py-0.5 rounded bg-slate-700 hover:bg-red-600 text-white text-[10px] font-black flex-shrink-0">▼</button>
              <select onchange="updateLineupPos(${idx}, this.value)" class="bg-blue-100 border-2 border-blue-500 rounded-md px-1 py-0.5 text-xs font-black text-blue-900 cursor-pointer flex-shrink-0">
                ${DEF_POS_OPTIONS.map(pos => `<option value="${pos}" ${slot.defPos === pos ? 'selected' : ''}>${getDefPosOptionLabel(pos)}${canPlayerPlayDefPos(p, pos) ? '' : '!'}</option>`).join('')}
              </select>
              <span class="text-sm leading-none flex-shrink-0" title="${cond.label}">${cond.emoji}</span>
              ${starterAbilities(p)}
              <div class="lineup-slot-stats ml-auto text-[11px] font-black text-slate-700 tabular-nums whitespace-nowrap pl-1">${m.avgStr} / ${p.stats.h || 0}安 / ${p.stats.hr}轟 / ${p.stats.rbi}打點 / ${p.stats.sb}盜 / OPS ${m.opsStr}</div>
            </div>`;
          }).join('')}
        </div>
      </div>
      <div class="lg:col-span-4 flex flex-col gap-3">
        <div class="pawa-panel field-board p-3 space-y-2">
          <div class="pawa-header-bar text-sm">守備位置配置</div>
          <div class="baseball-diamond" aria-label="目前先發守備位置">
            ${[{pos:'LF',x:19,y:27},{pos:'CF',x:50,y:12},{pos:'RF',x:81,y:27},{pos:'SS',x:36,y:48},{pos:'2B',x:64,y:48},{pos:'3B',x:26,y:69},{pos:'1B',x:74,y:69},{pos:'P',x:50,y:67},{pos:'C',x:50,y:91}].map(d => { const sl=team.lineup.find(x=>x.defPos===d.pos); const pl=sl?team.players.find(x=>x.id===sl.playerId):null; return `<div class="field-position" style="left:${d.x}%;top:${d.y}%"><b>${d.pos}</b><small>${pl ? pl.name : '—'}</small></div>`; }).join('')}
          </div>
          <div class="field-caption">守備配置依目前打線設定即時呈現</div>
        </div>
        <div class="pawa-panel p-3 space-y-2">
          <div class="pawa-header-bar text-sm">板凳（一軍）</div>
          <div class="space-y-1.5 max-h-[28vh] overflow-y-auto pr-1">
            ${bench1.map(p => {
              const cond = getCondObj(p.condition);
              return `<div class="flex items-center gap-1">
                <button onclick="handleLineupSwapClick({ kind: 'LINEUP_BENCH1', playerId: '${p.id}' })" class="pawa-pill ${getPosPillClass(p)} flex-1 min-w-0 text-xs ${isSelectedSwap('LINEUP_BENCH1', null, p.id) ? 'ring-4 ring-yellow-400' : ''}" style="${getPosPillStyle(p)}"><span class="truncate">${p.name}</span><span class="ml-1 flex-shrink-0">${getUniquePosLabels(p).join('/')}</span></button>
                <span class="text-sm leading-none flex-shrink-0" title="${cond.label}">${cond.emoji}</span>
                ${benchAbilities(p)}
                <button onclick="toggleRosterTier('${p.id}')" title="下放二軍（10天冷卻）" class="px-1.5 py-1 rounded bg-slate-700 hover:bg-red-600 text-white text-[10px] font-black flex-shrink-0">▼</button>
                <button onclick="openPlayerModal('${p.id}')" class="px-1.5 py-1 rounded bg-slate-800 text-white text-[10px] font-bold flex-shrink-0">卡</button>
              </div>`;
            }).join('') || '<div class="text-xs text-slate-500">無</div>'}
          </div>
        </div>
        <div class="pawa-panel p-3 space-y-2">
          <div class="pawa-header-bar text-sm">二軍野手</div>
          <div class="space-y-1.5 max-h-[30vh] overflow-y-auto pr-1">
            ${secondBatters.map(p => {
              const cd = p.demotionCooldownDays || 0;
              const cond = getCondObj(p.condition);
              return `<div class="flex items-center gap-1">
                <button onclick="handleLineupSwapClick({ kind: 'LINEUP_BENCH2', playerId: '${p.id}' })" class="pawa-pill ${getPosPillClass(p)} flex-1 min-w-0 text-xs ${isSelectedSwap('LINEUP_BENCH2', null, p.id) ? 'ring-4 ring-yellow-400' : ''}" style="${getPosPillStyle(p)}"><span class="truncate">${p.name}</span><span class="ml-1 flex-shrink-0">${getUniquePosLabels(p).join('/')}${cd > 0 ? ` (${cd}天)` : ''}</span></button>
                <span class="text-sm leading-none flex-shrink-0" title="${cond.label}">${cond.emoji}</span>
                ${benchAbilities(p)}
                <button onclick="toggleRosterTier('${p.id}')" title="${cd > 0 ? `冷卻剩 ${cd} 天` : '升上一軍'}" class="px-1.5 py-1 rounded ${cd > 0 ? 'bg-slate-500 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500'} text-white text-[10px] font-black flex-shrink-0">▲</button>
                <button onclick="openPlayerModal('${p.id}')" class="px-1.5 py-1 rounded bg-slate-800 text-white text-[10px] font-bold flex-shrink-0">卡</button>
              </div>`;
            }).join('') || '<div class="text-xs text-slate-500">無</div>'}
          </div>
        </div>
        <div class="pawa-panel p-3 flex flex-col gap-2">
          <div class="pawa-header-bar text-xs">功能選單</div>
          <div class="text-[11px] font-black text-slate-800 bg-white/90 rounded-lg px-2 py-1.5 border border-slate-300 text-center tabular-nums">
            一軍 ${firstCount}/${FIRST_ROSTER_LIMIT} · 二軍 ${secondCount} · 總計 ${team.players.length}/${TEAM_ROSTER_LIMIT}
          </div>
          <div class="grid grid-cols-2 gap-2">
            <button onclick="autoOptimizeLineup(getUserTeam()); selectedSwapSlot=null; showToast('已完成最佳打線排列！','success'); renderAll();" class="btn-gold font-black text-xs py-2 rounded-lg border-2 border-yellow-600 shadow">✨ 自動最佳打線</button>
            <button onclick="switchTab('pitching')" class="bg-white hover:bg-blue-50 text-slate-800 font-black text-xs py-2 rounded-lg border-2 border-slate-400">投手起用設定</button>
          </div>
          <div class="text-[11px] font-bold text-slate-700 bg-white/80 rounded-lg p-2 border border-slate-300">
            ${selectedSwapSlot ? `已選取：<span class="text-blue-700 font-black">${(team.players.find(x => x.id === selectedSwapSlot.playerId) || {}).name || ''}</span>，請點選另一位球員交換` : '點選任一球員交換，或用 ▲ / ▼ 直接升降一二軍'}
          </div>
        </div>
      </div>
    </div>`;
}

function handlePitchingSwapClick(target) {
  const team = getUserTeam();
  if (!selectedSwapSlot) { if (!target.playerId) { showToast('請先點選一位二軍投手，再點擊此空位升上一軍', 'info'); return; } selectedSwapSlot = target; renderPitching(); return; }
  if (selectedSwapSlot.playerId && selectedSwapSlot.playerId === target.playerId && selectedSwapSlot.kind === target.kind && selectedSwapSlot.idx === target.idx) { selectedSwapSlot = null; renderPitching(); return; }
  const a = team.players.find(p => p.id === selectedSwapSlot.playerId), b = target.playerId ? team.players.find(p => p.id === target.playerId) : null;
  if (!a) { selectedSwapSlot = null; renderPitching(); return; }
  if (!b) {
    if (a.rosterTier === '2軍') {
      if ((a.demotionCooldownDays || 0) > 0) { showToast(`${a.name} 仍在下二軍冷卻中（剩餘 ${a.demotionCooldownDays} 天）`, 'error'); selectedSwapSlot = null; renderPitching(); return; }
      if (getFirstRosterCount(team) >= FIRST_ROSTER_LIMIT) { showToast(`一軍登錄上限為 ${FIRST_ROSTER_LIMIT} 人！`, 'error'); selectedSwapSlot = null; renderPitching(); return; }
      a.rosterTier = '1軍';
    }
    const rIdx = team.rotation.indexOf(a.id); if (rIdx !== -1) team.rotation[rIdx] = '';
    team.relievers.forEach(r => { if (r.playerId === a.id) r.playerId = ''; });
    if (team.closerId === a.id) team.closerId = null;
    if (target.kind === 'ROTATION') team.rotation[target.idx] = a.id;
    else if (target.kind === 'RELIEVER') team.relievers[target.idx] = { playerId: a.id, role: team.relievers[target.idx]?.role || 'MR' };
    else if (target.kind === 'CLOSER') team.closerId = a.id;
    syncRosterTierFlags(team);
    selectedSwapSlot = null; saveGameToStorage(false); renderPitching(); return;
  }
  if (a.rosterTier !== b.rosterTier) {
    if (a.rosterTier === '2軍' && (a.demotionCooldownDays || 0) > 0) { showToast(`${a.name} 仍在下二軍冷卻中（剩餘 ${a.demotionCooldownDays} 天）`, 'error'); selectedSwapSlot = null; renderPitching(); return; }
    if (b.rosterTier === '2軍' && (b.demotionCooldownDays || 0) > 0) { showToast(`${b.name} 仍在下二軍冷卻中（剩餘 ${b.demotionCooldownDays} 天）`, 'error'); selectedSwapSlot = null; renderPitching(); return; }
    const oldA = a.rosterTier; a.rosterTier = b.rosterTier; b.rosterTier = oldA;
    if (a.rosterTier === '2軍') a.demotionCooldownDays = DEMOTION_COOLDOWN_DAYS;
    if (b.rosterTier === '2軍') b.demotionCooldownDays = DEMOTION_COOLDOWN_DAYS;
  }
  const swapList = (arr, isObj) => { for (let i = 0; i < arr.length; i++) { const id = isObj ? arr[i].playerId : arr[i]; if (id === a.id) { if (isObj) arr[i].playerId = b.id; else arr[i] = b.id; } else if (id === b.id) { if (isObj) arr[i].playerId = a.id; else arr[i] = a.id; } } };
  swapList(team.rotation, false); swapList(team.relievers, true);
  if (team.closerId === a.id) team.closerId = b.id; else if (team.closerId === b.id) team.closerId = a.id;
  syncRosterTierFlags(team);
  selectedSwapSlot = null; saveGameToStorage(false); renderPitching();
}
function setReliever(idx, playerId, role) {
  const team = getUserTeam();
  team.relievers[idx] = { playerId, role: role || 'MR' };
  saveGameToStorage(false); renderPitching();
}
function renderPitching() {
  const team = getUserTeam();
  const firstIds = getFirstRosterPlayerIds(team);
  const secondPitchers = team.players.filter(p => p.type === 'PIT' && !firstIds.has(p.id)).sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));
  const pitMiniStats = (p) => {
    const cond = getCondObj(p.condition);
    return `<div class="hidden sm:flex items-center gap-0.5 flex-shrink-0"><span class="text-sm leading-none" title="${cond.label}">${cond.emoji}</span><span class="grade-badge grade-${getGrade(p.control)} !w-5 !h-5 !text-[10px]" title="控球 ${p.control}">${getGrade(p.control)}</span><span class="grade-badge grade-${getGrade(p.stamina)} !w-5 !h-5 !text-[10px]" title="體力 ${p.stamina}">${getGrade(p.stamina)}</span><span class="grade-badge grade-${getGrade(p.breaking)} !w-5 !h-5 !text-[10px]" title="變化 ${p.breaking}">${getGrade(p.breaking)}</span></div>`;
  };
  const pitStatLine = (p) => {
    const m = calcPitMetrics(p.stats);
    return `<div class="text-[11px] font-black text-slate-700 tabular-nums pl-1">防禦率 ${m.eraStr} · ${p.stats.w}勝${p.stats.l}敗 · 中繼 ${p.stats.hld} · 救援 ${p.stats.sv}</div>`;
  };
  document.getElementById('view-pitching').innerHTML = `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
      <div class="lg:col-span-7 pawa-panel p-3 space-y-3">
        <div class="flex items-center justify-between gap-2">
          <div class="pawa-header-bar text-sm flex-1">先發輪值 / 中繼投手 / 守護神</div>
          <button onclick="autoOptimizePitching(getUserTeam()); selectedSwapSlot=null; showToast('已完成投手配置','success'); renderAll();" class="btn-gold font-black text-xs px-3 py-1.5 rounded-lg border border-yellow-600">最佳配置</button>
        </div>
        <div class="text-xs font-black text-rose-800">先發輪值（最多 6 格）</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${Array.from({ length: 6 }).map((_, i) => {
            const p = team.rotation[i] ? team.players.find(x => x.id === team.rotation[i]) : null;
            const roleOk = p ? canPitchRole(p, 'SP') : true;
            return `<div class="bg-white/80 p-2 rounded-lg border-2 ${!roleOk ? 'border-red-500' : 'border-slate-300'} ${p && isSelectedSwap('ROTATION', i, p.id) ? 'ring-4 ring-yellow-400' : ''} space-y-1"><div class="flex items-center gap-1.5 min-w-0"><span class="text-xs font-black text-slate-700 w-7 flex-shrink-0">SP${i + 1}</span>${p ? `<button onclick="handlePitchingSwapClick({ kind: 'ROTATION', idx: ${i}, playerId: '${p.id}' })" class="pawa-pill ${getPosPillClass(p)} flex-1 min-w-0 text-xs cursor-pointer" style="${getPosPillStyle(p)}"><span class="truncate">${p.name} ${roleOk ? '' : '⚠️'}</span><span>${getEffectivePitcherOVR(p, 'SP')}</span></button>${pitMiniStats(p)}<button onclick="toggleRosterTier('${p.id}')" title="下放二軍（10天冷卻）" class="px-1.5 py-1 rounded bg-slate-700 hover:bg-red-600 text-white text-[10px] font-black flex-shrink-0">▼</button><button onclick="openPlayerModal('${p.id}')" class="px-1.5 py-1 rounded bg-slate-800 text-white text-[10px] font-bold flex-shrink-0">卡</button>` : `<button onclick="handlePitchingSwapClick({ kind: 'ROTATION', idx: ${i}, playerId: '' })" class="flex-1 text-left text-xs font-bold text-slate-400 hover:text-blue-600 py-1 px-2 rounded border border-dashed border-slate-300">空位（點選放入）</button>`}</div>${p ? pitStatLine(p) : ''}</div>`;
          }).join('')}
        </div>
        <div class="text-xs font-black text-pink-800">中繼投手（最多 8 格）</div>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          ${Array.from({ length: 8 }).map((_, i) => {
            const slot = team.relievers[i] || { playerId: '', role: 'MR' };
            const p = slot.playerId ? team.players.find(x => x.id === slot.playerId) : null;
            const roleOk = p ? canPitchRole(p, 'RP') : true;
            return `<div class="bg-white/80 p-2 rounded-lg border-2 ${!roleOk ? 'border-red-500' : 'border-slate-300'} ${p && isSelectedSwap('RELIEVER', i, p.id) ? 'ring-4 ring-yellow-400' : ''} space-y-1"><div class="flex items-center gap-1.5 min-w-0"><select onchange="setReliever(${i}, '${slot.playerId}', this.value)" class="bg-slate-800 text-white text-xs font-black rounded px-1 py-1 flex-shrink-0">${BULLPEN_ROLES.map(r => `<option value="${r.key}" ${slot.role === r.key ? 'selected' : ''}>${r.key}</option>`).join('')}</select>${p ? `<button onclick="handlePitchingSwapClick({ kind: 'RELIEVER', idx: ${i}, playerId: '${p.id}' })" class="pawa-pill ${getPosPillClass(p)} flex-1 min-w-0 text-xs cursor-pointer" style="${getPosPillStyle(p)}"><span class="truncate">${p.name} ${roleOk ? '' : '⚠️'}</span><span>${getEffectivePitcherOVR(p, 'RP')}</span></button>${pitMiniStats(p)}<button onclick="toggleRosterTier('${p.id}')" title="下放二軍（10天冷卻）" class="px-1.5 py-1 rounded bg-slate-700 hover:bg-red-600 text-white text-[10px] font-black flex-shrink-0">▼</button><button onclick="openPlayerModal('${p.id}')" class="px-1.5 py-1 rounded bg-slate-800 text-white text-[10px] font-bold flex-shrink-0">卡</button>` : `<button onclick="handlePitchingSwapClick({ kind: 'RELIEVER', idx: ${i}, playerId: '' })" class="flex-1 text-left text-xs font-bold text-slate-400 hover:text-blue-600 py-1 px-2 rounded border border-dashed border-slate-300">空位（點選放入）</button>`}</div>${p ? pitStatLine(p) : ''}</div>`;
          }).join('')}
        </div>
        <div class="text-xs font-black text-rose-700">守護神</div>
        <div class="bg-white/80 p-2 rounded-lg border-2 border-slate-300 space-y-1">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-xs font-black text-rose-700 w-8 flex-shrink-0">CL</span>
            ${(() => {
              const cp = team.closerId ? team.players.find(x => x.id === team.closerId) : null;
              if (!cp) return `<button onclick="handlePitchingSwapClick({ kind: 'CLOSER', idx: 0, playerId: '' })" class="flex-1 text-left text-xs font-bold text-slate-400 hover:text-blue-600 py-1 px-2 rounded border border-dashed border-slate-300">空位（點選放入）</button>`;
              return `<button onclick="handlePitchingSwapClick({ kind: 'CLOSER', idx: 0, playerId: '${cp.id}' })" class="pawa-pill ${getPosPillClass(cp)} flex-1 min-w-0 text-xs cursor-pointer ${isSelectedSwap('CLOSER', 0, cp.id) ? 'ring-4 ring-yellow-400' : ''}" style="${getPosPillStyle(cp)}"><span class="truncate">${cp.name}</span><span>${getEffectivePitcherOVR(cp, 'CP')}</span></button>${pitMiniStats(cp)}<button onclick="toggleRosterTier('${cp.id}')" title="下放二軍（10天冷卻）" class="px-1.5 py-1 rounded bg-slate-700 hover:bg-red-600 text-white text-[10px] font-black flex-shrink-0">▼</button><button onclick="openPlayerModal('${cp.id}')" class="px-2 py-1 rounded bg-slate-800 text-white text-[10px] font-bold flex-shrink-0">卡</button>`;
            })()}
          </div>
          ${(() => { const cp = team.closerId ? team.players.find(x => x.id === team.closerId) : null; return cp ? pitStatLine(cp) : ''; })()}
        </div>
      </div>
      <div class="lg:col-span-5 pawa-panel p-3 space-y-2">
        <div class="pawa-header-bar text-sm">二軍投手（${secondPitchers.length} 人）</div>
        <div class="space-y-1.5 max-h-[65vh] overflow-y-auto pr-1">
          ${secondPitchers.map(p => {
            const cd = p.demotionCooldownDays || 0;
            return `<div class="flex items-center gap-1"><button onclick="handlePitchingSwapClick({ kind: 'PIT_RESERVE', playerId: '${p.id}' })" class="pawa-pill ${getPosPillClass(p)} flex-1 min-w-0 text-xs ${isSelectedSwap('PIT_RESERVE', null, p.id) ? 'ring-4 ring-yellow-400' : ''}" style="${getPosPillStyle(p)}"><span class="truncate">${p.name}</span><span>${getPitcherRoleLabel(p)} · ${getPlayerOVR(p)}${cd > 0 ? ` (${cd}d)` : ''}</span></button>${pitMiniStats(p)}<button onclick="toggleRosterTier('${p.id}')" title="${cd > 0 ? `冷卻剩 ${cd} 天` : '升上一軍'}" class="px-1.5 py-1 rounded ${cd > 0 ? 'bg-slate-500 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500'} text-white text-[10px] font-black flex-shrink-0">▲</button><button onclick="openPlayerModal('${p.id}')" class="px-1.5 py-1 rounded bg-slate-800 text-white text-[10px] font-bold flex-shrink-0">卡</button></div>`;
          }).join('') || '<div class="text-xs text-slate-500">無</div>'}
        </div>
      </div>
    </div>`;
}

function renderScheduleAndStandings() {
  const renderLeague = (league) => {
    const list = getStandings(league), leader = list[0];
    return `<div class="pawa-card p-4"><h3 class="font-black text-base text-white mb-2.5">${league} 戰績排行</h3><table class="w-full text-xs sm:text-sm text-left tabular-nums"><thead class="bg-slate-800 text-slate-400 text-xs"><tr><th class="p-2">名</th><th class="p-2">球隊</th><th class="p-2 text-center">勝</th><th class="p-2 text-center">敗</th><th class="p-2 text-center">和</th><th class="p-2 text-right">勝率</th><th class="p-2 text-right">勝差</th></tr></thead><tbody class="divide-y divide-slate-800">${list.map((t, i) => `<tr class="${t.id === state.userTeamId ? 'bg-blue-950/60 font-black text-white' : 'text-slate-300'}"><td class="p-2">${i + 1}</td><td class="p-2 flex items-center gap-1.5"><span class="w-2.5 h-2.5 rounded-full" style="background:${t.color}"></span>${t.name}</td><td class="p-2 text-center text-emerald-400">${t.wins}</td><td class="p-2 text-center text-red-400">${t.losses}</td><td class="p-2 text-center">${t.ties}</td><td class="p-2 text-right">${(t.wins + t.losses) ? (t.wins / (t.wins + t.losses)).toFixed(3) : '.500'}</td><td class="p-2 text-right">${i === 0 ? '-' : (((leader.wins - t.wins) + (t.losses - leader.losses)) / 2).toFixed(1)}</td></tr>`).join('')}</tbody></table></div>`;
  };
  let playoffHtml = '';
  if (state.phase === PHASES.PLAYOFF_FIRST || state.phase === PHASES.PLAYOFF_FINAL || state.phase === PHASES.CHAMPIONSHIP) {
    const pf = state.playoffs;
    const renderSeries = (key, s) => {
      if (!s) return '';
      const h = getTeamById(s.homeId), a = getTeamById(s.awayId), winner = s.winnerId ? getTeamById(s.winnerId) : null;
      return `<div class="pawa-card p-4 space-y-2.5 border-yellow-500/40">
        <div class="flex items-center justify-between gap-2">
          <h4 class="font-black text-sm text-yellow-300">${s.name}</h4>
          ${winner ? `<span class="text-xs font-black px-2 py-0.5 rounded bg-emerald-600 text-white">晉級：${winner.name}</span>` : `<button onclick="playNextPlayoffGame('${key}')" class="btn-gold text-xs font-black px-3 py-1 rounded-lg">模擬下一戰</button>`}
        </div>
        <div class="flex items-center justify-between bg-slate-900/70 rounded-xl p-3 text-sm font-black">
          <div class="flex items-center gap-2"><span class="w-3 h-3 rounded-full" style="background:${h.color}"></span>${h.name}</div>
          <div class="text-lg tabular-nums text-yellow-300">${s.homeWins} : ${s.awayWins}</div>
          <div class="flex items-center gap-2">${a.name}<span class="w-3 h-3 rounded-full" style="background:${a.color}"></span></div>
        </div>
        ${s.games.length ? `<div class="flex flex-wrap gap-1.5 text-[11px] font-bold">${s.games.map(g => `<span class="px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">G${g.gameNo}: ${g.homeScore}-${g.awayScore}</span>`).join('')}</div>` : ''}
      </div>`;
    };
    const keys = state.phase === PHASES.PLAYOFF_FIRST ? ['centralFirst', 'pacificFirst'] : state.phase === PHASES.PLAYOFF_FINAL ? ['centralFinal', 'pacificFinal'] : ['championship'];
    playoffHtml = `<div class="space-y-3"><div class="flex items-center justify-between"><h3 class="font-black text-base text-yellow-300">🏆 ${state.phase}</h3><span class="text-xs text-slate-400">可點擊「模擬下一戰」或右上角「進入下階段 ▶」直接模擬完本輪</span></div><div class="grid grid-cols-1 lg:grid-cols-2 gap-4">${keys.map(k => renderSeries(k, pf[k])).join('')}</div></div>`;
  }
  const gmTeam = getUserTeam();
  const gmStanding = getStandings(gmTeam.league);
  const gmRank = gmStanding.findIndex(t => t.id === gmTeam.id) + 1;
  const gmGames = (gmTeam.wins || 0) + (gmTeam.losses || 0) + (gmTeam.ties || 0);
  const gmPct = gmGames ? ((gmTeam.wins || 0) / Math.max(1, (gmTeam.wins || 0) + (gmTeam.losses || 0))).toFixed(3).replace(/^0/, '') : '.500';
  const gmOverview = `<section class="gm-overview pawa-card"><div class="gm-team-identity"><div class="gm-team-mark" style="background:${gmTeam.color}"></div><div><span class="eyebrow">CLUBHOUSE · ${state.year} SEASON</span><h2>${gmTeam.name}</h2><p>${gmTeam.league} · ${gmTeam.city || '主場'}</p></div></div><div class="gm-metrics"><div><small>本季戰績</small><strong>${gmTeam.wins}–${gmTeam.losses}–${gmTeam.ties}</strong><em>勝率 ${gmPct}</em></div><div><small>聯盟排名</small><strong>#${gmRank || '—'}</strong><em>${gmTeam.league}</em></div><div><small>球團資金</small><strong>${formatMoney(gmTeam.funds)}</strong><em>單位：萬元</em></div><div><small>賽季進度</small><strong>${state.currentDay}<i> / ${state.schedule.length}</i></strong><em>已進行賽事</em></div></div></section>`;
  document.getElementById('view-schedule').innerHTML = `${gmOverview}${playoffHtml ? playoffHtml + '<div class="h-2"></div>' : ''}<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">${renderLeague('中央聯盟')}${renderLeague('太平洋聯盟')}</div><div class="pawa-card p-4 mt-4"><div class="flex items-center justify-between mb-3"><h3 class="font-black text-white">📰 比賽日誌</h3><span class="text-xs text-slate-400">第 ${state.currentDay} / ${state.schedule.length} 戰</span></div><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-96 overflow-y-auto">${state.logs.map((l, i) => `<button onclick="openBoxScoreModal(${i})" class="text-left text-xs px-3 py-2 rounded-lg border font-bold ${l.tag === '勝' ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200' : l.tag === '敗' ? 'bg-red-950/60 border-red-700/60 text-red-200' : 'bg-slate-800 border-slate-700 text-slate-300'}">${l.text}</button>`).join('') || '<div class="col-span-full text-center text-slate-500 py-6 text-sm">尚未進行比賽</div>'}</div></div>`;
}

function toggleStatsSort(key) {
  if (statsLeaderKey === key) statsSortDir = statsSortDir === 'desc' ? 'asc' : 'desc';
  else { statsLeaderKey = key; statsSortDir = (key === 'era' || key === 'whip') ? 'asc' : 'desc'; }
  renderStats();
}

function getLeagueQualificationThresholds() {
  const maxGames = Math.max(
    1,
    ...(state && Array.isArray(state.teams)
      ? state.teams.map(t => (t.wins || 0) + (t.losses || 0) + (t.ties || 0))
      : [0])
  );
  const qualPA = Math.max(1, Math.round(maxGames * 3.1));
  const qualIP = Math.max(1, Math.round(maxGames * 1.0));
  const qualIPOuts = qualIP * 3;
  return { maxGames, qualPA, qualIP, qualIPOuts };
}

function isQualifiedBatter(player, qualPA) {
  const pa = (player && player.stats && player.stats.pa) || 0;
  return pa >= qualPA;
}

function isQualifiedPitcher(player, qualIPOuts) {
  const ipOuts = (player && player.stats && player.stats.ipOuts) || 0;
  return ipOuts >= qualIPOuts;
}

function isRateStatKey(type, key) {
  if (type === 'BAT') return ['avg', 'obp', 'slg', 'ops'].includes(key);
  return ['era', 'whip', 'k9', 'bb9'].includes(key);
}

function renderStats() {
  const userTeam = getUserTeam();
  const thresholds = getLeagueQualificationThresholds();
  const isRate = isRateStatKey(statsType, statsLeaderKey);
  const enforceQual = isRate || statsQualOnly;

  const pool = statsScope === 'TEAM'
    ? userTeam.players.map(p => ({ ...p, teamName: userTeam.short }))
    : state.teams.flatMap(t => t.players.map(p => ({ ...p, teamName: t.short })));

  const typePool = pool.filter(p => p.type === statsType);
  const qualifiedPool = typePool.filter(p =>
    statsType === 'BAT'
      ? isQualifiedBatter(p, thresholds.qualPA)
      : isQualifiedPitcher(p, thresholds.qualIPOuts)
  );

  let usedFallbackNotice = false;
  let candidatePool = typePool;
  if (enforceQual) {
    if (qualifiedPool.length > 0) {
      candidatePool = qualifiedPool;
    } else if (isRate) {
      usedFallbackNotice = true;
      candidatePool = typePool;
    } else {
      candidatePool = [];
    }
  }

  const dir = statsSortDir === 'asc' ? 1 : -1;
  const rows = candidatePool.sort((a, b) => {
    if (statsType === 'BAT') {
      const ma = calcBatMetrics(a.stats), mb = calcBatMetrics(b.stats);
      const getVal = (p, m) => {
        if (statsLeaderKey === 'hr') return p.stats.hr || 0;
        if (statsLeaderKey === 'rbi') return p.stats.rbi || 0;
        if (statsLeaderKey === 'h') return p.stats.h || 0;
        if (statsLeaderKey === 'sb') return p.stats.sb || 0;
        if (statsLeaderKey === 'ops') return m.ops;
        if (statsLeaderKey === 'obp') return m.obp;
        if (statsLeaderKey === 'slg') return m.slg;
        return m.avg;
      };
      return (getVal(a, ma) - getVal(b, mb)) * dir;
    }
    const ma = calcPitMetrics(a.stats), mb = calcPitMetrics(b.stats);
    const getVal = (p, m) => {
      if (statsLeaderKey === 'w') return p.stats.w || 0;
      if (statsLeaderKey === 'sv') return p.stats.sv || 0;
      if (statsLeaderKey === 'hld') return p.stats.hld || 0;
      if (statsLeaderKey === 'so') return p.stats.so || 0;
      if (statsLeaderKey === 'whip') return p.stats.ipOuts ? m.whip : 99;
      if (statsLeaderKey === 'k9') return p.stats.ipOuts ? (p.stats.so * 9) / m.ip : 0;
      if (statsLeaderKey === 'bb9') return p.stats.ipOuts ? (p.stats.bb * 9) / m.ip : 99;
      return p.stats.ipOuts ? m.era : 99;
    };
    return (getVal(a, ma) - getVal(b, mb)) * dir;
  }).slice(0, 40);

  const qualLabel = statsType === 'BAT'
    ? `規定打席：${thresholds.qualPA} PA`
    : `規定投球局數：${thresholds.qualIP}.0 IP`;

  document.getElementById('view-stats').innerHTML = `
    <div class="pawa-card p-4 space-y-3">
      <div class="stats-toolbar flex flex-wrap justify-between gap-2">
        <div class="flex gap-2 flex-wrap">
          <button onclick="statsScope='TEAM';renderStats();" class="px-3 py-1.5 rounded-lg text-xs font-black ${statsScope === 'TEAM' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'}">本隊</button>
          <button onclick="statsScope='LEAGUE';renderStats();" class="px-3 py-1.5 rounded-lg text-xs font-black ${statsScope === 'LEAGUE' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'}">全聯盟</button>
          <button onclick="statsQualOnly=!statsQualOnly;renderStats();" class="qual-btn px-3 py-1.5 rounded-lg text-xs font-black border ${enforceQual ? 'bg-amber-500/20 border-amber-400 text-amber-200' : 'bg-slate-800 border-slate-700 text-slate-300'}">${isRate ? '率統計強制規定' : (statsQualOnly ? '僅顯示規定門檻' : '全部累計（可切規定）')}</button>
        </div>
        <div class="flex gap-2">
          <button onclick="statsType='BAT';statsLeaderKey='avg';statsSortDir='desc';renderStats();" class="px-3 py-1.5 rounded-lg text-xs font-black ${statsType === 'BAT' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'}">野手</button>
          <button onclick="statsType='PIT';statsLeaderKey='era';statsSortDir='asc';renderStats();" class="px-3 py-1.5 rounded-lg text-xs font-black ${statsType === 'PIT' ? 'bg-pink-600 text-white' : 'bg-slate-800 text-slate-300'}">投手</button>
        </div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-2 bg-slate-900/80 border border-slate-700/80 rounded-xl px-3 py-2 text-xs">
        <div class="flex items-center gap-2 flex-wrap">
          <span class="px-2 py-0.5 rounded bg-blue-950 border border-blue-500/40 text-blue-200 font-black tabular-nums">${qualLabel}</span>
          <span class="text-slate-400">基準：聯盟最多 ${thresholds.maxGames} 場 · 符合規定 ${qualifiedPool.length} 人</span>
        </div>
        <span class="text-amber-300 font-bold">${isRate ? '率統計（打擊率/OPS/防禦率/WHIP）嚴格篩選規定' : '累計統計保留全體，可依徽章辨識規定'}</span>
      </div>
      ${usedFallbackNotice ? `<div class="bg-amber-950/70 border border-amber-500/50 text-amber-200 rounded-xl px-3 py-2 text-xs font-bold">季初尚無選手達${qualLabel}，暫以全體樣本顯示供參考。</div>` : ''}
      <div class="overflow-x-auto">
        <table class="w-full text-xs sm:text-sm text-left tabular-nums">
          <thead class="bg-slate-800 text-slate-400">
            ${statsType === 'BAT'
              ? `<tr><th class="p-2">球員</th><th class="p-2">隊</th><th class="p-2">PA</th><th class="p-2 cursor-pointer" onclick="toggleStatsSort('avg')">打擊率</th><th class="p-2 cursor-pointer" onclick="toggleStatsSort('h')">安打</th><th class="p-2 cursor-pointer" onclick="toggleStatsSort('hr')">全壘打</th><th class="p-2 cursor-pointer" onclick="toggleStatsSort('rbi')">打點</th><th class="p-2 cursor-pointer" onclick="toggleStatsSort('ops')">OPS</th></tr>`
              : `<tr><th class="p-2">球員</th><th class="p-2">隊</th><th class="p-2">IP</th><th class="p-2 cursor-pointer" onclick="toggleStatsSort('era')">防禦率</th><th class="p-2 cursor-pointer" onclick="toggleStatsSort('w')">勝投</th><th class="p-2 cursor-pointer" onclick="toggleStatsSort('sv')">救援</th><th class="p-2">WHIP</th></tr>`}
          </thead>
          <tbody class="divide-y divide-slate-800">
            ${rows.map(p => {
              const isQual = statsType === 'BAT'
                ? isQualifiedBatter(p, thresholds.qualPA)
                : isQualifiedPitcher(p, thresholds.qualIPOuts);
              const qualBadge = isQual
                ? `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-black">規定</span>`
                : `<span class="ml-1.5 px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700 text-[10px] font-bold">未達</span>`;
              if (statsType === 'BAT') {
                const m = calcBatMetrics(p.stats);
                return `<tr>
                  <td class="p-2 font-bold"><button onclick="openPlayerModal('${p.id}')" class="hover:text-yellow-300">${p.name}</button>${qualBadge}</td>
                  <td class="p-2">${p.teamName}</td>
                  <td class="p-2 text-slate-300">${p.stats.pa || 0}</td>
                  <td class="p-2 text-emerald-400 font-black">${m.avgStr}</td>
                  <td class="p-2">${p.stats.h || 0}</td><td class="p-2 text-orange-400">${p.stats.hr || 0}</td>
                  <td class="p-2">${p.stats.rbi || 0}</td>
                  <td class="p-2">${m.opsStr}</td>
                </tr>`;
              }
              const m = calcPitMetrics(p.stats);
              return `<tr>
                <td class="p-2 font-bold"><button onclick="openPlayerModal('${p.id}')" class="hover:text-yellow-300">${p.name}</button>${qualBadge}</td>
                <td class="p-2">${p.teamName}</td>
                <td class="p-2 text-slate-300">${m.ipStr}</td>
                <td class="p-2 text-cyan-400 font-black">${m.eraStr}</td>
                <td class="p-2">${p.stats.w || 0}</td>
                <td class="p-2 text-pink-400">${p.stats.sv || 0}</td>
                <td class="p-2">${m.whipStr}</td>
              </tr>`;
            }).join('') || `<tr><td colspan="7" class="p-4 text-center text-slate-500">目前尚無符合條件的選手</td></tr>`}
          </tbody>
        </table>
      </div>
    </div>`;
}

function renderOffseason() {
  const box = document.getElementById('view-offseason');
  const same = box.dataset.phase === state.phase;
  const pageY = window.scrollY;
  const tops = [...box.querySelectorAll('.overflow-y-auto')].map(el => el.scrollTop);
  renderOffseasonBody();
  const steps = [
    ['FA 動向', PHASES.OFF_FA_NOTICE], ['契約調整', PHASES.OFF_CONTRACT_RELEASE],
    ['選秀會議', PHASES.OFF_DRAFT], ['FA 市場', PHASES.OFF_FA],
    ['戰力外補強', PHASES.OFF_CLAIMS], ['能力訓練', PHASES.OFF_TRAINING]
  ];
  const current = steps.findIndex(x => x[1] === state.phase);
  const progress = current < 0 ? 0 : Math.round(((current + 1) / steps.length) * 100);
  const workflow = `<section class="offseason-command pawa-card">
    <div class="offseason-command-head"><div><span class="eyebrow">FRONT OFFICE · OFFSEASON</span><h2>季末作業中心 <small>${state.year} SEASON</small></h2><p>逐項完成球團人事、選秀與戰力建置，為新球季做好準備。</p></div><div class="offseason-progress"><strong>${progress}%</strong><span>流程進度</span></div></div>
    <div class="offseason-progress-track"><i style="width:${progress}%"></i></div>
    <div class="offseason-steps">${steps.map((x,i)=>`<div class="offseason-step ${i<current?'is-done':''} ${i===current?'is-current':''}"><span>${i<current?'✓':String(i+1).padStart(2,'0')}</span><b>${x[0]}</b></div>`).join('')}</div>
    <div class="offseason-note"><b>目前階段：</b>${state.phase} <span>請完成本階段操作後，使用右上角「進入下階段」繼續。</span></div>
  </section>`;
  box.insertAdjacentHTML('afterbegin', workflow);
  box.dataset.phase = state.phase;
  if (!same) return;
  box.querySelectorAll('.overflow-y-auto').forEach((el, i) => { el.scrollTop = tops[i] || 0; });
  window.scrollTo(0, pageY);
}

function renderPosTraining(p, pendingMap, remPts) {
  const items = TRAIN_POSITIONS.filter(g => g !== posGroup(p.pos)).map(g => {
    const key = 'pos_' + g, add = pendingMap[key] || 0;
    let level = getPosLevel(p, g), prog = (p.posProgress?.[g] || 0) + add;
    while (level < 2 && prog >= 10) { level++; prog -= 10; }
    const name = g === 'OF' ? '外' : POS_ZH[g];
    const text = level >= 2 ? '完全' : `${level ? '半熟' : '未學'} ${prog}/10`;
    const b = (fn, sign, off) => `<button onclick="${fn}('${p.id}','${key}')" ${off ? 'disabled' : ''} class="w-7 py-0.5 rounded bg-slate-800 text-white text-xs font-black ${off ? 'opacity-30' : 'hover:bg-blue-700'}">${sign}</button>`;
    return `<div class="bg-slate-950/70 border ${add ? 'border-emerald-500/60' : 'border-slate-800'} rounded-lg p-1.5 flex items-center justify-between gap-1">
      ${b('undoPendingTrainingPoint', '-', !add)}
      <div class="text-center text-[11px] font-bold text-slate-300 whitespace-nowrap">${name}・<span class="${level >= 2 ? 'text-amber-300' : 'text-slate-400'}">${text}</span></div>
      ${b('addPendingTrainingPoint', '+', level >= 2 || remPts < 1)}
    </div>`;
  }).join('');
  return `<div class="text-[11px] font-bold text-slate-400">守位訓練（10 點半熟：守備力一半；再 10 點完全熟練）</div>
    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">${items}</div>`;
}

function renderOffseasonBody() {
  const team = getUserTeam(), os = state.offseason, box = document.getElementById('view-offseason');
  if (state.phase === PHASES.REGULAR || state.phase === PHASES.PLAYOFF_FIRST || state.phase === PHASES.PLAYOFF_FINAL || state.phase === PHASES.CHAMPIONSHIP) {
    box.innerHTML = `<div class="pawa-card p-6 text-center space-y-2">
      <div class="text-base font-black text-white">💼 季末作業尚未開始</div>
      <p class="text-xs text-slate-400">目前處於「${state.phase}」階段，完成總冠軍賽後將自動進入自由球員動向與季末作業。</p>
    </div>`;
    return;
  }
  if (state.phase === PHASES.OFF_FA_NOTICE) {
    const list = os.faPool || [];
    box.innerHTML = `<div class="pawa-card p-4 space-y-3">
      <h3 class="font-black text-lg text-white">📢 自由球員動向通知（共 ${list.length} 人宣言）</h3>
      <p class="text-xs text-slate-400">以下為本季結束後宣告行使 FA 權利的球員。點擊右上角「進入下階段 ▶」將進入契約更改與戰力外階段。</p>
      <div class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        ${list.map(f => `<div class="bg-slate-900/70 border border-slate-700 rounded-xl p-3 flex items-center justify-between gap-2">
          <div>
            <div class="flex items-center gap-2">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">${f.faRank}級</span>
              <span class="font-black text-white">${f.player.name}</span>
              <span class="text-xs text-slate-400">${f.origTeamName} · ${f.player.age}歲 · ${getUniquePosLabels(f.player).join('/')}</span>
            </div>
            <div class="text-xs text-slate-400 mt-1">要價 ${formatMoney(f.askSalary)} 萬 · 補償金 ${formatMoney(f.compMoney)} 萬</div>
          </div>
          <button onclick="openPlayerModal('${f.player.id}')" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold">卡</button>
        </div>`).join('') || '<div class="col-span-full text-slate-500 text-sm py-4">本季無球員宣言行使 FA。</div>'}
      </div>
    </div>`;
  } else if (state.phase === PHASES.OFF_CONTRACT_RELEASE) {
    const plan = getBatchSalaryPlan(batchSalaryScope);
    const deltaText = plan.totalDelta > 0 ? `<span class="text-red-400">淨支出 ${formatMoney(plan.totalDelta)} 萬</span>` : plan.totalDelta < 0 ? `<span class="text-emerald-400">淨節省 ${formatMoney(Math.abs(plan.totalDelta))} 萬</span>` : `<span class="text-slate-400">無變動</span>`;
    const isMobile = document.body.classList.contains('ui-mode-mobile');
    const getVerdictColor = (verdict) => verdict.includes('MVP') || verdict.includes('王牌') ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
      : verdict.includes('主力') || verdict.includes('稱職') ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : verdict === '低迷' || verdict === '偏高' ? 'bg-red-500/20 text-red-300 border-red-500/40'
      : 'bg-slate-700/60 text-slate-300 border-slate-600';

    const contractListHtml = isMobile
      ? `<div class="space-y-2.5">
          ${team.players.map(p => {
            const ev = evaluateSalaryBySeasonStats(p);
            const vColor = getVerdictColor(ev.verdict);
            const posLabel = getUniquePosLabels(p).join('/');
            return `<div class="bg-slate-900/80 border border-slate-700 rounded-xl p-3 space-y-2.5 tabular-nums">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <button onclick="openPlayerModal('${p.id}')" class="font-black text-white text-sm hover:text-yellow-300 underline decoration-slate-600 underline-offset-2 truncate">${p.name}</button>
                  <span class="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-slate-200 text-[11px] font-bold flex-shrink-0">${p.age}歲 · ${posLabel}</span>
                </div>
                <span class="px-2 py-0.5 rounded border text-[11px] font-black flex-shrink-0 ${vColor}">${ev.verdict}</span>
              </div>
              <div class="grid grid-cols-2 gap-2 bg-slate-950/60 border border-slate-800 rounded-lg p-2 text-xs">
                <div>
                  <div class="text-[10px] text-slate-400">目前年薪</div>
                  <div class="font-black text-amber-300 text-sm">${formatMoney(p.salary)} 萬</div>
                </div>
                <div class="text-right">
                  <div class="text-[10px] text-slate-400">建議年薪</div>
                  <button onclick="applySuggestedSalary('${p.id}')" title="套用建議年薪" class="font-black text-cyan-300 hover:text-cyan-200 underline text-sm">${formatMoney(ev.suggested)} 萬</button>
                </div>
              </div>
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 flex-1">
                  <button onclick="adjustUserSalary('${p.id}',-100)" class="flex-1 py-1.5 bg-red-900 hover:bg-red-800 rounded-lg text-xs font-black text-white">-100萬</button>
                  <button onclick="adjustUserSalary('${p.id}',100)" class="flex-1 py-1.5 bg-emerald-900 hover:bg-emerald-800 rounded-lg text-xs font-black text-white">+100萬</button>
                </div>
                <button onclick="userReleasePlayer('${p.id}')" class="px-3.5 py-1.5 bg-red-600 hover:bg-red-500 rounded-lg text-xs font-black text-white flex-shrink-0">釋出</button>
              </div>
            </div>`;
          }).join('')}
        </div>`
      : `<div class="overflow-x-auto"><table class="w-full text-xs sm:text-sm text-left tabular-nums"><thead class="bg-slate-800 text-xs text-slate-400"><tr><th class="p-2">球員</th><th class="p-2">守位</th><th class="p-2">${state.year} 年成績</th><th class="p-2 text-center">評價</th><th class="p-2 text-right">建議年薪</th><th class="p-2 text-right">目前年薪</th><th class="p-2 text-center">調整 (100萬)</th><th class="p-2 text-center">釋出</th></tr></thead><tbody class="divide-y divide-slate-800">${team.players.map(p => {
          const ev = evaluateSalaryBySeasonStats(p);
          const vColor = getVerdictColor(ev.verdict);
          return `<tr><td class="p-2 font-bold whitespace-nowrap"><button onclick="openPlayerModal('${p.id}')" class="hover:text-yellow-300">${p.name}</button></td><td class="p-2 whitespace-nowrap">${getUniquePosLabels(p).join('/')}</td><td class="p-2 text-slate-200 whitespace-nowrap">${ev.summary}</td><td class="p-2 text-center whitespace-nowrap"><span class="px-2 py-0.5 rounded border text-[11px] font-black ${vColor}">${ev.verdict}</span></td><td class="p-2 text-right whitespace-nowrap"><button onclick="applySuggestedSalary('${p.id}')" title="套用建議年薪" class="text-cyan-300 hover:text-cyan-200 underline font-bold">${formatMoney(ev.suggested)}萬</button></td><td class="p-2 text-right font-black text-amber-300 whitespace-nowrap">${formatMoney(p.salary)}萬</td><td class="p-2 text-center whitespace-nowrap"><div class="contract-adjust-btns"><button onclick="adjustUserSalary('${p.id}',-100)" class="px-2 py-1 bg-red-900 hover:bg-red-800 rounded text-xs mr-1">-100</button><button onclick="adjustUserSalary('${p.id}',100)" class="px-2 py-1 bg-emerald-900 hover:bg-emerald-800 rounded text-xs">+100</button></div></td><td class="p-2 text-center whitespace-nowrap"><button onclick="userReleasePlayer('${p.id}')" class="px-2 py-1 bg-red-600 hover:bg-red-500 rounded text-xs font-bold">釋出</button></td></tr>`;
        }).join('')}</tbody></table></div>`;

    box.innerHTML = `<div class="pawa-card p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-black text-lg text-white">契約更改與戰力外（${state.year} 年成績依據）</h3>
        <span class="text-xs text-slate-400">${isMobile ? '點擊球員姓名可查看完整成績與能力值' : '可單獨點擊建議年薪，或使用下方一鍵批次套用'}</span>
      </div>
      <div class="bg-slate-900/80 border border-slate-700 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-1.5 flex-wrap">
          <span class="text-xs font-bold text-slate-400 mr-1">批次範圍：</span>
          <button onclick="setBatchSalaryScope('ALL')" class="px-2.5 py-1 rounded-lg text-xs font-black ${batchSalaryScope === 'ALL' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'}">全部套用</button>
          <button onclick="setBatchSalaryScope('RAISE')" class="px-2.5 py-1 rounded-lg text-xs font-black ${batchSalaryScope === 'RAISE' ? 'bg-red-600 text-white' : 'bg-slate-800 text-slate-300'}">僅套用加薪</button>
          <button onclick="setBatchSalaryScope('CUT')" class="px-2.5 py-1 rounded-lg text-xs font-black ${batchSalaryScope === 'CUT' ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'}">僅套用減薪</button>
        </div>
        <div class="flex items-center gap-3 flex-wrap">
          <div class="text-xs font-bold text-slate-300 tabular-nums">將調整 <span class="text-white font-black">${plan.changes.length}</span> 人 · ${deltaText}</div>
          <button onclick="openBatchSalaryModal()" class="btn-gold text-xs font-black px-3.5 py-1.5 rounded-lg shadow">⚡ 一鍵套用建議年薪</button>
        </div>
      </div>
      ${contractListHtml}
    </div>`;
  } else if (state.phase === PHASES.OFF_DRAFT) {
    const myResults = os.draftResults[team.id] || [];
    const done = os.draftRound > 10 || isTeamDraftDone(team.id) || os.draftPool.every(p => p.draftedBy);
    const filterFn = (p) => {
      if (p.draftedBy) return false;
      if (draftFilterPos === 'PIT') return p.type === 'PIT';
      if (draftFilterPos === 'C') return p.pos === 'C';
      if (draftFilterPos === 'IF') return ['1B', '2B', '3B', 'SS'].includes(p.pos);
      if (draftFilterPos === 'OF') return ['LF', 'CF', 'RF'].includes(p.pos);
      return true;
    };
    const filtered = os.draftPool.filter(filterFn).sort((a, b) => {
      if (draftSortKey === 'age') return a.age - b.age;
      if (draftSortKey === 'salary') return (b.signBonus || 0) - (a.signBonus || 0);
      if (draftSortKey === 'velocity') return (b.velocity || 0) - (a.velocity || 0);
      return getPlayerOVR(b) - getPlayerOVR(a);
    });
    const logs = os.draftLotteryLogs || [];
    box.innerHTML = `<div class="space-y-4">
      <div class="pawa-card p-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="font-black text-lg text-white">🎓 選秀會議｜${os.draftRound <= 10 ? `第 ${os.draftRound} 輪` : '選秀結束'}${os.draftRound === 1 ? `（第 ${os.draftRound1Sub || 1} 次同時指名）` : ''}</h3>
          <p class="text-xs text-slate-400">本隊已指名 ${myResults.length} / 10 人 · 第 1 輪若與其他球團重複指名將觸發「互動式信封抽籤」</p>
        </div>
        <div class="flex items-center gap-2">
          ${!done ? `<button onclick="userPassDraft()" class="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold">結束本隊指名</button>` : `<span class="px-3 py-1.5 rounded-lg bg-emerald-600/30 border border-emerald-500 text-emerald-200 text-xs font-black">本隊選秀已完成，可進入下階段 ▶</span>`}
        </div>
      </div>
      ${logs.length ? `<div class="pawa-card p-3 flex flex-wrap gap-1.5 text-[11px] font-bold">${logs.map(l => `<span class="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-amber-200">${l}</span>`).join('')}</div>` : ''}
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-8 pawa-card p-4 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex gap-1.5 flex-wrap">
              ${[['ALL', '全部'], ['PIT', '投手'], ['C', '捕手'], ['IF', '內野'], ['OF', '外野']].map(([k, lbl]) => `<button onclick="draftFilterPos='${k}';renderOffseason();" class="px-2.5 py-1 rounded text-xs font-black ${draftFilterPos === k ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'}">${lbl}</button>`).join('')}
            </div>
            <div class="flex gap-1.5">
              ${[['ovr', '總評'], ['age', '年齡'], ['salary', '簽約金']].map(([k, lbl]) => `<button onclick="draftSortKey='${k}';renderOffseason();" class="px-2 py-1 rounded text-xs font-bold ${draftSortKey === k ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300'}">${lbl}</button>`).join('')}
            </div>
          </div>
          <div class="max-h-[55vh] overflow-y-auto space-y-2 pr-1">
            ${filtered.slice(0, 50).map(p => `<div class="bg-slate-900/70 border ${p.isGenius ? 'border-yellow-400/70' : 'border-slate-700'} rounded-xl p-2.5 flex flex-wrap items-center justify-between gap-2">
              <div class="space-y-1 min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-black text-white">${p.name}</span>
                  ${p.isGenius ? `<span class="px-1.5 py-0.5 rounded bg-yellow-400 text-slate-950 text-[10px] font-black">天才型</span>` : ''}
                  <span class="text-xs text-slate-400">${p.origin || ''} · ${p.age}歲 · ${getUniquePosLabels(p).join('/')} · 總評 <b class="text-yellow-300">${getPlayerOVR(p)}</b></span>
                </div>
                ${getInlinePlayerBadges(p)}
              </div>
              <div class="flex items-center gap-2 flex-shrink-0">
                <button onclick="openPlayerModal('${p.id}')" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold">卡</button>
                <button onclick="userDraftPlayer('${p.id}')" ${done ? 'disabled' : ''} class="btn-gold text-xs font-black px-3 py-1 rounded-lg ${done ? 'opacity-40 cursor-not-allowed' : ''}">指名</button>
              </div>
            </div>`).join('')}
          </div>
        </div>
        <div class="lg:col-span-4 pawa-card p-4 space-y-2">
          <h4 class="font-black text-sm text-white">📋 本隊指名結果（${myResults.length}）</h4>
          <div class="space-y-1.5">
            ${myResults.map(r => `<div class="bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-2 text-xs flex items-center justify-between"><span class="font-black text-white">${r.round}位 · ${r.name}</span><span class="text-amber-300 font-bold">${r.note || ''}</span></div>`).join('') || '<div class="text-xs text-slate-500">尚未指名球員</div>'}
          </div>
        </div>
      </div>
    </div>`;
  } else if (state.phase === PHASES.OFF_FA) {
    const avail = (os.faPool || []).filter(f => !f.signed);
    const isMobile = document.body.classList.contains('ui-mode-mobile');
    box.innerHTML = `<div class="pawa-card p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-black text-lg text-white">🌟 自由球員市場（可網羅 ${avail.length} 人）</h3>
        <span class="text-xs text-amber-300 font-bold tabular-nums">本隊資金：${formatMoney(team.funds)} 萬 · 陣容 ${team.players.length}/${TEAM_ROSTER_LIMIT}</span>
      </div>
      <div class="space-y-2.5">
        ${avail.map(f => {
          const p = f.player;
          const isOwn = f.origTeamId === team.id;
          const totalCost = f.askSalary + (isOwn ? 0 : f.compMoney);
          const posLabel = p.type === 'PIT' ? getPitcherRoleLabel(p) : getPosShort(p.pos);
          const failBadge = f.failedAttempts ? `<span class="px-1.5 py-0.5 rounded bg-red-950/80 text-red-300 border border-red-500/40 text-[10px] font-black">交涉受阻 ${f.failedAttempts} 次（前次 ${f.lastFailRate ?? '-'}%）</span>` : '';
          if (isMobile) {
            return `<div class="bg-slate-900/80 border border-slate-700 rounded-xl p-3 space-y-2.5 tabular-nums">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40 flex-shrink-0">${f.faRank}級</span>
                  <button onclick="openPlayerModal('${p.id}')" class="font-black text-white text-sm hover:text-yellow-300 underline decoration-slate-600 underline-offset-2 truncate">${p.name}</button>
                </div>
                <span class="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-600 text-slate-200 text-[11px] font-bold flex-shrink-0">${posLabel}</span>
              </div>
              ${failBadge ? `<div>${failBadge}</div>` : ''}
              <div class="grid grid-cols-2 gap-2 bg-slate-950/60 border border-slate-800 rounded-lg p-2 text-xs">
                <div>
                  <div class="text-[10px] text-slate-400">要價年薪</div>
                  <div class="font-black text-amber-300 text-sm">${formatMoney(f.askSalary)} 萬</div>
                </div>
                <div class="text-right">
                  <div class="text-[10px] text-slate-400">補償條件</div>
                  <div class="font-bold text-slate-200">${isOwn ? '母隊續留免補償' : `補償 ${formatMoney(f.compMoney)} 萬`}</div>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <button onclick="openPlayerModal('${p.id}')" class="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold">卡</button>
                <button onclick="signFAPlayer('${p.id}')" class="btn-gold flex-1 py-1.5 rounded-lg text-xs font-black">簽約 (${formatMoney(totalCost)}萬)</button>
              </div>
            </div>`;
          }
          return `<div class="bg-slate-900/75 border border-slate-700 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div class="space-y-1.5 min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">${f.faRank}級</span>
                <span class="font-black text-white text-sm">${p.name}</span>
                ${failBadge}
                <span class="text-xs text-slate-400">${f.origTeamName} · ${p.age}歲 · ${posLabel} · 總評 <b class="text-yellow-300">${getPlayerOVR(p)}</b></span>
              </div>
              <div>${getInlinePlayerBadges(p)}</div>
              <div class="text-xs text-slate-300 tabular-nums">${state.year}年成績：${getPlayerStatSummary(p)}</div>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0 flex-wrap">
              <div class="text-right text-xs tabular-nums mr-1">
                <div class="font-black text-amber-300">年薪 ${formatMoney(f.askSalary)} 萬</div>
                <div class="text-slate-400">${isOwn ? '母隊續留免補償' : `補償 ${formatMoney(f.compMoney)} 萬`}</div>
              </div>
              <button onclick="openPlayerModal('${p.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold">卡</button>
              <button onclick="signFAPlayer('${p.id}')" class="btn-gold px-3 py-1.5 rounded-lg text-xs font-black">簽約 (${formatMoney(totalCost)}萬)</button>
            </div>
          </div>`;
        }).join('') || '<div class="text-slate-500 text-sm py-6 text-center">目前無未簽約之 FA 球員。</div>'}
      </div>
    </div>`;
  } else if (state.phase === PHASES.OFF_CLAIMS) {
    const pool = os.releasedPool || [];
    box.innerHTML = `<div class="pawa-card p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h3 class="font-black text-lg text-white">🧲 戰力外補強（可網羅 ${pool.length} 人）</h3>
        <span class="text-xs text-amber-300 font-bold tabular-nums">本隊資金：${formatMoney(team.funds)} 萬 · 陣容 ${team.players.length}/${TEAM_ROSTER_LIMIT}</span>
      </div>
      <div class="space-y-2">
        ${pool.map(p => `<div class="bg-slate-900/75 border border-slate-700 rounded-xl p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div class="space-y-1.5 min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-black text-white text-sm">${p.name}</span>
              <span class="text-xs text-slate-400">原 ${p.prevTeamName || '-'} · ${p.age}歲 · ${getUniquePosLabels(p).join('/')} · 總評 <b class="text-yellow-300">${getPlayerOVR(p)}</b></span>
            </div>
            <div>${getInlinePlayerBadges(p)}</div>
            <div class="text-xs text-slate-300 tabular-nums">${state.year}年成績：${getPlayerStatSummary(p)}</div>
          </div>
          <div class="flex items-center gap-2 flex-shrink-0">
            <span class="text-xs font-black text-amber-300 tabular-nums mr-1">簽約年薪 ${formatMoney(p.askSalary)} 萬</span>
            <button onclick="openPlayerModal('${p.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold">卡</button>
            <button onclick="signReleasedPlayer('${p.id}')" class="btn-emerald px-3 py-1.5 rounded-lg text-xs font-black">網羅</button>
          </div>
        </div>`).join('') || '<div class="text-slate-500 text-sm py-6 text-center">目前無戰力外可網羅球員。</div>'}
      </div>
    </div>`;
  } else if (state.phase === PHASES.OFF_TRAINING) {
    ensurePendingTrainingState();
    const pendSummary = getTotalPendingTrainingStats();
    const batStats = [['traj', '彈道'], ['meet', '巧打'], ['power', '力量'], ['speed', '跑力'], ['arm', '肩力'], ['field', '守備'], ['catch', '捕球']];
    const pitStats = [['velocity', '球速'], ['control', '控球'], ['stamina', '體力'], ['breaking', '變化']];
    // 固定訓練名單順序：建立一次後不再隨剩餘點數或暫存分配動態重排
    const orderIds = Array.isArray(os.trainingOrderIds) && os.trainingOrderIds.length
      ? os.trainingOrderIds
      : [...team.players].sort((a, b) => (a.type === b.type ? getPlayerOVR(b) - getPlayerOVR(a) : (a.type === 'BAT' ? -1 : 1))).map(p => p.id);
    const orderMap = new Map(orderIds.map((id, i) => [id, i]));
    const sorted = [...team.players].sort((a, b) => (orderMap.get(a.id) ?? 9999) - (orderMap.get(b.id) ?? 9999));
    box.innerHTML = `<div class="pawa-card p-4 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="font-black text-lg text-white">🏋️ 季後能力訓練（暫存分配模式）</h3>
          <p class="text-xs text-slate-400">可自由使用 <b class="text-white">+ / -</b> 調整點數（彈道每投入 <b class="text-amber-300">1點</b> 累計進度，滿 <b class="text-amber-300">10</b> 晉升一級並保留餘數，上限4），確認無誤後點擊「確定送出訓練結果」才會正式套用！</p>
        </div>
        <div class="flex items-center gap-2 flex-wrap">
          <span class="px-2.5 py-1 rounded-lg bg-slate-800 border border-slate-700 text-xs font-bold text-amber-300 tabular-nums">待送出：${pendSummary.players} 人 / ${pendSummary.points} 點</span>
          <button onclick="cancelAllPendingTraining()" ${pendSummary.points === 0 ? 'disabled' : ''} class="px-3 py-1.5 rounded-lg bg-slate-700 hover:bg-red-700 text-white text-xs font-black ${pendSummary.points === 0 ? 'opacity-40 cursor-not-allowed' : ''}">↺ 全部取消</button>
          <button onclick="commitAllPendingTraining()" ${pendSummary.points === 0 ? 'disabled' : ''} class="btn-emerald px-4 py-1.5 rounded-lg text-xs font-black shadow ${pendSummary.points === 0 ? 'opacity-40 cursor-not-allowed' : ''}">✅ 確定送出訓練結果</button>
        </div>
      </div>
      <div class="space-y-2 max-h-[65vh] overflow-y-auto pr-1">
        ${sorted.map(p => {
          const totalPts = os.trainingPoints[p.id] || 0;
          const remPts = getRemainingTrainingPoints(p.id);
          const pendingMap = getPendingMap(p.id);
          const spentHere = getPendingSpentForPlayer(p.id);
          const statDefs = p.type === 'BAT' ? batStats : pitStats;
          if (totalPts === 0 && spentHere === 0) return '';
          return `<div class="bg-slate-900/75 border ${spentHere > 0 ? 'border-emerald-500/70' : 'border-slate-700'} rounded-xl p-3 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-black text-white text-sm">${p.name}</span>
                <span class="text-xs text-slate-400">${p.age}歲 · ${getUniquePosLabels(p).join('/')} · 成長：${p.growth}</span>
                <span class="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-black tabular-nums">剩餘 ${remPts} / ${totalPts} 點</span>
              </div>
              <div class="flex items-center gap-1.5">
                ${spentHere > 0 ? `<button onclick="resetPlayerPendingTraining('${p.id}')" class="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-white text-xs font-bold">重設</button>` : ''}
                <button onclick="openPlayerModal('${p.id}')" class="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold">卡</button>
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              ${statDefs.map(([k, lbl]) => {
                const addCnt = pendingMap[k] || 0;
                const cost = getTrainingStatCost(k);
                if (k === 'traj') {
                  const tp = getTrajPreview(p, addCnt);
                  const canAdd = remPts >= cost && tp.previewTraj < 4;
                  const barPct = tp.previewTraj >= 4 ? 100 : (tp.previewProg * 10);
                  return `<div class="bg-slate-950/70 border ${addCnt > 0 ? 'border-emerald-500/60' : 'border-slate-800'} rounded-lg p-2 flex flex-col gap-1.5">
                    <div class="flex items-center justify-between text-xs gap-1">
                      <span class="font-bold text-slate-300">${lbl}${addCnt > 0 ? ` <span class="text-[10px] text-amber-300">(+${addCnt}點)</span>` : ''}</span>
                      <span class="font-black tabular-nums ${tp.gainedTraj > 0 ? 'text-emerald-400' : 'text-white'}">${tp.gainedTraj > 0 ? `${tp.baseTraj}→${tp.previewTraj} (+${tp.gainedTraj})` : tp.previewTraj}</span>
                    </div>
                    <div class="space-y-0.5">
                      <div class="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div class="h-full rounded-full transition-all duration-150 ${tp.previewTraj >= 4 ? 'bg-amber-400' : 'bg-emerald-400'}" style="width:${barPct}%"></div>
                      </div>
                      <div class="text-[10px] text-center font-bold tabular-nums ${tp.previewTraj >= 4 ? 'text-amber-300' : 'text-slate-400'}">${tp.previewTraj >= 4 ? 'MAX (已滿級)' : `進度 ${tp.previewProg} / 10`}</div>
                    </div>
                    <div class="flex items-center gap-1">
                      <button onclick="undoPendingTrainingPoint('${p.id}','${k}')" ${addCnt === 0 ? 'disabled' : ''} class="flex-1 py-0.5 rounded bg-slate-800 hover:bg-red-800 text-white text-xs font-black ${addCnt === 0 ? 'opacity-30 cursor-not-allowed' : ''}">-</button>
                      <button onclick="addPendingTrainingPoint('${p.id}','${k}')" ${!canAdd ? 'disabled' : ''} class="flex-1 py-0.5 rounded bg-blue-700 hover:bg-blue-600 text-white text-xs font-black ${!canAdd ? 'opacity-30 cursor-not-allowed' : ''}">+</button>
                    </div>
                  </div>`;
                }
                const step = 1;
                const maxVal = k === 'velocity' ? 165 : 99;
                const curVal = p[k] || (k === 'velocity' ? 140 : 50);
                const nextVal = Math.min(maxVal, curVal + addCnt * step);
                const canAdd = remPts >= cost && nextVal < maxVal;
                return `<div class="bg-slate-950/70 border ${addCnt > 0 ? 'border-emerald-500/60' : 'border-slate-800'} rounded-lg p-2 flex flex-col gap-1.5">
                  <div class="flex items-center justify-between text-xs">
                    <span class="font-bold text-slate-300">${lbl}</span>
                    <span class="font-black tabular-nums ${addCnt > 0 ? 'text-emerald-400' : 'text-white'}">${nextVal}${addCnt > 0 ? `(+${addCnt * step})` : ''}</span>
                  </div>
                  <div class="flex items-center gap-1">
                    <button onclick="undoPendingTrainingPoint('${p.id}','${k}')" ${addCnt === 0 ? 'disabled' : ''} class="flex-1 py-0.5 rounded bg-slate-800 hover:bg-red-800 text-white text-xs font-black ${addCnt === 0 ? 'opacity-30 cursor-not-allowed' : ''}">-</button>
                    <button onclick="addPendingTrainingPoint('${p.id}','${k}')" ${!canAdd ? 'disabled' : ''} class="flex-1 py-0.5 rounded bg-blue-700 hover:bg-blue-600 text-white text-xs font-black ${!canAdd ? 'opacity-30 cursor-not-allowed' : ''}">+</button>
                  </div>
                </div>`;
              }).join('')}
            </div>
            ${p.type === 'BAT' ? renderPosTraining(p, pendingMap, remPts) : ''}
          </div>`;
        }).join('')}
      </div>
    </div>`;
  }
}


function renderFinance() {
  const team = getUserTeam();
  ensureTeamHistoryFields(team);
  const rank = getStandings(team.league).findIndex(t => t.id === team.id) + 1;
  const totalGames = team.wins + team.losses + team.ties;
  const pctStr = totalGames > 0 ? (team.wins / (team.wins + team.losses || 1)).toFixed(3).replace(/^0/, '') : '.500';
  const payroll = team.players.reduce((sum, p) => sum + (p.salary || 0), 0);
  const firstCount = getFirstRosterCount(team);
  const diffRuns = (team.runsScored || 0) - (team.runsAllowed || 0);
  const leagueChampCount = getTeamLeagueChampCount(team);
  const japanSeriesCount = getTeamJapanSeriesCount(team);
  const records = getLiveTeamRecords(team);

  const recItems = [
    ['生涯安打', records.batCareer.h],
    ['生涯全壘打', records.batCareer.hr],
    ['生涯打點', records.batCareer.rbi],
    ['生涯盜壘', records.batCareer.sb],
    ['單季打擊率', records.batSeason.avg],
    ['單季全壘打', records.batSeason.hr],
    ['生涯勝投', records.pitCareer.w],
    ['生涯奪三振', records.pitCareer.so],
    ['生涯救援', records.pitCareer.sv],
    ['生涯中繼', records.pitCareer.hld],
    ['單季防禦率', records.pitSeason.era],
    ['單季勝投', records.pitSeason.w],
    ['單季中繼', records.pitSeason.hld],
    ['單季救援', records.pitSeason.sv]
  ];

  const historyRows = [...team.seasonHistory].reverse().map(h => `
    <tr>
      <td class="p-2 font-black text-white">${h.year} 年</td>
      <td class="p-2 tabular-nums">${h.wins}勝${h.losses}敗${h.ties}和</td>
      <td class="p-2 text-center font-bold text-emerald-300">第 ${h.rank} 名</td>
      <td class="p-2 text-center">
        <div class="inline-flex items-center gap-1.5 flex-wrap justify-center">
          ${h.isLeagueChamp ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-black bg-sky-500/20 text-sky-200 border border-sky-400/50">🏅 聯盟優勝</span>` : ''}
          ${h.isChampion ? `<span class="px-2 py-0.5 rounded-full text-[11px] font-black bg-amber-500/20 text-amber-200 border border-amber-400/60">🏆 日本一</span>` : ''}
          ${(!h.isLeagueChamp && !h.isChampion) ? `<span class="text-slate-500 text-xs">-</span>` : ''}
        </div>
      </td>
    </tr>`).join('');

  document.getElementById('view-finance').innerHTML = `
    <div class="space-y-4">
      <div class="pawa-card p-4 sm:p-5 space-y-4">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div class="flex items-center gap-3.5 min-w-0">
            <div class="w-14 h-14 rounded-2xl border-2 border-white/20 flex-shrink-0 shadow-lg" style="background:${team.color}"></div>
            <div class="min-w-0">
              <h2 class="text-2xl font-black text-white truncate">${team.name}</h2>
              <p class="text-xs sm:text-sm text-slate-400 font-bold">${team.league} · 主場：${team.city}</p>
            </div>
          </div>
          <div class="flex items-center gap-2 flex-wrap">
            <div class="px-3.5 py-2 rounded-xl bg-sky-950/80 border border-sky-400/60 text-sky-200 font-black text-xs sm:text-sm shadow tabular-nums">
              🏅 聯盟優勝：${leagueChampCount} 次
            </div>
            <div class="px-3.5 py-2 rounded-xl bg-amber-950/80 border border-amber-400/60 text-amber-200 font-black text-xs sm:text-sm shadow tabular-nums">
              🏆 日本一：${japanSeriesCount} 次
            </div>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <div class="bg-slate-900/80 border border-slate-700/80 rounded-xl p-3.5">
            <div class="text-xs text-slate-400 font-bold">目前戰績 / 排名</div>
            <div class="text-lg font-black text-white mt-1">${team.wins}勝${team.losses}敗${team.ties}和</div>
            <div class="text-xs font-bold text-emerald-400 mt-0.5">第 ${rank} 名 · 勝率 ${pctStr}</div>
          </div>
          <div class="bg-slate-900/80 border border-slate-700/80 rounded-xl p-3.5">
            <div class="text-xs text-slate-400 font-bold">球團資金</div>
            <div class="text-lg font-black text-amber-300 mt-1">${formatMoney(team.funds)} 萬</div>
            <div class="text-xs text-slate-400 mt-0.5">團隊薪資 ${formatMoney(payroll)} 萬</div>
          </div>
          <div class="bg-slate-900/80 border border-slate-700/80 rounded-xl p-3.5">
            <div class="flex items-center justify-between gap-2">
              <span class="text-xs text-slate-400 font-bold">陣容人數</span>
              <button onclick="openRosterListModal()" class="text-xs font-black text-sky-400 hover:text-sky-300">點擊查看 ▸</button>
            </div>
            <div class="text-lg font-black text-white mt-1">${team.players.length} / ${TEAM_ROSTER_LIMIT} 人</div>
            <div class="text-xs font-bold text-blue-400 mt-0.5">一軍登錄 ${firstCount} / ${FIRST_ROSTER_LIMIT}</div>
          </div>
          <div class="bg-slate-900/80 border border-slate-700/80 rounded-xl p-3.5">
            <div class="text-xs text-slate-400 font-bold">得失分差</div>
            <div class="text-lg font-black ${diffRuns >= 0 ? 'text-emerald-400' : 'text-red-400'} mt-1">${diffRuns >= 0 ? '+' : ''}${diffRuns}</div>
            <div class="text-xs text-slate-400 mt-0.5">得 ${team.runsScored || 0} / 失 ${team.runsAllowed || 0}</div>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div class="lg:col-span-6 pawa-card p-4 space-y-3">
          <h3 class="font-black text-base text-white">📜 隊史紀錄保持人</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            ${recItems.map(([label, entry]) => `
              <div class="bg-slate-900/75 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between gap-2">
                <span class="text-slate-400 font-bold">${label}</span>
                ${entry ? `<span class="font-black text-amber-300 text-right">${entry.name} · ${entry.label}</span>` : `<span class="text-slate-600 font-bold">尚無紀錄</span>`}
              </div>`).join('')}
          </div>
        </div>

        <div class="lg:col-span-6 pawa-card p-4 space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="font-black text-base text-white">🗓️ 年度戰績與歷史</h3>
            <span class="text-xs text-slate-400 tabular-nums">聯盟 ${leagueChampCount} 次 · 日本一 ${japanSeriesCount} 次</span>
          </div>
          <div class="overflow-x-auto max-h-80 overflow-y-auto">
            <table class="w-full text-xs sm:text-sm text-left">
              <thead class="bg-slate-800 text-slate-400 sticky top-0">
                <tr><th class="p-2">年度</th><th class="p-2">戰績</th><th class="p-2 text-center">排名</th><th class="p-2 text-center">榮譽</th></tr>
              </thead>
              <tbody class="divide-y divide-slate-800">
                ${historyRows || `<tr><td colspan="4" class="p-4 text-center text-slate-500">尚未完成完整賽季，完成首季後將自動記錄於此。</td></tr>`}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>`;
}


function openRosterListModal() {
  const team = getUserTeam();
  const firstIds = getFirstRosterPlayerIds(team);
  const firstList = team.players.filter(p => firstIds.has(p.id)).sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));
  const farmList = team.players.filter(p => !firstIds.has(p.id)).sort((a, b) => getPlayerOVR(b) - getPlayerOVR(a));
  const renderRows = (list) => list.map(p => `
    <div class="flex items-center justify-between gap-2 bg-slate-800/80 border border-slate-700 rounded-lg px-3 py-2 text-xs">
      <div class="min-w-0">
        <button onclick="closeModal(); openPlayerModal('${p.id}')" class="font-black text-white hover:text-yellow-300 truncate">${p.name}</button>
        <span class="text-slate-400 ml-1.5">${p.type === 'PIT' ? getPitcherRoleLabel(p) : getUniquePosLabels(p).join('/')} · ${p.age}歲</span>
      </div>
      <div class="flex items-center gap-2 flex-shrink-0 tabular-nums">
        <span class="text-amber-300 font-bold">${formatMoney(p.salary)}萬</span>
        <span class="px-1.5 py-0.5 rounded bg-slate-900 text-yellow-300 font-black">OVR ${getPlayerOVR(p)}</span>
      </div>
    </div>`).join('') || '<div class="text-xs text-slate-500">無球員</div>';

  openModal(
    `👥 ${team.name} 陣容名單（${team.players.length} / ${TEAM_ROSTER_LIMIT} 人）`,
    `<div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div class="space-y-2">
        <div class="text-xs font-black text-emerald-300">一軍登錄（${firstList.length} / ${FIRST_ROSTER_LIMIT}）</div>
        <div class="space-y-1.5 max-h-80 overflow-y-auto pr-1">${renderRows(firstList)}</div>
      </div>
      <div class="space-y-2">
        <div class="text-xs font-black text-sky-300">二軍育成（${farmList.length}）</div>
        <div class="space-y-1.5 max-h-80 overflow-y-auto pr-1">${renderRows(farmList)}</div>
      </div>
    </div>`
  );
}


