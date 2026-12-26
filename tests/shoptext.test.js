import test from 'node:test';
import assert from 'node:assert/strict';
import { parseShopText } from '../js/shoptext.js';
// Shortened copy of a real naiin.com product page, menus and footer kept.
const NAIIN = `หมวดหมู่\nหนังสือ\nอีบุ๊ก\nย้อนกลับ\nแผนกแอนติมีมไม่มีอยู่จริง (There Is No Antimemetics Division)\nQNTM\n0 (0)\nปกอ่อน\n280.25 บาท\n295.00 บาท\nE-Book\n250.75 บาท\n295.00 บาท\nประหยัด 14.75 บาท\nรายละเอียด\nรีวิว\nติดตาม\nรายละเอียด : แผนกแอนติมีมไม่มีอยู่จริง (There Is No Antimemetics Division)\n\n- Blake Crouch ผู้เขียน Recursion\nจำนวนหน้า\n\n424 หน้า\n\nขนาด\n\n14.3 x 21 x 1.7 CM\n\nบาร์โค้ด\n\n9786162879166\n\nวันที่วางขาย\n\n30 ต.ค. 2569\n\nสำนักพิมพ์:\nน้ำพุ\nหมวดหมู่:\nนิยาย\nติดตาม\nQNTM\nผู้เขียน\nติดตาม\nน้ำพุ\nสำนักพิมพ์\nติดตาม\nหนังสือใหม่\nสำนักพิมพ์\nผู้เขียน\nข่าวสารและกิจกรรม`;
test('naiin page', () => assert.deepEqual(parseShopText(NAIIN), {
  title: 'แผนกแอนติมีมไม่มีอยู่จริง (There Is No Antimemetics Division)', authors: 'QNTM', translator: '', publisher: 'น้ำพุ',
  pages: '424', published: '2569', price: '295', isbn: '9786162879166' }));
test('short labelled text', () => {
  const r = parseShopText('ณ สถานีรถไฟ\nผู้เขียน : ยู มิริ\nผู้แปล: ธนพล\nสำนักพิมพ์ ปริซึม\nราคาปก 1,250 บาท\nISBN: 978-616-18-5485-0');
  assert.deepEqual([r.title, r.authors, r.translator, r.publisher, r.price, r.isbn], ['ณ สถานีรถไฟ', 'ยู มิริ', 'ธนพล', 'ปริซึม', '1250', '9786161854850']);
});
test('footer menu alone gives nothing', () => assert.deepEqual(Object.values(parseShopText('สำนักพิมพ์\nผู้เขียน\nข่าวสารและกิจกรรม\nรีวิว')).filter(Boolean), []));
test('empty', () => assert.equal(parseShopText('').title, ''));
