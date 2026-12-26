import { toIsbn13 } from './isbn.js';

async function get(url, as = 'json') {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (r.status === 404) return null; // the source answered: no such book
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r[as]();
  } finally { clearTimeout(t); }
}

export function fromOpenLibrary(isbn, details, data) {
  const d = details?.['ISBN:' + isbn]?.details, x = data?.['ISBN:' + isbn];
  if (!d && !x) return null;
  const people = d?.contributors || [];
  const isTr = (c) => /translat|ผู้แปล/i.test(c.role || '');
  const translators = people.filter(isTr).map((c) => c.name);
  const authors = (x?.authors || d?.authors || []).map((a) => a.name).filter((n) => n && !translators.includes(n));
  const cover = d?.covers?.find((c) => c > 0);
  return {
    title: [d?.title || x?.title, d?.subtitle || x?.subtitle].filter(Boolean).join(': '),
    authors: authors.join(', '), translator: translators.join(', '),
    publisher: (d?.publishers || (x?.publishers || []).map((p) => p.name)).join(', '),
    published: d?.publish_date || x?.publish_date || '',
    pages: String(d?.number_of_pages || x?.number_of_pages || ''), price: '',
    cover: cover ? `https://covers.openlibrary.org/b/id/${cover}-M.jpg` : (x?.cover?.medium || '').replace(/^http:/, 'https:'),
  };
}

export function fromGoogle(isbn, res) {
  // Google can return a loosely related book, so require the same ISBN.
  const it = (res?.items || []).find((i) => (i.volumeInfo?.industryIdentifiers || []).some((x) => toIsbn13(x.identifier) === isbn));
  if (!it) return null;
  const v = it.volumeInfo, p = it.saleInfo?.listPrice;
  return {
    title: [v.title, v.subtitle].filter(Boolean).join(': '), authors: (v.authors || []).join(', '), translator: '',
    publisher: v.publisher || '', published: v.publishedDate || '', pages: String(v.pageCount || ''),
    price: p?.currencyCode === 'THB' ? String(p.amount) : '',
    cover: (v.imageLinks?.thumbnail || '').replace(/^http:/, 'https:').replace('&edge=curl', ''),
  };
}

const plain = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&quot;/g, '"').replace(/&#x27;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

/** Kinokuniya Thailand product page: schema.org data plus the details grid. */
export function fromKinokuniya(isbn, page) {
  let p;
  for (const [, raw] of (page || '').matchAll(/<script[^>]*ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try { const o = JSON.parse(raw); if (o['@type'] === 'Product' && toIsbn13(o.gtin) === isbn) p = o; } catch { /* another block */ }
  }
  if (!p) return null;
  const grid = {};
  for (const [, k, v] of page.matchAll(/<dt class="product-details-grid__label">([\s\S]*?)<\/dt>\s*<dd class="product-details-grid__value">([\s\S]*?)<\/dd>/g)) {
    const t = plain(v); if (t && t !== '-') grid[plain(k).toLowerCase()] = t;
  }
  const offer = [p.offers].flat()[0], img = [p.image].flat()[0];
  return {
    title: plain(p.name || ''), authors: grid.author || grid.authors || '', translator: grid.translator || '',
    publisher: grid.publisher || p.brand?.name || '', published: grid['publication date'] || '', pages: grid.pages?.match(/\d+/)?.[0] || '',
    price: offer?.priceCurrency === 'THB' && Number(offer.price) ? String(Number(offer.price)) : '',
    cover: typeof img === 'string' ? img.replace(/^\/\//, 'https://').replace(/([?&]width=)\d+/, '$1400') : '',
  };
}

const THAI = /[\u0e01-\u0e5b]/;
/** Library romanization of Thai, e.g. "khadī dư̄at čhāk": long-vowel marks and no Thai letters. */
export const isRomanized = (v) => !THAI.test(v || '') && /[\u0304\u02bb]/.test((v || '').normalize('NFD'));

/** First source with a value wins, except that Thai script beats Latin for a Thai book's title. */
export function combine(list, isbn = '') {
  const out = {}, thaiBook = /^978(616|974)/.test(isbn);
  for (const k of new Set(list.flatMap((s) => Object.keys(s || {})))) {
    const vals = list.map((s) => s?.[k]).filter(Boolean);
    const best = (thaiBook && k === 'title' && vals.find((v) => THAI.test(v))) || vals.find((v) => k === 'cover' || !isRomanized(v)) || vals[0];
    if (best) out[k] = best;
  }
  return out;
}

/** status: 'found' | 'notfound' | 'error' (a source failed, so "not found" is not certain) */
export async function lookup(isbn, googleKey) {
  const ol = 'https://openlibrary.org/api/books?format=json&bibkeys=ISBN:' + isbn + '&jscmd=';
  const g = 'https://www.googleapis.com/books/v1/volumes?country=TH&q=isbn:' + isbn + (googleKey ? '&key=' + encodeURIComponent(googleKey) : '');
  const [d, x, gb, k] = await Promise.allSettled([get(ol + 'details'), get(ol + 'data'), get(g), get('https://kinokuniya.co.th/products/' + isbn, 'text')]);
  const olBook = fromOpenLibrary(isbn, d.value, x.value), gBook = fromGoogle(isbn, gb.value), kBook = fromKinokuniya(isbn, k.value);
  // For Thai books Open Library's edition record has the translator; it goes first.
  const book = combine([olBook, kBook, gBook], isbn);
  const failed = [];
  if (d.status === 'rejected' && x.status === 'rejected') failed.push('Open Library');
  if (k.status === 'rejected') failed.push('Kinokuniya');
  if (gb.status === 'rejected') failed.push('Google Books');
  return { status: book.title ? 'found' : failed.length ? 'error' : 'notfound', book, failed };
}
