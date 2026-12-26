import { toIsbn13 } from './isbn.js';
import { lookup, isRomanized } from './lookup.js';
import { allBooks, putBooks, mergeIn, getSetting, setSetting } from './db.js';
import { parseLibrary, packLibrary, safeCover } from './merge.js';
import { toCsv, STATUS } from './csv.js';
import { startCamera, readFile } from './scanner.js';
import { parseShopText } from './shoptext.js';
import { CLIENT_ID, GOOGLE_BOOKS_KEY } from './config.js';
import * as drive from './drive.js';

const $ = (id) => document.getElementById(id);
const FIELDS = ['isbn', 'title', 'authors', 'translator', 'publisher', 'published', 'price', 'pages', 'status', 'notes'];
let books = [], filter = '', editing = null, cover = '', cam = null, seq = 0;

// The owner's setup fields appear only when the app runs on the owner's computer.
const DEV = ['localhost', '127.0.0.1'].includes(location.hostname);
const clientId = async () => (DEV && await getSetting('clientId')) || CLIENT_ID;
const booksKey = async () => await getSetting('googleKey') || GOOGLE_BOOKS_KEY;

const live = () => books.filter((b) => !b.deleted);
let toastT;
function toast(msg) { $('toast').textContent = msg; $('toast').hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { $('toast').hidden = true; }, 3500); }
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

function coverNode(b) {
  const box = el('div', 'cover');
  const blank = () => { box.replaceChildren(el('span', '', b.title || b.isbn || 'ไม่มีชื่อ')); box.classList.add('blank'); };
  const src = safeCover(b.cover);
  if (!src) blank();
  else { const i = el('img'); i.loading = 'lazy'; i.alt = ''; i.onerror = blank; i.src = src; box.append(i); }
  return box;
}

function render() {
  const all = live(), q = $('search').value.trim().toLowerCase(), qd = q.replace(/-/g, '');
  const list = all.filter((b) => (!filter || b.status === filter) &&
    (!q || [b.title, b.authors, b.translator, b.publisher, b.notes].some((v) => (v || '').toLowerCase().includes(q)) || (/^\d+$/.test(qd) && (b.isbn || '').includes(qd))));
  list.sort($('sort').value === 'title' ? (a, b) => (a.title || '').localeCompare(b.title || '', 'th') : (a, b) => b.createdAt - a.createdAt);
  $('count').textContent = list.length === all.length ? `${all.length} เล่ม` : `${list.length} จาก ${all.length} เล่ม`;
  $('tools').hidden = !all.length;
  $('empty').hidden = !!all.length;
  $('nomatch').hidden = !all.length || !!list.length;
  $('list').replaceChildren(...list.map((b) => {
    const btn = el('button', 'book'); btn.type = 'button';
    btn.append(coverNode(b), el('strong', '', b.title || 'ยังไม่มีชื่อ'), el('small', '', b.authors || b.publisher || b.isbn));
    btn.onclick = () => openForm(b);
    const li = el('li'); li.append(btn); return li;
  }));
}
async function reload() { books = await allBooks(); render(); }

/* ---- form ---- */
const f = (k) => $('form').elements[k];
function setCover(src) { cover = safeCover(src); $('coverBox').replaceChildren(coverNode({ cover, title: f('title').value || 'ไม่มีรูปปก' })); $('coverClear').hidden = !cover; }
function note(msg, kind = '') { $('note').textContent = msg; $('note').className = 'note ' + kind; $('note').hidden = !msg; }

function openForm(b, isNew = false) {
  seq++;
  editing = isNew ? null : b;
  for (const k of FIELDS) f(k).value = b[k] || (k === 'status' ? 'unread' : '');
  setCover(b.cover || '');
  note(''); $('shops').hidden = true; $('pasteBox').open = false; $('pasteText').value = '';
  $('formTitle').textContent = isNew ? 'เพิ่มหนังสือ' : 'รายละเอียดหนังสือ';
  $('del').hidden = isNew; $('saveNext').hidden = !isNew; $('refetch').disabled = false;
  if (!$('formDlg').open) $('formDlg').showModal();
  $('formDlg').scrollTop = 0;
}

