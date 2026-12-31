// 汉字乐园的离线支持（service worker）。
// - 程序本身（网页、脚本、笔画数据、图标）在安装时一次存好，之后先用存好的那份，没网也能打开。
// - 录音由页面里的 js/offline.js 在后台存进 AUDIO_CACHE；这里只负责读，读不到才走网络。
// - 改了程序的任何文件后，必须运行 `node tools/make-sw.mjs` 更新下面的版本号和文件清单，
//   否则已经装到平板/手机上的旧版本不会更新。

/* @@SHELL-BEGIN 由 tools/make-sw.mjs 生成，勿手改 */
const VERSION = '0025a9b6393d';
const SHELL = {
  "index.html": "sha256-PtETugdJyRdUFFyOsmtgRMGaqEU511AuooLZ3QZHxZI=",
  "manifest.webmanifest": "sha256-10K2gaM2iDJdh/FDbwALwDIKqyBw1JhDIxe8kFoN9Rw=",
  "css/park.css": "sha256-dFaIPl81D+ep/h9/vIwemz8nvg0vJ3wYjrcsKQSF/Wg=",
  "css/style.css": "sha256-SVp/VjK4LBFqiQ5Nz5ZDG15jBqrpasZqSoESswv22lM=",
  "js/app.js": "sha256-9dsEA25io4uXyOh78Pwhi1xeeKESxR66PR+7idB9XF8=",
  "js/audio-manifest.js": "sha256-Y5dHFtS17wmtLD1zMFQcRAbifOSi0FRno5vktr8PpUA=",
  "js/challenge.js": "sha256-bgUKgW+ShQif9hW0Gsx6ogdCvXkaoFy2TGgkYEootBY=",
  "js/core.js": "sha256-89qI1WsJ0tIAbo7nF7zjYREKpyrgH8q44CvdAdNGLRk=",
  "js/data.js": "sha256-6s+EIDiBWyhY3ZBxlNvNGW4ZHGQObjtzr25DoW/sFIw=",
  "js/emo.js": "sha256-XPatVUHiYvLnzqcCSGc+07Hfxl+S2iljAZnrxIwWgi4=",
  "js/english-data.js": "sha256-evU1XIIU8dZx4ittr0v880JH4Uwy0ss2WxrrQhpIh40=",
  "js/english-phonics-data.js": "sha256-lOZT8TSJRdpwy5FbZWXQN939/PuREhIl/GO8rNUxn1Q=",
  "js/english-phonics.js": "sha256-4i9UgP1AQl2i6+IC23Qptn5GJ9uDJgRMwaGg6bJWQPk=",
  "js/english.js": "sha256-Ohh7Ich9HCHjGx6G1fioEgaK8hD7qnKC9MmOULxRUN0=",
  "js/games.js": "sha256-1yq2DqgbvzzaLAXtBIystYU5WqmmZcKkecELgV/m4fE=",
  "js/log.js": "sha256-cVPjSYt0YYKfbhAvZwGYmW382M3jOL+HTisXuLyfdnE=",
  "js/math-gen.js": "sha256-d3dxD9/7xUPU78E1lLBTR9akZ6QuxSN0utX+qkxDSDA=",
  "js/math.js": "sha256-MG5D6rR96hHYhxin4De18JdzxoLo1c0xx1gbHQ+kz04=",
  "js/offline.js": "sha256-jHGix7br3dPKmQgkGkJeOWpvir3gTBi/KNUZSvlXZzY=",
  "js/park-say.js": "sha256-vXzwENw+t/WkcHbG41pJrU3K5+LjoyG5D4UVBxml4Zg=",
  "js/park.js": "sha256-kv6CLGnbDUcctpX8/aLCuXtKvsquhr+oEX5i3jlXDmQ=",
  "js/profiles.js": "sha256-gteDsqgyRxchG7zv1mselkrY4yrhZNlgQodD8qCoAT4=",
  "js/quiz.js": "sha256-R2GkOxTpoQUYx4BLeL4kWQr72gT4RXxf8jdymjn5cfs=",
  "js/reading.js": "sha256-AIdg8MshOJ8t72WZny4y/79PIvw3M1nLgyQAHk8R33U=",
  "js/reads.js": "sha256-olMr7GOpZwExfE/R/4ksSsOYGsFtrCGl15PpcniXf2U=",
  "js/review.js": "sha256-G4VD4p1FvPYywrls/HNX/Lt/l9AEsP8dc5GejluelUk=",
  "js/rewards.js": "sha256-WW6rXiV4TDaUalxNkbR09Cl55f+HC+aA8qn8rhbQfuk=",
  "js/say.js": "sha256-6/QHyj6lhLp2W/oF80mi337LrjBc8x44dDEkhpNhtlk=",
  "js/schedule.js": "sha256-Drng9ZhSAF1mW+QqBit8Uj48FwZ6SYrOMM0dIiMjhcg=",
  "js/stroke-data.js": "sha256-BN0ehWxS7vakKJLqBwqLfkeswOKNCyIypG6KiG3xUm4=",
  "js/tips.js": "sha256-1mOtcoYHKgNDxd9IwLmLX2AXMnKI7ePHoN4oWNteXRo=",
  "js/why-data.js": "sha256-33HGIkAOftQSmCHTfc/DDnUpyVVmoAIkXTWmSzLpGrQ=",
  "js/why.js": "sha256-yXBbiZX4HzvYIt+S3gs3bQEcQkaJUnuH64hAnXT4Lsc=",
  "vendor/hanzi-writer.min.js": "sha256-F7EaHgJbeAy1GNSbMPqsx3Dfp/vDh6o4duPlwb0x5kI=",
  "icons/apple-touch-icon.png": "sha256-YAg0TXTeQPWU2rKoEVKWgmQiZnIkg6mmhB/9Y1by6D4=",
  "icons/icon-192.png": "sha256-8QuxCsgfMGUtrfiX0A+KHFdo6U/uwvJtBvvGrx/aGMs=",
  "icons/icon-512.png": "sha256-5wp4g0f/4PBcmXD7t4wCFCHt3un3TRUmunX4FF6EDHw=",
  "icons/icon-maskable-512.png": "sha256-k2Gh3UVjLaGNasLZeVmL5y0v6GrG2Cxwrl78j8HheKQ="
};
/* @@SHELL-END */

