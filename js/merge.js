// Each book is one record. The newest updatedAt wins, and a deletion is kept
// as a tombstone so another device cannot bring the book back.
const TEXT = ['isbn', 'title', 'authors', 'translator', 'publisher', 'published', 'price', 'pages', 'notes', 'status', 'cover'];

export const safeCover = (u) =>
  typeof u === 'string' && /^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/.test(u) ? u : '';

/** Cleans a record from a file or Drive; returns null if it is unusable. */
export function cleanRecord(r) {
  if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !r.id) return null;
  const updatedAt = Number(r.updatedAt);
  if (!Number.isFinite(updatedAt)) return null;
  if (r.deleted) return { id: r.id, deleted: true, updatedAt };
  const out = { id: r.id, updatedAt, createdAt: Number(r.createdAt) || updatedAt };
  for (const k of TEXT) out[k] = r[k] == null ? '' : String(r[k]);
  out.cover = safeCover(out.cover);
  return out;
}

export function parseLibrary(data) {
  if (!data || data.app !== 'book-library' || !Array.isArray(data.books)) throw new Error('ไฟล์นี้ไม่ใช่ข้อมูลสำรองของคลังหนังสือ');
  return data.books.map(cleanRecord).filter(Boolean);
}

export const packLibrary = (books) => ({ app: 'book-library', version: 1, savedAt: new Date().toISOString(), books });
