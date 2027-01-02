// ===== 一鍵分配訓練點數（只分配到預覽，仍需按確認） =====
// 各守位重視的能力與權重
function trainWeights(p) {
  if (p.type === 'PIT') return p.pos === 'SP'
    ? { control: 3, breaking: 3, stamina: 3, velocity: 1 }
    : { control: 3, breaking: 3, velocity: 2, stamina: 1 };
  const g = posGroup(p.pos);
  if (g === 'C') return { field: 3, catch: 3, arm: 2, meet: 2, power: 1, speed: 1 };
  if (g === 'SS' || g === '2B') return { field: 3, speed: 2, meet: 2, catch: 2, arm: 1, power: 1 };
  if (g === '1B' || g === '3B') return { power: 3, meet: 3, field: 2, catch: 1, arm: 1, speed: 1 };
  return { meet: 3, speed: 2, power: 2, field: 2, arm: 1, catch: 1 };
}

const AUTO_MODES = {
  role: ['依守位', (p, now) => Object.entries(trainWeights(p)).map(([k, w]) => [k, w * (100 - now(k))])],
  weak: ['補弱項', (p, now) => Object.keys(trainWeights(p)).filter(k => k !== 'velocity').map(k => [k, 100 - now(k)])],
  best: ['練專長', (p, now) => Object.keys(trainWeights(p)).filter(k => k !== 'velocity').map(k => [k, now(k)])]
};

function autoTrain(mode) {
  const os = state.offseason, score = AUTO_MODES[mode][1];
  let used = 0;
  getUserTeam().players.forEach(p => {
    let left = getRemainingTrainingPoints(p.id);
    if (left <= 0) return;
    const pending = (os.pendingTraining[p.id] = os.pendingTraining[p.id] || {});
    const now = k => (p[k] || 50) + (pending[k] || 0);
    while (left > 0) {
      const best = score(p, now).filter(([k]) => now(k) < (k === 'velocity' ? 165 : 99)).sort((a, b) => b[1] - a[1])[0];
      if (!best) break;
      pending[best[0]] = (pending[best[0]] || 0) + 1;
      left--; used++;
    }
  });
  renderOffseason();
  showToast(used ? `已分配 ${used} 點，確認前都可以調整` : '沒有剩餘點數可以分配', 'info');
}

const autoBody = renderOffseasonBody;
renderOffseasonBody = function () {
  autoBody();
  if (state.phase !== PHASES.OFF_TRAINING) return;
  document.getElementById('view-offseason').insertAdjacentHTML('afterbegin', `<div class="pawa-card p-3 mb-3">
    <div class="text-xs text-slate-400 mb-1.5">一鍵分配剩餘點數（彈道與守位訓練請自行分配）</div>
    <div class="flex flex-wrap gap-1.5">${Object.entries(AUTO_MODES).map(([k, [name]]) => `<button onclick="autoTrain('${k}')" class="whitespace-nowrap px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-black">${name}</button>`).join('')}
    <button onclick="cancelAllPendingTraining()" class="whitespace-nowrap px-3 py-1.5 rounded-lg bg-slate-700 text-white text-xs font-black">全部清除</button></div></div>`);
};
