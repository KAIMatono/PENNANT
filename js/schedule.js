// ===== 賽程日誌與比分板 =====
const boxBase = simulateSingleGame;
simulateSingleGame = function (home, away, isPlayoff = false) {
  const rbiBefore = new Map([home, away].flatMap(t => t.players.map(p => [p.id, p.stats?.rbi || 0])));
  const box = boxBase(home, away, isPlayoff);
  const n = box.innings, a = box.awayScore, h = box.homeScore;
  const spread = (runs, len) => { const line = Array(len).fill(0); for (let i = 0; i < runs; i++) line[randInt(0, len - 1)]++; return line; };
  if (n > 9) { // 延長賽：前九局打平，分差落在最後一局
    const base = Math.min(a, h);
    box.awayLine = [...spread(base, 9), ...Array(n - 9).fill(0)];
    box.homeLine = [...spread(base, 9), ...Array(n - 9).fill(0)];
    box.awayLine[n - 1] += a - base;
    box.homeLine[n - 1] += h - base;
  } else {
    box.awayLine = spread(a, n);
    box.homeLine = spread(h, n);
    // 主隊九上結束已領先就不打九下
    if (h > a && h - box.homeLine[n - 1] > a) {
      for (let i = box.homeLine[n - 1]; i > 0; i--) box.homeLine[randInt(0, n - 2)]++;
      box.homeLine[n - 1] = 'X';
    }
  }
  if (a !== h) {
    const win = h > a ? home : away;
    const drove = win.players.filter(p => p.type === 'BAT' && (p.stats?.rbi || 0) > rbiBefore.get(p.id));
    const pool = drove.length ? drove : win.lineup.map(s => win.players.find(p => p.id === s.playerId)).filter(Boolean);
    if (pool.length) box.gwRbi = `${pickRandom(pool).name} (${win.short})`;
  }
  return box;
};

function showBox(b, title) {
  const cell = v => `<td class="px-1.5 py-1 text-center">${v}</td>`;
  const table = b.awayLine ? `<div class="stats-scroll overflow-x-auto bg-slate-950 rounded-lg"><table class="w-full text-xs tabular-nums">
    <tr class="text-slate-400"><th class="px-2 text-left">隊伍</th>${b.awayLine.map((_, i) => cell(i + 1)).join('')}${cell('R')}</tr>
    ${[['away', b.awayName], ['home', b.homeName]].map(([k, name]) => `<tr class="border-t border-slate-800 font-bold"><td class="px-2">${name}</td>${b[k + 'Line'].map(cell).join('')}<td class="px-1.5 text-center text-amber-300 font-black">${b[k + 'Score']}</td></tr>`).join('')}</table></div>`
    : `<div class="text-center font-black text-lg">${b.awayName} ${b.awayScore} : ${b.homeScore} ${b.homeName}</div>`;
  const row = (k, v) => `<div class="flex justify-between gap-3 border-t border-slate-800 py-1"><span class="text-slate-400 whitespace-nowrap">${k}</span><span class="font-bold text-right">${v}</span></div>`;
  openModal(title, `${table}<div class="mt-3 text-sm">${row('勝投', b.winPitcher)}${row('敗投', b.losePitcher)}${row('救援', b.savePitcher)}${row('勝利打點', b.gwRbi || '-')}
    ${row('全壘打', b.homeRuns?.join('、') || '無')}${row('先發', `${b.awaySP} vs ${b.homeSP}`)}</div>`);
}

const dayLabel = d => (d ? `${Number(d.slice(5, 7))}/${Number(d.slice(8))}（${'日一二三四五六'[new Date(d).getUTCDay()]}）` : '');
function openGame(day, i) { showBox(state.schedule[day][i].box, `📊 ${dayLabel(state.dates?.[day])}`); }
function openSeriesGame(key, i) { showBox(state.playoffs[key].games[i], `🏆 第 ${i + 1} 戰`); }
function simulateThrough(day) {
  state.deadlineWarned = state.year;
  simulateDays(day + 1 - state.currentDay);
}
function openAllStar() {
  if (state.allStarYear === state.year) return openModal(`⭐ ${state.year} 明星賽`, state.allStarHtml || '<p class="text-sm">名單請看新聞。</p>');
  jumpTo('half');
}

