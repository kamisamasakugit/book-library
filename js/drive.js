// Google Drive sync, using the hidden per-app folder only (drive.appdata scope).
import { parseLibrary, packLibrary } from './merge.js';
import { allBooks, mergeIn } from './db.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const NAME = 'library.json';
let token = null, expires = 0, gis;

export const hasToken = () => !!token && Date.now() < expires;
export const forget = () => { token = null; expires = 0; };

/** Load Google's script early: the sign-in popup must open directly from a tap. */
export function loadGoogle() {
  return gis ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = ok;
    s.onerror = () => { gis = null; s.remove(); no(new Error('โหลดระบบล็อกอินของ Google ไม่ได้ เช็คอินเทอร์เน็ต')); };
    document.head.append(s);
  });
}

export function signIn(clientId) {
  return new Promise((ok, no) => {
    window.google.accounts.oauth2.initTokenClient({
      client_id: clientId, scope: SCOPE,
      callback: (r) => {
        if (r.error || !window.google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return no(new Error('ยังไม่ได้อนุญาตให้ใช้ Google Drive'));
        token = r.access_token; expires = Date.now() + (Number(r.expires_in) - 60) * 1000; ok();
      },
      error_callback: (e) => no(new Error(e.type === 'popup_closed' ? 'ปิดหน้าล็อกอินก่อนเสร็จ' : 'เปิดหน้าล็อกอิน Google ไม่ได้')),
    }).requestAccessToken({ prompt: '' });
  });
}

async function call(url, opt = {}) {
  const r = await fetch(url, { ...opt, headers: { ...opt.headers, Authorization: 'Bearer ' + token } });
  if (r.status === 401) { forget(); throw new Error('การเชื่อมต่อ Google หมดอายุ กดซิงก์อีกครั้ง'); }
  if (!r.ok) {
    const reason = (await r.json().catch(() => null))?.error?.errors?.[0]?.reason;
    if (reason === 'storageQuotaExceeded') throw new Error('พื้นที่ Google Drive ของบัญชีนี้เต็ม ลบไฟล์ใน Drive หรือ Gmail ให้มีที่ว่างก่อน แล้วกดซิงก์อีกครั้ง หนังสือในเครื่องยังอยู่ครบ');
    if (r.status === 429 || /rateLimit/i.test(reason || '')) throw new Error('Google Drive ให้รอสักครู่ ลองกดซิงก์อีกครั้งในอีกไม่กี่นาที');
    throw new Error(`ซิงก์ไม่สำเร็จ Google Drive ตอบกลับ ${r.status}${reason ? ' (' + reason + ')' : ''}`);
  }
  return r;
}

export async function sync() {
  const API = 'https://www.googleapis.com/drive/v3/files', UP = 'https://www.googleapis.com/upload/drive/v3/files';
  const q = new URLSearchParams({ spaces: 'appDataFolder', q: `name='${NAME}' and trashed=false`, fields: 'files(id)', orderBy: 'createdTime' });
  const { files } = await (await call(`${API}?${q}`)).json();
  let changed = 0;
  // Two devices can each create a first file; read them all, write to the oldest.
  for (const f of files) changed += await mergeIn(parseLibrary(await (await call(`${API}/${f.id}?alt=media`)).json()));
  const books = await allBooks();
  const body = new Blob([JSON.stringify(packLibrary(books))], { type: 'application/json' });
  // Resumable upload: the simple kind stops at 5 MB, and cover photos can pass that.
  const start = await call(files[0] ? `${UP}/${files[0].id}?uploadType=resumable` : `${UP}?uploadType=resumable`, {
    method: files[0] ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify(files[0] ? {} : { name: NAME, parents: ['appDataFolder'] }),
  });
  await call(start.headers.get('Location'), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body });
  return changed;
}
