// 数学园、英语园、十万个为什么的自测：node --test tools/test-park.mjs
// 不开浏览器：用假的 window / localStorage / 时钟加载程序，检查
//   · 存档读写和坏数据、星星、小岛开没开、知识卡隔几天再问、今日推荐
//   · 数学每个关卡随机出几百道题，按题目带的 check 独立验算，选项不重复、恰好一个对
//   · 英语和“为什么”的内容：一题不能有两个说得通的答案；英语园按美国年级排的小岛、拼读的每种题型
//   · 所有要朗读的文本都有录音，中文和英语不混在一条里
//   · 旧 iPad 不认的新表情都有随程序带的图
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = f => readFileSync(path.join(root, 'js', f + '.js'), 'utf8');
const FILES = ['stroke-data', 'data', 'tips', 'reads', 'say', 'audio-manifest', 'profiles', 'schedule', 'core', 'log', 'rewards', 'games',
  'review', 'reading', 'park-say', 'quiz', 'park', 'math-gen', 'math', 'english-data', 'english-phonics-data', 'english-phonics', 'english', 'why-data', 'why'];
const plain = v => JSON.parse(JSON.stringify(v)); // 去掉 vm 里另一套原型，方便比较
const N = 300; // 每个关卡随机出多少道题来查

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
const K = 'hanzi-park-v1';
const D = '2026-12-28';
const base = open({}, D);
const SAY = base.PARK_SAY;
const TEXTS = new Set(SAY.all(base));
const HANZI = /[\u3400-\u9fff]/;
const saved = store => JSON.parse(store[K]);

// ---------- 存档和规则 ----------
test('新键加在账户数据的最后，不动原来三个键的顺序', () => {
  assert.deepEqual(plain(base.HZP.DATA_KEYS), ['hanzi-progress-v1', 'hanzi-meta-v1', 'hanzi-log-v1', K]);
  assert.equal(base.HZPark.KEY, K);
});

test('存档里的坏数据读进来不崩，也不带进程序', () => {
  const junk = {
    math: { skills: { 'm-count5': { s: 99, n: -3, d: 'x', ok: 'a', all: 2.7 }, bad: 7 }, keys: { 1: true, 2: 'yes' } },
    en: 'oops', why: { cards: { a: { d: '2026-12-01', n: 9, due: 'soon' }, b: { d: 'nope' }, c: null } },
    days: { '2026-12-27': { math: { n: 2, ok: 9, all: 16 } }, junk: {}, '2026-12-26': null }, last: { math: 5, en: '2026-12-01' }, open: 'yes'
  };
  const r = plain(base.HZPark._read(junk));
  assert.deepEqual(r.math.skills['m-count5'], { s: 3, n: 0, d: '', ok: 0, all: 2 });
  assert.deepEqual(r.math.keys, { 1: true });
  assert.deepEqual(r.en, { skills: {}, keys: {} });
  assert.deepEqual(r.why.cards, { a: { d: '2026-12-01', n: 3, due: '' } });
  assert.deepEqual(Object.keys(r.days).sort(), ['2026-12-26', '2026-12-27']);
  assert.deepEqual(r.days['2026-12-26'].why, { n: 0, ok: 0, all: 0 });
  assert.deepEqual(r.last, { math: '', en: '2026-12-01', why: '' });
  assert.equal(r.open, false);
  assert.deepEqual(r.level, {});
  assert.deepEqual(plain(base.HZPark._read({ level: { en: 'g1', math: 7, why: '<b>', other: 'k' } })).level, { en: 'g1' }, '年级只收像样的值');
  for (const bad of [null, 7, 'x', [], [1, 2]]) assert.deepEqual(plain(base.HZPark._read(bad)).math, { skills: {}, keys: {} });
  // 钥匙只收岛的编号。别的键名（手改过的备份里什么都可能有）不能带进来：旧存档挪钥匙时拿 constructor 去查表会查到一个函数，程序打不开
  const odd = JSON.parse('{ "en": { "keys": { "constructor": true, "toString": true, "__proto__": true, "x": true, "-1": true, "2.5": true, "2": true } } }');
  assert.deepEqual(plain(base.HZPark._read(odd)).en.keys, { 2: true, 3: true }, '旧存档：只有编号 2 的钥匙挪到新编号');
  assert.deepEqual(plain(base.HZPark._read(Object.assign(odd, { v: 2 }))).en.keys, { 2: true });
  // 整个程序带着这样的旧存档也打得开，像样的那把钥匙照常挪：旧的 3 号岛（读句子）现在是 6 号。萌芽档默认只开 2 个岛，6 号开着只能是钥匙开的
  const oddStore = { 'hanzi-meta-v1': JSON.stringify({ settings: { tier: 'sprout' } }), [K]: JSON.stringify({ en: { keys: { constructor: true, 3: true } } }) };
  const odd2 = open(oddStore, D);
  assert.equal(odd2.HZPark.isOpen(odd2.HZEn.cfg, 6), true, '带着怪键名的旧存档也打得开，钥匙照常挪');
  assert.equal(odd2.HZPark.isOpen(odd2.HZEn.cfg, 7), false);
  // 整个键是坏的也能打开；原文另存一份，不被下一次保存盖掉
  const broken = { [K]: '{{{' };
  const w = open(broken, D);
  assert.equal(w.HZPark.totalStars(), 0);
  w.HZPark.finishRound('math', 'm-count5', 8, 8);
  assert.equal(broken[K + '-broken'], '{{{');
  assert.equal(saved(broken).math.skills['m-count5'].s, 3);
});

test('星星：第一次就答对 8/7/6 道给 3/2/1 颗，只升不降；每天的练习量只留 14 天', () => {
  const { starsFor } = base.HZQuiz;
  assert.deepEqual([8, 7, 6, 5, 0].map(n => starsFor(n, 8)), [3, 2, 1, 0, 0]);
  assert.equal(starsFor(5, 5), 0, '不足 6 道题的一组不给星');
  const store = {};
  const w = open(store, D);
  assert.deepEqual(plain(w.HZPark.finishRound('math', 'm-count5', 7, 8)), { stars: 2, better: true });
  assert.deepEqual(plain(w.HZPark.finishRound('math', 'm-count5', 6, 8)), { stars: 1, better: false });
  assert.equal(w.HZPark.skill('math', 'm-count5').s, 2);
  assert.deepEqual(plain(w.HZPark.finishRound('math', 'm-count5', 8, 8)), { stars: 3, better: true });
  assert.deepEqual(saved(store).math.skills['m-count5'], { s: 3, n: 3, d: D, ok: 21, all: 24 });
  assert.deepEqual(plain(w.HZPark.recent('math', 7)), { n: 3, ok: 21, all: 24 });
  assert.equal(w.HZPark.totalStars(), 3);
  for (let i = 1; i <= 20; i++) {
    w.setDay(w.HZSchedule.addDays(D, i));
    w.HZPark.finishRound('en', 'e-abc1', 8, 8);
  }
  assert.equal(Object.keys(saved(store).days).length, 14);
  assert.deepEqual(plain(w.HZPark.recent('en', 7)), { n: 7, ok: 56, all: 56 });
  // 重新打开，数据还在
  const again = open(store, w.HZSchedule.addDays(D, 20));
  assert.equal(again.HZPark.skill('math', 'm-count5').s, 3);
});

test('平板的时间调快过又调回来：存档里一堆“未来的日期”也照常能练、能记', () => {
  const days = {};
  for (let i = 1; i <= 20; i++) days[`2027-03-${String(i).padStart(2, '0')}`] = { math: { n: 1, ok: 8, all: 8 } };
  days['2026-12-27'] = { math: { n: 2, ok: 10, all: 16 } };
  const store = { [K]: JSON.stringify({ days, last: { math: '2027-03-20' } }) };
  const w = open(store, D);
  assert.deepEqual(plain(w.HZPark.recent('math', 7)), { n: 2, ok: 10, all: 16 });
  w.HZPark.finishRound('math', 'm-count5', 8, 8);
  w.HZPark.whyDone(true);
  assert.deepEqual(plain(w.HZPark.recent('math', 7)), { n: 3, ok: 18, all: 24 });
  assert.deepEqual(Object.keys(saved(store).days).sort(), ['2026-12-27', D]);
});

test('小岛：按年龄档位先开几个，七成关卡有星开下一个，开门挑战和“全部打开”也行，玩过的不再锁', () => {
  const store = {};
  const w = open(store, D);
  const { HZPark, HZMath, HZEn } = w;
  const opened = cfg => plain(cfg.islands.map((_, i) => HZPark.isOpen(cfg, i)));
  assert.deepEqual(opened(HZMath.cfg), [true, true, true, true, false, false], '成长档数学开 4 个岛');
  const firstN = n => Array.from({ length: 16 }, (_, i) => i < n);
  assert.deepEqual(opened(HZEn.cfg), firstN(7), '成长档英语开到 K 年级的最后一个岛');
  w.HZR.setSetting('tier', 'sprout');
  assert.deepEqual(opened(HZMath.cfg), [true, true, false, false, false, false], '萌芽档数学开 2 个岛');
  assert.deepEqual(opened(HZEn.cfg), firstN(2), '萌芽档英语开 Pre-K 的 2 个岛');
  // 第 2 个岛有 4 关：七成 = 3 关
  const second = HZMath.cfg.islands[1].skills;
  assert.equal(second.length, 4);
  HZPark.finishRound('math', second[0].id, 8, 8);
  HZPark.finishRound('math', second[1].id, 6, 8);
  assert.equal(HZPark.isOpen(HZMath.cfg, 2), false);
  HZPark.finishRound('math', second[2].id, 5, 8); // 没拿到星，不算
  assert.equal(HZPark.isOpen(HZMath.cfg, 2), false);
  HZPark.finishRound('math', second[2].id, 6, 8);
  assert.equal(HZPark.isOpen(HZMath.cfg, 2), true);
  assert.equal(HZPark.isOpen(HZMath.cfg, 3), false, '下下个岛还要再过关');
  // 玩过的岛不再锁：英语第 3 个岛在萌芽档是锁的，成长档玩过之后切回萌芽还开着
  w.HZR.setSetting('tier', 'grow');
  HZPark.finishRound('en', HZEn.cfg.islands[2].skills[0].id, 2, 8);
  w.HZR.setSetting('tier', 'sprout');
  assert.deepEqual(opened(HZEn.cfg), firstN(3));
  // 家长全部打开 / 恢复
  HZPark.setOpenAll(true);
  assert.ok(opened(HZMath.cfg).every(Boolean) && opened(HZEn.cfg).every(Boolean));
  assert.equal(open(store, D).HZPark.openAll(), true, '开关存进存档');
  HZPark.setOpenAll(false);
  assert.equal(HZPark.isOpen(HZMath.cfg, 5), false);
});

