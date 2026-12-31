// ===== 年度獎項（兩聯盟 + 澤村賞） =====
const AWARD_LEAGUES = [['中央聯盟', '央聯'], ['太平洋聯盟', '洋聯']];

computeAwards = function () {
  const year = state.year;
  state.awards = state.awards || [];
  if (state.awards.some(a => a.year === year)) return;
  const games = Math.max(...state.teams.map(t => t.wins + t.losses + t.ties));
  const list = [];
  const grant = (name, x, value = '') => {
    if (!x) return list.push({ award: name, player: '從缺', team: '', value: '' });
    list.push({ award: name, player: x.p.name, team: x.t.short, value });
    (x.p.awards = x.p.awards || []).push({ year, name });
  };
  const top = (pool, fn) => [...pool].filter(x => x.p.stats.g > 0).sort((a, b) => fn(b.p) - fn(a.p))[0];
  const bm = p => calcBatMetrics(p.stats);
  const avg = p => p.stats.h / Math.max(1, p.stats.ab);
  const era = p => p.stats.er * 27 / Math.max(1, p.stats.ipOuts);
  const pitScore = p => p.stats.w * 9 + p.stats.sv * 3.5 + p.stats.hld * 2.5 + p.stats.so * 0.3 - p.stats.er * 0.8 + p.stats.ipOuts * 0.08;
  const batScore = p => Number(bm(p).opsStr) * 100 + p.stats.hr + p.stats.rbi * 0.3 + p.stats.h * 0.1;
  const rookie = p => p.age <= 25 && (p.careerStats?.pa || 0) <= 60 && (p.careerStats?.ipOuts || 0) <= 90 && !p.foreign;

  AWARD_LEAGUES.forEach(([league, tag]) => {
    const all = state.teams.filter(t => t.league === league).flatMap(t => t.players.map(p => ({ p, t })));
    const bats = all.filter(x => x.p.type === 'BAT'), pits = all.filter(x => x.p.type === 'PIT');
    const qBat = bats.filter(x => x.p.stats.pa >= games * 3.1), qPit = pits.filter(x => x.p.stats.ipOuts >= games * 3);
    const title = (name, pool, fn, fmt) => { const x = top(pool, fn); grant(tag + name, x, x ? fmt(x.p) : ''); };
    // MVP：個人貢獻值為主，球隊名次加分；需有足夠出賽量
    const rank = state.teams.filter(t => t.league === league).sort((a, b) => b.wins - a.wins);
    const bonus = x => [10, 5, 2][rank.indexOf(x.t)] ?? -6;
    const worth = p => (p.type === 'BAT'
      ? (Number(bm(p).opsStr) - 0.65) * p.stats.pa * 0.25 + p.stats.hr * 0.3 + p.stats.sb * 0.2
      : (3.0 - era(p)) * p.stats.ipOuts / 27 + p.stats.w * 1.5 + p.stats.sv * 0.35 + p.stats.hld * 0.25);
    const mvp = [...qBat, ...qPit, ...pits.filter(x => x.p.stats.sv >= games * 0.25 || x.p.stats.hld >= games * 0.3)]
      .sort((a, b) => worth(b.p) + bonus(b) - worth(a.p) - bonus(a))[0];
    grant(tag + 'MVP', mvp, mvp ? (mvp.p.type === 'BAT' ? `OPS ${bm(mvp.p).opsStr}・${mvp.p.stats.hr} 轟` : `${mvp.p.stats.w} 勝 ${mvp.p.stats.sv} 救援・防禦率 ${era(mvp.p).toFixed(2)}`) : '');
    title('打擊王', qBat, avg, p => avg(p).toFixed(3).replace(/^0/, ''));
    title('安打王', bats, p => p.stats.h, p => `${p.stats.h} 安`);
    title('全壘打王', bats, p => p.stats.hr, p => `${p.stats.hr} 轟`);
    title('打點王', bats, p => p.stats.rbi, p => `${p.stats.rbi} 打點`);
    title('盜壘王', bats, p => p.stats.sb, p => `${p.stats.sb} 盜`);
    title('勝投王', pits, p => p.stats.w, p => `${p.stats.w} 勝`);
    title('防禦率王', qPit, p => -era(p), p => era(p).toFixed(2));
    title('救援王', pits, p => p.stats.sv, p => `${p.stats.sv} 救援`);
    title('中繼王', pits, p => p.stats.hld, p => `${p.stats.hld} 中繼`);
    title('新人王', all.filter(x => rookie(x.p) && (x.p.stats.pa >= games || x.p.stats.ipOuts >= games)), p => (p.type === 'BAT' ? batScore(p) : pitScore(p)), () => '');

    // 金手套與最佳九/十人：依主守位挑選
    const slotOf = x => x.t.lineup.find(l => l.playerId === x.p.id)?.defPos;
    const posOf = x => posGroup(slotOf(x) || x.p.pos);
    const regular = bats.filter(x => x.p.stats.g >= games * 0.5);
    const defense = p => p.field * 0.6 + p.catch * 0.4;
    const usedGlove = new Set(), usedBest = new Set();
    const pick = (used, pool, fn) => { const x = top(pool.filter(c => !used.has(c.p.id)), fn); if (x) used.add(x.p.id); return x; };
    const slots = [['投手'], ['捕手', 'C'], ['一壘', '1B'], ['二壘', '2B'], ['三壘', '3B'], ['游擊', 'SS'], ['外野', 'OF'], ['外野', 'OF'], ['外野', 'OF']];
    slots.forEach(([label, pos]) => grant(`${tag}金手套（${label}）`, pos
      ? pick(usedGlove, regular.filter(x => posOf(x) === pos), defense)
      : pick(usedGlove, pits.filter(x => x.p.stats.ipOuts >= games * 2), p => p.control - era(p) * 4)));
    slots.forEach(([label, pos]) => grant(`${tag}最佳十人（${label}）`, pos
      ? pick(usedBest, regular.filter(x => posOf(x) === pos), batScore)
      : pick(usedBest, pits, pitScore)));
    // 指定打擊：限實際擔任 DH、且沒拿金手套的人
    grant(`${tag}最佳十人（指定打擊）`, pick(usedBest, regular.filter(x => slotOf(x) === 'DH' && !usedGlove.has(x.p.id)), batScore));
  });

  // 澤村賞：兩聯盟選一人。依日職七項標準換算成遊戲的出賽量（不含完投），至少達成 5 項
  const k = games / 143;
  const checks = p => {
    const s = p.stats;
    return [s.gs >= 23 * k, s.w >= 14 * k, s.w / Math.max(1, s.w + s.l) >= 0.65, s.ipOuts >= 150 * 3 * k, s.so >= 200 * k, era(p) <= 2.0].filter(Boolean).length;
  };
  const starters = state.teams.flatMap(t => t.players.map(p => ({ p, t }))).filter(x => x.p.type === 'PIT' && x.p.stats.gs >= 15 * k);
  const ace = top(starters.filter(x => checks(x.p) >= 5), p => checks(p) * 1000 + pitScore(p));
  grant('澤村賞', ace, ace ? `${ace.p.stats.w} 勝・${ace.p.stats.so} 三振・防禦率 ${era(ace.p).toFixed(2)}（${checks(ace.p)}/6 項）` : '');
  state.awards.push({ year, list });
};

