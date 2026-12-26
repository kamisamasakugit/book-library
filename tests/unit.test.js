import test from 'node:test';
import assert from 'node:assert/strict';
import { toIsbn13 } from '../js/isbn.js';
import { cleanRecord, parseLibrary } from '../js/merge.js';
import { isRomanized, fromKinokuniya, fromOpenLibrary, fromGoogle, combine } from '../js/lookup.js';
import { toCsv } from '../js/csv.js';

test('isbn', () => {
  assert.equal(toIsbn13('978-616-18-5485-0'), '9786161854850');
  assert.equal(toIsbn13('0140328726'), '9780140328721');
  assert.equal(toIsbn13('080442957X'), '9780804429573');
  for (const bad of ['9786161854851', '8850000000000', '', null, '123']) assert.equal(toIsbn13(bad), null);
});
test('import cleaning', () => {
  assert.equal(cleanRecord({ id: 'x', updatedAt: 1, cover: 'javascript:alert(1)' }).cover, '');
  assert.equal(cleanRecord({ title: 'no id' }), null);
  assert.throws(() => parseLibrary({ books: [] }));
});
test('open library: Thai title and translator', () => {
  const k = 'ISBN:9786161854850';
  const b = fromOpenLibrary('9786161854850', { [k]: { details: { title: 'ณ สถานี', publishers: ['ปริซึม'], covers: [15173055], contributors: [{ role: 'Translator', name: 'ธนพล' }] } } }, { [k]: { title: 'x', authors: [{ name: 'Yu Miri' }, { name: 'ธนพล' }] } });
  assert.deepEqual([b.title, b.translator, b.authors, b.publisher], ['ณ สถานี', 'ธนพล', 'Yu Miri', 'ปริซึม']);
  assert.equal(fromOpenLibrary('9786161854850', {}, {}), null);
});
test('google: rejects a different ISBN', () => {
  const res = { items: [{ volumeInfo: { title: 'other', industryIdentifiers: [{ identifier: '9780140328721' }] } }] };
  assert.equal(fromGoogle('9786161854850', res), null);
  assert.equal(fromGoogle('9780140328721', res).title, 'other');
  assert.deepEqual(combine([{ title: 'a', price: '' }, { title: 'b', price: '9' }]), { title: 'a', price: '9' });
});
test('csv', () => {
  const s = toCsv([{ isbn: '9786161854850', title: 'a,"b"', notes: '=1+1', status: 'read', createdAt: 0 }]);
  assert.match(s, /978-6161854850,"a,""b""",/); assert.match(s, /'=1\+1/);
});
test('kinokuniya page', () => {
  const page = `<script type="application/ld+json">{"@type":"Product","gtin":"9786162879166","name":"แผนก &amp; แอนติมีม","brand":{"name":"x"},"image":"https:\\/\\/kinokuniya.co.th\\/cdn\\/shop\\/files\\/a.jpg?v=1\\u0026width=1920","offers":{"price":"295.00","priceCurrency":"THB"}}</script>
  <dt class="product-details-grid__label">Publisher</dt>\n <dd class="product-details-grid__value">น้ำพุ\n</dd><dt class="product-details-grid__label">Pages</dt> <dd class="product-details-grid__value">-\n</dd>`;
  const b = fromKinokuniya('9786162879166', page);
  assert.deepEqual([b.title, b.publisher, b.price, b.pages, b.cover], ['แผนก & แอนติมีม', 'น้ำพุ', '295', '', 'https://kinokuniya.co.th/cdn/shop/files/a.jpg?v=1&width=400']);
  assert.equal(fromKinokuniya('9786161854850', page), null);
  assert.equal(fromKinokuniya('9786161854850', null), null);
});
test('Thai title beats a romanized or English one', () => {
  const roman = 'Based on Thai crime stories khadī dư̄at čhāk čhut kœ̄t khāo', thai = 'คดีเดือดจากจุดเกิดข่าว';
  assert.ok(isRomanized(roman)); assert.ok(!isRomanized(thai)); assert.ok(!isRomanized('Karel Čapek, Émile Zola'));
  assert.equal(combine([{ title: roman }, { title: thai }], '9786162986406').title, thai);
  assert.equal(combine([{ title: 'Educated' }, { title: thai }], '9786160834556').title, thai);
  assert.equal(combine([{ title: 'Matilda' }, { title: thai }], '9780140328721').title, 'Matilda');
  assert.equal(combine([{ title: roman }], '9786162986406').title, roman);
});