test('英语园按美国的年级排：Pre-K → K → 一年级 → 二年级，家长选了年级就开到那个年级', () => {
  const store = {};
  const w = open(store, D);
  const { HZPark, HZEn } = w;
  const cfg = HZEn.cfg;
  const grades = cfg.islands.map(isl => isl.grade);
  const ORDER = ['prek', 'k', 'g1', 'g2'];
  assert.deepEqual(plain(cfg.levels.map(l => l.id)), ORDER);
  assert.deepEqual(grades, grades.slice().sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)), '小岛按年级从低到高排');
  assert.deepEqual(ORDER.map(g => grades.filter(x => x === g).length), [2, 5, 5, 4]);
  cfg.islands.forEach(isl => assert.equal(isl.group, cfg.levels.find(l => l.id === isl.grade).name, isl.id));
  assert.equal(new Set(cfg.islands.map(isl => isl.id)).size, 16, '小岛编号不重复');
  // 美国课堂的顺序：先字母，再听音，再拼读；常见词（Dolch）一级一级穿插在中间
  assert.deepEqual(plain(cfg.islands.map(isl => isl.id)), ['abc', 'words', 'sounds', 'sight', 'cvc', 'sight2', 'read',
    'digraph', 'magic', 'sight3', 'team', 'read2', 'team2', 'change', 'sight4', 'riddle']);
  const count = () => cfg.islands.filter((_, i) => HZPark.isOpen(cfg, i)).length;
  assert.equal(HZPark.level('en'), '', '没选过：自动');
  assert.equal(HZEn.level(), 'k', '成长档自动是 K 年级');
  w.HZR.setSetting('tier', 'sprout');
  assert.equal(HZEn.level(), 'prek', '萌芽档自动是 Pre-K');
  for (const [id, n, start] of [['prek', 2, 'abc'], ['k', 7, 'sounds'], ['g1', 12, 'digraph'], ['g2', 16, 'team2']]) {
    HZPark.setLevel('en', id);
    assert.equal(HZEn.level(), id);
    assert.equal(count(), n, `${id} 开 ${n} 个岛`);
    assert.equal(cfg.islands[cfg.startAt()].id, start, `${id} 从「${start}」学起`);
    assert.equal(saved(store).level.en, id);
    // 今日一练：还没有过关记录时，正在学的题来自这个年级的第一个岛
    const skills = new Set(HZPark.dailyQuestions(cfg).map(q => q.skill));
    assert.ok([...skills].every(k => cfg.islands[cfg.startAt()].skills.some(x => x.id === k)), `${id}: 今日一练出了 ${[...skills]}`);
  }
  assert.equal(open(store, D).HZEn.level(), 'g2', '年级存进存档');
  // 前面的年级零星过了一关：今日一练不退回去，还是从所选的年级出新题
  HZPark.setLevel('en', 'g1');
  HZPark.finishRound('en', 'e-abc1', 8, 8);
  const fresh = () => [...new Set(HZPark.dailyQuestions(cfg).map(q => q.skill).filter(k => HZPark.skill('en', k).s === 0))];
  for (let i = 0; i < 10; i++) {
    const all = HZPark.dailyQuestions(cfg).map(q => q.skill).filter(k => k !== 'e-abc1');
    assert.ok(all.length >= 5 && all.every(k => cfg.islands[7].skills.some(x => x.id === k)), `出了 ${all}`);
  }
  // 后面的岛先玩过了（旧版本里玩过“读句子”，新版本在它前面插了拼读）：今日一练回头补前面没拿过星的，不跳过去
  HZPark.setLevel('en', '');
  w.HZR.setSetting('tier', 'grow');
  HZPark.finishRound('en', 'e-read1', 8, 8);
  HZPark.finishRound('en', 'e-sight1', 7, 8);
  assert.deepEqual(fresh().sort(), ['e-rhyme', 'e-same']);
  HZPark.finishRound('en', 'e-rhyme', 6, 8);
  HZPark.finishRound('en', 'e-same', 6, 8);
  assert.deepEqual(fresh().sort(), ['e-first', 'e-last']);
  // 所选年级往后的关卡都拿过星了：轮到还没到三星的，还是这个年级的，不退回前面的年级
  HZPark.setLevel('en', 'g2');
  cfg.islands.slice(12).forEach(isl => isl.skills.forEach(k => HZPark.finishRound('en', k.id, 7, 8)));
  for (let i = 0; i < 10; i++) {
    const front = HZPark.dailyQuestions(cfg).map(q => q.skill).slice(-5);
    assert.ok(front.every(k => ['e-v2-oo', 'e-v2-ou'].includes(k)), `出了 ${front}`);
  }
  w.HZR.setSetting('tier', 'sprout');
  HZPark.setLevel('en', 'g1');
  // 清空学习记录：年级是家长的设置，留着
  HZPark.reset();
  assert.equal(HZPark.skill('en', 'e-abc1').n, 0);
  assert.equal(HZPark.level('en'), 'g1');
  // 不认识的值当成自动
  HZPark.setLevel('en', 'g9');
  assert.equal(HZPark.level('en'), '');
  assert.equal(saved(store).level.en, undefined);
  assert.equal(count(), 2);
  // 数学园不分年级：没有这个设置
  HZPark.setLevel('math', 'k');
  assert.equal(HZPark.level('math'), '');
});

test('旧版本的存档：英语园从 4 个岛变成 16 个，开门挑战打开过的岛照样开着', () => {
  const tier = { 'hanzi-meta-v1': JSON.stringify({ settings: { tier: 'sprout' } }) };
  const firstN = (w, n) => Array.from({ length: w.HZEn.cfg.islands.length }, (_, i) => i < n);
  const opened = w => plain(w.HZEn.cfg.islands.map((_, i) => w.HZPark.isOpen(w.HZEn.cfg, i)));
  // 旧的第 3 个岛“常见词”（编号 2）现在排第 4（编号 3），它前面新加的“听字母的音”一起开
  let store = { ...tier, [K]: JSON.stringify({ en: { skills: {}, keys: { 2: true } }, math: { keys: { 2: true } } }) };
  let w = open(store, D);
  assert.equal(w.HZR.settings().tier, 'sprout');
  assert.deepEqual(opened(w), firstN(w, 4));
  assert.equal(w.HZPark.isOpen(w.HZMath.cfg, 2), true, '数学的岛没变，钥匙原样');
  assert.equal(w.HZPark.isOpen(w.HZMath.cfg, 3), false);
  // 存一次之后带上版本号；再打开不会再挪一遍
  w.HZPark.finishRound('math', 'm-count5', 8, 8);
  assert.equal(saved(store).v, 2);
  assert.deepEqual(saved(store).en.keys, { 2: true, 3: true });
  assert.deepEqual(saved(store).math.keys, { 2: true });
  w = open(store, D);
  assert.deepEqual(opened(w), firstN(w, 4));
  // 旧的第 4 个岛“读句子”（编号 3）现在是编号 6：到它为止全开
  store = { ...tier, [K]: JSON.stringify({ en: { keys: { 3: true } } }) };
  w = open(store, D);
  assert.deepEqual(opened(w), firstN(w, 7));
  // 新版本自己存的钥匙（带版本号）不挪
  store = { ...tier, [K]: JSON.stringify({ v: 2, en: { keys: { 2: true } } }) };
  w = open(store, D);
  assert.deepEqual(opened(w), firstN(w, 3));
  // 旧存档里玩过的关卡（编号没变）所在的岛也还开着：e-sight2 现在在第 4 个岛，e-read1 在第 7 个，e-first 在第 3 个
  store = { ...tier, [K]: JSON.stringify({ en: { skills: { 'e-sight2': { s: 2, n: 1 }, 'e-read1': { s: 0, n: 1 }, 'e-first': { s: 3, n: 2 } } } }) };
  w = open(store, D);
  assert.deepEqual(opened(w), [true, true, true, true, false, false, true].concat(Array(9).fill(false)));
  assert.equal(w.HZPark.skill('en', 'e-first').s, 3, '星星还在');
});

test('今日一练和开门挑战：8 道题，只从开着的岛里出', () => {
  for (const tier of ['sprout', 'grow']) {
    const w = open({}, D);
    w.HZR.setSetting('tier', tier);
    for (const cfg of [w.HZMath.cfg, w.HZEn.cfg]) {
      const openIds = new Set(cfg.islands.flatMap((isl, i) => (w.HZPark.isOpen(cfg, i) ? isl.skills.map(k => k.id) : [])));
      for (let i = 0; i < 20; i++) {
        const qs = w.HZPark.dailyQuestions(cfg);
        assert.equal(qs.length, 8);
        qs.forEach(q => assert.ok(openIds.has(q.skill), `${cfg.sub} ${tier}: ${q.skill} 不在开着的岛上`));
      }
      // 过了几关之后：既有学过的，也有正在学的
      const list = cfg.islands[0].skills;
      list.slice(0, 3).forEach(k => w.HZPark.finishRound(cfg.sub, k.id, 8, 8));
      const skills = new Set(w.HZPark.dailyQuestions(cfg).map(q => q.skill));
      assert.ok(list.slice(0, 3).some(k => skills.has(k.id)), '有已经过关的题');
      assert.ok([...skills].some(id => !list.slice(0, 3).some(k => k.id === id)), '有还没过关的题');
      // 开着的关卡全部三星之后：各关轮着出，不老是最前面那两关
      cfg.islands.forEach((isl, i) => { if (w.HZPark.isOpen(cfg, i)) isl.skills.forEach(k => w.HZPark.finishRound(cfg.sub, k.id, 8, 8)); });
      const seen = new Set();
      for (let i = 0; i < 30; i++) w.HZPark.dailyQuestions(cfg).forEach(q => seen.add(q.skill));
      assert.ok(seen.size > 6, `${cfg.sub} ${tier}: 全部三星后今日一练只出了 ${[...seen]}`);
      const key = w.HZPark.keyQuestions(cfg, 1);
      assert.equal(key.length, 8);
      key.forEach(q => assert.ok(cfg.islands[0].skills.some(k => k.id === q.skill)));
    }
  }
});

