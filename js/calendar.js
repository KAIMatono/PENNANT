// ===== 行事曆、交流戰、明星賽、節點跳轉 =====
const DAY_MS = 86400000;
const isoDate = t => new Date(t).toISOString().slice(0, 10);

function calendarMarks(year) {
  return { interStart: `${year}-05-27`, interEnd: `${year}-06-16`, breakStart: `${year}-07-20`, breakEnd: `${year}-07-24`, deadline: `${year}-07-31` };
}

// 3 月底開幕、週一與明星週休兵，再把場次平均排進去
function buildDates(year, count) {
  const m = calendarMarks(year), avail = [];
  let t = Date.UTC(year, 2, 31);
  while (new Date(t).getUTCDay() !== 5) t -= DAY_MS; // 3 月最後一個週五
  for (; avail.length < count || isoDate(t) <= `${year}-09-30`; t += DAY_MS) {
    const d = isoDate(t);
    if (new Date(t).getUTCDay() !== 1 && !(d >= m.breakStart && d <= m.breakEnd)) avail.push(d);
  }
  return Array.from({ length: count }, (_, i) => avail[Math.round(i * (avail.length - 1) / Math.max(1, count - 1))]);
}

generateSchedule = function () {
  const [ce, pa] = ['中央聯盟', '太平洋聯盟'].map(lg => state.teams.filter(t => t.league === lg));
  const n = ce.length, m = calendarMarks(state.year), dates = buildDates(state.year, state.seasonGames);
  const game = (a, b, league, flip) => {
    const [home, away] = flip ? [b, a] : [a, b];
    return { homeId: home.id, awayId: away.id, played: false, homeScore: 0, awayScore: 0, league };
  };
  state.schedule = dates.map((date, d) => {
    if (date >= m.interStart && date <= m.interEnd) return ce.map((t, i) => game(t, pa[(i + d) % n], '交流戰', d % 2));
    const games = [], byes = [];
    [ce, pa].forEach(teams => {
      // 單數隊時補一個輪空位，輪空的兩隊改打跨聯盟，每天人人有比賽
      const ring = n % 2 ? [...teams, null] : [...teams];
      const size = ring.length, shift = d % (size - 1);
      const arr = [ring[0], ...ring.slice(1).slice(shift), ...ring.slice(1).slice(0, shift)];
      for (let i = 0; i < size / 2; i++) {
        const a = arr[i], b = arr[size - 1 - i];
        if (a && b) games.push(game(a, b, teams[0].league, (d + i) % 2));
        else byes.push(a || b);
      }
    });
    if (byes.length === 2) games.push(game(byes[0], byes[1], '交流戰', d % 2));
    return games;
  });
  state.dates = dates;
  state.currentDay = 0;
};

// 舊存檔補上日期；還沒開打的球季直接換新賽程
function ensureCalendar() {
  if (!state?.schedule?.length || state.dates?.[0]?.startsWith(String(state.year))) return;
  if (state.currentDay === 0 && state.phase === PHASES.REGULAR) generateSchedule();
  else state.dates = buildDates(state.year, state.schedule.length);
}

const dayIndex = date => { const i = state.dates.findIndex(d => d >= date); return i < 0 ? state.schedule.length : i; };

function updateDateLabel() {
  let el = document.getElementById('hdr-date');
  if (!el) {
    const phase = document.getElementById('hdr-phase');
    el = document.createElement('span');
    el.id = 'hdr-date';
    el.className = 'text-xs sm:text-sm font-bold text-slate-200 whitespace-nowrap';
    phase.after(el);
  }
  const d = state.phase === PHASES.REGULAR && state.dates?.[Math.min(state.currentDay, state.dates.length - 1)];
  el.textContent = d ? `${Number(d.slice(5, 7))}月${Number(d.slice(8))}日` : '';
}

function holdAllStar() {
  if (state.allStarYear === state.year) return;
  state.allStarYear = state.year;
  const sections = ['中央聯盟', '太平洋聯盟'].map(lg => {
    const all = state.teams.filter(t => t.league === lg).flatMap(t => t.players.map(p => ({ p, t }))).filter(x => x.p.stats?.g > 0);
    const bats = all.filter(x => x.p.type === 'BAT' && x.p.stats.pa >= 100)
      .sort((a, b) => Number(calcBatMetrics(b.p.stats).opsStr) - Number(calcBatMetrics(a.p.stats).opsStr)).slice(0, 9);
    const score = s => s.w * 3 + s.sv * 1.5 + s.hld + s.so * 0.1 - s.er * 0.5;
    const pits = all.filter(x => x.p.type === 'PIT').sort((a, b) => score(b.p.stats) - score(a.p.stats)).slice(0, 6);
    const picked = [...bats, ...pits];
    picked.forEach(({ p }) => { p.allStar = [...(p.allStar || []), state.year]; });
    addNews('明星賽', `${lg}明星：${picked.map(x => `${x.p.name}（${x.t.short}）`).join('、')}`);
    return `<div class="mb-3"><div class="font-black text-amber-300">${lg}</div><div class="flex flex-wrap gap-1.5 mt-1">${picked.map(x =>
      `<span class="whitespace-nowrap text-xs bg-slate-800 rounded px-2 py-1 ${x.t.id === state.userTeamId ? 'border border-amber-500' : ''}">${x.p.name}・${x.t.short}</span>`).join('')}</div></div>`;
  });
  state.allStarHtml = sections.join('');
  saveGameToStorage();
  openModal(`⭐ ${state.year} 明星賽`, sections.join(''));
}

