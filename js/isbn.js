const digits = (s) => String(s ?? '').replace(/[^0-9Xx]/g, '').toUpperCase();

export function check13(first12) {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 ? 3 : 1);
  return String((10 - (sum % 10)) % 10);
}

/** Returns a valid ISBN-13 string, or null. Accepts ISBN-10 and hyphens. */
export function toIsbn13(input) {
  const s = digits(input);
  if (/^97[89]\d{10}$/.test(s)) return check13(s) === s[12] ? s : null;
  if (/^\d{9}[\dX]$/.test(s)) {
    let sum = 0;
    for (let i = 0; i < 10; i++) sum += (s[i] === 'X' ? 10 : Number(s[i])) * (10 - i);
    if (sum % 11) return null;
    const base = '978' + s.slice(0, 9);
    return base + check13(base);
  }
  return null;
}
