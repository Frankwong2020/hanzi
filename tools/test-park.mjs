// 数学园、英语园、十万个为什么的自测：node --test tools/test-park.mjs
// 不开浏览器：用假的 window / localStorage / 时钟加载程序，检查
//   · 存档读写和坏数据、星星、小岛开没开、知识卡隔几天再问、今日推荐
//   · 数学每个关卡随机出几百道题，按题目带的 check 独立验算，选项不重复、恰好一个对
//   · 英语和“为什么”的内容：一题不能有两个说得通的答案
//   · 所有要朗读的文本都有录音，中文和英语不混在一条里
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = f => readFileSync(path.join(root, 'js', f + '.js'), 'utf8');
const FILES = ['stroke-data', 'data', 'tips', 'reads', 'say', 'audio-manifest', 'profiles', 'schedule', 'core', 'log', 'rewards', 'games',
  'review', 'reading', 'park-say', 'quiz', 'park', 'math-gen', 'math', 'english-data', 'english', 'why-data', 'why'];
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
  for (const bad of [null, 7, 'x', [], [1, 2]]) assert.deepEqual(plain(base.HZPark._read(bad)).math, { skills: {}, keys: {} });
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
  assert.deepEqual(opened(HZEn.cfg), [true, true, true, true], '成长档英语全开');
  w.HZR.setSetting('tier', 'sprout');
  assert.deepEqual(opened(HZMath.cfg), [true, true, false, false, false, false], '萌芽档数学开 2 个岛');
  assert.deepEqual(opened(HZEn.cfg), [true, true, false, false], '萌芽档英语开 2 个岛');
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
  assert.deepEqual(opened(HZEn.cfg), [true, true, true, false]);
  // 家长全部打开 / 恢复
  HZPark.setOpenAll(true);
  assert.ok(opened(HZMath.cfg).every(Boolean) && opened(HZEn.cfg).every(Boolean));
  assert.equal(open(store, D).HZPark.openAll(), true, '开关存进存档');
  HZPark.setOpenAll(false);
  assert.equal(HZPark.isOpen(HZMath.cfg, 5), false);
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
  [q.rule, q.after, q.help, ...[].concat(q.say || [])].filter(Boolean).forEach(t => assert.ok(TEXTS.has(t), `${where} ${q.key}: 「${t}」不在录音文本里`));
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
  // 这些词单念会被读成别的音或别的意思，不能用
  const risky = ['read', 'live', 'wind', 'close', 'tear', 'bow', 'lead', 'a', 'the'];
  allWords.forEach(w => assert.ok(!risky.includes(w), w));
  EN.sentences.forEach(g => {
    assert.equal(g.items.length, 8, g.id);
    g.items.forEach(it => {
      assert.equal(new Set([it.a, ...it.o]).size, 4, `${it.t}: 四幅图要各不相同`);
      assert.ok(/^[A-Z][A-Za-z ,.']+[.!?]$/.test(it.t), it.t);
    });
  });
  const sents = EN.sentences.flatMap(g => g.items.map(it => it.t));
  assert.equal(new Set(sents).size, sents.length);
});

test('英语：每个关卡随机出题，两个年龄档位都查；听不出区别的字母不同时当选项', () => {
  const EN = base.PARK_EN;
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
          if (kind === 'first') others.forEach(L => assert.ok(!(EN.FIRST_AVOID[q.answer] || '').includes(L), `${q.answer} 和 ${L} 开头的音分不出来`));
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
          if (kind === 'read' || kind === 'word' || kind === 'sent') assert.ok(q.help && !q.say, `${q.key}: 自己读的题不能自动念出来`);
          if (kind === 'hear' || kind === 'sight') assert.equal(q.say, q.answer);
          if (kind === 'sent') assert.ok(EN.sentences.some(g => g.items.some(it => it.t === what && it.a === q.answer)));
        });
      }
      if (setOf(s.id)) {
        if (tier === 'sprout') assert.deepEqual([...kinds], ['hear'], `${s.id}: 萌芽档只出听词找图`);
        else assert.ok(['hear', 'read', 'word'].every(k => kinds.has(k)), `${s.id}: 成长档几种题型都要有 ${[...kinds]}`);
      }
    }
  }
});

test('英语：第一个字母和大小写的“不能同题”表两边对称', () => {
  const EN = base.PARK_EN;
  for (const table of [EN.FIRST_AVOID, EN.CASE_AVOID]) {
    Object.keys(table).forEach(a => [...table[a]].forEach(b => assert.ok((table[b] || '').includes(a), `${a} 避开 ${b}，${b} 也要避开 ${a}`)));
  }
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
