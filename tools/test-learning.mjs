// 学习规则的自测：node tools/test-learning.mjs
// 不开浏览器：用假的 window / localStorage / 时钟加载程序，检查复习安排、旧存档兼容、作答记录、“我会读了”的内容。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = f => readFileSync(path.join(root, 'js', f + '.js'), 'utf8');
const FILES = ['stroke-data', 'data', 'tips', 'reads', 'say', 'audio-manifest', 'profiles', 'schedule', 'core', 'log', 'rewards', 'games', 'review', 'reading'];
const plain = v => JSON.parse(JSON.stringify(v)); // 去掉 vm 里另一套原型，方便比较

/** 打开一次程序。store 是 localStorage 的内容（会被改动），day 是当天日期。 */
function open(store, day) {
  const el = () => ({ appendChild() {}, remove() {}, addEventListener() {}, style: {}, classList: { add() {}, remove() {}, toggle() {} } });
  const clock = { now: new Date(day + 'T10:00:00').getTime() };
  class FakeDate extends Date { constructor(...a) { if (a.length) super(...a); else super(clock.now); } static now() { return clock.now; } }
  const storage = {
    getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; }
  };
  const w = {
    console: { warn() {}, log() {}, error() {} }, Date: FakeDate, localStorage: storage, sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    setTimeout: () => 0, clearTimeout() {}, addEventListener() {}, location: { hash: '' },
    document: { getElementById: el, createElement: el, addEventListener() {}, removeEventListener() {} }
  };
  w.window = w;
  vm.createContext(w);
  FILES.forEach(f => vm.runInContext(src(f), w, { filename: f + '.js' }));
  w.setDay = d => { clock.now = new Date(d + 'T10:00:00').getTime(); };
  return w;
}
const P = 'hanzi-progress-v1', M = 'hanzi-meta-v1', L = 'hanzi-log-v1';
const D = '2026-12-28';
const base = open({}, D);
const CHARS = base.HANZI_THEMES.flatMap(t => t.chars.map(x => x.c));
/** n 个今天到期的字（第一世界不够就解锁全部）。 */
const dueStore = (n, extra, meta) => ({
  [P]: JSON.stringify(Object.fromEntries(CHARS.slice(0, n).map(c => [c, Object.assign({ read: true, box: 2, due: D, seen: 4 }, extra)]))),
  [M]: JSON.stringify(Object.assign({ unlockAll: true }, meta))
});

test('当天安排：到期多就少学新字，至少 1 个', () => {
  const { plan } = base.HZSchedule;
  const row = (n, tier) => { const p = plan(n, tier); return [p.fresh, p.quota, p.batches]; };
  assert.deepEqual([0, 10, 11, 18, 19, 24, 200].map(n => row(n, 'grow')), [[3, 0, 0], [3, 10, 2], [2, 11, 2], [2, 18, 3], [1, 19, 3], [1, 24, 3], [1, 24, 3]]);
  assert.deepEqual([0, 8, 9, 16, 200].map(n => row(n, 'sprout')), [[2, 0, 0], [2, 8, 1], [1, 9, 2], [1, 16, 2], [1, 16, 2]]);
});

test('升降级：答错降一级，连续两次到期答错回 1 级，补答对不升级', () => {
  const { grade } = base.HZSchedule;
  const r = { box: 5, due: D };
  grade(r, false, D);
  assert.deepEqual([r.box, r.due], [4, '2026-12-29']);
  grade(r, true, D); // 当天补答对
  grade(r, false, D); // 当天再错
  assert.deepEqual([r.box, r.due], [4, '2026-12-29'], '同一天只降一次，补答不升级');
  grade(r, false, '2026-12-29');
  assert.deepEqual([r.box, r.due], [1, '2026-12-30'], '第二次到期又错，回 1 级');

  const s = { box: 5, due: D };
  grade(s, false, D); grade(s, true, '2026-12-29');
  assert.deepEqual([s.box, s.due, s.lapse], [5, '2027-01-13', undefined], '中间答对过，不算连续');
  grade(s, false, '2027-01-13');
  assert.equal(s.box, 4);

  const fresh = {}; grade(fresh, true, D);
  assert.deepEqual([fresh.box, fresh.due], [1, '2026-12-29']);
  const miss = {}; grade(miss, false, D);
  assert.deepEqual([miss.box, miss.due], [1, '2026-12-29']);
  const top = { box: 6, due: D }; grade(top, true, D);
  assert.deepEqual([top.box, top.due], [6, '2027-01-27']);
  const early = { box: 4, due: '2027-01-03' }; grade(early, true, D);
  assert.deepEqual([early.box, early.due], [4, '2027-01-03'], '没到期答对不变');
  grade(early, false, D);
  assert.deepEqual([early.box, early.due, early.lapse], [3, '2026-12-29', undefined], '没到期答错也降一级，但不算“到期答错”');
});

