// Service worker halaman AI XRAYLOSS: menyimpan halaman, library, dan model AI di HP
// supaya halaman AI tetap bisa dibuka saat HP hanya tersambung ke WiFi XRAYLOSS (tanpa internet).
// Ganti angka versi jika ingin memaksa semua isi diunduh ulang.
const CACHE = 'xrayloss-ai-v1';

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/';
const DAFTAR = [
  './',
  './index.html',
  MP,
  MP + '/wasm/vision_wasm_internal.js',
  MP + '/wasm/vision_wasm_internal.wasm',
  MP + '/wasm/vision_wasm_nosimd_internal.js',
  MP + '/wasm/vision_wasm_nosimd_internal.wasm',
  MODEL + 'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  MODEL + 'pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
  MODEL + 'face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // Satu per satu: jika satu file gagal, file lain tetap tersimpan
    for (const url of DAFTAR) {
      try { await c.add(new Request(url, { cache: 'reload' })); } catch (err) { /* dicoba lagi saat dipakai */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

function bolehSimpan(res) { return res && (res.ok || res.type === 'opaque'); }

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sendiri = url.origin === self.location.origin;
  const cdn = url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'storage.googleapis.com';
  if (!sendiri && !cdn) return;   // alamat lain (mis. 192.168.4.1) tidak diurus

  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    if (sendiri) {
      // Halaman sendiri: tampilkan yang tersimpan dulu, perbarui di belakang jika ada internet
      const simpan = await c.match(req, { ignoreSearch: true });
      const baru = fetch(req).then(res => { if (bolehSimpan(res)) c.put(url.pathname.endsWith('/') ? './' : req, res.clone()); return res; }).catch(() => null);
      if (simpan) { e.waitUntil(baru); return simpan; }
      const res = await baru;
      return res || new Response('Halaman AI belum tersimpan. Buka sekali dengan internet.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
    // Library dan model (alamatnya memakai nomor versi): pakai yang tersimpan, unduh jika belum ada
    const simpan = await c.match(req, { ignoreVary: true });
    if (simpan) return simpan;
    const res = await fetch(req);
    if (bolehSimpan(res)) c.put(req, res.clone());
    return res;
  })());
});
