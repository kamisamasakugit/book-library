// "Install" button: the browser's own prompt where there is one, steps to follow where there is not.
const btn = document.getElementById('install'), dlg = document.getElementById('installDlg');
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ua = navigator.userAgent;
const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
const inApp = /\bLine\/|FBAN|FBAV|Instagram/i.test(ua); // these in-app browsers cannot install
let prompt = null;

btn.hidden = standalone;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt = e; });
addEventListener('appinstalled', () => { prompt = null; btn.hidden = true; });

const steps = () => inApp ? ['เปิดเมนูของหน้านี้ แล้วเลือกเปิดใน Safari หรือ Chrome', 'กดปุ่มติดตั้งอีกครั้งในเบราว์เซอร์นั้น']
  : ios ? ['กดปุ่มแชร์ของเบราว์เซอร์ (สี่เหลี่ยมมีลูกศรชี้ขึ้น)', 'เลื่อนลง แล้วเลือก "เพิ่มไปยังหน้าจอโฮม"', 'กด "เพิ่ม" แล้วเปิดแอปจากไอคอนบนหน้าจอ']
  : ['เปิดเมนูของเบราว์เซอร์ (จุดสามจุด)', 'เลือก "ติดตั้งแอป" หรือ "เพิ่มลงในหน้าจอหลัก"'];

btn.onclick = async () => {
  if (prompt) { const p = prompt; prompt = null; await p.prompt(); return; } // a prompt can be used only once
  document.getElementById('installSteps').replaceChildren(...steps().map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  document.getElementById('installNote').hidden = !ios || inApp;
  dlg.showModal();
};