const SHELL_CACHE = 'hanzi-shell-' + VERSION;
// 与 js/offline.js 里的名字保持一致。录音文件名是“声音+语速+文本”的指纹，不是内容指纹：
// 同一句话重新录过（文件名不变）而又想让已安装的设备换成新录音时，把两处的 v1 一起改成 v2，
// 设备会整批重新下载，旧的那批在这里被删掉。
const AUDIO_CACHE = 'hanzi-audio-v1';
const BASE = new URL('./', self.location).pathname;
const inShell = rel => Object.prototype.hasOwnProperty.call(SHELL, rel);

self.addEventListener('install', event => {
  // 全部存成功才算装好；有一个文件失败，这一版就不启用，继续用上一版。
  // integrity：下载到的内容必须和清单里的指纹一致。刚发布时网站各节点可能新旧文件混着给，
  // 不核对的话会把“新清单 + 旧脚本”永久存下来。
  event.waitUntil((async () => {
    try {
      const cache = await caches.open(SHELL_CACHE);
      await cache.addAll(Object.keys(SHELL).map(u => new Request(u, { cache: 'reload', integrity: SHELL[u] })));
    } catch (e) {
      await caches.delete(SHELL_CACHE); // 不留半截缓存。正在用的那一版是另一个版本号，不受影响
      throw e;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter(n => (n.startsWith('hanzi-shell-') && n !== SHELL_CACHE) || (n.startsWith('hanzi-audio-') && n !== AUDIO_CACHE))
      .map(n => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  const rel = url.pathname.slice(BASE.length);
  if (rel.startsWith('audio/')) {
    event.respondWith(audioResponse(req, url));
  } else if (req.mode === 'navigate' && (rel === '' || rel === 'index.html')) {
    event.respondWith(shellResponse('index.html', req));
  } else if (inShell(rel)) {
    event.respondWith(shellResponse(rel, req));
  }
});

async function shellResponse(rel, req) {
  const cache = await caches.open(SHELL_CACHE);
  const hit = await cache.match(rel);
  return hit || fetch(req); // 存的那份被系统清掉了：有网时照常能用
}

async function audioResponse(req, url) {
  const cache = await caches.open(AUDIO_CACHE);
  let res = await cache.match(url.href);
  if (!res) {
    res = await fetch(url.href); // 不带 Range，取整个文件；没网时这里抛错，页面会改用浏览器合成音
    if (!res.ok) return res;
  }
  const range = req.headers.get('range');
  if (!range) return res;
  const type = res.headers.get('Content-Type') || 'audio/mpeg';
  return rangeResponse(await res.arrayBuffer(), range, type);
}

/**
 * 按 Range 请求头从整段数据里切一段。iPad / iPhone 的浏览器放音频时总是分段要，
 * 给它整段（200）会放不出来，所以必须回 206。
 */
function rangeResponse(buf, range, type) {
  const size = buf.byteLength;
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
  if (!m || (m[1] === '' && m[2] === '')) {
    return new Response(buf, { status: 200, headers: { 'Content-Type': type, 'Content-Length': String(size) } });
  }
  let start, end;
  if (m[1] === '') {            // bytes=-N：最后 N 个字节
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (size === 0 || start >= size || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': type,
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}
