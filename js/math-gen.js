// 数学园出题。全是纯函数：每个关卡一个出题函数，返回一道题（格式见 js/quiz.js 开头）。
// 不碰页面和存档，所以 tools/test-park.mjs 可以直接加载它，大批量检查答案对不对、选项重不重复。
// 每道题带 check 字段（算式或数量），自测用它独立验算，不依赖出题函数自己算的答案。
(function () {
  'use strict';
  const SAY = window.PARK_SAY;
  const S = SAY.fixed;
  const rnd = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
  const pick = list => list[Math.floor(Math.random() * list.length)];
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  const THINGS = ['🍎', '🐟', '⭐', '🚗', '🐶', '🌸', '🎈', '🍪', '🐥', '⚽', '🍓', '🐞'];

  // ---------- 题面零件 ----------
  /** n 个小图，5 个一行；gone 是最后几个被划掉的。超过 10 个时分成“十个一组”。--n5 / --n3 是一行 5 个、一行 3 个时的列数（放进选项格子里时用）。 */
  function things(n, e, gone) {
    const cell = i => `<i${i >= n - (gone || 0) ? ' class="gone"' : ''}>${e}</i>`;
    const block = (from, to) => `<span class="things" style="--n5:${Math.min(5, to - from)};--n3:${Math.min(3, to - from)}">${Array.from({ length: to - from }, (_, i) => cell(from + i)).join('')}</span>`;
    return n <= 10 ? block(0, n) : `<span class="thing-rows">${block(0, 10)}${block(10, n)}</span>`;
  }
  const slot = '<b class="slot" data-slot>?</b>';
  const eq = (text, cls) => `<div class="eq${cls ? ' ' + cls : ''}">${text}</div>`;

  /** 数字选项：正确答案加 3 个接近的数（都在 lo..hi 里、不重复），从小到大排。 */
  function numOptions(ans, lo, hi, extra) {
    const cand = shuffle((extra || []).concat([ans - 1, ans + 1])).concat(shuffle([ans - 2, ans + 2]), shuffle([ans - 3, ans + 3, ans + 10, ans - 10]));
    const out = [];
    for (const c of cand) {
      if (out.length >= 3) break;
      if (Number.isInteger(c) && c !== ans && c >= lo && c <= hi && !out.includes(c)) out.push(c);
    }
    for (let c = lo; out.length < 3 && c <= hi; c++) if (c !== ans && !out.includes(c)) out.push(c);
    return [ans, ...out].sort((a, b) => a - b).map(n => ({ key: n, html: String(n), cls: 'num' }));
  }
  const choice = (o, ans, lo, hi, extra) => Object.assign(o, { answer: ans, options: numOptions(ans, lo, hi, extra) });
  const pad = (o, ans) => Object.assign(o, { type: 'pad', answer: ans });

  // ---------- 数一数 ----------
  function count(lo, hi) {
    const n = rnd(lo, hi), e = pick(THINGS);
    return choice({ key: `count:${n}`, prompt: things(n, e), rule: S.count, hint: '数一数，有几个？', check: { count: n } },
      n, Math.max(1, lo - 1), hi + 1);
  }
  function hear(lo, hi) {
    const n = rnd(lo, hi);
    const swap = n >= 10 && n < 100 ? (n % 10) * 10 + Math.floor(n / 10) : -1; // 十七 ↔ 七十一
    return choice({ key: `hear:${n}`, say: SAY.hear(n), rule: S.hearNum, hint: '听一听，是哪个数字？', check: { hear: n } }, n, lo, hi, [swap, n + 10, n - 10]);
  }
  /** 三堆里哪一堆最多 / 最少。三个选项，免得二选一靠猜。 */
  function most() {
    const least = Math.random() < 0.4;
    const counts = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 3);
    const e = pick(THINGS);
    return {
      key: `most:${least}:${counts.slice().sort().join()}`, rule: least ? S.less : S.more, hint: least ? '哪一堆最少？' : '哪一堆最多？',
      cols: 3, wide: true, options: counts.map(n => ({ key: n, html: things(n, e), cls: 'group' })),
      answer: least ? Math.min(...counts) : Math.max(...counts), check: { pickFrom: counts, least }
    };
  }
  /** 接着数：给三个数，问下一个。step 可以是负数（倒着数）或 2、5、10（跳着数）。 */
  function next(lo, hi, steps) {
    const step = pick(steps);
    const span = Math.abs(step) * 3;
    const a = step > 0 ? lo + step * rnd(0, Math.floor((hi - lo - span) / step)) : rnd(lo + span, hi);
    const ans = a + step * 3;
    const seq = [0, 1, 2].map(i => `<b>${a + step * i}</b>`).join('') + slot;
    return choice({ key: `next:${a}:${step}`, prompt: `<div class="seq">${seq}</div>`, rule: step === 1 ? S.next : step === -1 ? S.back : S.skip,
      hint: step === 1 ? '下一个是几？' : step === -1 ? '倒着数，下一个是几？' : '找规律，下一个数是几？', check: { seq: [a, step] } },
    ans, Math.max(0, lo - 1), hi + 10, [ans + step, ans - step]);
  }

  // ---------- 加减 ----------
  function addPic(max) {
    const a = rnd(1, max - 1), b = rnd(1, max - a), e = pick(THINGS);
    return choice({ key: `addpic:${a}+${b}`, rule: S.addPic, hint: '合起来，一共有几个？', check: { op: '+', a, b },
      prompt: `<div class="pic-eq">${things(a, e)}<span class="op">+</span>${things(b, e)}</div>${eq(`${a} + ${b} = ${slot}`)}` },
    a + b, 1, max + 1);
  }
  function subPic(max) {
    const a = rnd(2, max), b = rnd(1, a), e = pick(THINGS);
    return choice({ key: `subpic:${a}-${b}`, rule: S.subPic, hint: '还剩几个？', check: { op: '-', a, b },
      prompt: `<div class="pic-eq">${things(a, e, b)}</div>${eq(`${a} − ${b} = ${slot}`)}` },
    a - b, 0, max);
  }
  function bond10() {
    const a = rnd(1, 9);
    const frame = Array.from({ length: 10 }, (_, i) => `<i${i < a ? ' class="on"' : ''}></i>`).join('');
    return choice({ key: `bond:${a}`, rule: S.bond, hint: '再添上几个，就凑成十个？', check: { op: 'miss+', a, c: 10 },
      prompt: `<div class="frame10">${frame}</div>${eq(`${a} + ${slot} = 10`)}` },
    10 - a, 1, 9);
  }
  /** 一道算式题。how: 'choice' 时给 4 个选项，'pad' 用数字键盘。 */
  function calc(op, a, b, how, hi) {
    const sign = { '+': '+', '-': '−', '×': '×' }[op];
    const ans = op === '+' ? a + b : op === '-' ? a - b : a * b;
    const o = { key: `calc:${a}${op}${b}`, rule: S.calc, prompt: eq(`${a} ${sign} ${b} = ${slot}`, 'big'), check: { op, a, b } };
    return how === 'pad' ? pad(o, ans) : choice(o, ans, 0, hi, op === '×' ? [ans + a, ans - a, ans + b, ans - b] : [ans + 10, ans - 10]);
  }
  const add10 = () => { const a = rnd(1, 9); return calc('+', a, rnd(1, 10 - a), 'choice', 10); };
  const sub10 = () => { const a = rnd(2, 10); return calc('-', a, rnd(1, a), 'choice', 10); };
  const add20 = () => { const a = rnd(2, 9); return calc('+', a, rnd(11 - a, 9), 'pad'); };           // 进位：和是 11–18
  const sub20 = () => { const a = rnd(11, 18); return calc('-', a, rnd(a - 9, 9), 'pad'); };           // 退位：差是 2–9
  const anyAdd20 = () => { const a = rnd(2, 17); return calc('+', a, rnd(2, 19 - a), 'pad'); };
  const anySub20 = () => { const a = rnd(6, 20); return calc('-', a, rnd(2, a - 1), 'pad'); };
  function miss20() {
    const a = rnd(2, 11), x = rnd(2, 9), c = a + x; // 和不超过 20
    const plus = Math.random() < 0.6;
    return pad({ key: `miss:${plus}:${a}:${c}`, rule: S.miss, check: { op: plus ? 'miss+' : 'miss-', a, c },
      prompt: eq(plus ? `${a} + ${slot} = ${c}` : `${c} − ${slot} = ${a}`, 'big') }, x);
  }
  const tens = () => {
    if (Math.random() < 0.5) { const a = rnd(1, 9); return calc('+', a * 10, rnd(1, 10 - a) * 10, 'choice', 100); }
    const a = rnd(2, 9);
    return calc('-', a * 10, rnd(1, a - 1) * 10, 'choice', 100);
  };
  const add2a = () => { const a = rnd(11, 89), b = rnd(2, 9); return calc('+', a, Math.min(b, 99 - a), 'pad'); };
  const add2b = () => { const a = rnd(11, 78); return calc('+', a, rnd(11, 99 - a), 'pad'); };
  const sub2 = () => { const a = rnd(21, 99); return calc('-', a, Math.random() < 0.5 ? rnd(2, 9) : rnd(11, a - 10), 'pad'); };

  // ---------- 比大小、十位和个位 ----------
  function compare(lo, hi) {
    const small = Math.random() < 0.4;
    const a = rnd(lo, hi);
    const near = [a + 1, a - 1, a + 10, a - 10, (a % 10) * 10 + Math.floor(a / 10)].filter(n => n >= lo && n <= hi && n !== a);
    const set = [a];
    shuffle(near).concat(shuffle(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i))).forEach(n => {
      if (set.length < 3 && !set.includes(n)) set.push(n);
    });
    const nums = shuffle(set);
    return {
      key: `cmp:${small}:${nums.slice().sort().join()}`, rule: small ? S.smaller : S.bigger, hint: small ? '哪个数最小？' : '哪个数最大？',
      cols: 3, options: nums.map(n => ({ key: n, html: String(n), cls: 'num' })),
      answer: small ? Math.min(...nums) : Math.max(...nums), check: { pickFrom: nums, least: small }
    };
  }
  function place() {
    const t = rnd(1, 9), o = rnd(0, 9), n = t * 10 + o;
    const rods = Array(t).fill('<i class="rod"></i>').join(''), units = Array(o).fill('<i class="unit"></i>').join('');
    return choice({ key: `place:${n}`, rule: S.place, hint: '这是多少？', check: { count: n },
      prompt: `<div class="place"><span class="rods">${rods}</span><span class="units">${units}</span></div>` },
    n, 10, 99, [o * 10 + t, t + o, n + 10, n - 10]);
  }

  // ---------- 图形、规律、钟表 ----------
  const COLORS = ['#ef5350', '#42a5f5', '#66bb6a', '#ffa726', '#ab47bc', '#26a69a'];
  const star = (() => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 19 : 46, a = Math.PI * (i / 5 - 0.5);
      pts.push(`${(50 + r * Math.cos(a)).toFixed(1)},${(53 + r * Math.sin(a)).toFixed(1)}`);
    }
    return `<polygon points="${pts.join(' ')}"/>`;
  })();
  const SHAPE_SVG = {
    圆形: '<circle cx="50" cy="50" r="42"/>',
    三角形: '<polygon points="50,8 94,90 6,90"/>',
    正方形: '<rect x="12" y="12" width="76" height="76"/>',
    长方形: '<rect x="3" y="30" width="94" height="40"/>',
    五角星: star,
    心形: '<path d="M50 90 C 8 60 0 34 22 19 C 36 10 50 20 50 32 C 50 20 64 10 78 19 C 100 34 92 60 50 90 Z"/>',
    菱形: '<polygon points="50,3 80,50 50,97 20,50"/>',
    椭圆形: '<ellipse cx="50" cy="50" rx="47" ry="27"/>'
  };
  // 正方形也是长方形、也是菱形；圆也算一种椭圆。问右边的图形时，左边的不能出现在选项里（否则一题两解）
  const SHAPE_AVOID = { 长方形: ['正方形'], 菱形: ['正方形'], 椭圆形: ['圆形'] };
  const shapeSvg = (name, color) => `<svg class="shape" viewBox="0 0 100 100" fill="${color}" aria-hidden="true">${SHAPE_SVG[name]}</svg>`;
  function shape() {
    const name = pick(SAY.SHAPES);
    const others = shuffle(SAY.SHAPES.filter(s => s !== name && !(SHAPE_AVOID[name] || []).includes(s))).slice(0, 3);
    const colors = shuffle(COLORS);
    return {
      key: `shape:${name}`, say: SAY.shape(name), rule: S.hearShape, hint: `哪个是${name}？`, cols: 4,
      options: shuffle([name, ...others]).map((s, i) => ({ key: s, html: shapeSvg(s, colors[i]), cls: 'pic-option' })),
      answer: name, check: { shape: name }
    };
  }
  const PATTERN_THINGS = ['🔴', '🔵', '⭐', '🌙', '🍎', '🍌', '🐱', '🐶', '🌸', '🍀'];
  const UNITS = [[0, 1], [0, 0, 1], [0, 1, 1], [0, 1, 2]];
  /** 找规律：至少给出两个完整的循环，再问下一个。 */
  function pattern() {
    const unit = pick(UNITS), set = shuffle(PATTERN_THINGS).slice(0, 4);
    const kinds = Math.max(...unit) + 1;
    const len = unit.length * 2 + rnd(0, unit.length - 1);
    const seq = Array.from({ length: len }, (_, i) => set[unit[i % unit.length]]);
    const ans = set[unit[len % unit.length]];
    return {
      key: `pattern:${unit.join('')}:${len}:${set.slice(0, kinds).join('')}`, rule: S.pattern, hint: '接下来是哪一个？',
      prompt: `<div class="pattern">${seq.map(e => `<i>${e}</i>`).join('')}<b class="slot" data-slot>?</b></div>`,
      cols: kinds + 1, options: shuffle(set.slice(0, kinds + 1)).map(e => ({ key: e, html: e, cls: 'pic-option' })),
      answer: ans, check: { pattern: seq, unit: unit.length }
    };
  }
  function clockSvg(h, half) {
    const hand = (deg, len, w) => {
      const r = deg * Math.PI / 180;
      return `<line x1="50" y1="50" x2="${(50 + len * Math.sin(r)).toFixed(1)}" y2="${(50 - len * Math.cos(r)).toFixed(1)}" stroke-width="${w}"/>`;
    };
    const nums = Array.from({ length: 12 }, (_, i) => {
      const r = (i + 1) * Math.PI / 6;
      return `<text x="${(50 + 37 * Math.sin(r)).toFixed(1)}" y="${(50 - 37 * Math.cos(r) + 3.6).toFixed(1)}">${i + 1}</text>`;
    }).join('');
    return `<svg class="clock" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"/>${nums}
      <g class="hands">${hand((h % 12 + (half ? 0.5 : 0)) * 30, 22, 4.5)}${hand(half ? 180 : 0, 33, 2.6)}</g><circle class="pin" cx="50" cy="50" r="3"/></svg>`;
  }
  function clock(half) {
    const h = rnd(1, 12), mm = half ? '30' : '00';
    const wrap = n => ((n - 1 + 12) % 12) + 1;
    const text = (hh, m) => `${hh}:${m}`;
    const ans = text(h, mm);
    // 半点时，时针在两个数中间，最常见的错是读成下一个小时；也有人把分针指的 6 当成小时
    const cand = half ? [text(wrap(h + 1), '30'), text(h, '00'), text(wrap(h - 1), '30'), text(6, '00'), text(wrap(h + 1), '00')]
      : [text(wrap(h + 1), '00'), text(wrap(h - 1), '00'), text(h, '30'), text(wrap(h + 6), '00'), text(12, '30')];
    const others = [];
    cand.forEach(c => { if (others.length < 3 && c !== ans && !others.includes(c)) others.push(c); });
    return {
      key: `clock:${ans}`, rule: S.clock, hint: '现在是几点？', prompt: clockSvg(h, half),
      options: shuffle([ans, ...others]).map(t => ({ key: t, html: t, cls: 'txt' })), answer: ans, check: { clock: [h, half ? 30 : 0] }
    };
  }

  // ---------- 乘法 ----------
  function groups() {
    const g = rnd(2, 5), k = rnd(2, 5), e = pick(THINGS);
    const boxes = Array(g).fill(`<span class="group-box">${things(k, e)}</span>`).join('');
    return choice({ key: `groups:${g}x${k}`, rule: S.groups, hint: `${g} 个 ${k}，一共是多少？`, check: { op: '×', a: g, b: k },
      prompt: `<div class="group-row">${boxes}</div>${eq(`${g} × ${k} = ${slot}`)}` },
    g * k, 2, 30, [g + k, g * k + k, g * k - k, g * k + g]);
  }
  function times(firsts, lo, hi) {
    const a = pick(firsts), b = rnd(lo, hi);
    return Math.random() < 0.5 ? calc('×', a, b, 'pad') : calc('×', b, a, 'pad');
  }

  // ---------- 听故事算一算（整句录音，数字写成汉字，免得“2只”读成“二只”） ----------
  const STORIES = {
    add: [
      ['🌳🐦', '树上有三只小鸟，又飞来两只。现在树上一共有几只小鸟？', 5],
      ['🍎', '小明有四个苹果，妈妈又给了他三个。小明现在有几个苹果？', 7],
      ['🦆', '池塘里有五只小鸭子，又游来四只。池塘里现在有几只小鸭子？', 9],
      ['🍪', '盘子里有两块饼干，姐姐又放进去六块。盘子里一共有几块饼干？', 8],
      ['🐰', '草地上有六只小兔子，又跑来一只。草地上现在有几只小兔子？', 7],
      ['🌸', '小红画了三朵红花，又画了三朵黄花。她一共画了几朵花？', 6],
      ['🚌', '车上有五个人，到站又上来五个人。车上现在有几个人？', 10],
      ['🚗', '弟弟有一辆小汽车，生日那天又收到四辆。弟弟现在有几辆小汽车？', 5],
      ['🐟', '鱼缸里有四条红鱼和四条黑鱼。鱼缸里一共有几条鱼？', 8],
      ['🍁', '妹妹捡了七片树叶，哥哥捡了两片。他们一共捡了几片树叶？', 9]
    ],
    sub: [
      ['🌳🐦', '树上有八只小鸟，飞走了三只。树上还剩几只小鸟？', 5],
      ['🍓', '盘子里有六个草莓，小明吃了两个。盘子里还剩几个草莓？', 4],
      ['🥚', '妈妈买了十个鸡蛋，做饭用了四个。还剩几个鸡蛋？', 6],
      ['🚗', '停车场有七辆车，开走了五辆。停车场还剩几辆车？', 2],
      ['🎈', '小红有九个气球，飞走了一个。小红还有几个气球？', 8],
      ['🐸', '池塘里有五只青蛙，五只都跳走了。池塘里还剩几只青蛙？', 0],
      ['🍬', '桌子上有十块糖，弟弟拿走了三块。桌子上还剩几块糖？', 7],
      ['🌷', '花园里开了六朵花，小兔子摘了一朵。花园里还剩几朵花？', 5],
      ['📚', '书架上有八本书，哥哥借走了四本。书架上还剩几本书？', 4],
      ['🐱🐟', '小猫钓了七条鱼，吃掉了两条。小猫还剩几条鱼？', 5]
    ],
    mix: [
      ['🌟', '哥哥有九张贴纸，弟弟有六张。哥哥比弟弟多几张？', 3],
      ['🍬', '小明有五颗糖，小红比他多两颗。小红有几颗糖？', 7],
      ['🍎🍊', '妈妈买了八个苹果和七个橘子。一共买了多少个水果？', 15],
      ['🏫', '班上有十二个小朋友，今天有两个没来。今天来了几个小朋友？', 10],
      ['🐶', '一只小狗有四条腿。两只小狗一共有几条腿？', 8],
      ['🖍️', '一盒彩笔有十支，妹妹弄丢了三支，妈妈又买来一支。现在有几支彩笔？', 8],
      ['🐥🐰', '小鸡有两条腿，小兔子有四条腿。一只小鸡和一只小兔子，一共有几条腿？', 6],
      ['📅', '一个星期有七天。两个星期一共有几天？', 14],
      ['🎂', '姐姐今年九岁，弟弟比姐姐小四岁。弟弟今年几岁？', 5],
      ['🍑🐒', '树上有十五个桃子，小猴子摘了六个。树上还剩几个桃子？', 9]
    ]
  };
  function story(kind) {
    const i = rnd(0, STORIES[kind].length - 1);
    const [pic, text, ans] = STORIES[kind][i];
    return choice({ key: `story:${kind}:${i}`, rule: S.story, say: text, check: { story: [kind, i] },
      prompt: `<div class="story-pic">${pic}</div><p class="story kai">${text}</p>` }, ans, 0, 20);
  }

  // ---------- 小岛和关卡 ----------
  const k = (id, name, icon, gen) => ({ id: 'm-' + id, name, icon, gen });
  const ISLANDS = [
    { id: 'count', name: '数一数', icon: '🔢', skills: [
      k('count5', '数到 5', '🖐️', () => count(1, 5)),
      k('count10', '数到 10', '🔟', () => count(4, 10)),
      k('hear10', '听数找数字', '👂', () => hear(0, 10)),
      k('most', '比多少', '⚖️', most),
      k('next10', '接着数', '➡️', () => next(0, 10, [1])),
      k('count20', '数到 20', '🧮', () => count(11, 20)),
      k('hear20', '听数找数字（到 20）', '👂', () => hear(10, 20))
    ] },
    { id: 'shape', name: '图形和规律', icon: '🔷', skills: [
      k('shape', '认图形', '🔺', shape),
      k('pattern', '找规律', '🔁', pattern),
      k('back10', '倒着数', '⬅️', () => next(0, 12, [-1])),
      k('clock1', '认钟表（整点）', '🕒', () => clock(false))
    ] },
    { id: 'ten', name: '10 以内加减', icon: '➕', skills: [
      k('addpic5', '合起来（5 以内）', '🍎', () => addPic(5)),
      k('addpic10', '看图做加法', '➕', () => addPic(10)),
      k('subpic10', '看图做减法', '➖', () => subPic(10)),
      k('bond10', '凑十', '🤝', bond10),
      k('add10', '加法', '➕', add10),
      k('sub10', '减法', '➖', sub10),
      k('mix10', '加减混合', '🔀', () => (Math.random() < 0.5 ? add10() : sub10())),
      k('story-add', '加法故事', '📖', () => story('add')),
      k('story-sub', '减法故事', '📖', () => story('sub'))
    ] },
    { id: 'twenty', name: '20 以内', icon: '🧮', skills: [
      k('cmp20', '比大小', '⚖️', () => compare(0, 20)),
      k('add20', '进位加法', '➕', add20),
      k('sub20', '退位减法', '➖', sub20),
      k('miss20', '填空', '❓', miss20),
      k('mix20', '加减混合', '🔀', () => (Math.random() < 0.5 ? anyAdd20() : anySub20())),
      k('clock2', '认钟表（半点）', '🕧', () => clock(true)),
      k('story-mix', '动脑筋故事', '📖', () => story('mix'))
    ] },
    { id: 'hundred', name: '100 以内', icon: '💯', skills: [
      k('hear100', '听数找数字（到 100）', '👂', () => hear(21, 100)),
      k('place', '十位和个位', '🧱', place),
      k('skip', '跳着数', '🦘', () => next(0, 100, [2, 5, 10])),
      k('cmp100', '比大小', '⚖️', () => compare(10, 99)),
      k('tens', '整十加减', '🔟', tens),
      k('add2a', '两位数加一位数', '➕', add2a),
      k('add2b', '两位数加两位数', '➕', add2b),
      k('sub2', '两位数减法', '➖', sub2)
    ] },
    { id: 'times', name: '乘法', icon: '✖️', skills: [
      k('groups', '几个几', '🧺', groups),
      k('x2510', '2、5、10 的乘法', '✌️', () => times([2, 5, 10], 1, 10)),
      k('x34', '3 和 4 的乘法', '🍀', () => times([3, 4], 1, 9)),
      k('table', '乘法表', '🏅', () => times([2, 3, 4, 5, 6, 7, 8, 9], 2, 9))
    ] }
  ];
  const GEN = {};
  ISLANDS.forEach(isl => isl.skills.forEach(s => { GEN[s.id] = s.gen; }));

  /** 按给定的关卡顺序各出一道题。尽量不重复；题目种类太少凑不出时（如数到 5），至少不让相邻两题一样。 */
  function uniquePick(gens, ids) {
    const out = [];
    ids.forEach(id => {
      let q = gens[id]();
      for (let t = 0; t < 40; t++) {
        const dup = out.some(o => o.key === q.key);
        const adjacent = out.length > 0 && out[out.length - 1].key === q.key;
        if (!dup || (t >= 25 && !adjacent)) break;
        q = gens[id]();
      }
      q.skill = id;
      out.push(q);
    });
    return out;
  }
  const pickAll = ids => uniquePick(GEN, ids);
  const round = (id, n) => pickAll(Array(n || 8).fill(id));
  const texts = () => Object.values(STORIES).flatMap(list => list.map(s => s[1]));

  window.HZMathGen = { ISLANDS, GEN, round, pick: pickAll, texts, STORIES, SHAPE_AVOID, util: { shuffle, pick, rnd, uniquePick } };
})();
