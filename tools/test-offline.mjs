// 离线功能的实机自测（真实浏览器）：node tools/test-offline.mjs [临时目录]
// 做法：把程序复制到临时目录（录音用目录链接，不复制），起一个本机网页服务，用无界面的 Edge 打开，
// 依次检查：装好 → 录音全部存下 → 关掉服务后还能打开、能放录音 → 改了文件并重新生成版本号后能更新。
// 不改动项目本身的任何文件。需要 Node 22+ 和 Microsoft Edge。
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORK = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'kidsstudy-offline-test'));
const SITE = path.join(WORK, 'site');
const PROFILE = path.join(WORK, 'profile');
const SHOTS = path.join(WORK, 'shots');
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 8932;
const DEBUG_PORT = 9388;
const URL0 = `http://127.0.0.1:${PORT}/app/`; // 放在子目录下，和 GitHub Pages 的 /仓库名/ 一样
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };

const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function expect(ok, label, detail) {
  results.push(!!ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + label + (detail !== undefined && !ok ? '  →  ' + JSON.stringify(detail) : ''));
}

// ---------- 临时站点 ----------
function prepareSite() {
  const link = path.join(SITE, 'audio');
  if (fs.existsSync(link)) fs.rmdirSync(link); // 只删链接本身，绝不递归进真正的录音目录
  fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(SITE, { recursive: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const f of ['index.html', 'manifest.webmanifest', 'sw.js']) fs.copyFileSync(path.join(ROOT, f), path.join(SITE, f));
  for (const d of ['css', 'js', 'vendor', 'icons', 'tools']) fs.cpSync(path.join(ROOT, d), path.join(SITE, d), { recursive: true });
  fs.symlinkSync(path.join(ROOT, 'audio'), link, 'junction');
}

function startServer() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!p.startsWith('/app/')) { res.writeHead(404); res.end('not found'); return; }
    p = p.slice('/app'.length);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(SITE, p);
    if (!file.startsWith(SITE)) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      // 和 GitHub Pages 一样让浏览器缓存 10 分钟：验证“有浏览器缓存时也能更新到新版本”
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' });
      res.end(buf);
    });
  });
  return new Promise((resolve, reject) => {
    srv.once('error', reject);
    srv.listen(PORT, '127.0.0.1', () => resolve(srv));
  });
}
async function stopServer(srv) {
  srv.closeAllConnections();
  await new Promise(r => srv.close(r));
}