// 自己聯盟的封王魔術數字
function magicNumber() {
  const me = getUserTeam();
  const teams = state.teams.filter(t => t.league === me.league).sort((a, b) => b.wins - a.wins);
  const left = t => state.seasonGames - t.wins - t.losses - t.ties;
  return Math.max(...teams.slice(1).map(t => t.wins + left(t))) - teams[0].wins + 1;
}

function simulateTo(index) {
  const count = index - state.currentDay;
  if (count <= 0) return showToast('已經過了這個時間點', 'info');
  simulateDays(count);
}
const simulateWeek = () => {
  let i = state.currentDay + 1;
  while (i < state.dates.length && new Date(state.dates[i]).getUTCDay() > new Date(state.dates[i - 1]).getUTCDay() && Date.parse(state.dates[i]) - Date.parse(state.dates[i - 1]) < 7 * DAY_MS) i++;
  simulateTo(i);
};
const simulateMonth = () => {
  const month = state.dates[state.currentDay]?.slice(0, 7);
  simulateTo(state.dates.filter(d => d.slice(0, 7) <= month).length);
};

function jumpTo(node) {
  closeModal();
  const m = calendarMarks(state.year);
  state.deadlineWarned = state.year; // 指定節點時不中途攔下
  if (node === 'inter') return simulateTo(dayIndex(m.interStart));
  if (node === 'star') return simulateTo(dayIndex(m.breakStart));
  if (node === 'half') {
    simulateTo(dayIndex(m.breakEnd));
    return holdAllStar();
  }
  if (node === 'deadline') return simulateTo(dayIndex(m.deadline));
  let guard = 0;
  while (state.phase === PHASES.REGULAR && magicNumber() > 2 && state.currentDay < state.schedule.length && guard++ < 200) simulateDays(1);
  const n = magicNumber();
  if (state.phase === PHASES.REGULAR) showToast(n > 0 ? `聯盟優勝魔術數字 ${n}` : '聯盟優勝已經確定', 'info');
}

function openJumpMenu() {
  if (state.phase !== PHASES.REGULAR) return;
  ensureCalendar();
  const m = calendarMarks(state.year);
  const item = (id, text, done) => `<button onclick="jumpTo('${id}')" ${done ? 'disabled' : ''} class="w-full text-left whitespace-nowrap rounded-lg bg-slate-800 px-3 py-2.5 text-sm font-bold text-white ${done ? 'opacity-40' : 'hover:bg-blue-700'}">${text}</button>`;
  const past = date => state.currentDay >= dayIndex(date);
  openModal('⏩ 跳到指定時間', `<div class="space-y-2">
    ${item('inter', '交流戰開始前（5/27）', past(m.interStart))}
    ${item('star', '明星賽開始前（7/20）', past(m.breakStart))}
    ${item('half', '後半戰開始（明星賽結束）', state.allStarYear === state.year)}
    ${item('deadline', '補強期限（7/31）', past(m.deadline))}
    ${item('clinch', '聯盟優勝產生前', magicNumber() <= 2)}</div>`);
}

const simulateDaysCalendar = simulateDays;
simulateDays = function (count) {
  ensureCalendar();
  const before = state.currentDay, post = dayIndex(calendarMarks(state.year).breakEnd);
  simulateDaysCalendar(count);
  if (before <= post && state.currentDay > post) holdAllStar();
  updateDateLabel();
};
const enterCalendar = enterGameScreen;
enterGameScreen = function (...args) { ensureCalendar(); enterCalendar(...args); updateDateLabel(); };
const advanceCalendar = advanceOffseasonPhase;
advanceOffseasonPhase = function (...args) { const r = advanceCalendar(...args); updateDateLabel(); return r; };
const cardCalendar = openPlayerModal;
openPlayerModal = function (id) {
  cardCalendar(id);
  const p = state.teams.flatMap(t => t.players).find(x => x.id === id);
  if (p?.allStar?.length) document.getElementById('modal-body').insertAdjacentHTML('beforeend',
    `<div class="mt-2 text-xs font-bold text-amber-300 whitespace-nowrap">⭐ 明星賽 ${p.allStar.length} 次</div>`);
};
