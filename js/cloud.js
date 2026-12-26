// Google 登入 + Firestore 雲端存檔（未設定或未登入時，遊戲照常使用本機存檔）
import { firebaseConfig } from './firebase-config.js';

const META_KEY = 'pawapuro_cloud_meta_v1';
const SDK = 'https://www.gstatic.com/firebasejs/10.12.5/';
const buttons = document.querySelectorAll('.account-btn');

const readMeta = () => { try { return JSON.parse(localStorage.getItem(META_KEY)) || {}; } catch { return {}; } };
const writeMeta = m => localStorage.setItem(META_KEY, JSON.stringify(m));
const pipe = (input, stream) => new Response(new Blob([input]).stream().pipeThrough(stream));
const gzip = async text => new Uint8Array(await pipe(text, new CompressionStream('gzip')).arrayBuffer());
const gunzip = bytes => pipe(bytes, new DecompressionStream('gzip')).text();
const label = text => buttons.forEach(b => (b.textContent = text));

if (firebaseConfig.apiKey) init().catch(e => console.error('雲端功能載入失敗', e));

async function init() {
  const [{ initializeApp }, A, F] = await Promise.all(
    ['app', 'auth', 'firestore'].map(n => import(`${SDK}firebase-${n}.js`)));
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  const db = F.getFirestore(app);
  let user = null, ready = false, timer = null, chain = Promise.resolve();
  const ref = () => F.doc(db, 'saves', user.uid);
  // 依序執行，避免同時上傳互相踩到
  const run = job => (chain = chain.then(job).catch(e => {
    console.error(e);
    label('⚠️ 同步失敗');
    showToast('雲端同步失敗，本機存檔不受影響', 'error');
  }));

  async function upload() {
    const text = localStorage.getItem(SAVE_KEY);
    if (!user || !text) return;
    const data = F.Bytes.fromUint8Array(await gzip(text));
    const updatedAt = Date.now();
    const base = readMeta();
    const ok = await F.runTransaction(db, async tx => {
      const snap = await tx.get(ref());
      // 雲端被其他裝置更新過就不覆蓋
      if (snap.exists() && (base.uid !== user.uid || snap.data().updatedAt !== base.updatedAt)) return false;
      tx.set(ref(), { data, updatedAt });
      return true;
    });
    if (!ok) { ready = false; return reconcile(); }
    writeMeta({ uid: user.uid, updatedAt, dirty: localStorage.getItem(SAVE_KEY) !== text });
    label('☁️ 已同步');
  }

  async function download(cloud) {
    const text = await gunzip(cloud.data.toUint8Array());
    localStorage.setItem(SAVE_KEY, text);
    writeMeta({ uid: user.uid, updatedAt: cloud.updatedAt, dirty: false });
    closeModal();
    loadGameFromStorage();
    document.getElementById('continue-save-box').classList.remove('hidden');
    ready = true;
    label('☁️ 已同步');
  }

  async function forceUpload(cloud) {
    writeMeta({ uid: user.uid, updatedAt: cloud?.updatedAt, dirty: true });
    ready = true;
    await upload();
  }

  async function reconcile() {
    const snap = await F.getDoc(ref());
    const cloud = snap.exists() ? snap.data() : null;
    const local = localStorage.getItem(SAVE_KEY);
    const meta = readMeta();
    const otherOwner = meta.uid && meta.uid !== user.uid;
    if (!local) { if (cloud) return download(cloud); ready = true; return label('☁️ 已登入'); }
    if (!cloud && !otherOwner) return forceUpload(null);
    if (cloud && !otherOwner && meta.updatedAt === cloud.updatedAt) {
      ready = true;
      return meta.dirty ? upload() : label('☁️ 已同步');
    }
    label('⚠️ 選擇存檔');
    const when = cloud ? new Date(cloud.updatedAt).toLocaleString('zh-Hant') : '無';
    openModal('要保留哪一份存檔？',
      `<p class="text-sm text-slate-300">這台裝置的存檔和此帳號的雲端存檔不同。雲端最後更新：${when}。未選擇前不會同步。</p>`,
      `${cloud ? '<button id="use-cloud" class="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-black">用雲端的</button>' : ''}
       <button id="use-local" class="px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-black">用這台的（覆蓋雲端）</button>`);
    document.getElementById('use-cloud')?.addEventListener('click', () => run(() => download(cloud)));
    document.getElementById('use-local').addEventListener('click', () => { closeModal(); run(() => forceUpload(cloud)); });
  }

  window.onLocalSave = () => {
    writeMeta({ ...readMeta(), dirty: true });
    if (!user || !ready) return;
    label('☁️ 同步中…');
    clearTimeout(timer);
    timer = setTimeout(() => run(upload), 3000);
  };

  buttons.forEach(b => {
    b.classList.remove('hidden');
    b.addEventListener('click', () => {
      if (!user) {
        A.signInWithPopup(auth, new A.GoogleAuthProvider())
          .catch(e => { console.error(e); showToast('登入失敗，請改用 Safari 或 Chrome 開啟', 'error'); });
      } else if (!ready) {
        run(reconcile);
      } else {
        openModal('帳號', '<p id="who" class="text-sm text-slate-300"></p>',
          '<button id="logout" class="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-black">登出</button>');
        document.getElementById('who').textContent = `目前登入：${user.displayName || user.email}`;
        document.getElementById('logout').addEventListener('click', async () => {
          clearTimeout(timer);
          await run(upload);
          await A.signOut(auth);
          closeModal();
        });
      }
    });
  });

  A.onAuthStateChanged(auth, u => {
    user = u;
    ready = false;
    clearTimeout(timer);
    label(u ? '☁️ 同步中…' : '☁️ 登入');
    if (u) run(reconcile);
  });
}
