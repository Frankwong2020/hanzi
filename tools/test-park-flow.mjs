// 大门和三个新园的流程自测（真实浏览器）：node tools/test-park-flow.mjs [输出目录]
// 做法：起一个本机网页服务，用无界面的 Edge 打开程序，像孩子一样点：大门 → 数学园 → 英语园 → 十万个为什么 → 家长专区，
// 每一步核对页面、存档和放出来的录音，并在平板和手机两种屏幕上截图（存到输出目录的 shots/，供人看）。
// 录音用一个“很快播完”的假播放器代替，只记下放了哪几段。不改动项目本身的任何文件。需要 Node 22+ 和 Microsoft Edge。
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORK = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'kidsstudy-park-flow'));
const SHOTS = path.join(WORK, 'shots');
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 8942;
const DEBUG_PORT = 9392;
const URL0 = `http://127.0.0.1:${PORT}/`;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.mp3': 'audio/mpeg', '.webmanifest': 'application/manifest+json' };
const K = 'hanzi-park-v1';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
function expect(ok, label, detail) {
  results.push(!!ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + label + (detail !== undefined && !ok ? '  →  ' + JSON.stringify(detail) : ''));
}

function startServer() {
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(ROOT, p);
    // 不给离线脚本：这里测的是页面流程，不要让缓存掺进来
    if (!file.startsWith(ROOT) || p === '/sw.js') { res.writeHead(404); res.end(); return; }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(buf);
    });
  });
  return new Promise((resolve, reject) => { srv.once('error', reject); srv.listen(PORT, '127.0.0.1', () => resolve(srv)); });
}

// 每个页面加载前先装好：假播放器（40 毫秒“播完”，记下放了什么）、家长验证自动答对、确认框一律点“确定”、记下弹出的提示
const INJECT = `
  window.prompt = m => { const x = /(\\d+) × (\\d+)/.exec(m); return x ? String(x[1] * x[2]) : null; };
  window.__confirms = []; window.confirm = m => { window.__confirms.push(m); return true; };
  window.__alerts = []; window.alert = m => { window.__alerts.push(m); };
  window.__played = [];
  window.Audio = class {
    constructor() { this.paused = true; this.ended = false; }
    play() {
      this.paused = false; this.ended = false; window.__played.push(this.src);
      const s = this.src;
      setTimeout(() => { if (this.paused || this.src !== s) return; this.ended = true; this.onended && this.onended(); }, 40);
      return Promise.resolve();
    }
    pause() { this.paused = true; }
  };`;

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
    if (r.exceptionDetails) throw new Error('eval failed: ' + expression.slice(0, 120) + ' -> ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async until(expression, label, timeout = 8000) {
    const end = Date.now() + timeout;
    let last;
    while (Date.now() < end) {
      try { last = await this.eval(expression); if (last) return last; } catch (e) { last = String(e.message); }
      await sleep(40);
    }
    throw new Error(`等不到：${label}（最后一次结果 ${JSON.stringify(last)}）`);
  }
  /** 整页重新加载到某个地址。 */
  async load(hash = '') {
    await this.send('Page.navigate', { url: 'about:blank' });
    await this.send('Page.navigate', { url: URL0 + hash });
    await this.until('document.readyState === "complete" && !!window.HZWhy && document.querySelectorAll("#app *").length > 3', '页面加载 ' + hash);
  }
  /** 像点链接一样换地址。 */
  async go(hash) {
    await this.eval(`location.hash = ${JSON.stringify(hash)}`);
    await sleep(120);
  }
  async size(w, h) {
    await this.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: true });
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  }
  async shot(name) {
    const r = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(r.data, 'base64'));
  }
  /** 从上次调用到现在放了哪些录音（换回成文字）。 */
  played() {
    return this.eval(`(() => {
      const inv = Object.fromEntries(Object.entries(HANZI_AUDIO).map(([t, f]) => [f, t]));
      // 程序在第一次点击时会放一段无声的 data: 音频给播放器“解锁”，不算朗读
      const out = __played.filter(s => !s.startsWith('data:')).map(s => inv[(/audio\\/(\\w+)\\.mp3/.exec(s) || [])[1]] || '?' + s);
      __played.length = 0;
      return out;
    })()`);
  }
  text(sel) { return this.eval(`(document.querySelector(${JSON.stringify(sel)}) || { textContent: '' }).textContent.replace(/\\s+/g, ' ').trim()`); }
  has(sel) { return this.eval(`!!document.querySelector(${JSON.stringify(sel)})`); }
  click(sel) { return this.eval(`document.querySelector(${JSON.stringify(sel)}).click()`); }
  store() { return this.eval(`JSON.parse(localStorage.getItem('${K}') || 'null')`); }
  /** 伸到屏幕右边外面的元素（只报最外层的几个）；没有横向溢出就是空数组。 */
  overflow() {
    return this.eval(`(() => {
      if (document.documentElement.scrollWidth <= innerWidth) return [];
      const out = e => e.getBoundingClientRect().right > innerWidth + 1;
      const hit = [...document.querySelectorAll('body *')].filter(e => out(e) && !(e.parentElement && e.parentElement !== document.body && out(e.parentElement)));
      const name = e => e.tagName.toLowerCase() + (e.className ? '.' + String(e.className).trim().replace(/\\s+/g, '.') : '');
      return hit.length ? hit.slice(0, 4).map(name) : ['?'];
    })()`);
  }
  async fits() { return (await this.overflow()).length === 0; }
}