test('隔了几天：答错后第二天再考，不算隔一周', () => {
  const store = dueStore(1, { box: 5 });
  const w = open(store, D);
  const c = CHARS[0];
  assert.equal(w.HZ.answer(c, false), 15);
  w.setDay('2026-12-29');
  assert.equal(w.HZ.answer(c, true), 1, '还在 4 级，但只隔了一天');
  w.setDay('2027-01-13');
  assert.equal(w.HZ.answer(c, true), 15);
  [['self', 0, 7], ['self', 1], ['parent', 1, 15], ['listen', 1, 1], ['retry', 1], ['word', 1, 7]].forEach(([k, ok, g]) => w.HZL.add({ w: 'review', k, ok, g }));
  assert.deepEqual(plain(w.HZL.summary(30).weekLater), { ok: 2, all: 3 }, '自读没读对的也算进去');
});

test('没学过的字在游戏里考到：只记次数，不排复习；学过之后才排', () => {
  const store = { [M]: '{"unlockAll":true}' };
  const w = open(store, D);
  CHARS.slice(0, 8).forEach((c, i) => w.HZ.answer(c, i % 2 === 0));
  assert.deepEqual([w.HZ.info(CHARS[1]).seen, w.HZ.info(CHARS[1]).wrong, w.HZ.info(CHARS[1]).due], [1, 1, '']);
  w.HZ.earn(CHARS[0], 'read'); w.HZ.answer(CHARS[0], true); // 字卡小测通过
  w.setDay('2026-12-29');
  assert.deepEqual([w.HZR.review().due, w.HZR.review().fresh], [1, 3]);
});

test('先后：逾期比例高、反复出错的先考', () => {
  const store = { [M]: '{"unlockAll":true}', [P]: JSON.stringify({
    一: { read: true, box: 6, due: '2026-12-23', seen: 9 },            // 逾期 5 天 / 间隔 30 天
    二: { read: true, box: 2, due: '2026-12-26', seen: 9 },            // 2 / 2
    三: { read: true, box: 3, due: D, seen: 9 },                       // 刚到期
    四: { read: true, box: 3, due: D, seen: 9, wrong: 3, lapse: 1 }    // 刚到期，上次答错
  }) };
  const w = open(store, D);
  assert.deepEqual(plain(w.HZ.dueChars().map(x => x.c).slice(1)), ['四', '一', '三'].filter(Boolean));
  assert.equal(w.HZ.dueChars()[0].c, '二');
});

test('旧存档直接能用，星星和皇冠不减少', () => {
  const old = { [P]: JSON.stringify({
    一: { read: true, write: true, play: true, crown: true, crownDay: '2026-11-20', gold: true, box: 4, due: '2026-12-20', seen: 12, wrong: 2, confused: { 二: 2 } },
    二: { read: true, box: 1, due: D, seen: 1 },
    三: { read: true }, // 更早的存档，没有复习日期
    山: 'broken'
  }), [M]: JSON.stringify({ badges: { read1: '2026-11-13' }, trophies: { numbers: '2026-11-14' }, streak: { last: '2026-12-27', days: 5 }, level: 1,
    settings: { tier: 'sprout', rest: 20 }, day: { date: D, review: false, fresh: 1, game: true, done: false } }) };
  const w = open(old, D);
  assert.deepEqual(plain(w.HZ.getStars('一')), [true, true, true]);
  assert.ok(w.HZ.hasGold('一') && w.HZR.hasTrophy('numbers'));
  assert.equal(w.HZR.settings().tier, 'sprout');
  const r = w.HZR.review();
  assert.deepEqual([r.quota, r.fresh, r.left], [3, 2, 3]);
  assert.equal(w.HZR.dayTasks().fresh, 1, '当天已学的新字数保留');
  ['一', '二', '三'].forEach(c => w.HZ.answer(c, false));
  assert.deepEqual(plain(w.HZ.getStars('一')), [true, true, true], '答错不收回星星');
  assert.ok(w.HZ.hasGold('一'));
  assert.equal(w.HZ.info('一').box, 3);
  assert.equal(w.HZP.summary('p0').stars, w.HZ.countStars(w.HANZI_THEMES.flatMap(t => t.chars)));
});

