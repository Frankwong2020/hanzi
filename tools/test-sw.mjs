// sw.js 的自测：node tools/test-sw.mjs
// 用假的 self / caches / fetch 把 sw.js 跑起来，检查分段读取（Range）和请求分流。
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = await readFile(path.join(root, 'sw.js'), 'utf8');

const handlers = {};
const stores = new Map(); // 缓存名 → Map(网址 → {body, type})
const abs = u => new URL(u, 'https://example.test/kids/sw.js').href;
const caches = {
  async open(name) {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    return {
      async match(u) { const v = m.get(abs(u)); return v && new Response(v.body, { headers: { 'Content-Type': v.type } }); },
      async addAll(reqs) { reqs.forEach(r => { asked.push(r); m.set(abs(r.url || r), { body: 'shell:' + (r.url || r), type: 'text/plain' }); }); },
    };
  },
  async keys() { return [...stores.keys()]; },
  async delete(name) { return stores.delete(name); },
};
const net = [];
const asked = []; // 安装时要求缓存的请求
const fakeFetch = async input => {
  const url = typeof input === 'string' ? input : input.url;
  net.push(url);
  if (url.endsWith('missing.mp3')) return new Response('nope', { status: 404 });
  return new Response('NETWORK-BYTES', { headers: { 'Content-Type': 'audio/mpeg' } });
};
const self = {
  location: new URL('https://example.test/kids/sw.js'),
  addEventListener: (type, fn) => { handlers[type] = fn; },
  skipWaiting: async () => {},
  clients: { claim: async () => {} },
};
// 浏览器里 service worker 的相对网址按脚本所在位置解析；Node 的 Request 不会，这里补上
class SwRequest extends Request {
  constructor(input, init) { super(typeof input === 'string' ? abs(input) : input, init); }
}
const api = new Function('self', 'caches', 'fetch', 'Request',
  src + '\nreturn { rangeResponse, VERSION, SHELL, SHELL_CACHE, AUDIO_CACHE };')(self, caches, fakeFetch, SwRequest);

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log('ok  ' + name); };
const bytes = s => new TextEncoder().encode(s).buffer;
const dispatch = async (url, init = {}) => {
  let answer = null;
  const { mode, ...rest } = init; // Node 的 Request 不接受 mode: 'navigate'，单独补上
  const request = new Request(url, rest);
  Object.defineProperty(request, 'mode', { value: mode || 'no-cors' });
  handlers.fetch({ request, respondWith: p => { answer = p; } });
  return answer ? await answer : null; // null = 没接手，交给浏览器照常处理
};

await test('版本号和清单已生成，指纹与文件内容一致', async () => {
  assert.match(api.VERSION, /^[0-9a-f]{12}$/, '先运行 node tools/make-sw.mjs');
  for (const f of ['index.html', 'js/app.js', 'js/offline.js', 'js/stroke-data.js', 'css/style.css', 'manifest.webmanifest'])
    assert.ok(f in api.SHELL, '清单缺 ' + f);
  assert.ok(!('sw.js' in api.SHELL), 'sw.js 自己不能进清单');
  for (const [f, sri] of Object.entries(api.SHELL)) {
    const real = 'sha256-' + createHash('sha256').update(await readFile(path.join(root, f))).digest('base64');
    assert.equal(sri, real, f + ' 的指纹和文件内容对不上，先运行 node tools/make-sw.mjs');
  }
});

await test('Range: 开头两个字节', async () => {
  const r = api.rangeResponse(bytes('0123456789'), 'bytes=0-1', 'audio/mpeg');
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('Content-Range'), 'bytes 0-1/10');
  assert.equal(r.headers.get('Content-Length'), '2');
  assert.equal(await r.text(), '01');
});
await test('Range: 从中间到结尾', async () => {
  const r = api.rangeResponse(bytes('0123456789'), 'bytes=4-', 'audio/mpeg');
  assert.equal(r.headers.get('Content-Range'), 'bytes 4-9/10');
  assert.equal(await r.text(), '456789');
});
await test('Range: 结尾超出文件长度时截到末尾', async () => {
  const r = api.rangeResponse(bytes('0123456789'), 'bytes=8-999', 'audio/mpeg');
  assert.equal(r.status, 206);
  assert.equal(r.headers.get('Content-Range'), 'bytes 8-9/10');
  assert.equal(await r.text(), '89');
});
await test('Range: 最后 N 个字节', async () => {
  const r = api.rangeResponse(bytes('0123456789'), 'bytes=-3', 'audio/mpeg');
  assert.equal(r.headers.get('Content-Range'), 'bytes 7-9/10');
  assert.equal(await r.text(), '789');
});
await test('Range: 起点超出文件 → 416', () => {
  const r = api.rangeResponse(bytes('0123456789'), 'bytes=10-', 'audio/mpeg');
  assert.equal(r.status, 416);
  assert.equal(r.headers.get('Content-Range'), 'bytes */10');
});
await test('Range: 看不懂的写法 → 整段 200', async () => {
  const r = api.rangeResponse(bytes('0123456789'), 'items=0-1', 'audio/mpeg');
  assert.equal(r.status, 200);
  assert.equal(await r.text(), '0123456789');
});

