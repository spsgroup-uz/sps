// Ночная резервная копия всей базы SPS Group (все цеха, хранилище, передачи) → файлом в Telegram руководителя.
// Запускается GitHub Actions по расписанию. Ключ доступа лежит только в секрете FIREBASE_SERVICE_ACCOUNT, в журнал ничего из базы не печатается.
import admin from 'firebase-admin';
const raw = process.env.FIREBASE_SERVICE_ACCOUNT || '';
if (!raw.trim()) { console.log('Секрет FIREBASE_SERVICE_ACCOUNT не задан — копия не делается.'); process.exit(0); }
let key; try { key = JSON.parse(raw); } catch (_) { console.error('Секрет FIREBASE_SERVICE_ACCOUNT — не JSON-файл ключа.'); process.exit(1); }
admin.initializeApp({ credential: admin.credential.cert(key) });
const db = admin.firestore();
const data = {}, count = {}, shops = {};
const shopKey = p => { const a = p.split('/'); return a[0] == 'shops' && a[1] ? a[1] : a[0] == 'vault' ? '@vault' : a[0] == 'xfer' ? '@xfer' : 'main'; };
async function pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const x = items[i++]; await fn(x); } })); }
async function walk(coll) {
  const refs = await coll.listDocuments(); if (!refs.length) return;
  for (let i = 0; i < refs.length; i += 200) {
    const snaps = await db.getAll(...refs.slice(i, i + 200));
    for (const s of snaps) if (s.exists) { (data[coll.path] = data[coll.path] || {})[s.id] = s.data(); count[coll.path] = (count[coll.path] || 0) + 1; const k = shopKey(coll.path); shops[k] = (shops[k] || 0) + 1; }
  }
  await pool(refs, 16, async r => { const subs = await r.listCollections(); for (const c of subs) await walk(c); });
}
for (const c of await db.listCollections()) await walk(c);
const n = Object.values(count).reduce((a, b) => a + b, 0);
const B = { app: 'SPS Group', v: 2, all: 1, auto: 'night', date: new Date().toISOString(), by: 'github', count, shops, data };
const body = JSON.stringify(B), kb = Math.round(Buffer.byteLength(body) / 1024);
let names = {}; try { ((data['sk_cfg'] || {}).shops || {}).list.forEach(x => names[x.id] = x.name); } catch (_) {}
const label = k => k == '@vault' ? 'Хранилище' : k == '@xfer' ? 'Передачи' : k == 'main' ? (names.main || 'Главный цех') : (names[k] || k);
const tg = (data['sk_cfg'] || {}).tg || {};
const d = new Date(Date.now() + 5 * 3600e3), z = x => String(x).padStart(2, '0');
const fname = `SPS-backup-${d.getUTCFullYear()}-${z(d.getUTCMonth() + 1)}-${z(d.getUTCDate())}_${z(d.getUTCHours())}${z(d.getUTCMinutes())}-night.json`;
let sent = false;
if (tg.token && tg.chat) {
  const fd = new FormData(); fd.append('chat_id', String(tg.chat));
  fd.append('caption', `🌙 Ночная копия SPS Group — ВСЕ ЦЕХА · ${n} записей · ${kb} КБ\n` + Object.keys(shops).map(k => `${label(k)}: ${shops[k]}`).join(' · '));
  fd.append('document', new Blob([body], { type: 'application/json' }), fname);
  try { const r = await fetch(`https://api.telegram.org/bot${tg.token}/sendDocument`, { method: 'POST', body: fd }); sent = r.ok; if (!r.ok) console.error('Telegram ответил ошибкой', r.status); } catch (_) { console.error('Telegram недоступен'); }
} else console.error('В программе не настроен Telegram (sk_cfg/tg) — файл отправить некуда.');
try { await db.doc('sk_cfg/bk').set({ ts: Date.now(), n, kb, tg: sent, all: true, shops, auto: 'night' }); } catch (_) {}
console.log(`Готово: записей ${n}, ${kb} КБ, Telegram: ${sent ? 'отправлено' : 'НЕ отправлено'}`);
process.exit(sent ? 0 : 1);
