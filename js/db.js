let dbp;
const open = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('book-library', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('books', { keyPath: 'id' }); r.result.createObjectStore('settings'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function run(store, mode, fn) {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction(store, mode), req = fn(tx.objectStore(store));
    tx.oncomplete = () => ok(req?.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
export const allBooks = () => run('books', 'readonly', (s) => s.getAll());
export const putBooks = (list) => run('books', 'readwrite', (s) => { for (const b of list) s.put(b); });
export const getSetting = (k) => run('settings', 'readonly', (s) => s.get(k));
export const setSetting = (k, v) => run('settings', 'readwrite', (s) => s.put(v, k));
/** Merge inside one transaction so a save made during a sync is never lost. */
export async function mergeIn(incoming) {
  const db = await open();
  return new Promise((ok, no) => {
    const tx = db.transaction('books', 'readwrite'), s = tx.objectStore('books');
    let changed = 0;
    for (const b of incoming) {
      const r = s.get(b.id);
      r.onsuccess = () => { if (!r.result || b.updatedAt > r.result.updatedAt) { s.put(b); changed++; } };
    }
    tx.oncomplete = () => ok(changed);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
}