async function fetchInto() {
  const isbn = toIsbn13(f('isbn').value);
  if (!isbn) return note('เลข ISBN ไม่ถูกต้อง ลองเช็คตัวเลขอีกครั้ง', 'bad');
  const mine = seq;
  note('กำลังค้นข้อมูลหนังสือ…'); $('refetch').disabled = true;
  $('shops').hidden = true;
  const key = await booksKey(), r = await lookup(isbn, key);
  if (mine !== seq || !$('formDlg').open) return; // another book is open now
  $('refetch').disabled = false;
  // Never overwrite what the user has typed; only a romanized Thai value gives way.
  for (const k of FIELDS) if (r.book[k] && (!f(k).value || (k !== 'isbn' && isRomanized(f(k).value) && !isRomanized(r.book[k])))) f(k).value = r.book[k];
  if (!cover) setCover(r.book.cover);
  if (r.status === 'found' && isRomanized(f('title').value)) note('เจอแต่ชื่อที่ถอดเป็นตัวอักษรโรมัน แก้เป็นชื่อไทยก่อนบันทึก', 'warn');
  else if (r.status === 'found') {
    const missing = ['authors', 'translator', 'publisher', 'price'].filter((k) => !f(k).value.trim()).map((k) => NAMES[k]);
    note('เจอข้อมูลแล้ว ตรวจดูก่อนบันทึก' + (missing.length ? ` · ยังว่าง: ${missing.join(', ')}` : ''), 'good');
  }
  else if (r.status === 'notfound') note('ไม่มีข้อมูลเล่มนี้ กรอกชื่อเองแล้วถ่ายรูปปกได้เลย');
  else if (DEV && navigator.onLine && !key && r.failed.join() === 'Google Books') note('Open Library กับ Kinokuniya ไม่มีเล่มนี้ ส่วน Google Books ยังค้นไม่ได้เพราะยังไม่ได้ใส่ API key ในหน้าตั้งค่า');
  else if (navigator.onLine && r.failed.join() === 'Google Books') note('ไม่มีข้อมูลเล่มนี้ กรอกชื่อเองแล้วถ่ายรูปปกได้เลย');
  else note(navigator.onLine ? `ค้นไม่ครบ (${r.failed.join(', ')} ใช้ไม่ได้ตอนนี้) กรอกเอง หรือบันทึกไว้แล้วค่อยกดค้นใหม่` : 'ไม่มีอินเทอร์เน็ต บันทึกไว้ก่อน แล้วค่อยกลับมากดค้นข้อมูล', 'bad');
  if (r.status !== 'found' && navigator.onLine) {
    for (const a of document.querySelectorAll('[data-shop]')) a.href = a.dataset.shop + isbn;
    $('shops').hidden = false; $('pasteBox').open = true;
  }
}

const NAMES = { isbn: 'ISBN', title: 'ชื่อ', authors: 'ผู้เขียน', translator: 'ผู้แปล', publisher: 'สำนักพิมพ์', price: 'ราคา', published: 'ปีที่พิมพ์', pages: 'จำนวนหน้า' };
function fillFromText(text) {
  if (!text.trim()) return;
  const r = parseShopText(text), have = toIsbn13(f('isbn').value);
  if (r.isbn && have && r.isbn !== have) return note(`ข้อความนี้เป็นของ ISBN ${r.isbn} คนละเล่มกัน ยังไม่ได้เติมให้`, 'bad');
  const keys = Object.keys(NAMES).filter((k) => r[k]);
  if (!keys.length) return note('แยกข้อมูลจากข้อความนี้ไม่ได้ ลองเลือกให้ครอบทั้งหน้าหนังสือ', 'bad');
  const filled = keys.filter((k) => !f(k).value.trim()); // never overwrite what is already there
  for (const k of filled) f(k).value = r[k];
  if (!cover) setCover('');
  $('pasteText').value = ''; $('pasteBox').open = false; $('shops').hidden = true;
  const missing = ['title', 'authors', 'translator', 'publisher', 'price'].filter((k) => !f(k).value.trim()).map((k) => NAMES[k]);
  note((filled.length ? `เติมให้แล้ว: ${filled.map((k) => NAMES[k]).join(', ')}` : 'ทุกช่องที่เจอมีข้อมูลอยู่แล้ว ไม่ได้แก้อะไร')
    + (missing.length ? ` · ยังว่าง: ${missing.join(', ')}` : '')
    + (have && !r.isbn ? ' · ในข้อความไม่มีเลข ISBN เช็คอีกทีว่าเป็นเล่มเดียวกัน' : ''), have && !r.isbn ? 'warn' : 'good');
}

function addIsbn(isbn) {
  const dup = live().find((b) => b.isbn === isbn);
  if (dup) { openForm(dup); note('มีเล่มนี้ในคลังแล้ว', 'warn'); return; }
  openForm({ isbn }, true); fetchInto();
}