await test('安装：清单全部存入当前版本的缓存，激活时删旧版本', async () => {
  stores.set('hanzi-shell-old', new Map());
  stores.set('hanzi-audio-v0', new Map());
  stores.set('hanzi-audio-v1', new Map([[abs('audio/abc.mp3'), { body: 'CACHED-AUDIO', type: 'audio/mpeg' }]]));
  let p; handlers.install({ waitUntil: x => { p = x; } }); await p;
  assert.equal(stores.get(api.SHELL_CACHE).size, Object.keys(api.SHELL).length);
  for (const r of asked) {
    const rel = r.url.slice('https://example.test/kids/'.length);
    assert.equal(r.integrity, api.SHELL[rel], rel + ' 下载时没带指纹核对');
    assert.equal(r.cache, 'reload', rel + ' 下载时要绕过浏览器缓存');
  }
  handlers.activate({ waitUntil: x => { p = x; } }); await p;
  assert.ok(!stores.has('hanzi-shell-old'), '旧版本缓存应被删除');
  assert.ok(!stores.has('hanzi-audio-v0'), '旧一代的录音缓存应被删除');
  assert.ok(stores.has('hanzi-audio-v1'), '当前的录音缓存不能被删');
});

await test('打开首页（含带参数的网址）→ 用存好的 index.html，不走网络', async () => {
  net.length = 0;
  for (const u of ['https://example.test/kids/', 'https://example.test/kids/index.html?x=1']) {
    const r = await dispatch(u, { mode: 'navigate' });
    assert.match(await r.text(), /^shell:.*index\.html$/);
  }
  assert.equal(net.length, 0);
});
await test('清单里的脚本 → 用存好的；清单外的文件、别的目录、别的网站、POST → 不接手', async () => {
  assert.match(await (await dispatch('https://example.test/kids/js/app.js')).text(), /^shell:/);
  assert.equal(await dispatch('https://example.test/kids/vendor/NOTICE.txt'), null);
  assert.equal(await dispatch('https://example.test/other/js/app.js'), null);
  assert.equal(await dispatch('https://elsewhere.test/kids/js/app.js'), null);
  assert.equal(await dispatch('https://example.test/kids/js/app.js', { method: 'POST' }), null);
});
await test('录音已存：不走网络；带 Range 回 206', async () => {
  net.length = 0;
  const full = await dispatch('https://example.test/kids/audio/abc.mp3');
  assert.equal(full.status, 200);
  assert.equal(await full.text(), 'CACHED-AUDIO');
  const part = await dispatch('https://example.test/kids/audio/abc.mp3', { headers: { Range: 'bytes=0-1' } });
  assert.equal(part.status, 206);
  assert.equal(part.headers.get('Content-Range'), 'bytes 0-1/12');
  assert.equal(await part.text(), 'CA');
  assert.equal(net.length, 0);
});
await test('录音没存：走网络取整段再切；网络 404 原样返回', async () => {
  net.length = 0;
  const part = await dispatch('https://example.test/kids/audio/new.mp3', { headers: { Range: 'bytes=0-6' } });
  assert.equal(part.status, 206);
  assert.equal(await part.text(), 'NETWORK');
  assert.deepEqual(net, ['https://example.test/kids/audio/new.mp3']);
  const miss = await dispatch('https://example.test/kids/audio/missing.mp3', { headers: { Range: 'bytes=0-1' } });
  assert.equal(miss.status, 404);
});

console.log(`\n全部通过：${passed} 项`);
