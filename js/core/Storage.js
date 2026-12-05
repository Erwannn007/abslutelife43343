// Rangement des sauvegardes sur l'appareil (IndexedDB) : une petite fiche par emplacement
// (nom, année, population, miniature de la carte) et, à part, le paquet compressé du monde.
// La liste des emplacements ne lit donc jamais les mondes eux-mêmes.
const DB = 'absolute-life';
const VERSION = 1;

let dbp = null;
function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB, VERSION);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'slot' });
        if (!d.objectStoreNames.contains('data')) d.createObjectStore('data', { keyPath: 'slot' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => { dbp = null; reject(req.error); };
    });
  }
  return dbp;
}

function tx(stores, mode, fn) {
  return db().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction(stores, mode);
    let out;
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Transaction annulée'));
    out = fn(...stores.map((s) => t.objectStore(s)));
  }));
}

const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

// ---- compression (gzip natif du navigateur ; sans lui, le paquet est gardé tel quel)
export const canCompress = typeof CompressionStream !== 'undefined';

async function pipe(bytes, stream) {
  const out = new Response(new Blob([bytes]).stream().pipeThrough(stream));
  return new Uint8Array(await out.arrayBuffer());
}
export const gzip = (bytes) => pipe(bytes, new CompressionStream('gzip'));
export const gunzip = (bytes) => pipe(bytes, new DecompressionStream('gzip'));

// ---- API
export async function listSaves() {
  try {
    const all = await tx(['meta'], 'readonly', (m) => req(m.getAll()));
    return (await all) || [];
  } catch (e) { console.warn('Sauvegardes illisibles', e); return []; }
}

export async function writeSave(slot, meta, bytes, thumb) {
  const packed = canCompress ? await gzip(bytes) : bytes;
  const record = { slot, ...meta, fmt: canCompress ? 'gzip' : 'raw', raw: bytes.length, size: packed.length, thumb };
  await tx(['meta', 'data'], 'readwrite', (m, d) => {
    m.put(record);
    d.put({ slot, fmt: record.fmt, bytes: packed.buffer.slice(packed.byteOffset, packed.byteOffset + packed.byteLength) });
  });
  return record;
}

export async function readSave(slot) {
  const rec = await tx(['data'], 'readonly', (d) => req(d.get(slot))).then((p) => p);
  if (!rec) throw new Error('Sauvegarde introuvable');
  const bytes = new Uint8Array(rec.bytes);
  return rec.fmt === 'gzip' ? gunzip(bytes) : bytes;
}

export function deleteSave(slot) {
  return tx(['meta', 'data'], 'readwrite', (m, d) => { m.delete(slot); d.delete(slot); });
}

// Demande au navigateur de ne pas effacer nos données quand l'appareil manque de place.
export function askPersistence() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* rien */ }
}
