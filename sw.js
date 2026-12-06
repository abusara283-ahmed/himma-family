const V='himma-v3';
const ASSETS=['./','index.html','styles.css','app.js','config.js','vendor/supabase.js','vendor/qrcode.js','manifest.webmanifest','icons/icon.svg','icons/icon-192.png',
'vendor/fonts/tajawal-arabic-400-normal.woff2','vendor/fonts/tajawal-arabic-500-normal.woff2','vendor/fonts/tajawal-arabic-700-normal.woff2','vendor/fonts/tajawal-arabic-800-normal.woff2','vendor/fonts/tajawal-latin-400-normal.woff2','vendor/fonts/tajawal-latin-700-normal.woff2'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(ASSETS)));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))));self.clients.claim();});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(V).then(x=>x.put(e.request,c));return r;}).catch(()=>caches.match(e.request,{ignoreSearch:true})));});
