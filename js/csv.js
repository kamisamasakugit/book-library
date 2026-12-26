export const STATUS = { unread: 'ยังไม่อ่าน', reading: 'กำลังอ่าน', read: 'อ่านแล้ว' };
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // keep Excel from running it as a formula
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export function toCsv(books) {
  const rows = [['ISBN', 'ชื่อหนังสือ', 'ผู้เขียน', 'ผู้แปล', 'สำนักพิมพ์', 'ปีที่พิมพ์', 'ราคา', 'จำนวนหน้า', 'สถานะ', 'บันทึก', 'วันที่เพิ่ม']];
  for (const b of books) rows.push([
    b.isbn ? b.isbn.slice(0, 3) + '-' + b.isbn.slice(3) : '', // hyphen: Excel keeps it as text
    b.title, b.authors, b.translator, b.publisher, b.published, b.price, b.pages, STATUS[b.status] || '', b.notes,
    new Date(b.createdAt).toLocaleDateString('sv-SE')]);
  return '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