function scheduleHtml() {
  ensureCalendar();
  const me = state.userTeamId, m = calendarMarks(state.year), regular = state.phase === PHASES.REGULAR;
  const rowCls = 'w-full flex items-center gap-2 whitespace-nowrap text-left text-xs px-2 py-1.5 rounded-lg border font-bold';
  let starDone = false;
  const rows = state.schedule.map((games, d) => {
    let star = '';
    if (!starDone && state.dates[d] > m.breakEnd) {
      starDone = true;
      star = `<button onclick="openAllStar()" class="${rowCls} bg-amber-950/60 border-amber-500/60 text-amber-200">⭐ 7/20～24 明星賽${state.allStarYear === state.year ? '（看名單）' : ''}</button>`;
    }
    const i = games.findIndex(g => g.homeId === me || g.awayId === me), g = games[i];
    if (!g) return star + `<div class="${rowCls} border-slate-800 text-slate-500">${dayLabel(state.dates[d])} 休兵</div>`;
    const home = g.homeId === me, opp = getTeamById(home ? g.awayId : g.homeId);
    const mine = home ? g.homeScore : g.awayScore, theirs = home ? g.awayScore : g.homeScore;
    const res = !g.played ? (regular ? '▶ 模擬到此' : '') : `${mine > theirs ? '勝' : mine < theirs ? '敗' : '和'} ${mine}:${theirs}`;
    const color = !g.played ? 'bg-slate-900 border-slate-800 text-slate-300' : mine > theirs ? 'bg-emerald-950/60 border-emerald-700/60 text-emerald-200' : mine < theirs ? 'bg-red-950/60 border-red-700/60 text-red-200' : 'bg-slate-800 border-slate-700';
    const action = g.played ? (g.box ? `openGame(${d},${i})` : '') : regular ? `simulateThrough(${d})` : '';
    return star + `<button ${d === state.currentDay ? 'id="next-game"' : ''} onclick="${action}" class="${rowCls} ${color}"><span class="w-20">${dayLabel(state.dates[d])}</span><span>${home ? '主' : '客'} ${opp.short}</span>${g.league === '交流戰' ? '<span class="text-[10px] bg-purple-600 text-white rounded px-1">交流戰</span>' : ''}<span class="ml-auto">${res}</span></button>`;
  }).join('');
  const series = [['centralFirst', '央聯 第一階段'], ['pacificFirst', '洋聯 第一階段'], ['centralFinal', '央聯 第二階段'], ['pacificFinal', '洋聯 第二階段'], ['championship', '日本一 冠軍賽']].map(([key, label]) => {
    const s = !regular && state.playoffs?.[key];
    const games = s?.games?.length ? s.games.map((b, i) => `<button onclick="openSeriesGame('${key}',${i})" class="whitespace-nowrap px-2 py-1 rounded bg-slate-800 hover:bg-blue-700">G${i + 1} ${b.awayScore}:${b.homeScore}</button>`).join('')
      : '<span class="text-slate-500">N/A</span>';
    const title = s?.homeId ? `${getTeamById(s.homeId).short} vs ${getTeamById(s.awayId).short}` : '';
    return `<div class="border border-amber-900/50 rounded-lg px-2 py-1.5 text-xs font-bold"><div class="text-amber-300 whitespace-nowrap">🏆 ${label}　<span class="text-slate-300">${title}</span></div><div class="flex flex-wrap gap-1 mt-1">${games}</div></div>`;
  }).join('');
  const chips = regular ? [['inter', '交流戰前'], ['star', '明星賽前'], ['half', '後半戰'], ['deadline', '補強期限'], ['clinch', '封王前']]
    .map(([id, t]) => `<button onclick="jumpTo('${id}')" class="whitespace-nowrap px-2 py-1 rounded-lg bg-slate-800 hover:bg-blue-700 text-xs font-bold text-white">⏩ ${t}</button>`).join('') : '';
  return `<div class="flex justify-between items-center mb-2"><h3 class="font-black text-white">📅 賽程日誌</h3><span class="text-xs text-slate-400">${state.currentDay} / ${state.schedule.length} 戰</span></div>
    <div class="flex flex-wrap gap-1.5 mb-2">${chips}</div><div id="schedule-list" class="space-y-1 max-h-96 overflow-y-auto">${rows}<div class="space-y-1 pt-2">${series}</div></div>`;
}

const renderScheduleBase = renderScheduleAndStandings;
renderScheduleAndStandings = function () {
  renderScheduleBase();
  const card = document.getElementById('view-schedule').lastElementChild;
  card.innerHTML = scheduleHtml();
  const list = document.getElementById('schedule-list'), next = document.getElementById('next-game');
  if (next) list.scrollTop = next.offsetTop - list.offsetTop - 80;
};