async function save(next) {
  const raw = f('isbn').value.trim(), isbn = raw ? toIsbn13(raw) : '';
  if (raw && !isbn) return note('เลข ISBN ไม่ถูกต้อง แก้เลขหรือลบออกก่อนบันทึก', 'bad');
  if (!isbn && !f('title').value.trim()) return note('ใส่ชื่อหนังสือหรือเลข ISBN อย่างน้อยหนึ่งอย่าง', 'bad');
  const other = isbn && live().find((b) => b.isbn === isbn && b.id !== editing?.id);
  if (other) return note(`เลขนี้ซ้ำกับ "${other.title || isbn}" ในคลัง`, 'warn');
  const now = Date.now(), natural = 'isbn:' + isbn;
  const taken = books.some((b) => b.id === natural && !b.deleted);
  const id = editing?.id || (isbn && !taken ? natural : 'id:' + crypto.randomUUID());
  const prev = books.find((b) => b.id === id);
  const b = { id, createdAt: editing?.createdAt || now, updatedAt: Math.max(now, (prev?.updatedAt || 0) + 1), cover };
  for (const k of FIELDS) b[k] = f(k).value.trim();
  b.isbn = isbn;
  try { await putBooks([b]); } catch { return note('บันทึกไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม', 'bad'); }
  navigator.storage?.persist?.();
  $('formDlg').close(); await reload(); changed();
  toast('บันทึกแล้ว');
  if (next) openScan();
}

async function shrink(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 320 / bmp.width), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.75);
}

/* ---- scanner ---- */
let scanSeq = 0;
function stopCam() { scanSeq++; cam?.stop(); cam = null; }
async function openScan() {
  stopCam();
  const mine = scanSeq;
  $('scanMsg').textContent = 'วางบาร์โค้ดหลังหนังสือให้อยู่ในกรอบ';
  $('typed').value = ''; $('torch').hidden = true;
  if (!$('scanDlg').open) $('scanDlg').showModal();
  try {
    const c = await startCamera($('video'), {
      onIsbn: (i) => { if (mine === scanSeq) { navigator.vibrate?.(60); $('scanDlg').close(); addIsbn(i); } },
      onOther: () => { if (mine === scanSeq) $('scanMsg').textContent = 'บาร์โค้ดนี้ไม่ใช่ ISBN ลองหาเลขที่ขึ้นต้นด้วย 978'; },
    });
    if (mine !== scanSeq) return c.stop();
    cam = c;
    if (c.torch) { let on = false; $('torch').hidden = false; $('torch').onclick = () => c.torch(on = !on).catch(() => {}); }
  } catch (e) {
    if (mine !== scanSeq) return;
    $('scanMsg').textContent = e.name === 'NotAllowedError' ? 'ยังไม่ได้อนุญาตให้ใช้กล้อง เปิดสิทธิ์ในเบราว์เซอร์ หรือพิมพ์เลขด้านล่าง'
      : e.name === 'NotFoundError' ? 'ไม่พบกล้องในเครื่องนี้ พิมพ์เลขหรือเลือกรูปได้' : e.message;
  }
}