// ---------- 浏览器 ----------
class Page {
  constructor(ws) {
    this.ws = ws; this.nextId = 0; this.pending = new Map(); this.problems = [];
    ws.onmessage = m => this.receive(JSON.parse(m.data));
  }
  send(method, params) {
    const id = ++this.nextId;
    this.ws.send(JSON.stringify({ id, method, params: params || {} }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  receive(msg) {
    if (msg.id) {
      const w = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (msg.error) w.reject(new Error(msg.error.message)); else w.resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      this.problems.push('exception: ' + d.text + ' ' + ((d.exception && d.exception.description) || ''));
    } else if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
      this.problems.push('console.' + msg.params.type + ': ' + msg.params.args.map(a => a.value || a.description).join(' '));
    }
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('eval failed: ' + expression.slice(0, 80) + ' -> ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async until(expression, label, timeout = 15000) {
    const end = Date.now() + timeout;
    let last;
    while (Date.now() < end) {
      try { last = await this.eval(expression); if (last) return last; } catch (e) { last = String(e.message); }
      await sleep(200);
    }
    throw new Error(`等不到：${label}（最后一次结果 ${JSON.stringify(last)}）`);
  }
  async go(url) {
    await this.send('Page.navigate', { url });
    await this.send('Page.bringToFront');
    await this.until('document.readyState === "complete" && !!window.HZO', '页面加载 ' + url);
  }
  async shot(name) {
    const r = await this.send('Page.captureScreenshot', { format: 'png' });
    const file = path.join(SHOTS, name + '.png');
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
    await this.send('Page.bringToFront');
    return file;
  }
}

async function launch() {
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${PROFILE}`,
    '--disable-extensions', '--force-device-scale-factor=1', '--autoplay-policy=no-user-gesture-required',
    '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
  let target = null;
  for (let i = 0; i < 80 && !target; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
      target = list.find(t => t.type === 'page');
    } catch (e) { /* 浏览器还没起来 */ }
  }
  if (!target) { edge.kill(); throw new Error('Edge 没有启动起来'); }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error('连不上浏览器')); });
  const page = new Page(ws);
  await page.send('Runtime.enable');
  await page.send('Page.enable');
  await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  // 家长验证是个乘法题弹窗：自动答对
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source:
    'window.prompt = m => { const x = /(\\d+) × (\\d+)/.exec(m); return x ? String(x[1] * x[2]) : null; };' });
  return { edge, page, ws };
}

const CACHE_INFO = `(async () => {
  const names = await caches.keys();
  const out = {};
  for (const n of names) out[n] = (await (await caches.open(n)).keys()).length;
  return out;
})()`;
const SYNCED = 'HZO.state.checked && !HZO.state.running && HZO.state.saved >= HZO.state.total';

async function main() {
  prepareSite();
  const realAudio = fs.readdirSync(path.join(ROOT, 'audio')).length;
  let srv = await startServer();
  const { edge, page, ws } = await launch();
  try {
    // ---- 1. 第一次打开（平板竖屏） ----
    await page.send('Emulation.setDeviceMetricsOverride', { width: 820, height: 1180, deviceScaleFactor: 1, mobile: true });
    await page.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    const t0 = Date.now();
    await page.go(URL0);
    expect(await page.eval('HZO.state.supported'), '浏览器支持离线功能');
    await page.until('HZO.state.ready', '离线功能就绪');
    expect(true, '离线脚本已安装并接管页面');
    const total = await page.eval('HZO.state.total');
    expect(total === realAudio, `录音总数与 audio/ 目录一致（${total} / ${realAudio}）`);
    await page.until(SYNCED, '录音全部存下', 240000);
    const secs = Math.round((Date.now() - t0) / 1000);
    expect(true, `全部 ${total} 段录音已存到浏览器（本机用时 ${secs} 秒）`);
    let info = await page.eval(CACHE_INFO);
    const shellName = Object.keys(info).find(n => n.startsWith('hanzi-shell-'));
    const shellCount = await page.eval(`fetch('sw.js').then(r => r.text()).then(t => Object.keys(JSON.parse(/const SHELL = (\\{[\\s\\S]*?\\});/.exec(t)[1])).length)`);
    expect(info[shellName] === shellCount, `程序文件缓存完整（${info[shellName]} / ${shellCount}）`, info);
    expect(info['hanzi-audio-v1'] === total, `录音缓存完整（${info['hanzi-audio-v1']} / ${total}）`, info);
    expect(await page.eval('HZO.text()').then(t => t.includes('已经可以离线使用')), '状态文字显示“已经可以离线使用”');
    await page.shot('1-home-ipad');

    // ---- 2. 断网：把网页服务关掉 ----
    await stopServer(srv); srv = null;
    expect(await page.eval(`fetch('vendor/NOTICE.txt').then(() => 'reachable', () => 'unreachable')`) === 'unreachable', '网页服务确已关闭（没缓存的文件取不到）');
    page.problems.length = 0;
    await page.go(URL0);
    expect(await page.eval('document.title') === '学习乐园' && await page.eval('window.HANZI_THEMES.length') > 0, '断网后重新打开：首页和字库照常加载');
    expect(await page.eval('!!navigator.serviceWorker.controller'), '断网后页面由离线脚本接管');
    expect(await page.eval('document.querySelectorAll("#app *").length') > 20, '断网后首页有内容');
    const clip = await page.eval(`window.HANZI_AUDIO['真棒！']`);
    const range = await page.eval(`fetch('audio/${clip}.mp3', { headers: { Range: 'bytes=0-1' } }).then(async r => ({ status: r.status, cr: r.headers.get('Content-Range'), n: (await r.arrayBuffer()).byteLength }))`);
    expect(range.status === 206 && range.n === 2 && /^bytes 0-1\/\d+$/.test(range.cr), '断网后分段读取录音返回 206', range);
    const played = await page.eval(`new Promise(res => {
      const a = new Audio('audio/${clip}.mp3');
      a.onended = () => res('ended'); a.onerror = () => res('error');
      a.play().catch(e => res('rejected: ' + e.message));
      setTimeout(() => res('timeout'), 20000);
    })`);
    expect(played === 'ended', '断网后录音能从头放到尾', played);
    // 数一数有没有退回浏览器合成音：存好的录音能放出来的话，应该一次都没有
    await page.eval(`(() => { window.__synth = 0; const ss = window.speechSynthesis; if (!ss) return; const real = ss.speak.bind(ss); ss.speak = u => { if (u.text) window.__synth++; return real(u); }; })()`);
    const speakTwo = `new Promise(res => { HZ.speak(['真棒！', '答对啦！'], () => res('done')); setTimeout(() => res('timeout'), 30000); })`;
    const spoken = await page.eval(speakTwo);
    expect(spoken === 'done' && await page.eval('window.__synth') === 0, '断网后程序自己的朗读流程正常结束，放的是录音不是合成音', spoken);
    // 一次真实的触摸（会走“解锁声音”那段代码），之后朗读仍然正常
    await page.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 410, y: 24 }] });
    await page.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(400);
    const spoken2 = await page.eval(speakTwo);
    expect(spoken2 === 'done' && await page.eval('window.__synth') === 0, '真实触摸（解锁声音）之后朗读仍正常，放的是录音', spoken2);
    // 新加的几个园断网后也要能玩：题目出得来、问题列表出得来、英语录音取得到
    await page.eval(`location.hash = '#/math/m-count5'`);
    await page.until(`!!document.querySelector('.quiz .option')`, '断网后打开数学题');
    await page.eval(`location.hash = '#/why'`);
    await page.until(`document.querySelectorAll('.why-card').length >= 40`, '断网后打开十万个为什么');
    const enClip = await page.eval(`fetch('audio/' + window.HANZI_AUDIO['apple'] + '.mp3').then(r => r.status, () => 0)`);
    expect(enClip === 200, '断网后数学园、十万个为什么打得开，英语录音取得到', enClip);
    await page.until(SYNCED, '断网后清点录音', 60000);
    expect(await page.eval('HZO.state.error') === '', '断网后清点录音不报错（不需要联网）');
    expect(page.problems.length === 0, '断网使用期间控制台没有报错或警告', page.problems.slice(0, 5));

    // ---- 3. 家长页的“离线使用”一栏 ----
    await page.eval(`location.hash = '#/parent'`);
    await page.until(`!!document.getElementById('offline-status')`, '进入家长页');
    await page.until(`document.getElementById('offline-status').textContent.includes('已经可以离线使用')`, '家长页显示已可离线');
    expect(await page.eval(`document.getElementById('offline-sync').offsetParent === null`), '全部存好后不显示“下载录音”按钮');
    await page.eval(`document.getElementById('offline-status').closest('section').scrollIntoView()`);
    await page.shot('2-parent-offline-ipad');
    // 少一段录音时：状态变成“还有 1 段没存下来”，并出现按钮（此时断网，补不上）。
    // 先清掉浏览器自己的 10 分钟缓存，否则它会把删掉的那段悄悄补回来
    await page.send('Network.enable');
    await page.send('Network.clearBrowserCache');
    await page.eval(`(async () => { const c = await caches.open('hanzi-audio-v1'); await c.delete((await c.keys())[0]); await HZO.sync(); })()`);
    const lacking = await page.eval(`document.getElementById('offline-status').textContent`);
    expect(lacking.includes('还有 1 段录音没存下来'), '缺一段录音且断网时如实提示', lacking);
    expect(await page.eval(`document.getElementById('offline-sync').offsetParent !== null`), '缺录音时显示“下载录音”按钮');
    await page.shot('3-parent-missing-ipad');

    // ---- 4. 恢复联网 + 发新版本 ----
    fs.appendFileSync(path.join(SITE, 'js', 'offline.js'), '\nwindow.__UPDATED = 1;\n');
    const stamp = spawnSync(process.execPath, [path.join(SITE, 'tools', 'make-sw.mjs')], { encoding: 'utf8' });
    expect(stamp.status === 0 && /已更新/.test(stamp.stdout), '改文件后重新生成版本号', stamp.stdout + stamp.stderr);
    const newVersion = /const VERSION = '([0-9a-f]+)'/.exec(fs.readFileSync(path.join(SITE, 'sw.js'), 'utf8'))[1];
    srv = await startServer();
    page.problems.length = 0;
    await page.eval(`document.getElementById('offline-sync').click()`);
    await page.until(SYNCED, '联网后点按钮补齐录音', 60000);
    expect(await page.eval(`document.getElementById('offline-status').textContent`).then(t => t.includes('已经可以离线使用')), '联网后点按钮能补齐缺的录音');
    await page.go(URL0); // 这次打开仍是旧版本，同时在后台装新版本
    expect(await page.eval('window.__UPDATED') !== 1, '发新版后第一次打开：仍是旧版本（后台更新）');
    await page.until(`caches.keys().then(k => k.includes('hanzi-shell-${newVersion}') && k.filter(n => n.startsWith('hanzi-shell-')).length === 1)`, '新版本装好、旧版本缓存删除', 30000);
    expect(true, '新版本在后台装好，旧版本的缓存已删除');
    await page.go(URL0);
    expect(await page.eval('window.__UPDATED') === 1, '再打开一次：已是新版本');
    info = await page.eval(CACHE_INFO);
    expect(info['hanzi-audio-v1'] === total, `更新后录音缓存原样保留（${info['hanzi-audio-v1']} / ${total}）`, info);

    // ---- 4b. 网站给的文件和清单对不上（刚发布时各节点新旧混着给）：新版本必须装不上，继续用现在这版 ----
    const sayPath = path.join(SITE, 'js', 'say.js');
    const sayOld = fs.readFileSync(sayPath);
    fs.appendFileSync(path.join(SITE, 'js', 'offline.js'), '\nwindow.__UPDATED = 2;\n');
    spawnSync(process.execPath, [path.join(SITE, 'tools', 'make-sw.mjs')], { encoding: 'utf8' });
    const v3 = /const VERSION = '([0-9a-f]+)'/.exec(fs.readFileSync(path.join(SITE, 'sw.js'), 'utf8'))[1];
    fs.appendFileSync(sayPath, '\n// 模拟：这个文件网站给的还是另一个版本\n');
    // 让浏览器现在就检查更新，并等这次安装有个结果（装上 activated / 装不上 redundant）
    const tryUpdate = `navigator.serviceWorker.getRegistration().then(async r => {
      await r.update();
      const sw = r.installing;
      if (!sw) return 'none';
      const over = () => sw.state === 'redundant' || sw.state === 'activated';
      if (!over()) await new Promise(res => sw.addEventListener('statechange', () => { if (over()) res(); }));
      return sw.state;
    })`;
    await page.go(URL0);
    const failed = await page.eval(tryUpdate);
    expect(failed === 'redundant', '文件和清单对不上时：新版本安装失败', failed);
    await page.go(URL0);
    const keys3 = await page.eval('caches.keys()');
    expect(await page.eval('window.__UPDATED') === 1 && keys3.includes('hanzi-shell-' + newVersion) && !keys3.includes('hanzi-shell-' + v3),
      '安装失败后：继续用原来那版，没留下半截缓存', keys3);
    fs.writeFileSync(sayPath, sayOld); // 网站各节点一致了
    const fixed = await page.eval(tryUpdate);
    expect(fixed === 'activated', '文件一致后：新版本装上了', fixed);
    await page.go(URL0);
    const keys4 = await page.eval('caches.keys()');
    expect(await page.eval('window.__UPDATED') === 2 && keys4.filter(n => n.startsWith('hanzi-shell-')).join() === 'hanzi-shell-' + v3,
      '再打开：已是新版本，旧版本缓存已删除', keys4);
    page.problems.length = 0; // 上面故意让一次安装失败，浏览器会为此报一条错

    // ---- 5. 手机竖屏看一眼版面 ----
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await page.go(URL0);
    await sleep(600);
    await page.shot('4-home-phone');
    expect(await page.eval('document.documentElement.scrollWidth <= window.innerWidth'), '手机竖屏首页没有横向溢出');
    expect(page.problems.length === 0, '联网更新期间控制台没有报错或警告', page.problems.slice(0, 5));
  } finally {
    try { ws.close(); } catch (e) { /* 已断开 */ }
    edge.kill();
    if (srv) await stopServer(srv);
    await sleep(500);
    try { fs.rmdirSync(path.join(SITE, 'audio')); } catch (e) { console.warn('没能移除录音目录链接', e.message); }
  }
  const after = fs.readdirSync(path.join(ROOT, 'audio')).length;
  expect(after === realAudio, `项目里的录音文件原样未动（${after} / ${realAudio}）`);
  const failed = results.filter(ok => !ok).length;
  console.log(`\n${failed ? '有 ' + failed + ' 项没通过' : '全部通过'}：共 ${results.length} 项。截图在 ${SHOTS}`);
  process.exit(failed ? 1 : 0);
}

main().catch(e => { console.error('自测中断：' + (e && e.stack || e)); process.exit(2); });