async function launch() {
  const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${path.join(WORK, 'profile')}`,
    '--disable-extensions', '--force-device-scale-factor=1', '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' });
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
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: INJECT });
  return { edge, page, ws };
}

// ---------- 答题 ----------
const CUR = `(() => { const c = HZQuiz.current(); const q = c.q; return { n: c.n, pos: c.pos, retry: c.retry, type: q.type || 'choice', key: q.key,
  skill: q.skill, help: !!q.help, say: q.say || '', keys: (q.options || []).map(o => o.key), answer: q.answer }; })()`;
const DONE = `!!document.querySelector('.result')`;
/** 等到下一道题出来（或者结算页）。返回题目信息，结算页返回 null。 */
async function nextQuestion(page, afterN) {
  await page.until(`${DONE} || (!!document.querySelector('.quiz') && HZQuiz.current().n > ${afterN})`, '下一道题');
  if (await page.eval(DONE)) return null;
  return page.eval(CUR);
}
/** 作答一次。how: 'right' 答对；'wrong' 故意答错一次。 */
async function tap(page, cur, how) {
  if (cur.type === 'choice') {
    const i = how === 'right' ? cur.keys.indexOf(cur.answer) : cur.keys.findIndex((k, n) => k !== cur.answer && n >= 0);
    await page.eval(`(() => { const b = [...document.querySelectorAll('.option')]; const pick = ${how === 'right'}
      ? b[${i}] : b.find((x, n) => !x.disabled && ${JSON.stringify(cur.keys)}[n] !== ${JSON.stringify(cur.answer)}); pick.click(); })()`);
  } else if (cur.type === 'pad') {
    const typed = String(how === 'right' ? cur.answer : cur.answer + 1);
    await page.eval(`(() => { ${JSON.stringify([...typed])}.forEach(d => document.querySelector('.key[data-k="' + d + '"]').click());
      document.querySelector('.key.ok').click(); })()`);
  } else {
    // 拼单词：答对 = 按顺序把字母点完；答错 = 点一个此刻不该点的字母
    await page.eval(`(() => { const q = HZQuiz.current().q; const tiles = [...document.querySelectorAll('.tile')];
      const at = () => document.querySelectorAll('.spell i:not(:empty)').length;
      if (${how === 'right'}) { while (at() < q.answer.length) tiles.find(b => !b.disabled && b.textContent === q.answer[at()]).click(); }
      else (tiles.find(b => !b.disabled && b.textContent !== q.answer[at()]) || tiles[0]).click(); })()`);
  }
}
/**
 * 做完一组题。plan(cur, i) 决定第 i 道（不含补考）怎么答：'right' | 'wrong1'（错一次再对）| 'wrong2'（错到亮答案）| 'help'（先求助再答对）。
 * 返回 { seen: 每道题的信息, retries: 补考了几道, clean: 第一次就答对几道 }。
 */
async function playRound(page, plan, onQuestion) {
  const seen = [];
  let n = 0, retries = 0, clean = 0, i = 0;
  for (;;) {
    const cur = await nextQuestion(page, n);
    if (!cur) break;
    n = cur.n;
    if (onQuestion) await onQuestion(cur, seen.length);
    await sleep(540); // 题目刚出来的半秒内点了不算
    if (cur.retry) { retries++; await tap(page, cur, 'right'); continue; }
    const how = plan(cur, i++) || 'right';
    seen.push(Object.assign({ how }, cur));
    if (how === 'help') { await page.click('[data-say]'); await sleep(30); await tap(page, cur, 'right'); continue; }
    if (how === 'wrong1' || how === 'wrong2') {
      await tap(page, cur, 'wrong');
      // 三选一的题错一次只剩两个选项，再错一次就亮答案；拼单词不会亮答案
      if (how === 'wrong2' && cur.type !== 'tiles') { await sleep(150); await tap(page, cur, 'wrong'); continue; }
      await sleep(150);
      await tap(page, cur, 'right');
      continue;
    }
    clean++;
    await tap(page, cur, 'right');
  }
  return { seen, retries, clean };
}

const freshStart = async (page, setup = '') => {
  await page.load('');
  await page.eval(`localStorage.clear(); ${setup}`);
  await page.load('');
  await sleep(200); // 大门那句话放完
  await page.played();
};
const NOISE = /sw\.js|ServiceWorker|service worker|离线|导入失败/i; // 这里故意不给离线脚本、故意导入一个坏文件
/** 等页面整个刷新完（导入、清空之后程序会自己刷新）。 */
const reloaded = async (page, act) => {
  await page.eval('window.__old = 1');
  await act();
  await page.until('window.__old === undefined && document.readyState === "complete" && !!window.HZWhy && document.querySelectorAll("#app *").length > 3', '页面刷新');
  await sleep(200);
};
const SET_TIER = tier => `localStorage.setItem('hanzi-meta-v1', JSON.stringify({ settings: { tier: '${tier}', rest: 0 } }));`;
const SET_LEVEL = level => `localStorage.setItem('${K}', JSON.stringify({ v: 2, level: { en: '${level}' } }));`; // 家长选的“英语从哪个年级学起”

async function main() {
  fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  const srv = await startServer();
  const { edge, page, ws } = await launch();
  try {
    await page.size(820, 1180);
    const SAY = await (async () => { await page.load(''); return page.eval('PARK_SAY.fixed'); })();

    // ---- 1. 大门 ----
    await freshStart(page, SET_TIER('grow'));
    await page.load('');
    expect(await page.eval('document.title') === '学习乐园', '标题是“学习乐园”');
    expect(await page.eval('document.querySelectorAll(".gate-card").length') === 4, '大门有四个园');
    expect(await page.text('.gate-card.rec b') === '汉字园', '新账户：今天先去汉字园', await page.text('.gate-card.rec'));
    await sleep(120);
    expect((await page.played()).join() === SAY.gateHanzi, '大门念一句“今天先去哪”');
    // 页面刚打开、还没人点过屏幕：iPad 上这时系统不让出声，所以不能算念过
    await page.go('#/math'); await page.go('#/');
    expect((await page.played()).join() === SAY.gateHanzi, '还没人点过屏幕时念的不算数：回到大门再念一次');
    await page.eval('document.body.click()');
    await page.go('#/math'); await page.go('#/');
    expect((await page.played()).join() === SAY.gateHanzi, '点过屏幕之后回到大门：念出来');
    await page.go('#/math'); await page.go('#/');
    expect((await page.played()).length === 0, '念过之后，同一天回到大门不重复念');
    expect(await page.fits(), '大门不横向溢出');
    await page.shot('01-gate-ipad');

    // ---- 2. 各个地址在全新账户上都能直接打开 ----
    const first = await page.eval('PARK_WHY.items[0].id');
    for (const [hash, sel, want] of [
      ['#/hanzi', '.home', '#/hanzi'], ['#/math', '.park-sub .daily-btn', '#/math'], ['#/math/m-count5', '.quiz .option', '#/math/m-count5'],
      ['#/math/daily', '.quiz', '#/math/daily'], ['#/en', '.park-sub .skill-card', '#/en'], ['#/en/e-abc1', '.quiz .option', '#/en/e-abc1'],
      ['#/en/e-animals', '.quiz', '#/en/e-animals'], ['#/why', '.why-home .why-card', '#/why'], [`#/why/${first}`, '.why-read', `#/why/${first}`],
      ['#/math/m-table', '.park-sub .daily-btn', '#/math'], // 锁着的岛：回数学园
      ['#/math/no-such', '.park-sub', '#/math'], ['#/math/key/5', '.park-sub', '#/math'], ['#/math/key/4', '.quiz', '#/math/key/4'],
      ['#/en/key/1', '.park-sub', '#/en'], ['#/why/recall', '.why-home', '#/why'], ['#/why/no-such', '.why-home', '#/why'],
      ['#/theme/math', '.theme-page, .char-grid, main', '#/hanzi'], // 汉字里有个主题就叫 math，在第二世界，新账户进不去 → 回汉字园
      ['#/nothing', '.gate', '#/nothing']
    ]) {
      await page.load(hash);
      await sleep(80);
      const at = await page.eval('location.hash');
      expect(await page.has(sel) && at === want, `直接打开 ${hash} → ${want}`, [at, await page.eval('document.querySelector("main").className')]);
    }
    expect(page.problems.filter(p => !NOISE.test(p)).length === 0, '到这里控制台没有报错', page.problems.filter(p => !NOISE.test(p)).slice(0, 5));

    // ---- 3. 数学园：选择题一关全对 ----
    await freshStart(page, SET_TIER('grow'));
    await page.go('#/math');
    expect(await page.eval('document.querySelectorAll(".island:not(.locked)").length') === 4 && await page.eval('document.querySelectorAll(".island.locked").length') === 2,
      '成长档：数学园开 4 个岛、锁 2 个');
    await page.shot('02-math-home-ipad');
    await page.click('a.skill-card[href="#/math/m-hear10"]');
    let heard = [];
    let pl = [];
    let r = await playRound(page, () => 'right', async (cur, i) => {
      await sleep(90);
      const pl = await page.played();
      heard.push(pl);
      if (i === 0) {
        // 刚出来就点：不算
        await tap(page, cur, 'wrong');
        expect(!(await page.has('.option.wrong')), '题目刚换出来的半秒内点了不算');
        await page.shot('03-math-hear-ipad');
      }
    });
    expect(r.seen.length === 8 && r.retries === 0, '一关 8 道题');
    expect(heard.every((pl, i) => pl.includes(r.seen[i].say)), '听数题每道都把数念出来', heard.slice(0, 3));
    expect(heard[0][0] === SAY.hearNum && heard.slice(1).every(pl => !pl.includes(SAY.hearNum)), '玩法提示只在第一题念', heard.slice(0, 2));
    expect((await page.text('.result h2')) === '全部答对，太厉害了！' && (await page.eval('document.querySelectorAll(".result .q-stars .on").length')) === 3, '全对：三颗星', await page.text('.result'));
    await sleep(100);
    expect((await page.played()).includes(SAY.round3), '结算念“全部答对”');
    let st = await page.store();
    expect(st.math.skills['m-hear10'].s === 3 && st.math.skills['m-hear10'].all === 8, '存档记下三颗星');
    expect(await page.eval('HZR.dayTasks().game') === true, '算完成了“玩一个游戏”');
    await page.shot('04-math-result-ipad');
    await page.click('.result a.btn');
    await sleep(120);
    expect(await page.eval('document.querySelector(\'a.skill-card[href="#/math/m-hear10"] .q-stars\').querySelectorAll(".on").length') === 3, '回到数学园：这一关亮三颗星');
    await page.go('#/');
    expect((await page.text('.total')).includes('★ 3'), '大门的星星总数加上了', await page.text('.total'));

    // ---- 4. 数学园：数字键盘，答错再试、亮答案、补考 ----
    await page.go('#/math/m-add20');
    let sawRetryTag = false;
    r = await playRound(page, (cur, i) => (i === 1 ? 'wrong1' : i === 3 ? 'wrong2' : 'right'), async cur => {
      if (cur.retry) { sawRetryTag = await page.has('.quiz-tag'); await page.shot('06-math-pad-retry-ipad'); }
      if (cur.pos === 0) await page.shot('05-math-pad-ipad');
    });
    expect(r.seen.every(q => q.type === 'pad'), '20 以内加法用数字键盘');
    expect(r.retries === 1 && sawRetryTag, '亮过答案的题排到最后再考一次，并标“再试一次”', r.retries);
    expect((await page.text('.result')).includes('第一次就答对了 6 道') && (await page.eval('document.querySelectorAll(".result .q-stars .on").length')) === 1, '错两道：一颗星', await page.text('.result'));
    await page.click('[data-replay]');
    r = await playRound(page, (cur, i) => (i < 3 ? 'wrong1' : 'right'));
    st = await page.store();
    expect((await page.text('.result h2')) === '做完啦，再练一练！' && st.math.skills['m-add20'].s === 1 && st.math.skills['m-add20'].n === 2, '再练一次只对 5 道：没有新星，原来的星不掉', st.math.skills['m-add20']);

    // ---- 5. 今日一练 ----
    await page.go('#/math/daily');
    r = await playRound(page, () => 'right');
    expect(r.seen.length === 8 && new Set(r.seen.map(q => q.skill)).size >= 2, '今日一练：8 道题，混着几种关卡', r.seen.map(q => q.skill));
    expect((await page.text('.result h2')) === '今日一练完成！', '今日一练结算');
    st = await page.store();
    const day = Object.keys(st.days)[0];
    expect(st.days[day].math.n === 4 && st.days[day].math.all === 32, '当天练了 4 组 32 道', st.days[day].math);
    await page.go('#/math');
    expect((await page.text('.daily-btn small')).includes('今天练了 4 组'), '数学园首页显示今天练了几组');

    // ---- 6. 开门挑战（萌芽档：数学只开 2 个岛） ----
    await freshStart(page, SET_TIER('sprout'));
    await page.go('#/math');
    expect(await page.eval('document.querySelectorAll(".island:not(.locked)").length') === 2, '萌芽档：数学园开 2 个岛');
    expect((await page.text('.island.locked .hint')).includes('再拿到 3 关的星星就开启'), '锁着的岛写明还差几关', await page.text('.island.locked .hint'));
    await page.shot('07-math-home-sprout-ipad');
    await page.click('.island.locked a.btn');
    r = await playRound(page, (cur, i) => (i < 3 ? 'wrong2' : 'right'), async (cur, i) => { if (i === 0) { await sleep(100); const pl = await page.played(); expect(pl[0] === SAY.keyRule, '开门挑战先念规则', pl); } });
    expect((await page.text('.result h2')) === '差一点点' && await page.has('[data-replay]'), '答对 5 道：没开门，可以再挑战', await page.text('.result'));
    expect(!(await page.store()).math.keys[2], '没过不记开门');
    await page.click('[data-replay]');
    r = await playRound(page, (cur, i) => (i < 2 ? 'wrong1' : 'right'));
    expect((await page.text('.result h2')).includes('开启啦') && !(await page.has('[data-replay]')), '答对 6 道：开门', await page.text('.result'));
    await page.shot('08-math-key-win-ipad');
    await page.click('.result a.btn'); await sleep(120);
    expect(await page.eval('document.querySelectorAll(".island:not(.locked)").length') === 3, '回到数学园：第 3 个岛开了');

    // ---- 7. 英语园 ----
    await freshStart(page, SET_TIER('grow'));
    await page.go('#/en');
    await page.shot('09-en-home-ipad');
    const islands = sel => page.eval(`document.querySelectorAll(${JSON.stringify(sel)}).length`);
    expect(await islands('.island') === 16 && await islands('.island:not(.locked)') === 7, '成长档：英语园 16 个岛，开到 K 年级的最后一个（7 个）');
    expect((await page.eval('[...document.querySelectorAll(".grade-tag")].map(e => e.textContent.trim()).join("|")')) === 'Pre-K（上学前）|K 年级（学前班）|一年级|二年级',
      '英语园按美国的年级分成四段', await page.eval('[...document.querySelectorAll(".grade-tag")].map(e => e.textContent.trim())'));
    expect(await islands('.island.locked .theme-chips') === 1 && await islands('.island.locked a.btn') === 1, '锁着的岛只有最近的那个列出关卡、给开门挑战');
    await page.go('#/en/e-abc1');
    heard = [];
    r = await playRound(page, () => 'right', async (cur, i) => { await sleep(90); heard.push(await page.played()); if (i === 0) await page.shot('10-en-letter-ipad'); });
    expect(heard.every((pl, i) => pl.includes(`Find the letter. ${r.seen[i].answer}.`)), '认字母：每题用英语念 Find the letter. X.（字母单独成句）', heard.slice(0, 2));
    expect(heard[0][0] === SAY.enLetter, '第一题先用中文讲玩法', heard[0]);
    await sleep(80);
    const praise = await page.eval('PARK_SAY.fixed.enPraise');
    await page.go('#/en/e-animals');
    const kinds = {};
    const quiet = [];
    let said = [];
    r = await playRound(page, cur => {
      const kind = cur.key.split(':')[0];
      kinds[kind] = (kinds[kind] || 0) + 1;
      return kind === 'read' && kinds.read === 1 ? 'help' : kind === 'spell' && kinds.spell === 1 ? 'wrong1' : 'right';
    }, async (cur, i) => {
      await sleep(90);
      const pl = await page.played();
      said = said.concat(pl);
      const kind = cur.key.split(':')[0];
      if (cur.help) quiet.push(!pl.includes(cur.answer));
      if (!kinds['shot-' + kind]) { kinds['shot-' + kind] = 1; await page.shot(`11-en-${kind}-ipad`); }
    });
    expect(['hear', 'read', 'word', 'spell'].every(k => kinds[k] === 2), '成长档看图认词：听、读、找词、拼各 2 道', kinds);
    expect(quiet.length >= 4 && quiet.every(Boolean), '自己读的题不会先把答案念出来');
    said = said.concat(await page.played());
    expect(said.some(t => praise.includes(t)) && !said.some(t => SAY.praise.includes(t)), '英语园答对了用英语表扬，不夹中文表扬', said);
    expect((await page.text('.result')).includes('第一次就答对了 6 道'), '点了“帮帮我”和拼错一次的不算第一次答对', await page.text('.result'));
    await page.go('#/en/e-read1');
    r = await playRound(page, () => 'right', async (cur, i) => { if (i === 0) await page.shot('12-en-sentence-ipad'); });
    expect(r.seen.length === 8 && r.seen.every(q => q.help), '读句子：8 道，都是自己读');
    await page.go('#/en/e-sight1');
    r = await playRound(page, () => 'right', async (cur, i) => { if (i === 0) await page.shot('13-en-sight-ipad'); });
    expect(r.seen.length === 8 && new Set(r.seen.map(q => q.key)).size === 8, '常见词一关：8 个词各出一次', r.seen.map(q => q.key));
    // 拼读（K 年级）：押韵、短元音
    await page.played();
    await page.go('#/en/e-rhyme');
    heard = [];
    r = await playRound(page, () => 'right', async (cur, i) => { await sleep(90); heard.push(await page.played()); if (i === 0) await page.shot('14-en-rhyme-ipad'); });
    expect(r.seen.length === 8 && r.clean === 8 && r.seen.every(q => q.key.startsWith('rhyme:') && q.keys.length === 3), '押韵一关：8 道，三个图里选一个', r.seen.map(q => q.key));
    expect(heard[0][0] === SAY.enRhyme && heard.every((pl, i) => pl.includes(r.seen[i].say)), '押韵：第一题先用中文讲玩法，每题念出题面的词', heard.slice(0, 2));
    await page.go('#/en/e-cvc-mix');
    const cvcKinds = {};
    r = await playRound(page, () => 'right', async cur => { const k = cur.key.split(':')[0]; cvcKinds[k] = (cvcKinds[k] || 0) + 1; if (cvcKinds[k] === 1) { await sleep(60); await page.shot(`15-en-cvc-${k}-ipad`); } });
    expect(JSON.stringify(cvcKinds) === JSON.stringify({ pfind: 2, mid: 2, pread: 2, pword: 1, pspell: 1 }), '短元音混合一关：听词找字、缺元音、读词找图、看图找词、拼词', cvcKinds);
    expect((await page.store()).en.skills['e-cvc-mix'].s === 3, '拼读的关卡照样记星星');
    // 家长选了二年级：16 个岛全开；一、二年级的每种新题走一关
    await freshStart(page, SET_TIER('grow') + SET_LEVEL('g2'));
    await page.go('#/en');
    expect(await islands('.island:not(.locked)') === 16, '家长选了二年级：英语园 16 个岛全开');
    // 年级的小按钮：正在学的年级标出来；点一下滚到那个年级（顶栏是吸顶的，标签要落在顶栏下面、看得见的地方）
    expect(await page.eval('[...document.querySelectorAll(".grade-jump button")].map(b => b.textContent.trim() + (b.className ? "*" : "")).join("|")') === 'Pre-K|K 年级|一年级|二年级*',
      '英语园首页有一排年级的小按钮，标出正在学的二年级', await page.eval('[...document.querySelectorAll(".grade-jump button")].map(b => b.textContent.trim() + b.className)'));
    // iOS 14 以前的 Safari 不认 scroll-margin-top：这里把它关掉，位置得靠程序自己让出顶栏
    await page.eval(`document.head.insertAdjacentHTML('beforeend', '<style>.grade-tag { scroll-margin-top: 0 !important; }</style>')`);
    await page.click('.grade-jump button.on');
    const TAG_TOP = `(() => { const tags = document.querySelectorAll('.grade-tag'); return Math.round(tags[tags.length - 1].getBoundingClientRect().top); })()`;
    const BAR = `Math.round(document.querySelector('.topbar').getBoundingClientRect().bottom)`;
    await page.until(`${TAG_TOP} < innerHeight / 2`, '滚到二年级');
    await sleep(500);
    expect(await page.eval(`${TAG_TOP} >= ${BAR} && ${TAG_TOP} < innerHeight / 2`), '点“二年级”：滚到二年级那一段，标签没被顶栏挡住', [await page.eval(TAG_TOP), await page.eval(BAR)]);
    await page.shot('16-en-home-g2-ipad');
    await page.go('#/math');
    expect(!(await page.has('.grade-jump')) && !(await page.has('.grade-tag')), '数学园不分年级：没有年级的按钮和标签');
    const MAGIC = await page.eval('PARK_PHON.magic.map(p => p.split(" "))');
    for (const [id, kinds] of [['e-di-start', 'chunk phear pread pword pspell'], ['e-magic', 'pair'], ['e-me-u', 'pfind pair pspell'], ['e-vt-er', 'phear team pread pword pspell'], ['e-plural2', 'plural'],
      ['e-compound2', 'comp'], ['e-contract', 'short long'], ['e-riddle2', 'sent']]) {
      await page.played();
      await page.go('#/'); await page.go('#/en/' + id);
      const got = {};
      heard = [];
      r = await playRound(page, () => 'right', async cur => {
        await sleep(90);
        heard.push(await page.played());
        const k = cur.key.split(':')[0];
        if (!got[k]) { got[k] = 1; await page.shot(`17-en-${id.slice(2)}-${k}-ipad`); }
      });
      const want = kinds.split(' ');
      expect(r.seen.length === 8 && r.clean === 8 && Object.keys(got).every(k => want.includes(k)) && (id === 'e-contract' || want.every(k => got[k])),
        `${id}：一关 8 道，题型是 ${kinds}`, Object.keys(got));
      expect((await page.store()).en.skills[id].s === 3, `${id}：全对记三颗星`);
      // 答对以后把这一对词连着念一遍（after 是两段）
      // u_e 这一关的词没有图：题面上不出图，对子只出 u 的（cub、cube）
      if (id === 'e-me-u') {
        expect(r.seen.every(q => !/big-pic/.test(q.prompt || '') && (q.key.split(':')[0] !== 'pair' || /u/.test(q.answer))), 'u_e：不出看图的题，对子都是 u 的', r.seen.map(q => q.key));
      }
      if (id === 'e-magic') {
        expect(r.seen.slice(0, 7).every((q, i) => { const pair = MAGIC.find(m => m.includes(q.answer)); return heard[i + 1].join('|').includes(pair.join('|')); }),
          '短还是长：答对以后把一对词（cap、cape）连着念一遍', heard.slice(1, 3));
      }
      if (id === 'e-riddle2') expect(r.seen.every(q => q.help && /What am I\?$/.test(q.key)) && heard[0][0] === SAY.enRiddle, '猜一猜：自己读谜语，先用中文讲玩法', heard[0]);
    }
    // 今日一练：从所选的年级出新题（二年级的第一个岛），加上已经过关的
    await page.go('#/en/daily');
    r = await playRound(page, () => 'right');
    expect(r.seen.filter(q => ['e-v2-oo', 'e-v2-ou'].includes(q.skill)).length === 5 && r.seen.filter(q => !/^e-v2-/.test(q.skill)).length === 3,
      '选了二年级：今日一练 5 道来自二年级还没学的关卡，3 道是已经过关的', r.seen.map(q => q.skill));
    // 萌芽档：只听词找图
    await freshStart(page, SET_TIER('sprout'));
    await page.go('#/en');
    expect(await page.eval('document.querySelectorAll(".island:not(.locked)").length') === 2, '萌芽档：英语园开 2 个岛');
    await page.go('#/en/e-animals');
    r = await playRound(page, () => 'right');
    expect(r.seen.every(q => q.key.startsWith('hear:')), '萌芽档看图认词只出听词找图', r.seen.map(q => q.key));

    // ---- 8. 十万个为什么 ----
    await freshStart(page, SET_TIER('grow'));
    await page.go('#/why');
    await page.shot('14-why-home-ipad');
    const it = await page.eval('(() => { const it = HZWhy.nextNew(); return { id: it.id, q: it.q, pages: it.pages.map(p => p.t), quiz: it.quiz.q, opts: it.quiz.o.map(o => o.t) }; })()');
    expect((await page.text('.daily-btn b')) === it.q, '首页给出今天的新问题');
    await page.played();
    await page.click('.daily-btn');
    await sleep(200);
    pl = await page.played();
    expect(pl.join('|') === [it.q, it.pages[0]].join('|'), '第一页：先念问题，再念讲解', pl);
    await page.shot('15-why-read-ipad');
    await page.click('[data-go="1"]');
    expect((await page.eval('document.querySelectorAll(".why-read .dots .done").length')) === 0, '刚翻到的页半秒内连点不会跳页');
    for (let i = 1; i < it.pages.length; i++) {
      await sleep(540);
      await page.click('[data-go="1"]');
      await sleep(100);
      expect((await page.played()).join() === it.pages[i], `第 ${i + 1} 页念这一页的讲解`);
    }
    expect((await page.text('[data-go="1"]')).includes('考考你'), '最后一页的按钮是“考考你”');
    await sleep(540);
    await page.click('[data-go="-1"]'); await sleep(540); await page.click('[data-go="1"]'); await sleep(540); await page.played();
    await page.click('[data-go="1"]');
    let cur = await nextQuestion(page, 0);
    await sleep(1800); // 问题念完，三个选项一个个念过去
    pl = await page.played();
    expect(pl[0] === SAY.whyQuiz && pl[1] === it.quiz && it.opts.every(t => pl.includes(t)), '小问题：念问题，再逐个念三个选项', pl);
    await page.shot('16-why-quiz-ipad');
    // 第一次：答错 → 不收卡，再听一遍
    await sleep(300);
    await tap(page, cur, 'wrong'); await sleep(150); await tap(page, cur, 'wrong');
    await page.until(DONE, '小问题结算');
    expect((await page.text('.result h2')) === '再听一遍吧' && !(await page.store()).why.cards[it.id], '答错：不收知识卡，请孩子再听一遍', await page.text('.result'));
    await page.click('[data-replay]');
    await sleep(100);
    expect(await page.has('.why-read') && (await page.eval('document.querySelectorAll(".why-read .dots .done").length')) === 0, '再听一遍：从第一页重新讲');
    for (let i = 0; i < it.pages.length; i++) { await sleep(540); await page.click('[data-go="1"]'); }
    cur = await nextQuestion(page, cur.n);
    await sleep(540);
    await tap(page, cur, 'right');
    await page.until(DONE, '小问题结算');
    st = await page.store();
    expect((await page.text('.result h2')) === '知识卡收下了！' && st.why.cards[it.id].n === 0 && st.why.cards[it.id].due > st.why.cards[it.id].d, '答对：收下知识卡，排好两天后再问', st.why.cards);
    await page.shot('17-why-got-ipad');
    expect(await page.eval('HZR.dayTasks().game') === true, '看完 2 次问题（一次没答对、一次答对）算完成“玩一个游戏”');
    await page.click('[data-replay]');
    await sleep(150);
    const second = await page.eval('location.hash');
    expect(second.startsWith('#/why/') && second !== '#/why/' + it.id && await page.has('.why-read'), '“下一个问题”直接进下一个', second);
    await page.go('#/why');
    expect((await page.eval('document.querySelectorAll(".why-card.got").length')) === 1 && (await page.text('.total')).includes('1 /'), '首页：收下的卡片有标记');
    // 还记得吗：放两张今天到期的卡
    await page.eval(`(() => { const d = JSON.parse(localStorage.getItem('${K}')); const ids = PARK_WHY.items.slice(3, 5).map(x => x.id);
      ids.forEach(id => { d.why.cards[id] = { d: '2026-01-01', n: 1, due: '2026-01-08' }; }); localStorage.setItem('${K}', JSON.stringify(d)); })()`);
    await page.load('#/why');
    expect((await page.text('.daily-btn.recall small')).includes('有 2 张知识卡该复习了'), '有到期的知识卡：首页出现“还记得吗”', await page.text('.daily-btn.recall'));
    await page.shot('18-why-home-recall-ipad');
    await page.played();
    await page.click('.daily-btn.recall');
    r = await playRound(page, (c, i) => (i === 0 ? 'wrong2' : 'right'), async (c, i) => { if (i === 0) { await sleep(100); pl = await page.played(); expect(pl[0] === SAY.recallRule, '还记得吗：先念一句规则', pl); } });
    expect(r.seen.length === 2 && r.retries === 0, '还记得吗：每张只问一次，不补考');
    expect((await page.text('.result h2')) === '有几张忘记了' && (await page.eval('document.querySelectorAll(".result .why-card").length')) === 1, '答错的那张给出“再去听一听”的入口', await page.text('.result'));
    st = await page.store();
    const [missId, okId] = r.seen.map(q => q.skill);
    expect(st.why.cards[missId].n === 1 && st.why.cards[okId].n === 2 && st.why.cards[okId].due > st.why.cards[missId].due, '答对的往后排，答错的明天再问', st.why.cards);
    await page.shot('19-why-recall-result-ipad');
    await page.go('#/');
    expect((await page.text('.gate-card[href="#/why"] small')).includes('知识卡 3 /'), '大门上显示知识卡张数', await page.text('.gate-card[href="#/why"]'));

    // ---- 9. 家长专区 ----
    await page.go('#/parent');
    await sleep(200);
    expect(await page.has('.park-table') && (await page.text('.park-table')).includes('3 / 40 张知识卡'), '家长页有三个新园的进度表', await page.text('.park-table'));
    await page.eval('document.querySelector(".park-table").scrollIntoView({ block: "center" })');
    await page.shot('20-parent-park-ipad');
    // 英语从哪个年级学起
    const pickLevel = async v => { await page.eval(`(() => { const s = document.getElementById('park-level-en'); s.value = '${v}'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`); await sleep(150); };
    expect(await page.eval('[...document.querySelectorAll("#park-level-en option")].map(o => o.value).join()') === ',prek,k,g1,g2' && await page.eval('document.getElementById("park-level-en").value') === '',
      '家长页：英语可以选从哪个年级学起，一开始是“自动”');
    await pickLevel('g1');
    expect((await page.store()).level.en === 'g1' && await page.eval('document.getElementById("park-level-en").value') === 'g1', '选了一年级：存进存档，页面上还选着它', (await page.store()).level);
    await page.go('#/en');
    expect(await page.eval('document.querySelectorAll(".island:not(.locked)").length') === 12, '选了一年级：英语园开到一年级的最后一个岛（12 个）');
    await page.go('#/parent'); await sleep(150);
    await pickLevel('');
    expect((await page.store()).level.en === undefined, '改回“自动”：存档里不留年级', (await page.store()).level);
    await page.eval('document.querySelector(".park-table").scrollIntoView({ block: "center" })');
    await page.click('#park-open'); await sleep(100);
    expect((await page.text('#park-open')).includes('已全部打开'), '点“全部打开”后按钮变成“恢复”');
    await page.go('#/math');
    expect(!(await page.has('.island.locked')), '全部打开：数学园没有锁着的岛');
    await page.go('#/parent'); await sleep(150); await page.click('#park-open'); await sleep(100);
    await page.go('#/math');
    expect(await page.has('.island.locked'), '恢复后又按进度开启');
    // 导出：四个键都在
    await page.go('#/parent'); await sleep(150);
    const exported = await page.eval(`new Promise(res => { const real = URL.createObjectURL; URL.createObjectURL = b => { b.text().then(res); return real.call(URL, b); };
      HTMLAnchorElement.prototype.click = function () {}; document.getElementById('export').click(); })`);
    const backup = JSON.parse(exported);
    expect(backup.app === 'hanzi-leyuan' && Object.keys(backup[K].why.cards).length === 3 && 'hanzi-progress-v1' in backup, '导出的文件里有新园的记录');
    const importFile = json => page.eval(`(() => { const input = document.getElementById('import-file'); const dt = new DataTransfer();
      dt.items.add(new File([${JSON.stringify(json)}], 'backup.json', { type: 'application/json' })); input.files = dt.files; input.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    // 旧版本的备份（没有新园的键）：汉字换成备份里的，新园原样留着
    const old = { app: 'hanzi-leyuan', version: 1, date: '2026-11-01', 'hanzi-progress-v1': { 一: { read: true, box: 2, due: '2099-01-01', seen: 3 } }, 'hanzi-meta-v1': {} };
    // 先点“取消”：看清确认框里说了什么，存档不动
    await page.eval('window.__yes = window.confirm; window.__confirms.length = 0; window.confirm = m => { window.__confirms.push(m); return false; }');
    await importFile(JSON.stringify(old));
    await page.until('__confirms.length > 0', '导入前的确认框');
    expect((await page.eval('__confirms[0]')).includes('数学园、英语园、十万个为什么的记录保持不变') && Object.keys((await page.store()).why.cards).length === 3,
      '导入旧版备份：确认框说明新园的记录不动；点取消什么都不改', await page.eval('__confirms[0]'));
    await page.eval('window.confirm = window.__yes');
    await reloaded(page, () => importFile(JSON.stringify(old)));
    expect(Object.keys((await page.store()).why.cards).length === 3 && await page.eval(`!!JSON.parse(localStorage.getItem('hanzi-progress-v1'))['一']`), '导入旧版备份：汉字换了，新园的记录还在');
    // 新版备份：新园也换成备份里的
    await page.go('#/parent'); await sleep(200);
    backup[K].why.cards = {}; backup[K].math.skills = { 'm-count5': { s: 2, n: 1, d: '2026-12-01', ok: 7, all: 8 } };
    await reloaded(page, () => importFile(JSON.stringify(backup)));
    st = await page.store();
    expect(Object.keys(st.why.cards).length === 0 && st.math.skills['m-count5'].s === 2, '导入新版备份：新园的记录换成备份里的', st);
    // 不是这个程序的文件
    await page.go('#/parent'); await sleep(200);
    await importFile(JSON.stringify({ app: 'other' }));
    await sleep(300);
    expect((await page.eval('__alerts.join()')).includes('导入失败'), '导入别的文件：提示失败，不动存档');
    // 清空
    await page.click('#reset');
    await sleep(400);
    st = await page.store();
    expect(!st || (Object.keys(st.math.skills).length === 0 && Object.keys(st.why.cards).length === 0), '清空学习记录：新园的记录也清掉', st);

    // ---- 10. 每种题面截图（平板），顺便检查不横向溢出 ----
    await freshStart(page, SET_TIER('grow') + `localStorage.setItem('${K}', JSON.stringify({ open: true }));`);
    const looks = ['m-count5', 'm-count10', 'm-most', 'm-next10', 'm-count20', 'm-shape', 'm-pattern', 'm-clock1', 'm-addpic10', 'm-subpic10', 'm-bond10', 'm-add10',
      'm-story-add', 'm-cmp20', 'm-miss20', 'm-clock2', 'm-story-mix', 'm-place', 'm-skip', 'm-cmp100', 'm-tens', 'm-add2b', 'm-groups', 'm-table'];
    for (const [w, h, tag] of [[820, 1180, 'ipad'], [390, 844, 'phone']]) {
      await page.size(w, h);
      const wide = [];
      for (const id of looks) {
        await page.go('#/math/' + id);
        await page.until('!!document.querySelector(".quiz")', '题目 ' + id);
        await sleep(60);
        const over = await page.overflow();
        if (over.length) wide.push(id + ' ← ' + over.join(' '));
        await page.shot(`3-${tag}-${id}`);
      }
      expect(wide.length === 0, `${tag}：数学各种题面都不横向溢出`, wide);
    }
    // 手机上的其它页面
    const pages = [['#/', 'gate'], ['#/math', 'math-home'], ['#/en', 'en-home'], ['#/why', 'why-home'], [`#/why/${first}`, 'why-read'],
      ['#/en/e-abc1', 'en-letter'], ['#/en/e-case', 'en-case'], ['#/en/e-first', 'en-first'], ['#/en/e-colors', 'en-colors'], ['#/en/e-num', 'en-num'], ['#/en/e-read3', 'en-sentence'],
      ['#/en/e-rhyme', 'en-rhyme'], ['#/en/e-same', 'en-same'], ['#/en/e-last', 'en-last'], ['#/en/e-magic', 'en-magic'], ['#/en/e-plural', 'en-plural'], ['#/en/e-compound1', 'en-compound'],
      ['#/en/e-contract', 'en-contract'], ['#/en/e-read5', 'en-sentence-long'], ['#/en/e-riddle1', 'en-riddle'], ['#/hanzi', 'hanzi-home'], ['#/parent', 'parent']];
    const wide = [], undrawn = [];
    // 旧 iPad 不认的新表情（js/emo.js 里列的那些）：页面上还留着没换成图的文字
    const RAW_EMOJI = `(() => {
      const re = new RegExp(Object.keys(HZ_EMO.pics).join('|'));
      const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null, false), out = [];
      while (walk.nextNode()) if (!/SCRIPT|STYLE/.test(walk.currentNode.parentNode.nodeName) && re.test(walk.currentNode.nodeValue)) out.push(walk.currentNode.nodeValue.trim().slice(0, 12));
      return out.join(' ');
    })()`;
    for (const [hash, name] of pages) {
      await page.go(hash);
      await sleep(250);
      const over = await page.overflow();
      if (over.length) wide.push(hash + ' ← ' + over.join(' '));
      const raw = await page.eval(RAW_EMOJI);
      if (raw) undrawn.push(hash + ' ← ' + raw);
      await page.shot(`4-phone-${name}`);
      if (name === 'hanzi-home') {
        // 两张并排的小卡片很窄：名字（限时挑战、我的徽章）和下面那行小字要各占一行，不能折成“限时挑 / 战”；
        // 等级的名字（汉字小芽）也不能拆开。320 是最窄的手机
        const look = `(() => {
          const one = e => e.getBoundingClientRect().height <= 1.6 * parseFloat(getComputedStyle(e).fontSize);
          const cards = [...document.querySelectorAll('.quick-card')];
          const bad = cards.filter(c => !one(c.querySelector('b')) || (!c.classList.contains('reads') && !one(c.querySelector('small')))).map(c => c.querySelector('b').textContent);
          const r = document.createRange(); r.selectNodeContents(document.querySelector('.level-title').firstChild);
          if (new Set([...r.getClientRects()].map(x => Math.round(x.top))).size > 1) bad.push('等级的名字');
          return { n: cards.length, bad };
        })()`;
        const folded = [];
        for (const w of [390, 320]) {
          await page.size(w, 844);
          await sleep(120);
          const got = await page.eval(look);
          if (got.n !== 3 || got.bad.length) folded.push([w, got]);
          folded.push(...(await page.overflow()).map(o => [w, o]));
        }
        await page.size(390, 844);
        expect(folded.length === 0, '手机：汉字园首页小卡片和等级的名字不折行（390 和 320 宽）', folded);
        // 主题的图标里有三个是新表情（站着的人、听诊器、两个人手拉手）：换成了图，大小和别的图标差不多
        const drawn = await page.eval(`[...document.querySelectorAll('.home hz-emo')].map(e => [e.getAttribute('data-e'), Math.round(e.getBoundingClientRect().width), e.querySelectorAll('svg > *').length])`);
        expect(drawn.map(d => d[0]).sort().join() === ['🧍', '🩺', '🧑‍🤝‍🧑'].sort().join() && drawn.every(([, w, n]) => w >= 12 && w <= 80 && n > 0),
          '汉字园首页：三个新表情的主题图标换成了随程序带的图', drawn);
      }
    }
    expect(wide.length === 0, '手机：各个页面都不横向溢出', wide);
    expect(undrawn.length === 0, '手机：各个页面上旧 iPad 不认的新表情都换成了图', undrawn);
    // 后来才写上去的字也要换（守关挑战里掉了的心是直接改文字的）；别的表情和字原样留着
    const late = await page.eval(`(async () => {
      const tick = () => new Promise(r => setTimeout(r, 0));
      const box = document.createElement('p');
      box.innerHTML = '椅子🪑和🧑‍🤝‍🧑还有🍎';
      document.body.appendChild(box);
      await tick();
      const first = [[...box.querySelectorAll('hz-emo')].map(e => e.getAttribute('data-e')).join('+'), box.textContent];
      // 图要有名字（开着旁白的时候念得出来）：用原来那个表情当名字，和没换之前一样
      const named = [...box.querySelectorAll('hz-emo')].map(e => e.getAttribute('role') + ':' + e.getAttribute('aria-label')).join(' ');
      box.textContent = '❤️❤️🤍';
      await tick();
      const second = [box.querySelectorAll('hz-emo').length, box.textContent];
      box.firstChild.nodeValue = '🤍';
      await tick();
      const third = [box.querySelectorAll('hz-emo').length, box.textContent];
      box.remove();
      // 下拉框的选项里放不了图，换了还会把选项的值弄丢：原样留着
      const list = document.createElement('select');
      list.innerHTML = '<option>🪑</option>';
      document.body.appendChild(list);
      await tick();
      const fourth = [list.querySelectorAll('hz-emo').length, list.value];
      list.remove();
      return [first, second, third, fourth, named];
    })()`);
    expect(JSON.stringify(late) === JSON.stringify([['🪑+🧑‍🤝‍🧑', '椅子和还有🍎'], [1, '❤️❤️'], [2, ''], [0, '🪑'], 'img:🪑 img:🧑‍🤝‍🧑']),
      '新表情：后来写上去、改掉的字也换成图（图带着原来表情的名字），别的字和表情不动；下拉框的选项不换', late);
    // 手机上把英语四种题各截一张、为什么的小问题截一张
    await page.go('#/en/e-food');
    const got = {}, wideEn = [];
    await playRound(page, () => 'right', async c => { const k = c.key.split(':')[0]; if (!got[k]) { got[k] = 1; await sleep(60); await page.shot(`4-phone-en-${k}`); if (!(await page.fits())) wideEn.push('en ' + k); } });
    // 拼读里带“缺字母”的几种题（题面是图 + 挖了空的词）
    for (const id of ['e-cvc-mix', 'e-bl-s', 'e-v2-oi']) {
      await page.go('#/'); await page.go('#/en/' + id);
      await playRound(page, () => 'right', async c => { const k = c.key.split(':')[0]; if (!got[k]) { got[k] = 1; await sleep(60); await page.shot(`4-phone-en-${k}`); if (!(await page.fits())) wideEn.push('en ' + k); } });
    }
    await page.shot('4-phone-result');
    await page.go(`#/why/${first}`);
    const n = await page.eval(`PARK_WHY.items[0].pages.length`);
    for (let i = 0; i < n; i++) { await sleep(540); await page.click('[data-go="1"]'); }
    await sleep(300);
    await page.shot('4-phone-why-quiz');
    wideEn.push(...(await page.overflow()));
    expect(wideEn.length === 0, '手机：英语题和小问题不横向溢出', wideEn);
    // 读句子的选项有的是几个图（两只青蛙、四个鸡蛋）：两种屏幕上都要排在格子里，格子还是方的
    const squeezed = [];
    let nPics = 0;
    for (const [w, h, tag] of [[390, 844, 'phone'], [820, 1180, 'ipad']]) {
      await page.size(w, h);
      for (const id of ['e-read1', 'e-read2', 'e-read3']) {
        await page.go('#/'); await page.go('#/en/' + id);
        await playRound(page, () => 'right', async c => {
          await sleep(60);
          const bad = await page.eval(`[...document.querySelectorAll('.option')].some(b => b.offsetHeight > b.offsetWidth + 2 || b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1)`);
          if (bad) squeezed.push(`${tag} ${c.key}`);
          if (await page.has('.option .pics')) await page.shot(`6-${tag}-pics-${++nPics}`);
        });
      }
    }
    expect(squeezed.length === 0 && nPics >= 8, '读句子：几个图的选项排在格子里，不挤出去', squeezed);
    await page.size(820, 1180);
    for (const [hash, name] of [['#/en/e-case', 'en-case'], ['#/en/e-first', 'en-first'], ['#/en/e-colors', 'en-colors'], ['#/en/e-num', 'en-num'], ['#/en', 'en-home-open'],
      ['#/en/e-plural', 'en-plural'], ['#/en/e-compound1', 'en-compound'], ['#/en/e-riddle1', 'en-riddle'], ['#/hanzi', 'hanzi-home']]) {
      await page.go(hash); await sleep(250); await page.shot(`5-ipad-${name}`);
    }

    // ---- 每一种题在几种屏幕宽度下都排一遍：选项里的字和图不许伸出格子，题面不许伸出屏幕 ----
    // 线上出过：平板和电脑上“比多少”一行 5 个图，排到旁边的格子里去了（字号只看屏幕宽度，格子宽度另有上限，两边对不上）。
    // 数学每关随机出若干道（比多少多出一些，保证有 9 个一堆的）；英语的每个词、每句话、每个“为什么”的小问题全部排到。
    const MEASURE = `
      const outside = b => {                       // 这个选项里的东西伸出格子多少像素（没伸出是 0）
        const B = b.getBoundingClientRect(), r = document.createRange();
        r.selectNodeContents(b);
        let d = 0;
        for (const D of [...r.getClientRects(), ...[...b.querySelectorAll('*')].map(e => e.getBoundingClientRect())]) {
          if (D.width || D.height) d = Math.max(d, B.left - D.left, D.right - B.right, B.top - D.top, D.bottom - B.bottom);
        }
        return d > 0.5 ? Math.round(d) : 0;
      };
      const overlap = () => {                      // 选项里的一堆东西：同一行相邻两个图叠在一起多少像素（没叠是 0）
        let d = 0;
        stage.querySelectorAll('.option .things').forEach(t => {
          const rs = [...t.children].map(e => e.getBoundingClientRect());
          rs.forEach((a, i) => { const b = rs[i + 1]; if (b && Math.abs(a.top - b.top) < 1) d = Math.max(d, a.right - b.left); });
        });
        return d > 0.5 ? Math.round(d * 10) / 10 : 0;
      };
      const shrunk = () => [...stage.querySelectorAll('.option, .option .things')].filter(e => e.style.fontSize).length;
      const show = q => HZQuiz.run(stage, { sub: 'math', lang: 'zh', questions: [q], onFinish() {} });`;
    const FIT = `(() => {
      const stage = document.getElementById('stage');
      ${MEASURE}
      const qs = [];
      HZMathGen.ISLANDS.forEach(isl => isl.skills.forEach(s => HZMathGen.round(s.id, s.id === 'm-most' ? 40 : 10).forEach(q => qs.push(q))));
      HZEn.ISLANDS.forEach(isl => isl.skills.forEach(s => HZEn.round(s.id).forEach(q => qs.push(q))));
      PARK_EN.sets.forEach(set => set.words.forEach(w => qs.push(HZEn.make.word(set, w))));
      PARK_EN.sentences.forEach(g => g.items.forEach(it => qs.push(HZEn.make.sentence(g, it))));
      PARK_WHY.items.forEach(it => qs.push(HZWhy.quizOf(it, '')));
      const bad = {};
      const note = (q, what, d) => { const k = String(q.key).split(':')[0] + ' ' + what; if (!(bad[k] && bad[k].d >= d)) bad[k] = { d, key: q.key }; };
      for (const q of qs) {
        show(q);
        stage.querySelectorAll('.option').forEach(b => { const d = outside(b); if (d) note(q, '选项里的东西伸出格子', d); });
        const ov = overlap();
        if (ov) note(q, '一堆东西里相邻的图叠在一起', ov);
        if (shrunk()) note(q, '样式本身放不下，靠缩小才放下', 1);
        const over = document.documentElement.scrollWidth - innerWidth;
        if (over > 0) note(q, '整页横向溢出', over);
        stage.querySelectorAll('.prompt *').forEach(e => { const D = e.getBoundingClientRect(), d = Math.round(Math.max(-D.left, D.right - innerWidth)); if (d > 0) note(q, '题面伸出屏幕', d); });
      }
      HZQuiz.leave();
      return { n: qs.length, nine: qs.filter(q => /^most:.*9/.test(q.key)).length, bad };
    })()`;
    const misfit = [];
    let nFit = 0, nNine = 0;
    for (const [w, h] of [[1366, 768], [820, 1180], [768, 1024], [721, 900], [390, 844], [320, 568]]) {
      await page.size(w, h);
      await page.go('#/'); await page.go('#/math/m-most');
      await sleep(150);
      const r = await page.eval(FIT);
      nFit += r.n; nNine += r.nine ? 1 : 0;
      Object.entries(r.bad).forEach(([k, v]) => misfit.push(`${w} 宽：${k} ${v.d}px（${v.key}）`));
    }
    expect(misfit.length === 0 && nFit > 4000 && nNine === 6, '六种屏幕宽度：每一种题的选项都排在格子里，题面不出屏幕', misfit.length ? misfit : { nFit, nNine });
    // 旧一些的 iPad / iPhone 有两处和这里的浏览器不一样：按钮默认带左右各一个字宽的内边距；iOS 14 及更早不认 aspect-ratio（格子的高度跟着字号走）。
    // 两种都模拟一遍：保险不许动（它的第一版在后一种情况下越缩格子越矮，把字缩到看不见）；前一种还要照样排在格子里。
    // 后一种不查出格：那些设备上格子本来就偏矮，字体的行高会比格子高几像素。
    const oldDevice = [], simOk = [];
    let nOld = 0;
    for (const [tag, css, all] of [['按钮默认带内边距', 'button{padding:0 1em}', true],
      ['不认 aspect-ratio', 'button{padding:0 1em} .option,.option.num{aspect-ratio:auto!important}', false]]) {
      await page.eval(`(() => { const st = document.createElement('style'); st.id = 'old-device'; st.textContent = ${JSON.stringify(css)}; document.head.insertBefore(st, document.head.firstChild); })()`);
      for (const [w, h] of [[820, 1180], [390, 844]]) {
        await page.size(w, h);
        await page.go('#/'); await page.go('#/math/m-most');
        await sleep(150);
        // 先确认模拟真的生效了：以后谁在这中间加了整页重载，注入的样式会丢，下面的检查就成了空过
        simOk.push(await page.eval(`(() => {
          const b = document.createElement('button'), o = document.createElement('button');
          o.className = 'option num';
          document.body.append(b, o);
          const ok = getComputedStyle(b).paddingLeft === getComputedStyle(b).fontSize && (getComputedStyle(o).aspectRatio === 'auto') === ${!all};
          b.remove(); o.remove();
          return ok;
        })()`));
        const r = await page.eval(FIT);
        nOld += r.n;
        Object.entries(r.bad).filter(([k]) => all || k.includes('靠缩小')).forEach(([k, v]) => oldDevice.push(`${tag}，${w} 宽：${k} ${v.d}px（${v.key}）`));
      }
      await page.eval(`document.getElementById('old-device').remove()`);
    }
    expect(oldDevice.length === 0 && simOk.length === 4 && simOk.every(Boolean) && nOld > 2600,
      '旧设备的两处差异（按钮默认内边距、不认 aspect-ratio）：选项照样排在格子里，保险不乱缩', oldDevice.length ? oldDevice : { simOk, nOld });
    // 截几张给人看：电脑、平板、手机上的 7、8、9 三堆，和最长的那个词
    for (const [w, h, tag] of [[1366, 768, 'desktop'], [820, 1180, 'ipad'], [390, 844, 'phone']]) {
      await page.size(w, h);
      await page.go('#/'); await page.go('#/math/m-most'); await sleep(150);
      await page.eval(`(() => { const stage = document.getElementById('stage'); ${MEASURE}
        let q; for (let i = 0; i < 3000; i++) { q = HZMathGen.GEN['m-most'](); if (q.options.map(o => o.key).sort().join('') === '789') break; } show(q); })()`);
      await sleep(120); await page.shot(`7-${tag}-most-789`);
      await page.eval(`(() => { const stage = document.getElementById('stage'); ${MEASURE}
        const set = PARK_EN.sets.find(s => s.words.some(w => w[0] === 'strawberry')); show(HZEn.make.word(set, set.words.find(w => w[0] === 'strawberry'))); })()`);
      await sleep(120); await page.shot(`7-${tag}-word-strawberry`);
    }
    // 保险：哪台设备的字体特别宽、样式算的字号还是放不下时，整组一起缩小到放得下，而且缩得一样多
    await page.size(820, 1180);
    await page.go('#/'); await page.go('#/math/m-most'); await sleep(150);
    const net = await page.eval(`(() => {
      const stage = document.getElementById('stage');
      ${MEASURE}
      const sizes = sel => [...stage.querySelectorAll(sel)].map(e => e.style.fontSize);
      const worst = () => Math.max(...[...stage.querySelectorAll('.option')].map(outside));
      const set = PARK_EN.sets[0];
      const wordQ = text => { const q = HZEn.make.word(set, set.words[0]); q.options[0].html = text; return q; };
      // 一个长得离谱的词
      show(wordQ('supercalifragilisticword'));
      const word = { out: worst(), sizes: sizes('.option') };
      // 一个只长出一截的词：缩到刚好放下就行，不要缩过头——fill 是字的右边到了格子宽度的几成
      show(wordQ('strawberrystrawbe'));
      const b0 = stage.querySelector('.option'), r0 = document.createRange();
      r0.selectNodeContents(b0);
      const B0 = b0.getBoundingClientRect();
      const snug = { out: worst(), sizes: sizes('.option'), fill: Math.round((r0.getBoundingClientRect().right - B0.left) / B0.width * 100) / 100 };
      // 把一堆东西的图放大，当作“这台设备的图特别宽”：比自己那一列还宽，相邻的会叠在一起，孩子数不清
      const big = document.createElement('style');
      big.textContent = '.option.group .things { font-size: 48px; }';
      document.head.appendChild(big);
      let m; for (let i = 0; i < 3000; i++) { m = HZMathGen.GEN['m-most'](); if (m.options.some(o => o.key === 9)) break; }
      show(m);
      const pile = { out: worst(), overlap: overlap(), sizes: sizes('.option .things') };
      big.remove();
      show(m); // 样式恢复以后不该再缩
      const normal = shrunk();
      HZQuiz.leave();
      return { word, snug, pile, normal };
    })()`);
    const same = list => list.length > 1 && list.every(x => x && x === list[0]);
    expect(net.word.out === 0 && same(net.word.sizes) && net.snug.out === 0 && same(net.snug.sizes) && net.snug.fill >= 0.92
      && net.pile.out === 0 && net.pile.overlap === 0 && same(net.pile.sizes) && net.normal === 0,
      '保险：字比格子宽、图比自己那一列宽时整组缩到放得下，缩得一样多，不缩过头；平时不动', net);

    // ---- 最后一题答完、表扬还没念完就点返回：这一组也要记上 ----
    await freshStart(page, SET_TIER('grow'));
    await page.go('#/math/m-count5');
    let lastQ = null;
    for (let i = 0, n = 0; i < 8; i++) {
      lastQ = await nextQuestion(page, n);
      n = lastQ.n;
      await sleep(540);
      if (i < 7) await tap(page, lastQ, 'right');
    }
    // 点对答案和点返回放在同一步里做：表扬一个字都还没念
    await page.eval(`(() => { document.querySelectorAll('.option')[${lastQ.keys.indexOf(lastQ.answer)}].click(); location.hash = '#/math'; })()`);
    await sleep(200);
    let early = await page.eval(`({ s: HZPark.skill('math', 'm-count5').s, n: HZPark.skill('math', 'm-count5').n, game: HZR.dayTasks().game, streak: HZR.streakDays(), log: HZL.summary(1) })`);
    expect(await page.has('.park-sub') && early.s === 3 && early.n === 1 && early.game === true && early.streak === 1,
      '最后一题答完立刻点返回：星星、今日任务、连续天数都记上了', early);
    expect((await page.eval('document.querySelectorAll(".skill-card .q-stars .on").length')) === 3, '回到数学园首页，这一关已经亮了三颗星');
    await page.go(`#/why/${first}`);
    for (let i = 0; i < (await page.eval(`PARK_WHY.items[0].pages.length`)); i++) { await sleep(540); await page.click('[data-go="1"]'); }
    lastQ = await nextQuestion(page, lastQ.n);
    await sleep(540);
    await page.eval(`(() => { document.querySelectorAll('.option')[${lastQ.keys.indexOf(lastQ.answer)}].click(); location.hash = '#/why'; })()`);
    await sleep(200);
    expect((await page.store()).why.cards[first] && (await page.eval('document.querySelectorAll(".why-card.got").length')) === 1,
      '小问题答对后立刻点返回：知识卡也收下了', (await page.store()).why.cards);

    const real = page.problems.filter(p => !NOISE.test(p));
    expect(real.length === 0, '整个过程控制台没有报错', real.slice(0, 8));
  } catch (e) {
    results.push(false);
    console.log('FAIL 中断：' + e.stack);
    console.log('控制台：' + JSON.stringify(page.problems.slice(0, 8)));
    try { await page.shot('99-fail'); } catch (e2) { /* 截不了就算了 */ }
  } finally {
    ws.close();
    edge.kill();
    srv.closeAllConnections();
    srv.close();
  }
  const bad = results.filter(x => !x).length;
  console.log(bad ? `\n有 ${bad} 项没过（共 ${results.length} 项）` : `\n全部通过（${results.length} 项）。截图在 ${SHOTS}`);
  process.exit(bad ? 1 : 0);
}
main();