test('知识卡：答对小问题收下，2 / 7 / 21 天后各问一次，答错第二天再问，三次都对就不再问', () => {
  const store = {};
  const w = open(store, D);
  const { HZPark } = w;
  const id = w.PARK_WHY.items[0].id;
  assert.equal(HZPark.learnCard(id), true);
  assert.equal(HZPark.learnCard(id), false, '同一张不会收两次');
  assert.deepEqual(plain(HZPark.card(id)), { d: D, n: 0, due: '2026-12-30' });
  assert.deepEqual(plain(HZPark.dueCards()), []);
  w.setDay('2026-12-30');
  assert.deepEqual(plain(HZPark.dueCards()), [id]);
  HZPark.recallCard(id, false);
  assert.deepEqual(plain(HZPark.card(id)), { d: D, n: 0, due: '2026-12-31' }, '答错：明天再问，不往后排');
  w.setDay('2026-12-31');
  HZPark.recallCard(id, true);
  assert.deepEqual(plain(HZPark.card(id)), { d: D, n: 1, due: '2027-01-07' });
  w.setDay('2027-01-07');
  HZPark.recallCard(id, true);
  assert.equal(HZPark.card(id).due, '2027-01-28');
  w.setDay('2027-01-28');
  HZPark.recallCard(id, true);
  assert.deepEqual(plain(HZPark.card(id)), { d: D, n: 3, due: '' });
  w.setDay('2028-01-01');
  assert.deepEqual(plain(HZPark.dueCards()), [], '三次都对之后不再问');
  assert.equal(HZPark.cardCount(), 1);
  assert.equal(HZPark.totalStars(), 1, '一张知识卡算一颗星');
  HZPark.recallCard('no-such-card', true); // 不存在的卡：不崩
  // 存档里有一张内容表里已经没有的卡（以后删掉或改名的问题）：不算张数，也不算“该复习了”
  const old = { [K]: JSON.stringify({ why: { cards: { gone: { d: '2026-01-01', n: 0, due: '2026-01-03' }, [id]: { d: '2026-01-01', n: 0, due: '2026-01-03' } } } }) };
  const w2 = open(old, D);
  assert.deepEqual(plain(w2.HZPark.dueCards()), [id]);
  assert.equal(w2.HZPark.cardCount(), 1);
});

test('十万个为什么：一天看完 2 个问题才算“玩一个游戏”', () => {
  const w = open({}, D);
  w.HZPark.whyDone(true); w.HZPark.whyCredit();
  assert.equal(w.HZR.dayTasks().game, false);
  w.HZPark.whyDone(false); w.HZPark.whyCredit();
  assert.equal(w.HZR.dayTasks().game, true);
  assert.deepEqual(plain(w.HZPark.recent('why', 7)), { n: 2, ok: 1, all: 2 });
  assert.equal(w.HZR.streakDays(), 1, '在新园学习也算连续学习的一天');
});

test('今日推荐：汉字的复习和新字没做完先去汉字园，都做完了去最久没去的园，三步全完成就不推荐', () => {
  const w = open({}, D);
  const { HZPark, HZR } = w;
  const tasks = t => { HZR.dayTasks = () => Object.assign({ review: true, fresh: 3, target: 3, game: false, all: false }, t); };
  tasks({ review: false });
  assert.equal(HZPark.recommend(), 'hanzi');
  tasks({ fresh: 1 });
  assert.equal(HZPark.recommend(), 'hanzi', '新字没学够也先去汉字园');
  tasks({});
  assert.equal(HZPark.recommend(), 'math', '都没去过：按数学、英语、为什么的顺序');
  HZPark.finishRound('math', 'm-count5', 8, 8);
  assert.equal(HZPark.recommend(), 'en');
  w.setDay('2026-12-29');
  HZPark.finishRound('en', 'e-abc1', 8, 8);
  assert.equal(HZPark.recommend(), 'why');
  HZPark.whyDone(true);
  assert.equal(HZPark.recommend(), 'math', '都去过了：回到最久没去的');
  tasks({ game: true, all: true });
  assert.equal(HZPark.recommend(), '');
});

test('清空学习记录：三个新园的记录一起清掉；账户之间互不影响', () => {
  const store = {};
  const w = open(store, D);
  w.HZPark.finishRound('math', 'm-count5', 8, 8);
  w.HZPark.learnCard(w.PARK_WHY.items[0].id);
  w.HZPark.setOpenAll(true);
  w.HZPark.reset();
  assert.equal(w.HZPark.totalStars(), 0);
  assert.equal(w.HZPark.openAll(), true, '“全部打开”是家长的设置，清空记录时保留');
  assert.equal(saved(store).open, true);
  assert.deepEqual(saved(store).math.skills, {});
  // 第二个账户用带后缀的键
  w.HZPark.finishRound('math', 'm-count5', 8, 8);
  const r = w.HZP.add('小二', w.HZP.AVATARS[1]);
  assert.ok(r.ok);
  const key2 = w.HZP.key(K, r.profile.id);
  assert.notEqual(key2, K);
  assert.equal(store[key2], undefined);
  assert.equal(saved(store).math.skills['m-count5'].s, 3);
  // 删除第二个账户：它的新园记录（连同坏存档的备份）一起删掉，第一个账户的不动
  store[key2] = JSON.stringify({ math: { skills: { 'm-count5': { s: 2, n: 1 } } } });
  store[key2 + '-broken'] = '{{{';
  assert.ok(w.HZP.remove(r.profile.id).ok);
  assert.equal(store[key2], undefined);
  assert.equal(store[key2 + '-broken'], undefined);
  assert.equal(saved(store).math.skills['m-count5'].s, 3);
  // 再新建一个账户：不会接到上一个账户留下的东西
  const r3 = w.HZP.add('小三', w.HZP.AVATARS[2]);
  assert.equal(store[w.HZP.key(K, r3.profile.id)], undefined);
});

test('新园的关卡名不会撞上汉字主题，也不会撞上园内的固定地址', () => {
  // 汉字主题里有一个就叫 math（算一算）：路由是先按第一段分到新园、再按第二段找主题的，关卡名带前缀，两边不会混
  const themes = new Set(base.HANZI_THEMES.map(t => t.id));
  const ids = [...base.HZMath.cfg.islands, ...base.HZEn.cfg.islands].flatMap(isl => isl.skills.map(k => k.id));
  assert.equal(new Set(ids).size, ids.length, '关卡编号不重复');
  ids.forEach(id => { assert.ok(/^[me]-[a-z0-9-]+$/.test(id), id); assert.ok(!themes.has(id), id); });
  ids.forEach(id => assert.ok(!['daily', 'key'].includes(id), id));
  base.PARK_WHY.items.forEach(it => assert.ok(/^[a-z-]+$/.test(it.id) && it.id !== 'recall', it.id));
});

// ---------- 英语：听起来像不像（测试里自己写的一份，不用程序里那份）----------
const VOWEL = 'aeiou';
const SOUND = { vowel: ['ae', 'ei', 'ou'], cons: ['bpv', 'dt', 'gkcq', 'mn', 'fv', 'fs', 'szc', 'vw', 'gj', 'xk', 'xs', 'xc', 'xz'], stop: 'pbtdkg' };
/** a、b 在不在同一串里。一串是几个词（空格隔开）或者几个字母。 */
const inGroup = (groups, a, b) => a !== b && groups.some(g => { const t = g.includes(' ') ? g.split(' ') : [...g]; return t.includes(a) && t.includes(b); });
/** 词尾那个出声的辅音在哪儿：结尾是不出声的 e（cute、made）就是 e 前面那个。 */
const tailAt = w => (/[aeiou][^aeiou]e$/.test(w) ? w.length - 2 : w.length - 1);
/** 两个词只差一个字母，而且那两个字母的音很像（词尾的 p t k b d g 互相都算像）。 */
function alikeWords(a, b) {
  if (a.length !== b.length || a === b) return false;
  const at = [...a].map((c, i) => (c !== b[i] ? i : -1)).filter(i => i >= 0);
  if (at.length !== 1) return false;
  const x = a[at[0]], y = b[at[0]];
  if (VOWEL.includes(x) && VOWEL.includes(y)) return inGroup(SOUND.vowel, x, y);
  return inGroup(SOUND.cons, x, y) || (at[0] === tailAt(a) && SOUND.stop.includes(x) && SOUND.stop.includes(y));
}

// ---------- 题目通用检查 ----------
/** 一道题的结构对不对：选项不重复、恰好一个是答案；要读的话都在录音文本里。 */
function checkShape(q, where) {
  assert.ok(typeof q.key === 'string' && q.key, `${where}: 没有 key`);
  const type = q.type || 'choice';
  if (type === 'choice') {
    const keys = q.options.map(o => o.key);
    assert.ok(keys.length >= 3 && keys.length <= 4, `${where} ${q.key}: 选项数 ${keys.length}`);
    assert.equal(new Set(keys).size, keys.length, `${where} ${q.key}: 选项重复 ${keys}`);
    assert.equal(keys.filter(k => k === q.answer).length, 1, `${where} ${q.key}: 答案 ${q.answer} 不在选项里或不止一个 ${keys}`);
    assert.equal(new Set(q.options.map(o => o.html)).size, keys.length, `${where} ${q.key}: 两个选项长得一样`);
    q.options.forEach(o => assert.ok(typeof o.html === 'string' && o.html, `${where} ${q.key}: 空选项`));
  } else if (type === 'pad') {
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 999, `${where} ${q.key}: 键盘题答案 ${q.answer}`);
    assert.ok(/data-slot/.test(q.prompt), `${where} ${q.key}: 键盘题要有填答案的格子`);
  } else {
    assert.equal(type, 'tiles');
    const left = q.tiles.slice();
    [...q.answer].forEach(ch => { const i = left.indexOf(ch); assert.ok(i >= 0, `${where} ${q.key}: 字母不够拼 ${q.answer}`); left.splice(i, 1); });
    assert.ok(left.every(ch => !q.answer.includes(ch)), `${where} ${q.key}: 多余的字母不能是单词里有的`);
  }
  [q.rule, q.help, ...[].concat(q.after || []), ...[].concat(q.say || [])].filter(Boolean)
    .forEach(t => assert.ok(TEXTS.has(t), `${where} ${q.key}: 「${t}」不在录音文本里`));
  if (q.readOptions) q.options.forEach(o => assert.ok(TEXTS.has(o.say), `${where} ${q.key}: 选项「${o.say}」不在录音文本里`));
  assert.ok(q.prompt || q.say || q.rule, `${where} ${q.key}: 既没有题面也没有朗读`);
}