function openAwards(year, tag) {
  const years = [...(state.awards || [])].reverse();
  if (!years.length) return openModal('🏆 年度獎項', '<p class="text-sm text-slate-400">第一個球季結束後才會頒獎。</p>');
  if (!year) {
    return openModal('🏆 年度獎項', years.map(y => `<div class="flex items-center gap-2 border-t border-slate-800 py-2 whitespace-nowrap"><b class="text-amber-300 w-14">${y.year}</b>
      ${AWARD_LEAGUES.map(([lg, t]) => `<button onclick="openAwards(${y.year},'${t}')" class="flex-1 rounded-lg bg-slate-800 hover:bg-blue-700 py-2 text-xs font-black text-white">${lg}</button>`).join('')}</div>`).join(''));
  }
  const rows = years.find(y => y.year === year).list.filter(a => a.award.startsWith(tag) || a.award === '澤村賞')
    .map(a => `<div class="flex justify-between gap-3 border-t border-slate-800 py-1.5 text-sm"><span class="text-slate-400 whitespace-nowrap">${a.award.replace(tag, '')}</span>
      <span class="text-right font-bold">${a.player}${a.team ? `（${a.team}）` : ''} <span class="text-xs text-amber-300 whitespace-nowrap">${a.value}</span></span></div>`).join('');
  openModal(`🏆 ${year} ${AWARD_LEAGUES.find(l => l[1] === tag)[0]}`, rows,
    '<button onclick="openAwards()" class="px-4 py-2 rounded-lg bg-slate-700 text-white text-xs font-bold">← 返回年度</button>');
}

financeHooks.push({
  after() {
    const row = document.getElementById('view-finance').firstElementChild;
  row.classList.replace('grid-cols-3', 'grid-cols-4');
  row.classList.replace('gap-3', 'gap-2');
  row.insertAdjacentHTML('beforeend', '<button onclick="openAwards()" class="w-full py-2.5 rounded-xl bg-yellow-600 hover:bg-yellow-500 text-white font-black">🏆 獎項</button>');
  [...row.children].forEach(b => b.classList.add('whitespace-nowrap', 'text-xs', 'sm:text-base'));
  }
});