test('一天的复习：按当天开始时的到期字数定量，分批，做满额度才算完成', () => {
  const store = dueStore(40);
  let w = open(store, D);
  assert.deepEqual([w.HZR.review().size, w.HZR.review().no, w.HZR.review().batches, w.HZR.review().fresh], [8, 1, 3, 1]);
  const doBatch = () => w.HZ.dueChars().slice(0, w.HZR.review().size).forEach(x => w.HZ.answer(x.c, true));
  doBatch();
  assert.equal(w.HZR.dayTasks().review, false, '一批不算完成');
  w = open(store, D); // 关掉再打开，接着做
  assert.deepEqual([w.HZR.review().left, w.HZR.review().no, w.HZR.review().fresh], [16, 2, 1]);
  doBatch(); doBatch();
  const r = w.HZR.review();
  assert.deepEqual([r.done, r.left, r.due], [true, 0, 16], '到 24 个就停，剩下的顺延');
  assert.equal(w.HZR.dayTasks().review, true);
  w.setDay('2026-12-29');
  assert.equal(w.HZR.review().done, false, '第二天重新算');
  assert.equal(w.HZR.review().quota, 16);
});

test('复习满 10 分钟也停；单题挂着不动最多算 90 秒', () => {
  const w = open(dueStore(30), D);
  w.HZR.reviewTime(60 * 60000);
  assert.equal(w.HZR.review().done, false);
  for (let i = 0; i < 6; i++) w.HZR.reviewTime(90000);
  assert.deepEqual([w.HZR.review().timeUp, w.HZR.review().done, w.HZR.review().due], [true, true, 30]);
});

test('学新字不占复习额度；没有到期字时复习自动算完成', () => {
  const w = open(dueStore(9), D);
  w.HZ.earn(CHARS[50], 'read'); w.HZ.answer(CHARS[50], true);
  assert.equal(w.HZR.review().left, 9);
  assert.equal(open({}, D).HZR.dayTasks().review, true);
});

test('开口读的结果只影响复习安排，不混进答错次数', () => {
  const w = open(dueStore(3), D);
  assert.equal(w.HZ.answer(CHARS[0], false, undefined, true), 2);
  const i = w.HZ.info(CHARS[0]);
  assert.deepEqual([i.box, i.wrong, i.seen], [1, 0, 4]);
  assert.equal(w.HZR.review().left, 2);
});

test('作答记录：中途退出、上限、坏数据、清空、账户隔离', () => {
  const store = {};
  let w = open(store, D);
  w.HZL.begin('review', 8); w.HZL.at(3, 9);
  w = open(store, D); // 直接关掉程序
  assert.equal(w.HZL.summary(30).exits.review, 1);
  w.HZL.begin('read', 6); w.HZL.at(6, 6); w.HZL.leave();
  assert.equal(w.HZL.summary(30).exits.read, undefined, '题都做完了不算中途退出');
  for (let i = 0; i < 3100; i++) w.HZL.add({ w: 'review', k: 'listen', c: '山', ok: i % 2 === 0, ms: 1e9, g: 7 });
  const saved = JSON.parse(store[L]);
  assert.equal(saved.list.length, 3000);
  assert.equal(saved.list[2999].ms, 90000);
  assert.ok(store[L].length < 300000, '一个账户的记录不到 30 万字符');
  assert.deepEqual(plain(w.HZL.summary(30).weekLater), { ok: 1500, all: 3000 });
  w.HZR.reset();
  assert.equal(JSON.parse(store[L]).list.filter(e => e.k !== 'day').length, 0);
  store[L] = '{"list":[null,1,{"d":"x"},{"d":"2026-12-28","w":"<b>","k":"exit"}],"open":7}';
  assert.ok(open(store, D).HZL.summary(30));
  assert.ok(w.HZP.DATA_KEYS.includes(L), '导出、删除账户时带上作答记录');
});

