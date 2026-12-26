import { toIsbn13 } from './isbn.js';
const Z = window.ZXingWASM;
Z.prepareZXingModule({ overrides: { locateFile: (p, prefix) => (p.endsWith('.wasm') ? new URL('../vendor/zxing_reader.wasm', import.meta.url).href : prefix + p) } });

const read = async (img) => {
  const res = await Z.readBarcodes(img, { formats: ['EAN-13'], tryHarder: true, maxNumberOfSymbols: 4 });
  const texts = res.filter((r) => r.isValid).map((r) => r.text.slice(0, 13));
  return { isbn: texts.map(toIsbn13).find(Boolean) || null, other: texts.length > 0 };
};

export async function readFile(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = bmp.width * k; c.height = bmp.height * k;
  const g = c.getContext('2d');
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return read(g.getImageData(0, 0, c.width, c.height));
}

/** Starts the camera. onOther fires for a barcode that is not an ISBN. */
export async function startCamera(video, { onIsbn, onOther }) {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('เปิดกล้องไม่ได้ ต้องเปิดเว็บผ่าน https');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
  let live = true, last = null;
  const track = stream.getVideoTracks()[0];
  const stop = () => { live = false; track.stop(); video.srcObject = null; };
  video.srcObject = stream;
  try { await video.play(); } catch (e) { stop(); throw e; }
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
  (async () => {
    while (live) {
      if (video.videoWidth) {
        c.width = video.videoWidth; c.height = video.videoHeight;
        g.drawImage(video, 0, 0);
        const r = await read(g.getImageData(0, 0, c.width, c.height)).catch(() => ({}));
        if (!live) return;
        // Two matching reads in a row, so one blurry frame cannot add a wrong book.
        if (r.isbn && r.isbn === last) { stop(); onIsbn(r.isbn); return; }
        last = r.isbn || last;
        if (r.other && !r.isbn) onOther();
      }
      await new Promise((ok) => setTimeout(ok, 120));
    }
  })();
  return { stop, torch: track.getCapabilities?.().torch ? (on) => track.applyConstraints({ advanced: [{ torch: on }] }) : null };
}
