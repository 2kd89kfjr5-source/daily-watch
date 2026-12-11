// 시계 착용 기록 — 오프라인 지원
//
// 버전을 손으로 올릴 필요가 없습니다.
// - 페이지·아이콘 등 이 사이트의 파일은 "인터넷이 되면 최신본, 안 되면 저장본"으로 가져옵니다.
//   그래서 파일만 다시 올려도 다음에 열 때 새 아이콘·자원이 반영됩니다.
// - 배포 워크플로가 있으면 아래 __BUILD__ 를 커밋 해시로 바꿔 넣어, 이 파일이 바뀐 것을
//   브라우저가 알아채게 합니다. 그러면 앱 화면에 "새 버전" 안내가 뜹니다.
// - 이 파일은 브라우저 캐시(Cache Storage)만 다룹니다. 착용 기록(localStorage)은 건드리지 않습니다.
const BUILD = '__BUILD__';
const CACHE = 'watch-log-' + BUILD;
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
const NET_TIMEOUT = 4000; // 느린 인터넷에서 오래 기다리지 않고 저장본을 보여 줌

self.addEventListener('install', e => {
  // 최신본을 받아 저장 (HTTP 캐시를 거치지 않음)
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))));
  // 처음 설치일 때만 바로 적용. 업데이트는 화면의 "새로고침" 버튼을 누르면 적용됨.
  if (!self.registration.active) self.skipWaiting();
});

self.addEventListener('message', e => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('watch-log-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// 인터넷이 되면 최신본(저장도 갱신), 안 되거나 너무 느리면 저장본
function networkFirst(req, key) {
  return caches.open(CACHE).then(cache => {
    const net = fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) cache.put(key || req, res.clone());
      return res;
    });
    const timeout = new Promise(resolve => setTimeout(resolve, NET_TIMEOUT));
    const cached = () => cache.match(key || req).then(hit => hit || caches.match(key || req));
    return Promise.race([net.catch(() => null), timeout]).then(res =>
      res || cached().then(hit => hit || net)
    );
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 페이지 자체
  if (req.mode === 'navigate') {
    e.respondWith(networkFirst(req, './index.html'));
    return;
  }

  // 이 사이트의 아이콘·매니페스트 등
  if (url.origin === location.origin) {
    e.respondWith(networkFirst(req));
    return;
  }

  // 글꼴: 주소가 바뀌지 않는 한 내용도 그대로이므로 저장본 먼저
  if (url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com')) {
    e.respondWith(
      caches.match(req).then(hit => hit || fetch(req).then(res => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }))
    );
  }
});
