// 自訂名稱 + 代碼登入，5 個雲端存檔欄位（不蒐集個資、不使用 Firebase Auth）
import { firebaseConfig } from './firebase-config.js';

const SESSION = 'pawapuro_slot_user_v1';
const SDK = 'https://www.gstatic.com/firebasejs/10.12.5/';
const buttons = document.querySelectorAll('.account-btn');
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const pipe = (input, stream) => new Response(new Blob([input]).stream().pipeThrough(stream));
const btn = (id, text, color = 'bg-slate-700') =>
  `<button id="${id}" class="px-4 py-2 rounded-lg ${color} text-white text-xs font-black">${text}</button>`;
const on = (id, fn) => document.getElementById(id)?.addEventListener('click', fn);

if (firebaseConfig.apiKey) init().catch(e => console.error('雲端功能載入失敗', e));

async function init() {
  const [{ initializeApp }, F] = await Promise.all(
    ['app', 'firestore'].map(n => import(`${SDK}firebase-${n}.js`)));
  const db = F.getFirestore(initializeApp(firebaseConfig));
  let user = null, busy = false;
  try { user = JSON.parse(localStorage.getItem(SESSION)); } catch {}

  // 名稱＋代碼雜湊後當作資料位置，代碼本身不會上傳
  async function makeKey(name, code) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([name, code])));
    return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  const slotRef = n => F.doc(db, 'players', user.key, 'slots', String(n));

  // 欄位摘要另外存，打開列表時不用下載整份存檔
  const metaRef = n => F.doc(db, 'players', user.key, 'meta', String(n));
  async function readSlot(n) {
    try {
      const meta = await F.getDocFromServer(metaRef(n));
      if (meta.exists()) return meta.data();
    } catch (e) { console.warn('讀取摘要失敗', e); }
    const snap = await F.getDocFromServer(slotRef(n));
    if (!snap.exists()) return null;
    const { data, ...info } = snap.data();
    await writeMeta(n, info); // 舊存檔補寫摘要
    return info;
  }
  async function writeMeta(n, info) {
    try { await F.setDoc(metaRef(n), info); }
    catch (e) { console.warn('寫入摘要失敗（請更新 Firestore 規則）', e); }
  }

  async function guard(job) {
    if (busy) return;
    busy = true;
    try { await job(); }
    catch (e) { console.error(e); showToast('雲端連線失敗：' + (e.code || e.message), 'error'); }
    finally { busy = false; }
  }

  function loginModal() {
    const input = (id, type, hint) =>
      `<input id="${id}" type="${type}" maxlength="30" placeholder="${hint}" class="w-full bg-slate-800 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white">`;
    openModal('存檔帳號',
      `<div class="space-y-3">${input('slot-name', 'text', '使用者名稱（請勿用本名）')}${input('slot-code', 'password', '代碼（至少 6 個字）')}
       <p class="text-xs text-slate-400">代碼忘記無法找回。知道名稱和代碼的人就能讀寫你的存檔。</p></div>`,
      btn('do-register', '建立新帳號') + btn('do-login', '登入', 'bg-blue-600'));
    const submit = isNew => guard(async () => {
      const name = document.getElementById('slot-name').value.trim();
      const code = document.getElementById('slot-code').value;
      if (!name || code.length < 6) return showToast('請輸入名稱，代碼至少 6 個字', 'error');
      const key = await makeKey(name, code);
      const ref = F.doc(db, 'players', key);
      const exists = (await F.getDocFromServer(ref)).exists();
      if (isNew && exists) return showToast('這組帳號已存在，請換一組或直接登入', 'error');
      if (!isNew && !exists) return showToast('名稱或代碼錯誤', 'error');
      if (isNew) await F.setDoc(ref, { createdAt: Date.now() });
      user = { name, key };
      localStorage.setItem(SESSION, JSON.stringify(user));
      refreshLabel();
      await showSlots();
    });
    on('do-register', () => submit(true));
    on('do-login', () => submit(false));
  }

  async function showSlots() {
    const playing = !document.getElementById('game-screen').classList.contains('hidden') && !!state;
    const slots = await Promise.all([1, 2, 3, 4, 5].map(readSlot));
    const rows = slots.map((s, i) => {
      const n = i + 1;
      const info = s
        ? `<div class="font-black">${esc(s.team)}・${esc(s.year)}年</div><div class="text-xs text-slate-400">第 ${esc(s.day)} 天・${new Date(s.updatedAt).toLocaleString('zh-Hant')}</div>`
        : '<div class="text-slate-500">空欄位</div>';
      return `<div class="flex items-center justify-between gap-2 bg-slate-800 border border-slate-700 rounded-lg p-3">
        <div class="text-sm"><div class="text-xs text-yellow-300">存檔 ${n}</div>${info}</div>
        <div class="flex gap-2">${playing ? btn('save-' + n, s ? '覆蓋' : '存這格', 'bg-amber-600') : ''}${s ? btn('load-' + n, '讀取', 'bg-blue-600') : ''}</div></div>`;
    }).join('');
    openModal(`${esc(user.name)} 的存檔`, `<div class="space-y-2">${rows}</div>`, btn('slot-logout', '登出') + btn('slot-close', '關閉'));
    slots.forEach((s, i) => {
      const n = i + 1;
      on('save-' + n, () => (s ? ask(`要覆蓋存檔 ${n} 嗎？原本的進度會消失。`, () => save(n)) : guard(() => save(n))));
      on('load-' + n, () => ask(`要讀取存檔 ${n} 嗎？目前尚未存進欄位的進度會消失。`, () => load(n)));
    });
    on('slot-close', closeModal);
    on('slot-logout', () => {
      user = null;
      localStorage.removeItem(SESSION);
      refreshLabel();
      closeModal();
    });
  }

  function ask(text, job) {
    openModal('請確認', `<p class="text-sm">${text}</p>`, btn('no', '取消') + btn('yes', '確定', 'bg-red-600'));
    on('no', () => guard(showSlots));
    on('yes', () => guard(job));
  }

  async function save(n) {
    const bytes = new Uint8Array(await pipe(JSON.stringify(state), new CompressionStream('gzip')).arrayBuffer());
    const info = { team: getUserTeam().name, year: state.year, day: state.currentDay, updatedAt: Date.now() };
    await F.setDoc(slotRef(n), { data: F.Bytes.fromUint8Array(bytes), ...info });
    await writeMeta(n, info);
    showToast(`已存到存檔 ${n}`, 'success');
    await showSlots();
  }

  async function load(n) {
    const slot = (await F.getDocFromServer(slotRef(n))).data();
    const text = await pipe(slot.data.toUint8Array(), new DecompressionStream('gzip')).text();
    localStorage.setItem(SAVE_KEY, text);
    closeModal();
    loadGameFromStorage();
    document.getElementById('continue-save-box').classList.remove('hidden');
  }

  function refreshLabel() {
    buttons.forEach(b => (b.textContent = user ? `☁️ ${user.name}` : '☁️ 存檔欄位'));
  }

  window.openSlots = () => (user ? guard(showSlots) : loginModal());
  buttons.forEach(b => {
    b.classList.remove('hidden');
    b.addEventListener('click', window.openSlots);
  });
  refreshLabel();
}