// ---------- 数学 ----------
const DIGIT = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
/** 测试里自己写的一份中文数字读法，不用程序里那份。 */
function zh(n) {
  if (n === 100) return '一百';
  if (n < 10) return DIGIT[n];
  if (n < 20) return '十' + (n % 10 ? DIGIT[n % 10] : '');
  return DIGIT[Math.floor(n / 10)] + '十' + (n % 10 ? DIGIT[n % 10] : '');
}
const count = (s, re) => (s.match(re) || []).length;
// 故事题的算式（照着故事重新列的），自测用它独立算答案，并检查算式里的数故事里都提到了
const STORY_MATH = {
  add: ['3+2', '4+3', '5+4', '2+6', '6+1', '3+3', '5+5', '1+4', '4+4', '7+2'],
  sub: ['8-3', '6-2', '10-4', '7-5', '9-1', '5-5', '10-3', '6-1', '8-4', '7-2'],
  mix: ['9-6', '5+2', '8+7', '12-2', '4*2', '10-3+1', '2+4', '7*2', '9-4', '15-6']
};
const calcExpr = e => e.split(/(?=[+-])/).reduce((sum, part) => {
  const m = /^([+-]?)(\d+)(?:\*(\d+))?$/.exec(part);
  const v = Number(m[2]) * (m[3] ? Number(m[3]) : 1);
  return m[1] === '-' ? sum - v : sum + v;
}, 0);

function checkMath(q, id) {
  const c = q.check;
  const a = q.answer;
  assert.ok(c, `${id} ${q.key}: 没有 check`);
  if ('count' in c) {
    assert.equal(a, c.count);
    if (/class="place"/.test(q.prompt)) assert.equal(count(q.prompt, /class="rod"/g) * 10 + count(q.prompt, /class="unit"/g), c.count, '画的长条和方块');
    else assert.equal(count(q.prompt, /<i>/g), c.count, `${id} ${q.key}: 画出来的个数`);
  } else if ('hear' in c) {
    assert.equal(a, c.hear);
    assert.equal(q.say, `哪个是${zh(c.hear)}？`);
  } else if (c.pickFrom) {
    assert.equal(a, c.least ? Math.min(...c.pickFrom) : Math.max(...c.pickFrom));
    assert.equal(new Set(c.pickFrom).size, 3, '三个数互不相同，没有并列');
    if (id === 'm-most') q.options.forEach(o => assert.equal(count(o.html, /<i>/g), o.key, '每一堆画的个数'));
  } else if (c.seq) {
    const [from, step] = c.seq;
    assert.equal(a, from + step * 3);
    assert.deepEqual((q.prompt.match(/<b>(\d+)<\/b>/g) || []).map(s => Number(/\d+/.exec(s)[0])), [from, from + step, from + step * 2]);
    assert.ok(from >= 0 && a >= 0, `${id} ${q.key}: 出现负数`);
  } else if (c.op) {
    const want = { '+': () => c.a + c.b, '-': () => c.a - c.b, '×': () => c.a * c.b, 'miss+': () => c.c - c.a, 'miss-': () => c.c - c.a }[c.op]();
    assert.equal(a, want, `${id} ${q.key}`);
    assert.ok(a >= 0, `${id} ${q.key}: 负数`);
    if (/class="pic-eq"/.test(q.prompt) && c.op === '+') assert.equal(count(q.prompt, /<i>/g), c.a + c.b, '加法画的个数');
    if (/class="pic-eq"/.test(q.prompt) && c.op === '-') {
      assert.equal(count(q.prompt, /<i/g), c.a, '减法画的总数');
      assert.equal(count(q.prompt, /class="gone"/g), c.b, '划掉的个数');
    }
    if (/class="frame10"/.test(q.prompt)) assert.equal(count(q.prompt, /class="on"/g), c.a, '十格板涂了几格');
    if (/class="group-row"/.test(q.prompt)) {
      assert.equal(count(q.prompt, /class="group-box"/g), c.a, '几堆');
      assert.equal(count(q.prompt, /<i>/g), c.a * c.b, '一共画了几个');
    }
  } else if (c.shape) {
    assert.equal(a, c.shape);
    const avoid = base.HZMathGen.SHAPE_AVOID[c.shape] || [];
    q.options.forEach(o => assert.ok(!avoid.includes(o.key), `${c.shape} 的选项里不能有 ${o.key}`));
    assert.equal(q.say, `哪个是${c.shape}？`);
  } else if (c.pattern) {
    const seq = c.pattern, u = c.unit;
    assert.ok(seq.length >= u * 2, `${q.key}: 至少给两个完整的循环`);
    for (let i = u; i < seq.length; i++) assert.equal(seq[i], seq[i - u], '题面本身按这个周期重复');
    assert.equal(a, seq[seq.length - u]);
    assert.ok(new Set(seq.slice(0, u)).size > 1, '不能全是同一个图');
  } else if (c.clock) {
    const [h, m] = c.clock;
    assert.equal(a, `${h}:${m ? '30' : '00'}`);
    const hands = [...q.prompt.matchAll(/x2="([\d.]+)" y2="([\d.]+)"/g)].map(x => {
      const deg = Math.atan2(Number(x[1]) - 50, 50 - Number(x[2])) * 180 / Math.PI;
      return (deg + 360) % 360;
    });
    assert.equal(hands.length, 2);
    assert.ok(Math.abs(hands[0] - ((h % 12) + m / 60) * 30) < 1.5, `${q.key}: 时针画的角度 ${hands[0]}`);
    assert.ok(Math.abs(hands[1] - m * 6) < 1.5, `${q.key}: 分针画的角度 ${hands[1]}`);
    q.options.forEach(o => assert.ok(/^(1[0-2]|[1-9]):(00|30)$/.test(o.key), o.key));
  } else if (c.story) {
    const [kind, i] = c.story;
    const expr = STORY_MATH[kind][i];
    assert.equal(a, calcExpr(expr), `故事 ${kind} ${i}`);
    expr.match(/\d+/g).forEach(n => {
      const word = zh(Number(n));
      assert.ok(q.say.includes(word) || (n === '2' && q.say.includes('两')), `故事 ${kind} ${i}: 没提到 ${word}`);
    });
  } else assert.fail(`${id} ${q.key}: 不认识的 check ${JSON.stringify(c)}`);
}

test('数学：每个关卡随机出题，答案按 check 独立验算，选项不重复、恰好一个对', () => {
  const G = base.HZMathGen;
  assert.equal(G.ISLANDS.length, 6);
  assert.equal(G.ISLANDS.flatMap(i => i.skills).length, 39);
  for (const isl of G.ISLANDS) for (const s of isl.skills) {
    const seen = new Set();
    for (let i = 0; i < N; i++) {
      const q = s.gen();
      checkShape(q, s.id);
      checkMath(plain(q), s.id);
      seen.add(q.key);
    }
    assert.ok(seen.size >= 5, `${s.id}: 只有 ${seen.size} 种题，一关 8 道太重复`);
    for (let i = 0; i < 30; i++) {
      const keys = G.round(s.id).map(q => q.key);
      assert.equal(keys.length, 8);
      assert.ok(keys.every((k, n) => !n || k !== keys[n - 1]), `${s.id}: 相邻两题一样 ${keys}`);
      if (seen.size >= 16) assert.equal(new Set(keys).size, 8, `${s.id}: 一关里有重复的题 ${keys}`);
    }
  }
  Object.keys(STORY_MATH).forEach(kind => assert.equal(G.STORIES[kind].length, STORY_MATH[kind].length, `故事 ${kind} 的条数和自测里的算式表对不上`));
});

test('数学：数的范围不超出各关写明的大小', () => {
  const G = base.HZMathGen;
  const limit = { 'm-count5': 5, 'm-count10': 10, 'm-hear10': 10, 'm-next10': 10, 'm-back10': 12, 'm-addpic5': 5, 'm-addpic10': 10, 'm-subpic10': 10,
    'm-bond10': 10, 'm-add10': 10, 'm-sub10': 10, 'm-mix10': 10, 'm-count20': 20, 'm-hear20': 20, 'm-cmp20': 20, 'm-add20': 20, 'm-sub20': 20,
    'm-miss20': 20, 'm-mix20': 20, 'm-hear100': 100, 'm-place': 99, 'm-skip': 100, 'm-cmp100': 100, 'm-tens': 100, 'm-add2a': 100, 'm-add2b': 100,
    'm-sub2': 100, 'm-x2510': 100, 'm-x34': 40, 'm-table': 81 };
  Object.keys(limit).forEach(id => {
    for (let i = 0; i < N; i++) {
      const q = G.GEN[id]();
      const c = q.check;
      // 接着数的 check 是 [起点, 步长]，步长可以是负的，只看起点和答案
      const nums = [q.answer].concat(c.seq ? [c.seq[0]] : Object.values(c).flat().filter(Number.isFinite));
      nums.forEach(n => assert.ok(n >= 0 && n <= limit[id], `${id} ${q.key}: ${n} 超出 ${limit[id]}`));
    }
  });
});

// ---------- 英语 ----------
test('数学：往上数说“接着数”，往下数说“倒着数”', () => {
  const G = base.HZMathGen;
  for (let i = 0; i < 40; i++) {
    assert.equal(G.GEN['m-next10']().rule, SAY.fixed.next);
    assert.equal(G.GEN['m-back10']().rule, SAY.fixed.back);
    assert.equal(G.GEN['m-skip']().rule, SAY.fixed.skip);
  }
});

test('排版约定：一堆东西的选项告诉样式自己有几列，放得多的格子标了“宽”', () => {
  const G = base.HZMathGen;
  for (let i = 0; i < 60; i++) {
    const q = G.GEN['m-most']();
    assert.ok(q.wide && q.cols === 3, '三堆并排的格子要宽');
    q.options.forEach(o => assert.ok(o.html.includes(`style="--n5:${Math.min(5, o.key)};--n3:${Math.min(3, o.key)}"`), o.html.slice(0, 60)));
  }
  base.PARK_EN.sets.forEach(set => set.words.forEach(w => {
    const q = base.HZEn.make.word(set, w);
    assert.ok(q.wide && q.cols === 2, '找词的四个词排两行两列：' + w[0]);
  }));
  const css = readFileSync(path.join(root, 'css', 'park.css'), 'utf8');
  ['.options.c2.wide', '.options.c3.wide', 'var(--n5)', 'var(--n3)'].forEach(x => assert.ok(css.includes(x), '样式里要有 ' + x));
});

