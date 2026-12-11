// Keeps a copy of the program on the phone so it opens without internet.
// It never stores case data (that stays locked in the app's own storage and on the pen drive).
const CACHE="adjdesk-2.1.0";
const FILES=["./","./index.html","./manifest.json","./icon-180.png","./icon-192.png","./icon-512.png","./qrcode.js","./crypto.js","./docx.js","./reader.js","./core.js","./views.js","./drafting.js","./ph.js","./tools.js","./pdf.min.js","./pdf.worker.min.js","./tesseract.min.js","./worker.min.js","./tesseract-core-simd-lstm.wasm.js","./tesseract-core-lstm.wasm.js","./eng.traineddata.gz"];
self.addEventListener("install",e=>{e.waitUntil(caches.open(CACHE).then(c=>Promise.all(FILES.map(f=>c.add(f).catch(()=>{})))).then(()=>self.skipWaiting()));});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener("fetch",e=>{
  const r=e.request; if(r.method!=="GET"||new URL(r.url).origin!==location.origin||r.url.includes("/api/")) return;
  e.respondWith(fetch(r).then(res=>{ if(res.ok){ const cp=res.clone(); caches.open(CACHE).then(c=>c.put(r,cp)); } return res; })
    .catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||(r.mode==="navigate"?caches.match("./index.html"):Response.error()))));
});