test('“我会读了”：按孩子学过的字解锁，和主题顺序无关', () => {
  const known = cs => ({ [P]: JSON.stringify(Object.fromEntries([...cs].map(c => [c, { read: true, box: 1, due: '2027-01-01' }]))), [M]: '{"unlockAll":true}' });
  const first26 = CHARS.slice(0, 26);
  assert.deepEqual(plain(open(known(first26), D).HZReading.status()), { open: false, need: 4, fresh: 0, total: 0 });
  const w = open(known([...CHARS.slice(0, 20), ...'木头石鸟虫在车上下水果花草']), D);
  assert.ok(w.HZReading.status().open);
  // 鸟/虫 × 车上/车下 的 4 句都能读；“山上有雨”缺字，不出
  assert.ok(w.HZReading.status().total >= 7);
  const by34 = open(known(CHARS.slice(0, 34)), D).HZReading.status();
  assert.ok(by34.open && by34.total >= 6, '按默认顺序学到 34 字时有词可读，实际 ' + by34.total);
});

test('“我会读了”的结果：第一次读懂和以后分开记', () => {
  const store = {};
  const w = open(store, D);
  assert.equal(w.HZR.readResult('鸟在车上。', false), true);
  assert.equal(w.HZR.readResult('鸟在车上。', true), false);
  assert.deepEqual(plain(open(store, D).HZReading.firstTime()), { ok: 0, all: 1 });
  store[M] = '{"reads":{"<img>":{"n":1,"first":true},"虫在车上。":{"n":"x"},"鸟在车下。":{"n":2,"first":true}}}';
  assert.deepEqual(Object.keys(open(store, D).HZR.reads()), ['鸟在车下。'], '只认内容表里有的文本');
});

test('短句内容：用字都在字库里，每组 4 幅不同的画面，文本不重复，都有录音', () => {
  const lib = new Set(CHARS);
  const early = new Set(CHARS.slice(0, 70));
  const texts = [];
  let sents = 0, earlySents = 0;
  base.HANZI_READS.forEach(g => {
    const scenes = [...g.items.map(i => i.s), ...g.more];
    assert.equal(scenes.length, 4, g.items[0].t);
    assert.equal(new Set(scenes.map(s => JSON.stringify([s.bg, s.i.map(x => x.slice(0, 4))]))).size, 4, '画面有重复：' + g.items[0].t);
    assert.ok(g.items.length >= 2);
    g.items.forEach(({ t }) => {
      const han = [...t].filter(c => /[\u4e00-\u9fff]/.test(c));
      han.forEach(c => assert.ok(lib.has(c), `${t} 里的「${c}」不在字库`));
      texts.push(t);
      if (g.kind === 'sent') { sents++; if (han.every(c => early.has(c))) earlySents++; }
    });
  });
  assert.equal(new Set(texts).size, texts.length);
  assert.deepEqual([sents, earlySents], [30, 20]);
  const missing = base.HANZI_SAY.all(base.HANZI_THEMES, base.HANZI_TIPS, base.HANZI_READS).filter(t => !base.HANZI_AUDIO[t]);
  assert.deepEqual(plain(missing), [], '缺录音，重跑 tools/make-audio.py');
});

test('半年模拟：用真实的规则代码，积压不再持续增长', () => {
  const S = base.HZSchedule;
  const run = (tier, p) => {
    let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
    const cs = []; let worst = 0;
    for (let d = 0; d < 180; d++) {
      const day = S.addDays(D, d);
      const due = cs.filter(c => S.isDue(c, day)).sort((a, b) => S.priority(b, day) - S.priority(a, day));
      const plan = S.plan(due.length, tier);
      due.slice(0, plan.quota).forEach(c => S.grade(c, rnd() < p, day));
      for (let i = 0; i < plan.fresh; i++) { const c = {}; S.grade(c, true, day); cs.push(c); }
      worst = Math.max(worst, due.length - plan.quota);
    }
    return { learned: cs.length, worst };
  };
  for (const [tier, p] of [['grow', 0.9], ['grow', 0.8], ['sprout', 0.9], ['sprout', 0.8]]) {
    const r = run(tier, p);
    console.log(`  ${tier} 答对率 ${p}：半年学 ${r.learned} 字，积压最多 ${r.worst} 个`);
    assert.ok(r.worst <= 25, JSON.stringify(r));
  }
});
