// Turns text copied from a Thai bookshop page into book fields.
import { toIsbn13 } from './isbn.js';

const LABELS = {
  title: 'ชื่อหนังสือ|ชื่อเรื่อง|ชื่อสินค้า',
  authors: 'ผู้เขียน|ผู้แต่ง|นักเขียน|เขียนโดย|author',
  translator: 'ผู้แปล|นักแปล|แปลโดย|translator',
  publisher: 'สำนักพิมพ์|จัดพิมพ์โดย|publisher',
  pages: 'จำนวนหน้า',
  published: 'วันที่วางขาย|วันที่วางจำหน่าย|ปีที่พิมพ์|วันที่พิมพ์|พิมพ์ครั้งที่',
  price: 'ราคาปก|ราคาเต็ม|ราคาปกติ',
  isbn: 'บาร์โค้ด|barcode|isbn(?:-?1[03])?',
};
const ANY = new RegExp(`^(?:${Object.values(LABELS).join('|')})\\s*(?:[:：]|$)`, 'i');
// Menu and button words that can sit right after a label but are not values.
const MENU = /^(ติดตาม|หมวดหมู่|รายละเอียด|รีวิว|หนังสือ|อีบุ๊ก|ข่าวสาร|ทางลัด|สินค้า|ดูทั้งหมด|ช่วยเหลือ|นิตยสาร|ขนาด|น้ำหนัก|ราคา|ย้อนกลับ)/;
const value = (s) => (s && s.length <= 150 && !ANY.test(s) && !MENU.test(s) ? s : '');

function find(lines, key) {
  const names = LABELS[key];
  const colon = new RegExp(`^(?:${names})\\s*[:：]\\s*(.*)$`, 'i'), alone = new RegExp(`^(?:${names})$`, 'i'), space = new RegExp(`^(?:${names})\\s+(.+)$`, 'i');
  const tries = [
    (l, i) => { const m = l.match(colon); return m && (m[1] ? value(m[1]) : value(lines[i + 1])); },
    // Naiin's follow box: value, label, "ติดตาม"
    (l, i) => alone.test(l) && lines[i + 1] === 'ติดตาม' && value(lines[i - 1]),
    (l, i) => alone.test(l) && value(lines[i + 1]),
    (l) => { const m = l.match(space); return m && m[1].length <= 80 && value(m[1]); },
  ];
  for (const t of tries) for (let i = 0; i < lines.length; i++) { const v = t(lines[i], i); if (v) return v; }
  return '';
}

const money = (l) => {
  const m = l?.match(/^(?:฿\s*([\d,]+(?:\.\d+)?)|([\d,]+(?:\.\d+)?)\s*(?:บาท|฿))$/);
  return m ? Number((m[1] || m[2]).replace(/,/g, '')) : 0;
};

export function parseShopText(text) {
  const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/[\s\u200b\u00a0]+/g, ' ').trim()).filter(Boolean);
  const out = {};
  for (const k of Object.keys(LABELS)) out[k] = find(lines, k);
  out.isbn = toIsbn13(out.isbn) || '';
  out.pages = out.pages.match(/\d[\d,]*/)?.[0].replace(/,/g, '') || '';
  out.published = out.published.match(/(?:19|20|25)\d\d/)?.[0] || '';
  out.price = out.price.match(/\d[\d,]*(?:\.\d+)?/)?.[0].replace(/,/g, '') || '';
  if (!out.price) {
    const i = lines.findIndex((l) => money(l));
    // Sale price is followed by the cover price; keep the cover price.
    if (i >= 0) out.price = String(Math.max(money(lines[i]), money(lines[i + 1])));
  }
  if (out.price) out.price = String(Number(out.price));
  if (!out.title) {
    const d = lines.map((l) => l.match(/^รายละเอียด\s*[:：]\s*(.+)$/)?.[1]).find(Boolean);
    // A short selection normally starts at the title; a whole page starts with menus.
    out.title = d || (lines.length <= 25 && lines[0] && !money(lines[0]) && !/^https?:/.test(lines[0]) ? value(lines[0]) : '');
  }
  return out;
}