test('英语内容：字母、词、图、常见词、句子本身没有重复和歧义', () => {
  const EN = base.PARK_EN;
  assert.deepEqual(EN.letters.map(l => l[0]).join(''), 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  EN.letters.forEach(([L, word]) => assert.ok(L === 'X' ? word.includes('x') : word[0] === L.toLowerCase(), `${L} ${word}`));
  assert.equal(new Set(EN.letters.map(l => l[2])).size, 26, '字母的配图不重复');
  assert.equal(EN.sets.length, 13);
  EN.sets.forEach(s => {
    assert.ok(s.words.length >= 8, s.id);
    assert.equal(new Set(s.words.map(w => w[0])).size, s.words.length, `${s.id}: 词重复`);
    assert.equal(new Set(s.words.map(w => w[1])).size, s.words.length, `${s.id}: 图重复`);
    s.words.forEach(w => assert.ok(/^[a-z]+( [a-z]+)?$/.test(w[0]), w[0]));
  });
  const allWords = EN.sets.flatMap(s => s.words.map(w => w[0]));
  const allPics = EN.sets.flatMap(s => s.words.map(w => w[1]));
  assert.equal(new Set(allPics).size, allPics.length, '一张图只配一个词');
  // 图里连着小腿的脚、只有一滴泪的脸：孩子会叫成别的词，不用
  ['🦵', '😢'].forEach(p => assert.ok(!allPics.includes(p), p));
  assert.equal(new Set(allWords).size, allWords.length, '一个词只在一组里出现（比如 orange 只当颜色）');
  // 同音词不能在同一组常见词里（听词找字时分不出来）
  const sound = {};
  EN.HOMOPHONES.forEach((g, i) => g.forEach(w => { sound[w] = i; }));
  EN.sight.forEach(g => {
    assert.equal(new Set(g.words).size, g.words.length, g.id);
    const hit = g.words.filter(w => w in sound).map(w => sound[w]);
    assert.equal(new Set(hit).size, hit.length, `${g.id}: 有同音词`);
  });
  const sight = EN.sight.flatMap(g => g.words);
  assert.equal(new Set(sight).size, sight.length, '常见词不重复');
  // Dolch 词表的四级：Pre-primer 40、Primer 52、一年级 41、二年级 46；一组 8–10 个词
  assert.equal(EN.sight.length, 21);
  assert.deepEqual(plain(EN.sight.map(g => g.id)), Array.from({ length: 21 }, (_, i) => `sight${i + 1}`));
  EN.sight.forEach(g => assert.ok(g.words.length >= 8 && g.words.length <= 10, `${g.id}: ${g.words.length} 个词`));
  const tier = (from, to) => EN.sight.slice(from, to).reduce((n, g) => n + g.words.length, 0);
  assert.deepEqual([tier(0, 5), tier(5, 11), tier(11, 16), tier(16, 21)], [40, 52, 41, 46]);
  // 四级的词逐个对：数目对了也可能拼错、放错级
  const DOLCH = [
    'a and away big blue can come down find for funny go help here I in is it jump little look make me my not one play red run said see the three to two up we where yellow you',
    'all am are at ate be black brown but came did do eat four get good have he into like must new no now on our out please pretty ran ride saw say she so soon that there they this too under want was well went what white who will with yes',
    'after again an any as ask by could every fly from give going had has her him his how just know let live may of old once open over put round some stop take thank them then think walk were when',
    "always around because been before best both buy call cold does don't fast first five found gave goes green its made many off or pull read right sing sit sleep tell their these those upon us use very wash which why wish work would write your"
  ];
  [[0, 5], [5, 11], [11, 16], [16, 21]].forEach(([from, to], n) => {
    assert.deepEqual([...EN.sight.slice(from, to).flatMap(g => g.words)].sort(), DOLCH[n].split(' ').sort(), `Dolch 第 ${n + 1} 级的词`);
  });
  // 只差一个音、听不清的两个词（will / well、want / went、them / then）不在同一组
  EN.sight.forEach(g => g.words.forEach(a => g.words.forEach(b => assert.ok(!alikeWords(a, b), `${g.id}: ${a} 和 ${b} 听起来太像`))));
  assert.ok(alikeWords('will', 'well') && alikeWords('want', 'went') && alikeWords('them', 'then') && alikeWords('cap', 'cat')
    && alikeWords('bat', 'pat') && alikeWords('pin', 'pen') && !alikeWords('cat', 'cot') && !alikeWords('cat', 'can') && !alikeWords('thank', 'think')
    && alikeWords('cute', 'cube') && alikeWords('made', 'make') && !alikeWords('cube', 'tube') && !alikeWords('mule', 'mute'));
  // 这些词单念会被读成别的音或别的意思，不能用
  const risky = ['read', 'live', 'wind', 'close', 'tear', 'bow', 'lead', 'a', 'the'];
  allWords.forEach(w => assert.ok(!risky.includes(w), w));
  assert.deepEqual(plain(EN.sentences.map(g => g.id)), ['read1', 'read2', 'read3', 'read4', 'read5', 'riddle1', 'riddle2']);
  EN.sentences.forEach(g => {
    assert.equal(!!g.riddle, g.id.startsWith('riddle'), g.id);
    if (g.riddle) g.items.forEach(it => assert.ok(/ What am I\?$/.test(it.t), it.t));
    assert.equal(g.items.length, 8, g.id);
    g.items.forEach(it => {
      assert.equal(new Set([it.a, ...it.o]).size, 4, `${it.t}: 四幅图要各不相同`);
      assert.ok(/^[A-Z][A-Za-z ,.']+[.!?]$/.test(it.t), it.t);
    });
  });
  const sents = EN.sentences.flatMap(g => g.items.map(it => it.t));
  assert.equal(new Set(sents).size, sents.length);
});

test('英语拼读的内容：每个词都有图、一张图只配一个词，词都符合所在那一关的拼写规律', () => {
  const EN = base.PARK_EN, PH = base.PARK_PHON, PIC = plain(base.HZPhon.PIC);
  const words = s => s.split(' ');
  const seen = {};
  Object.entries(PIC).forEach(([w, p]) => { assert.ok(!seen[p], `图 ${p} 配了 ${seen[p]} 和 ${w}`); seen[p] = w; });
  const old = new Set(EN.letters.map(l => l[1]).concat(EN.sets.flatMap(s => s.words.map(x => x[0]))));
  Object.keys(PH.pics).forEach(w => assert.ok(!old.has(w), `${w} 在字母或主题词里已经有图了`));
  const setWords = set => (set.groups ? Object.values(set.groups).flatMap(words) : words(set.words));
  const cvc0 = Object.values(PH.cvc).flatMap(words);
  const needPic = [...PH.rhymes.flatMap(r => r.slice(1).flatMap(words)), ...Object.values(PH.starts).flatMap(words),
    ...Object.values(PH.lasts).flatMap(words), ...Object.values(PH.cvcPics).flatMap(words), ...PH.sets.filter(set => !set.noPic).flatMap(setWords),
    ...Object.values(PH.plurals).flat().concat(PH.irregular).map(r => words(r)[0]), ...PH.compounds.flat().map(c => c.replace(' ', ''))];
  needPic.forEach(w => assert.ok(PIC[w], `${w} 没有图`));
  Object.keys(PH.pics).forEach(w => assert.ok(needPic.includes(w), `${w} 的图没有用上`));
  const known = new Set([...Object.keys(PIC), ...Object.values(PH.cvc).flatMap(words)]);
  [...PH.clash, PH.loose, ...Object.keys(PH.picNot), ...Object.values(PH.picNot)].flatMap(words)
    .forEach(w => assert.ok(known.has(w), `“不能同题”的表里有个哪儿都没用到的词：${w}`));

  // 押韵：一个词只在一家；每家至少两个词；类别不重名
  const fams = PH.rhymes.flatMap(r => r.slice(1));
  const rhymeWords = fams.flatMap(words);
  assert.equal(new Set(rhymeWords).size, rhymeWords.length, '押韵的词不重复');
  fams.forEach(f => assert.ok(words(f).length >= 2, f));
  assert.equal(new Set(PH.rhymes.map(r => r[0])).size, PH.rhymes.length);
  PH.rhymeNear.flatMap(words).forEach(c => assert.ok(PH.rhymes.some(r => r[0] === c), c));
  Object.entries(PH.gapNot).forEach(([w, list]) => {
    assert.ok(cvc0.includes(w) || PH.sets.some(set => setWords(set).includes(w)), `gapNot 里的 ${w} 哪一关都不出`);
    words(list).forEach(c => assert.ok(/^[a-z]{1,2}$/.test(c), `${w}: ${c}`));
  });
  // 缺字母的题：把“填进每个干扰项的结果”全部排出来，不许出现下面这些。
  //   · 念出来和原词一样：watch 填 sh（t 加 sh 就是 ch 的音）、dinosaur 填 oa / oo / ou（在 r 前面都念 or，像 soar、door、four）
  //   · 图上也说得通的另一个词：脚的图拼出 feet、牙的图拼出 teeth、短裤的图拼出 shirts
  //   · 不雅的、骂人的、歧视人的词（或者里面带着这样的词）
  // 表（gapNot）里漏了什么，这里就红。以后加了新词，先把新词填错的结果看一遍，不合适的写进 gapNot，同时补到这里。
  const BAD_FILL = words('watsh dinosoar dinosoor dinosour feet feetball teeth shirts bawl loch poo pee toosh fart farty fartball shart sharts shite dung booger '
    + 'coon popcoon ching sporn pornt poont harse marse charse fruck sux sex fux fag wog nad nip git hag sod');
  const not = w => (PH.gapNot[w] ? words(PH.gapNot[w]) : []);
  const fills = [];
  cvc0.forEach(w => [...VOWEL].filter(c => c !== w[1] && !inGroup(PH.vowelAlike, c, w[1]) && !not(w).includes(c)).forEach(c => fills.push([w, w[0] + c + w[2]])));
  PH.sets.forEach(set => setWords(set).forEach(w => {
    if (set.groups) {
      const c = Object.keys(set.groups).find(g => words(set.groups[g]).includes(w));
      Object.keys(set.groups).filter(y => y !== c && !inGroup(set.alike || [], c, y) && !not(w).includes(y))
        .forEach(y => fills.push([w, set.at === 'start' ? y + w.slice(c.length) : w.slice(0, -c.length) + y]));
    } else if (set.teams) {
      const t = set.teams.find(x => w.includes(x));
      PH.teamPool.filter(y => y !== t && !inGroup(PH.teamSame, t, y) && !not(w).includes(y)).forEach(y => fills.push([w, w.replace(t, y)]));
    }
  }));
  assert.ok(fills.length > 1000, `填错的结果排出来 ${fills.length} 种`);
  fills.forEach(([w, f]) => assert.ok(!BAD_FILL.includes(f), `${w} 填错会拼出 ${f}`));
  // 开头的音：词的第一个字母就是那个音（k 这一组是 c 或 k），而且只有一个辅音（不要 tr、sh）
  const startWords = Object.values(PH.starts).flatMap(words);
  assert.equal(new Set(startWords).size, startWords.length);
  Object.entries(PH.starts).forEach(([c, list]) => {
    assert.ok(words(list).length >= 3, c);
    // two 的 w 不出声，开头还是 t 的音
    words(list).forEach(w => assert.ok((c === 'k' ? 'ck' : c).includes(w[0]) && (VOWEL.includes(w[1]) || w === 'two'), `${c}: ${w}`));
  });
  // 最后一个字母：词尾就是这个字母；“不能同题”两边对称
  Object.entries(PH.lasts).forEach(([L, list]) => words(list).forEach(w => assert.equal(w.slice(-1), L.toLowerCase(), w)));
  Object.keys(PH.LAST_AVOID).forEach(a => [...PH.LAST_AVOID[a]].forEach(b => assert.ok((PH.LAST_AVOID[b] || '').includes(a), `${a} 避开 ${b}，${b} 也要避开 ${a}`)));
  // 短元音：辅音 + 元音 + 辅音；有图的词里只有这一个元音字母
  const cvc = Object.values(PH.cvc).flatMap(words);
  assert.equal(new Set(cvc).size, cvc.length, '三字母词不重复');
  for (const v of VOWEL) {
    assert.ok(words(PH.cvc[v]).length >= 24, `短 ${v} 的词太少`);
    words(PH.cvc[v]).forEach(w => assert.ok(new RegExp(`^[^aeiou]${v}[^aeiou]$`).test(w), w));
    words(PH.cvcPics[v]).forEach(w => assert.ok(new RegExp(`^[^aeiou]*${v}[^aeiou]+$`).test(w), w));
    assert.ok(words(PH.cvcPics[v]).filter(w => cvc.includes(w)).length >= 3, `短 ${v}：有图的三字母词至少 3 个`);
  }
  assert.deepEqual(plain(PH.vowelAlike), SOUND.vowel);
  assert.deepEqual(plain(PH.consAlike), SOUND.cons);
  // 按拼写规律分的 17 关
  assert.equal(PH.sets.length, 17);
  // 结尾的 e：a、i、o、u 四个元音各一关（e_e 的词太少太难，美国一年级也不单独教）
  assert.deepEqual(plain(PH.sets.filter(set => set.isl === 'magic').map(set => set.id)), ['me-a', 'me-i', 'me-o', 'me-u']);
  PH.sets.forEach(set => {
    const all = setWords(set);
    assert.equal(new Set(all).size, all.length, `${set.id}: 词重复`);
    if (set.noPic) {
      // 没有图的一关（u_e 的词几乎都画不出来）：听词找字、短长对子、听写。词要够选项用，都拼得出来，而且有自己的短长对子
      assert.ok(!set.groups && !set.teams && !set.sayOnly && all.length >= 8, `${set.id}: 词不到 8 个`);
      all.forEach(w => assert.ok(/^[a-z]{3,6}$/.test(w) && !PIC[w], `${set.id}: ${w}`));
      all.forEach(w => assert.ok(all.filter(y => y !== w && !alikeWords(w, y)).length >= 3, `${set.id}: ${w} 的干扰项不够`));
      assert.ok(PH.magic.map(words).filter(m => all.includes(m[1])).length >= 4, `${set.id}: 短长对子不到 4 对`);
    } else assert.ok(all.filter(w => !words(set.sayOnly || '').includes(w)).length >= 7, `${set.id}: 能出找图题的词不到 7 个`);
    words(set.sayOnly || '').filter(Boolean).forEach(w => assert.ok(all.includes(w) && /^c:/.test(PIC[w]), `${set.id}: sayOnly 只放颜色词 ${w}`));
    if (set.groups) {
      assert.ok(Object.keys(set.groups).length >= 4, `${set.id}: 至少四种字母组合才够出选项`);
      Object.entries(set.groups).forEach(([c, list]) => words(list).forEach(w =>
        assert.ok(set.at === 'start' ? w.startsWith(c) : w.endsWith(c), `${set.id}: ${w} 不是 ${c} ${set.at === 'start' ? '开头' : '结尾'}`)));
      (set.alike || []).flatMap(words).forEach(c => assert.ok(set.groups[c], `${set.id}: alike 里的 ${c}`));
    } else if (set.teams) {
      all.forEach(w => assert.ok(set.teams.some(t => w.includes(t)), `${set.id}: ${w} 里没有 ${set.teams}`));
    } else {
      const v = set.id.slice(-1); // me-a / me-i / me-o / me-u：元音 + 辅音 + 不出声的 e
      all.forEach(w => assert.ok(new RegExp(`${v}[^aeiou]+es?$`).test(w), `${set.id}: ${w}`));
    }
  });
  PH.magic.map(words).forEach(([short, long]) => assert.ok(long === short + 'e' && /^[^aeiou]+[aiou][^aeiou]$/.test(short), `${short} ${long}`));
  // u 的短长对子（cub cube）里长的那个都在 u_e 那一关里
  PH.magic.map(words).filter(m => /u/.test(m[0])).forEach(m => assert.ok(setWords(PH.sets.find(set => set.id === 'me-u')).includes(m[1]), m[1]));
  // 复数
  PH.plurals.s.map(words).forEach(([one, many, bad]) => assert.ok(many === one + 's' && bad !== many && bad.startsWith(one.slice(0, -1)), one));
  PH.plurals.es.map(words).forEach(([one, many, bad]) => assert.ok(many === (one.endsWith('y') ? one.slice(0, -1) + 'ies' : one + 'es') && bad === one + 's', one));
  PH.irregular.map(words).forEach(r => {
    assert.ok(r[1] !== r[0] + 's' && r[1] !== r[0] + 'es', r[0]);
    assert.equal(new Set(r).size, 3, r.join(' ')); // 单复数同形的 [deer, deer, deers, deeres]：去掉重复也是 3 个
    assert.equal(r.length, r[0] === r[1] ? 4 : 3, `${r[0]}: 单数复数同形的给两个错的写法`);
  });
  // 合成词：干扰项够用，而且拼不出别的真词
  const pairs = PH.compounds.flat().map(words);
  const whole = pairs.map(([a, b]) => a + b);
  assert.equal(new Set(whole).size, whole.length);
  const backs = [...new Set(pairs.map(c => c[1]))];
  Object.keys(PH.compoundNot).forEach(a => assert.ok(pairs.some(c => c[0] === a), `compoundNot 里的 ${a}`));
  pairs.forEach(([a, b]) => {
    const free = backs.filter(y => y !== b && !words(PH.compoundNot[a] || '').includes(y) && !whole.includes(a + y));
    assert.ok(free.length >= 3, `${a} + ${b}: 能用的干扰项只有 ${free}`);
  });
  // 缩写
  assert.equal(PH.contractions.length, 20);
  assert.equal(new Set(PH.contractions.flat()).size, 40);
  PH.contractions.forEach(([long, short]) => assert.ok(/'/.test(short) && !/'/.test(long), short));
});

test('英语：每个关卡随机出题，两个年龄档位都查；听不出区别的字母不同时当选项', () => {
  const EN = base.PARK_EN, PH = base.PARK_PHON, PIC = plain(base.HZPhon.PIC);
  const words = s => (s ? s.split(' ') : []);
  const fams = PH.rhymes.flatMap(([cls, ...list]) => list.map(f => ({ cls, words: words(f) })));
  const famOf = x => fams.find(f => f.words.includes(x));
  const rhymeFar = (a, b) => a.cls !== b.cls && !inGroup(PH.rhymeNear, a.cls, b.cls);
  const startOf = x => Object.keys(PH.starts).find(c => words(PH.starts[c]).includes(x));
  const cvcWords = Object.values(PH.cvc).flatMap(words);
  const phSet = id => PH.sets.find(x => 'e-' + x.id === id);
  const wholes = PH.compounds.flat().map(c => c.replace(' ', ''));
  const magic = PH.magic.map(words);
  /** 拼读的题：按题型各自验算。 */
  function checkPhonics(q, kind, what, id) {
    const others = (q.options || []).map(o => o.key).filter(k => k !== q.answer);
    const noClash = () => others.forEach(o => assert.ok(!inGroup(PH.clash, q.answer, o), `${q.key}: ${q.answer} 和 ${o} 不能同题`));
    if (kind === 'rhyme' || kind === 'same') {
      const of = kind === 'rhyme' ? famOf : x => ({ cls: startOf(x) });
      const far = kind === 'rhyme' ? rhymeFar : (a, b) => a.cls !== b.cls && !inGroup(PH.startAlike, a.cls, b.cls);
      assert.ok(q.readOptions && q.say === what && q.answer !== what && q.options.every(o => o.say === o.key), q.key);
      assert.ok(kind === 'rhyme' ? famOf(what) === famOf(q.answer) : startOf(what) === startOf(q.answer), `${what} 和 ${q.answer} 不是一组`);
      others.forEach(o => assert.ok(far(of(what), of(o)), `${what} 和干扰项 ${o} 太近`));
      assert.ok(far(of(others[0]), of(others[1])), `两个干扰项 ${others} 自己成了一对`);
      assert.deepEqual(q.after, [what, q.answer]);
    } else if (kind === 'last') {
      assert.equal(q.answer, what.slice(-1).toUpperCase());
      others.forEach(L => assert.ok(!(PH.LAST_AVOID[q.answer] || '').includes(L), `${what}: ${q.answer} 和 ${L} 结尾的音分不出来`));
      assert.equal(q.after, SAY.endsWith(what, q.answer));
    } else if (kind === 'pfind') {
      assert.ok(q.say === what && q.answer === what && q.options.length === 4);
      const from = phSet(id) ? words(phSet(id).words) : cvcWords;
      q.options.forEach(o => assert.ok(from.includes(o.key), o.key));
      others.forEach(o => assert.ok(!alikeWords(what, o), `听词找字：${what} 和 ${o} 听不清`));
    } else if (kind === 'mid') {
      assert.ok(q.answer === what[1] && q.say === what && /data-slot/.test(q.prompt));
      others.forEach(o => assert.ok(VOWEL.includes(o) && !inGroup(PH.vowelAlike, q.answer, o) && !words(PH.gapNot[what]).includes(o), `${what}: ${o}`));
    } else if (kind === 'phear' || kind === 'pread') {
      assert.equal(q.answer, what);
      q.options.forEach(o => assert.ok(PIC[o.key] && !/^c:/.test(PIC[o.key]), `${q.key}: ${o.key} 要有图，而且不是色块`));
      noClash();
    } else if (kind === 'pword') {
      assert.ok(q.answer === what && q.wide && q.cols === 2);
      noClash();
      others.forEach(o => assert.ok(!words(PH.picNot[what]).includes(o) && !words(PH.loose).includes(o), `看图找词：${what} 的图也可以说是 ${o}`));
    } else if (kind === 'chunk' || kind === 'team') {
      const set = phSet(id);
      assert.ok(/data-slot/.test(q.prompt) && q.say === what && q.after === what);
      if (kind === 'chunk') {
        assert.ok(words(set.groups[q.answer]).includes(what), `${what} 不在 ${q.answer} 那一组`);
        others.forEach(o => assert.ok(set.groups[o] && !inGroup(set.alike || [], q.answer, o) && !words(PH.gapNot[what]).includes(o), `${what}: ${q.answer} 和 ${o} 太像`));
      } else {
        assert.ok(set.teams.includes(q.answer) && what.includes(q.answer));
        others.forEach(o => assert.ok(PH.teamPool.includes(o) && !inGroup(PH.teamSame, q.answer, o) && !words(PH.gapNot[what]).includes(o), `${what}: ${q.answer} 和 ${o}`));
      }
      // 题面上剩下的字母 + 答案 = 这个词
      const rest = q.prompt.replace(/<div class="big-pic">.*?<\/div>/, '').replace(/<b class="slot" data-slot>\?<\/b>/, '_').replace(/<[^>]+>/g, '');
      assert.equal(rest.replace('_', q.answer), what, q.prompt);
    } else if (kind === 'pair') {
      const mine = magic.find(m => m.includes(what));
      const rest = magic.find(m => m.includes(others.find(o => !mine.includes(o))));
      assert.ok(q.answer === what && q.say === what && q.options.length === 4);
      assert.deepEqual(q.options.map(o => o.key).sort(), [...mine, ...rest].sort());
      const v = m => [...m[0]].find(c => VOWEL.includes(c));
      assert.notEqual(v(mine), v(rest), `两对词的元音要不一样：${mine} ${rest}`);
      // 也不能是容易听混的两个元音：o 和 u 算像，词尾的 t、d 又算像，cut 和 cod 放在一起就分不清了
      assert.ok(!inGroup(SOUND.vowel, v(mine), v(rest)), `两对词的元音听起来像：${mine} ${rest}`);
      assert.deepEqual(q.after, mine);
      if (phSet(id)) assert.ok(words(phSet(id).words).includes(mine[1]), `${id}: 对子 ${mine} 不是这一关的`);
    } else if (kind === 'plural') {
      const row = Object.values(PH.plurals).flat().concat(PH.irregular).map(words).find(r => r[0] === what);
      assert.ok(q.answer === row[1] && q.help === row[1] && q.options.length === 3 && q.options.every(o => row.includes(o.key)), q.key);
      assert.ok(q.prompt.split(PIC[what]).length - 1 >= 2, '图上不止一个');
    } else if (kind === 'comp') {
      const a = what.slice(0, what.length - q.answer.length);
      assert.ok(wholes.includes(what) && what === a + q.answer && q.help === what && q.prompt.includes(`${a} + `), q.key);
      others.forEach(o => assert.ok(!wholes.includes(a + o) && !words(PH.compoundNot[a]).includes(o), `${a} + ${o} 也是个词`));
    } else if (kind === 'short' || kind === 'long') {
      const side = kind === 'short' ? 1 : 0;
      const it = PH.contractions.find(c => c[0] === what);
      assert.ok(q.answer === it[side] && q.help === it[1 - side] && q.prompt.includes(it[1 - side]), q.key);
      q.options.forEach(o => assert.ok(PH.contractions.some(c => c[side] === o.key), o.key));
      assert.deepEqual(q.after, [...it]);
    }
  }
  /** 拼单词多给的两个字母：不能让孩子“拼得也有道理”。 */
  function checkSpare(q) {
    const w = q.answer, extra = q.tiles.slice();
    [...w].forEach(c => extra.splice(extra.indexOf(c), 1));
    assert.equal(extra.length, 2, `${w}: 多给 ${extra}`);
    const isCvc = cvcWords.includes(w);
    extra.forEach(c => {
      assert.ok(!w.includes(c), `${w}: ${c}`);
      if (VOWEL.includes(c)) assert.ok(isCvc && !inGroup(PH.vowelAlike, c, w[1]), `${w}: 多给了元音 ${c}`);
      else {
        [...w].forEach(x => assert.ok(!inGroup(PH.consAlike, c, x), `${w}: 多给的 ${c} 和 ${x} 听起来像`));
        if (isCvc) assert.ok(!(SOUND.stop.includes(w[2]) && SOUND.stop.includes(c)), `${w}: 词尾 ${w[2]} 和 ${c} 听不清`);
        else assert.ok(!'wyh'.includes(c) && !(c === 'f' && w.includes('ph')), `${w}: 多给了 ${c}`);
      }
    });
    assert.equal(extra.filter(c => VOWEL.includes(c)).length, isCvc ? 1 : 0, `${w}: 多给 ${extra}`);
  }
  for (const tier of ['grow', 'sprout']) {
    const w = open({}, D);
    w.HZR.setSetting('tier', tier);
    const setOf = id => EN.sets.find(s => 'e-' + s.id === id);
    for (const isl of w.HZEn.ISLANDS) for (const s of isl.skills) {
      const kinds = new Set();
      for (let i = 0; i < N / 5; i++) {
        const round = w.HZEn.round(s.id);
        assert.equal(round.length, 8, s.id);
        const keys = round.map(q => q.key);
        assert.ok(keys.every((k, n) => !n || k !== keys[n - 1]), `${s.id}: 相邻两题一样 ${keys}`);
        round.concat(w.HZEn.pick([s.id])).forEach(raw => {
          const q = plain(raw);
          checkShape(q, s.id);
          assert.equal(q.skill, s.id);
          const [kind, what] = q.key.split(/:(.*)/);
          kinds.add(kind);
          const others = (q.options || []).map(o => o.key).filter(k => k !== q.answer);
          checkPhonics(q, kind, what, s.id);
          if (kind === 'spell' || kind === 'pspell') { checkSpare(q); assert.ok(!RUDE.some(r => q.tiles.join('').includes(r)), `${q.key}: 字母块连着排出了 ${q.tiles.join('')}`); }
          if (kind === 'first') {
            assert.equal(q.answer, what[0].toUpperCase());
            assert.equal(q.after, SAY.letterWord(q.answer, what));
            others.forEach(L => assert.ok(!(EN.FIRST_AVOID[q.answer] || '').includes(L)
              && !inGroup(PH.startAlike, q.answer.toLowerCase(), L.toLowerCase()), `${what}: ${q.answer} 和 ${L} 开头的音分不出来`));
          }
          if (kind === 'case') {
            others.forEach(L => assert.ok(!(EN.CASE_AVOID[q.answer] || '').includes(L), `${q.answer} 和 ${L}`));
            q.options.forEach(o => assert.equal(o.html, o.key.toLowerCase()));
          }
          if (kind === 'abc') {
            // 字母单独成句：接在 letter 后面连着念的时候，E 和 A 听起来很像（用户反馈过“播的是 A，答案是 E”）
            assert.equal(q.say, `Find the letter. ${q.answer}.`);
            assert.ok(!(q.answer === 'E' ? others.includes('A') : q.answer === 'A' && others.includes('E')), 'A 和 E 不同时当选项');
            others.forEach(L => assert.ok(!EN.HEAR_ALIKE.some(g => g.includes(q.answer) && g.includes(L)), `${q.answer} 和 ${L} 的名字听起来像`));
          }
          if (['hear', 'read', 'word', 'spell'].includes(kind)) {
            const set = setOf(s.id);
            assert.ok(set.words.some(x => x[0] === what), `${what} 不在 ${s.id} 里`);
            (q.options || []).forEach(o => assert.ok(set.words.some(x => x[0] === o.key), '选项都来自同一组'));
            assert.equal(q.answer, what);
          }
          if (['read', 'word', 'sent', 'pread', 'pword', 'plural', 'comp', 'short', 'long'].includes(kind)) assert.ok(q.help && !q.say, `${q.key}: 自己读的题不能自动念出来`);
          if (['hear', 'sight', 'phear', 'pfind'].includes(kind)) assert.equal(q.say, q.answer);
          if (kind === 'sent') assert.ok(EN.sentences.some(g => g.items.some(it => it.t === what && it.a === q.answer)));
        });
      }
      if (setOf(s.id)) {
        if (tier === 'sprout') assert.deepEqual([...kinds], ['hear'], `${s.id}: 萌芽档（Pre-K）只出听词找图`);
        else assert.ok(['hear', 'read', 'word'].every(k => kinds.has(k)), `${s.id}: 成长档（K 年级）几种题型都要有 ${[...kinds]}`);
      }
      // 拼读的关卡：该有的题型都出过
      const set = phSet(s.id);
      const want = /^e-cvc-/.test(s.id) ? ['pfind', 'pread', 'pword', 'pspell'].concat(s.id === 'e-cvc-mix' ? ['mid'] : [])
        : set && set.noPic ? ['pfind', 'pair', 'pspell']
          : set ? [set.groups ? 'chunk' : set.teams ? 'team' : 'phear', 'phear', 'pread', 'pword', 'pspell'] : [];
      want.forEach(k => assert.ok(kinds.has(k), `${s.id}: 没出过 ${k}（出过 ${[...kinds]}）`));
      if (set && set.noPic) assert.deepEqual([...kinds].sort(), want.slice().sort(), `${s.id}: 没有图的一关不出要看图的题`);
    }
  }
});

test('英语：看图认词按年级出题——Pre-K 只听不读，K 年级起要读要拼；家长选的年级比年龄档位优先', () => {
  const kindsOf = w => {
    const kinds = new Set();
    for (let i = 0; i < 30; i++) w.HZEn.round('e-animals').concat(w.HZEn.pick(['e-food'])).forEach(q => kinds.add(q.key.split(':')[0]));
    return [...kinds].sort();
  };
  const w = open({}, D);
  w.HZR.setSetting('tier', 'sprout');
  assert.deepEqual(kindsOf(w), ['hear']);
  w.HZPark.setLevel('en', 'k');
  assert.deepEqual(kindsOf(w), ['hear', 'read', 'spell', 'word'], '萌芽档的孩子，家长选了 K 年级');
  w.HZR.setSetting('tier', 'grow');
  w.HZPark.setLevel('en', 'prek');
  assert.deepEqual(kindsOf(w), ['hear'], '成长档的孩子，家长选了 Pre-K');
  w.HZPark.setLevel('en', '');
  assert.deepEqual(kindsOf(w), ['hear', 'read', 'spell', 'word']);
});

test('英语：第一个字母和大小写的“不能同题”表两边对称', () => {
  const EN = base.PARK_EN;
  for (const table of [EN.FIRST_AVOID, EN.CASE_AVOID]) {
    Object.keys(table).forEach(a => [...table[a]].forEach(b => assert.ok((table[b] || '').includes(a), `${a} 避开 ${b}，${b} 也要避开 ${a}`)));
  }
  // apple、octopus、umbrella 开头都是短元音，和字母的名字不一样，听起来又都像“啊”：A、O、U 三个不放在同一题里
  for (const [a, b] of ['AO', 'AU', 'OU']) assert.ok(EN.FIRST_AVOID[a].includes(b), `${a} 和 ${b} 不同题`);
});

// 拼字母的那一排字母块是打乱的。cute 多给一个 n、cube 多给一个 m，就可能正好连着排出不雅的词：排出来了要重新打乱
const RUDE = ['fuc', 'fuk', 'cunt', 'cum', 'shit', 'tit', 'ass', 'sex', 'dick', 'cock', 'piss', 'fag', 'nig', 'poo', 'pee'];
test('英语：拼字母的字母块打乱以后，不连着排出不雅的词', () => {
  const { HZPhon, PARK_PHON } = open({}, D);
  assert.deepEqual(PARK_PHON.tilesNot.split(' ').sort(), RUDE.slice().sort());
  for (const w of ['cute', 'cube', 'tune', 'mule', 'cut', 'nut', 'duck', 'truck', 'six', 'sit', 'pet']) {
    for (let i = 0; i < 3000; i++) {
      const row = [...HZPhon.tiles(w)];
      assert.ok(!RUDE.some(r => row.join('').includes(r)), `${w}: ${row.join('')}`);
      assert.equal(row.length, w.length + 2);
      [...w].forEach(c => assert.ok(row.includes(c), `${w}: 少了 ${c}`));
    }
  }
  // 还是打乱的：不会为了躲开这些词就老是同一个排法
  assert.ok(new Set(Array.from({ length: 200 }, () => HZPhon.tiles('cute').join(''))).size > 50);
});

// ---------- 十万个为什么 ----------
test('十万个为什么：40 个问题，每类至少 6 个，每个 3–4 页，小问题三个不同的选项', () => {
  const W = base.PARK_WHY;
  assert.equal(W.items.length, 40);
  assert.equal(new Set(W.items.map(it => it.id)).size, 40);
  assert.equal(new Set(W.items.map(it => it.q)).size, 40);
  const cats = W.cats.map(c => c.id);
  assert.equal(cats.length, 6);
  cats.forEach(c => assert.ok(W.items.filter(it => it.cat === c).length >= 6, c));
  W.items.forEach(it => {
    assert.ok(cats.includes(it.cat), it.id);
    assert.ok(it.pages.length >= 3 && it.pages.length <= 4, `${it.id}: ${it.pages.length} 页`);
    it.pages.forEach(p => {
      assert.ok(p.pic && p.t.length >= 8 && p.t.length <= 45, `${it.id}: 一页的字数 ${p.t.length}`);
      assert.ok(/[。！？]$/.test(p.t) || /，$/.test(p.t), `${it.id}: 「${p.t}」结尾`);
    });
    assert.equal(it.quiz.o.length, 3, it.id);
    assert.equal(new Set(it.quiz.o.map(o => o.t)).size, 3, `${it.id}: 选项文字重复`);
    assert.equal(new Set(it.quiz.o.map(o => o.pic)).size, 3, `${it.id}: 选项的图重复`);
    it.quiz.o.forEach(o => assert.ok(o.t.length <= 16, `${it.id}: 选项太长「${o.t}」`));
    // 出成题目：正确答案是原来的第一项，三个选项逐个朗读
    for (let i = 0; i < 10; i++) {
      const q = plain(base.HZWhy.quizOf(it, SAY.fixed.whyQuiz));
      checkShape({ ...q, options: q.options }, it.id);
      assert.equal(q.options.find(o => o.key === q.answer).say, it.quiz.o[0].t);
      assert.ok(q.readOptions && q.options.every(o => TEXTS.has(o.say)));
    }
  });
});

test('十万个为什么：下一个新问题先挑知识卡最少的那一类', () => {
  const w = open({}, D);
  const first = w.HZWhy.nextNew();
  assert.equal(first.id, w.PARK_WHY.items[0].id);
  w.HZPark.learnCard(first.id);
  assert.notEqual(w.HZWhy.nextNew().cat, first.cat, '换一类');
  w.PARK_WHY.items.forEach(it => w.HZPark.learnCard(it.id));
  assert.equal(w.HZWhy.nextNew(), null);
});

// ---------- 朗读文本和录音 ----------
test('朗读文本：中文和英语不混在一条里（各用各的声音），数字都写成汉字', () => {
  let en = 0;
  TEXTS.forEach(t => {
    if (HANZI.test(t)) assert.ok(!/[A-Za-z0-9]/.test(t), `中文句子里有字母或数字：「${t}」`);
    else { en++; assert.ok(/[A-Za-z]/.test(t) && /^[A-Za-z ,.'!?-]+$/.test(t), `不含汉字的文本只能是英语：「${t}」`); }
  });
  assert.ok(en >= 200, `英语文本 ${en} 条`);
  // 汉字园原有的文本全部含汉字：给不含汉字的文本换声音不会动到老录音
  base.HANZI_SAY.all(base.HANZI_THEMES, base.HANZI_TIPS, base.HANZI_READS).forEach(t => assert.ok(HANZI.test(t), t));
  for (let n = 0; n <= 100; n++) assert.equal(SAY.numZh(n), zh(n), `${n} 的读法`);
});

test('新园所有要朗读的文本都有录音', () => {
  const missing = [...TEXTS].filter(t => !Object.prototype.hasOwnProperty.call(base.HANZI_AUDIO, t));
  assert.deepEqual(missing.slice(0, 10), [], `还有 ${missing.length} 条没有录音，运行 python tools/make-audio.py`);
});

// ---------- 表情 ----------
// 旧 iPad（iOS 12）的系统表情只到 2018 年那一批（Emoji 11），更新的在上面是一个方框。下面是 2019 年以后才有的表情所在的码位
const NEWER = [[0x1F6D5, 0x1F6D7], [0x1F6DC, 0x1F6DF], [0x1F6FA, 0x1F6FC], [0x1F7E0, 0x1F7EB], [0x1F7F0, 0x1F7F0], [0x1F90C, 0x1F90F],
  [0x1F93F, 0x1F93F], [0x1F971, 0x1F972], [0x1F977, 0x1F979], [0x1F97B, 0x1F97B], [0x1F9A3, 0x1F9AF], [0x1F9BA, 0x1F9BF], [0x1F9C3, 0x1F9CF],
  [0x1FA70, 0x1FAFF]];
// 用连接符拼起来的表情，新旧看不出来，要一个个查。这几个查过，2018 年以前就有
const OLD_JOINED = ['👨‍👩‍👧', '👩‍🏫', '👩‍🍳'];
test('旧 iPad 不认的新表情：内容里用到的都有随程序带的图（js/emo.js），样式表里不用', () => {
  const w = {};
  w.window = w;
  vm.createContext(w);
  vm.runInContext(src('emo'), w, { filename: 'emo.js' }); // 没有页面的时候它只交出图，不做别的
  const pics = plain(w.HZ_EMO.pics);
  const JOINED = /\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)+/gu;
  const newer = ch => NEWER.some(([a, b]) => ch.codePointAt(0) >= a && ch.codePointAt(0) <= b);
  const used = file => {
    const text = readFileSync(path.join(root, file), 'utf8');
    return [...(text.match(JOINED) || []).filter(x => !OLD_JOINED.includes(x)), ...[...text.replace(JOINED, '')].filter(newer)];
  };
  const content = readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js') && !['emo.js', 'audio-manifest.js', 'stroke-data.js'].includes(f))
    .map(f => 'js/' + f).concat(['index.html']);
  const missing = new Set();
  content.forEach(f => used(f).forEach(e => { if (!pics[e]) missing.add(`${f} ${e}`); }));
  assert.deepEqual([...missing], [], '这些表情旧 iPad 不认：加到 tools/make-emo.mjs 的 LIST 里重新生成，或者换一个 2018 年以前就有的');
  // 肤色修饰符跟在表情后面，换图的时候会被拆开
  content.forEach(f => assert.ok(!/\p{Emoji_Modifier}/u.test(readFileSync(path.join(root, f), 'utf8')), `${f}: 不要用带肤色的表情`));
  // 样式表里的字（content: "…"）不经过换图，所以那里一个新表情都不能有
  readdirSync(path.join(root, 'css')).forEach(f => assert.deepEqual(used('css/' + f), [], `css/${f}`));
  // 图是下载来的、又直接放进页面：只能是形状和颜色，不能有别的标签、属性、链接
  const SHAPE = /<(?:path|circle|ellipse|rect|polygon|g)(?: (?:fill|d|cx|cy|r|rx|ry|x|y|width|height|transform|opacity|points|fill-opacity|fill-rule|clip-rule)="[-#\w.,\s()]*")*\/?>|<\/g>/g;
  for (const [emoji, svg] of Object.entries(pics)) {
    const HEAD = '<svg viewBox="0 0 36 36">', TAIL = '</svg>';
    assert.ok(svg.startsWith(HEAD) && svg.endsWith(TAIL), `${emoji}: 开头结尾`);
    assert.equal(svg.slice(HEAD.length, -TAIL.length).replace(SHAPE, ''), '', `${emoji}: 有形状以外的东西`);
    assert.ok(!svg.includes("'") && !svg.includes('\\'), `${emoji}: 有引号或反斜杠`);
  }
  // 页面上第一个加载：别的脚本画出内容之前它就要盯着了
  assert.match(readFileSync(path.join(root, 'index.html'), 'utf8'), /<body>[^]*?<script src="js\/emo\.js"><\/script>\s*<script src="vendor\//);
});