/* ---- backup and Drive ---- */
function download(name, text, type) {
  const a = el('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const today = () => new Date().toLocaleDateString('sv-SE');

let syncing = false, again = false, timer, syncError = '';
async function showSync() {
  const [at, dirty] = [await getSetting('syncedAt'), await getSetting('dirty')];
  $('syncState').className = syncError ? 'note bad' : '';
  if (syncError) { $('syncState').textContent = syncError; return; }
  $('syncState').textContent = !at ? 'ยังไม่เคยซิงก์' : `ซิงก์ล่าสุด ${new Date(at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })}` + (dirty ? ' · มีรายการที่ยังไม่ได้ซิงก์' : '');
}
async function changed() {
  await setSetting('dirty', true);
  if (drive.hasToken()) { clearTimeout(timer); timer = setTimeout(() => doSync(true), 3000); }
}
async function doSync(quiet) {
  if (syncing) { again = true; return; }
  syncing = true; $('sync').disabled = true; syncError = ''; $('syncState').className = ''; $('syncState').textContent = 'กำลังซิงก์…';
  try {
    await setSetting('dirty', false);
    const n = await drive.sync();
    await setSetting('syncedAt', Date.now()); await reload();
    if (!quiet) toast(n ? `ซิงก์แล้ว รับข้อมูลใหม่ ${n} รายการ` : 'ซิงก์แล้ว');
  } catch (e) {
    await setSetting('dirty', true);
    syncError = e instanceof TypeError ? 'ต่อ Google Drive ไม่ได้ เช็คอินเทอร์เน็ตแล้วลองใหม่' : e.message;
    if (!$('setDlg').open) toast(syncError);
  }
  syncing = false; $('sync').disabled = false; await showSync();
  if (again) { again = false; if (drive.hasToken()) doSync(true); }
}

async function openSettings() {
  $('clientId').value = await getSetting('clientId') || '';
  $('googleKey').value = await getSetting('googleKey') || '';
  const id = await clientId();
  $('driveBox').hidden = !DEV && !id; $('driveSetup').hidden = $('devBox').hidden = !DEV;
  await showSync(); $('setDlg').showModal();
  if (id) drive.loadGoogle().catch(() => {});
}

/* ---- events ---- */
for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => b.closest('dialog').close();
$('scanDlg').addEventListener('close', stopCam);
$('formDlg').addEventListener('close', () => { seq++; });
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCam(); else if ($('scanDlg').open) openScan(); });
$('scan').onclick = openScan;
$('search').oninput = render; $('sort').onchange = render;
for (const b of document.querySelectorAll('[data-filter]')) b.onclick = () => {
  filter = b.dataset.filter;
  for (const x of document.querySelectorAll('[data-filter]')) x.setAttribute('aria-pressed', x === b);
  render();
};
$('typeForm').onsubmit = (e) => {
  e.preventDefault();
  const i = toIsbn13($('typed').value);
  if (!i) { $('scanMsg').textContent = 'เลข ISBN ไม่ถูกต้อง ต้องมี 13 หรือ 10 หลัก'; return; }
  $('scanDlg').close(); addIsbn(i);
};
$('photo').onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  const r = await readFile(file).catch(() => ({}));
  if (r.isbn) { $('scanDlg').close(); addIsbn(r.isbn); } else $('scanMsg').textContent = 'อ่านบาร์โค้ดจากรูปไม่ได้ ลองถ่ายใกล้ขึ้นและให้ชัด';
};
$('manual').onclick = () => { $('scanDlg').close(); openForm({}, true); };
$('form').onsubmit = (e) => { e.preventDefault(); save(e.submitter?.id === 'saveNext'); };
$('refetch').onclick = fetchInto;
$('pasteText').addEventListener('paste', () => setTimeout(() => fillFromText($('pasteText').value)));
$('pasteText').onchange = () => fillFromText($('pasteText').value);
$('pasteBtn').onclick = async () => {
  try { fillFromText(await navigator.clipboard.readText()); }
  catch { $('pasteText').focus(); note('เบราว์เซอร์ไม่ให้อ่านคลิปบอร์ด กดค้างในช่องแล้วเลือกวาง'); }
};
$('coverFile').onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  const mine = seq;
  try { const s = await shrink(file); if (mine === seq) setCover(s); } catch { note('เปิดรูปนี้ไม่ได้', 'bad'); }
};
$('coverClear').onclick = () => setCover('');
$('del').onclick = async () => {
  if (!confirm(`ลบ "${editing.title || editing.isbn}" ออกจากคลัง?`)) return;
  await putBooks([{ id: editing.id, deleted: true, updatedAt: Math.max(Date.now(), editing.updatedAt + 1) }]);
  $('formDlg').close(); await reload(); changed(); toast('ลบแล้ว');
};
$('settings').onclick = openSettings;
$('clientId').onchange = async () => { await setSetting('clientId', $('clientId').value.trim()); drive.forget(); if ($('clientId').value.trim()) drive.loadGoogle().catch(() => {}); };
$('googleKey').onchange = () => setSetting('googleKey', $('googleKey').value.trim());
$('sync').onclick = async () => {
  const id = $('clientId').value.trim() || CLIENT_ID;
  if (!id) { $('driveSetup').open = true; $('clientId').focus(); return toast('ใส่ Google Client ID ก่อน'); }
  try {
    if (!drive.hasToken()) {
      if (!window.google?.accounts) await drive.loadGoogle();
      await drive.signIn(id);
    }
  } catch (e) { syncError = e.message; return showSync(); }
  await doSync(false);
};
$('exJson').onclick = async () => download(`คลังหนังสือ-${today()}.json`, JSON.stringify(packLibrary(await allBooks())), 'application/json');
$('exCsv').onclick = () => download(`คลังหนังสือ-${today()}.csv`, toCsv(live()), 'text/csv;charset=utf-8');
$('imJson').onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = ''; if (!file) return;
  try {
    let data; try { data = JSON.parse(await file.text()); } catch { throw new Error('อ่านไฟล์นี้ไม่ได้ ต้องเป็นไฟล์สำรอง .json'); }
    const n = await mergeIn(parseLibrary(data)); await reload(); if (n) changed();
    toast(`นำเข้าแล้ว ${n} รายการ`);
  } catch (err) { toast(err.message); }
};

reload().catch(() => toast('เปิดที่เก็บข้อมูลในเครื่องไม่ได้ อย่าใช้โหมดไม่ระบุตัวตน'));
if ('serviceWorker' in navigator) {
  // When a new version takes over, reload once, but never while a form is open.
  const had = !!navigator.serviceWorker.controller;
  let stale = false;
  const refresh = () => { if (stale && !document.querySelector('dialog[open]')) location.reload(); };
  navigator.serviceWorker.addEventListener('controllerchange', () => { stale = had; refresh(); });
  for (const d of document.querySelectorAll('dialog')) d.addEventListener('close', () => setTimeout(refresh, 1500));
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
