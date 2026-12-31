// 英语园的拼读题：出题。内容在 js/english-phonics-data.js，小岛怎么排在 js/english.js。
// 干扰项都按“一题只有一个说得通的答案”来挑：听起来像的不同题，图上分不清的不同题。
(function () {
  'use strict';
  const EN = window.PARK_EN;
  const PH = window.PARK_PHON;
  const SAY = window.PARK_SAY;
  const S = SAY.fixed;
  const { shuffle, pick } = window.HZMathGen.util;
  const words = s => (s ? s.split(' ') : []);
  const take = (list, n, ok) => shuffle(ok ? list.filter(ok) : list).slice(0, n);
  /** a、b 在不在同一串里。一串是几个词（空格隔开）或者几个字母。 */
  const together = (groups, a, b) => a !== b && groups.some(g => { const t = g.includes(' ') ? g.split(' ') : [...g]; return t.includes(a) && t.includes(b); });

  // ---------- 图和选项 ----------
  const PIC = {};
  EN.letters.forEach(([, w, p]) => { PIC[w] = p; });
  EN.sets.forEach(s => s.words.forEach(([w, p]) => { PIC[w] = p; }));
  Object.assign(PIC, PH.pics);
  /** 一个“图”：表情符号、色块（c:#rrggbb）或数字（n:7）。 */
  const pic = p => (p.startsWith('c:') ? `<i class="swatch" style="background:${p.slice(2)}"></i>`
    : p.startsWith('n:') ? `<b class="numpic">${p.slice(2)}</b>` : p);
  const bigPic = w => `<div class="big-pic">${pic(PIC[w])}</div>`;
  /** 题面上的词。长的（strawberry、skateboard）字小一号，免得在手机上折行。 */
  const wordBox = (html, len = 0) => `<div class="en-word en${len > 8 ? ' long' : ''}">${html}</div>`;
  const BLANK = '<b class="slot" data-slot>?</b>';
  const asPic = w => ({ key: w, html: pic(PIC[w]), cls: 'pic-option' });
  const asHeard = w => Object.assign(asPic(w), { say: w });
  const asWord = w => ({ key: w, html: w, cls: 'txt en' });
  const asBit = c => ({ key: c, html: c, cls: 'num en' });
  const clash = (a, b) => together(PH.clash, a, b);

  // ---------- K 年级：字母的音 ----------
  /** 听一听、选同类（押韵、开头的音一样）：题面是一张图和它的词，三个选项逐个念出来，只有一个和它同组。
   *  另外两个各来自一组，而且那两组互相也不同类——不然孩子会觉得“那两个才是一对”。 */
  function match(kind, rule, hint, groups, far) {
    const g = pick(groups);
    const [x, y] = shuffle(g.words);
    const wrong = [];
    shuffle(groups).forEach(o => { if (wrong.length < 2 && far(g, o) && wrong.every(p => far(p, o))) wrong.push(o); });
    return { key: `${kind}:${x}`, prompt: bigPic(x), say: x, rule, hint, cols: 3, readOptions: true,
      options: shuffle([y, ...wrong.map(o => pick(o.words))]).map(asHeard), answer: y, after: [x, y] };
  }
  const FAMILIES = PH.rhymes.flatMap(([cls, ...fams]) => fams.map(f => ({ cls, words: words(f) })));
  const rhymeFar = (a, b) => a.cls !== b.cls && !together(PH.rhymeNear, a.cls, b.cls);
  const rhyme = () => match('rhyme', S.enRhyme, '哪个词和它押韵？', FAMILIES, rhymeFar);
  const STARTS = Object.keys(PH.starts).map(cls => ({ cls, words: words(PH.starts[cls]) }));
  const startFar = (a, b) => a.cls !== b.cls && !together(PH.startAlike, a.cls, b.cls);
  const same = () => match('same', S.enSame, '哪个词开头的音和它一样？', STARTS, startFar);

  const ABC = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const upper = L => ({ key: L, html: L, cls: 'num en' });
  // 字母 → 这个字母开头的词：26 个字母的例词（X 除外），加上“开头的音”里的词
  const FIRST = {};
  EN.letters.forEach(([L, w]) => { if (L !== 'X') FIRST[L] = [w]; });
  STARTS.forEach(g => g.words.forEach(w => { const at = FIRST[w[0].toUpperCase()]; if (!at.includes(w)) at.push(w); }));
  /** 第一个字母：先挑字母再挑词，免得词多的字母（B、C）老是出现。 */
  function first() {
    const L = pick(Object.keys(FIRST)), w = pick(FIRST[L]), bad = EN.FIRST_AVOID[L] || '';
    const alike = y => together(PH.startAlike, L.toLowerCase(), y.toLowerCase());
    return { key: `first:${w}`, prompt: bigPic(w), say: w, rule: S.enFirst, hint: '第一个字母是哪个？',
      options: shuffle([L, ...take(ABC, 3, y => y !== L && !bad.includes(y) && !alike(y))]).map(upper), answer: L, after: SAY.letterWord(L, w) };
  }
  function last() {
    const L = pick(Object.keys(PH.lasts)), w = pick(words(PH.lasts[L])), bad = PH.LAST_AVOID[L] || '';
    return { key: `last:${w}`, prompt: bigPic(w), say: w, rule: S.enLast, hint: '最后一个字母是哪个？',
      options: shuffle([L, ...take(ABC, 3, y => y !== L && !bad.includes(y))]).map(upper), answer: L, after: SAY.endsWith(w, L) };
  }

  // ---------- 几种通用的题 ----------
  /** 听词找图。 */
  const hearPic = (w, pool) => ({ key: `phear:${w}`, say: w, rule: S.enHearPic, hint: '听一听，找出对应的图',
    options: shuffle([w, ...take(pool, 3, y => y !== w && !clash(w, y))]).map(asPic), answer: w });
  /** 读词找图：自己读；点喇叭求助就不算第一次答对。 */
  const readPic = (w, pool) => ({ key: `pread:${w}`, prompt: wordBox(w, w.length), rule: S.enReadPic, hint: '自己读一读，找出对应的图', help: w,
    options: shuffle([w, ...take(pool, 3, y => y !== w && !clash(w, y))]).map(asPic), answer: w, after: w });
  const LOOSE = words(PH.loose);
  const sameLen = (a, b) => a.length === b.length;
  /** 两个词只差一个字母。 */
  const near = (a, b) => sameLen(a, b) && [...a].filter((c, i) => c !== b[i]).length === 1;
  /** 看图找词。tight：优先用只差一个字母的词当干扰项（cat / cot / can），逼着把每个字母都看清。 */
  function picWord(w, pool, tight) {
    const not = words(PH.picNot[w]);
    const ok = pool.filter(y => y !== w && !clash(w, y) && !not.includes(y) && !LOOSE.includes(y));
    const wrong = tight ? shuffle(ok.filter(y => near(w, y))).concat(shuffle(ok.filter(y => !near(w, y)))).slice(0, 3) : take(ok, 3);
    return { key: `pword:${w}`, prompt: bigPic(w), rule: S.enPicWord, hint: '找出对应的词', help: w, cols: 2, wide: true,
      options: shuffle([w, ...wrong]).map(asWord), answer: w, after: w };
  }
  /** 词里挖掉一段（一个或两个字母），选出缺的是什么。有图的带图。 */
  const gap = (kind, w, bit, at, wrong, rule, hint) => ({ key: `${kind}:${w}`,
    prompt: (PIC[w] ? bigPic(w) : '') + wordBox(w.slice(0, at) + BLANK + w.slice(at + bit.length), w.length), say: w, rule, hint,
    options: shuffle([bit, ...wrong]).map(asBit), answer: bit, after: w });

  // ---------- 拼单词：多给的字母不能让孩子“拼得也有道理” ----------
  const VOWELS = [...'aeiou'];
  const CONS = [...'bcdfghjklmnpqrstvwxyz'];
  const CVC = {}, CVC_PIC = {};
  VOWELS.forEach(v => { CVC[v] = words(PH.cvc[v]); CVC_PIC[v] = words(PH.cvcPics[v]); });
  const CVC_ALL = VOWELS.flatMap(v => CVC[v]);
  const CVC_PIC_ALL = VOWELS.flatMap(v => CVC_PIC[v]);
  const isCvc = w => CVC_ALL.includes(w);
  const canSpell = w => /^[a-z]{3,6}$/.test(w);
  // 词尾的 p t k b d g 常常只做口型、不出声（cap / cat / cab 听起来差不多），所以词尾这几个互相都算像
  const STOPS = 'pbtdkg';
  /** 词尾那个出声的辅音在哪儿：结尾是不出声的 e（cute、made）就是 e 前面那个。 */
  const tailAt = w => (/[aeiou][^aeiou]e$/.test(w) ? w.length - 2 : w.length - 1);
  /**
   * 多给的两个字母。和词里的字母听起来像的不给（cat 不给 k：拼成 kat 也说得通；也不给 p：cap 和 cat 词尾听不清）；
   * 三字母词多给一个不像的元音；别的词里元音的写法本来就要记（sheep 不是 sheap），只多给辅音，
   * 而且不给 w、y、h（它们常常是元音写法的一部分：ow、ay、sh）。ph 念 f，带 ph 的词不给 f。
   */
  function spare(w) {
    const cvc = isCvc(w);
    const safe = c => !w.includes(c) && ![...w].some(x => together(PH.consAlike, c, x)) && !(c === 'f' && w.includes('ph'))
      && (cvc ? !(STOPS.includes(w[2]) && STOPS.includes(c)) : !'wyh'.includes(c));
    const out = take(CONS, cvc ? 1 : 2, safe);
    if (cvc) out.push(pick(VOWELS.filter(c => c !== w[1] && !together(PH.vowelAlike, c, w[1]))));
    return out;
  }
  const RUDE = words(PH.tilesNot);
  /** 拼 w 用的一排字母块：词里的字母加上多给的两个，打乱。正好连着排出不雅的词就重新打乱。 */
  function tiles(w) {
    const all = [...w, ...spare(w)];
    for (let n = 0; n < 30; n++) {
      const row = shuffle(all);
      if (!RUDE.some(r => row.join('').includes(r))) return row;
    }
    return all.sort(); // 打乱 30 次都躲不开（实际碰不到）：按字母顺序排
  }
  const spell = w => ({ key: `pspell:${w}`, type: 'tiles', prompt: PIC[w] ? bigPic(w) : '', say: w, rule: S.enSpell, hint: '按顺序点字母，把它拼出来',
    answer: w, tiles: tiles(w), after: w });

  // ---------- K 年级：短元音的三字母词 ----------
  /** 两个词听起来会不会分不清：只差一个字母，而那两个字母的音很像（will / well、them / then、cap / cat）。 */
  function soundAlike(a, b) {
    if (!near(a, b)) return false;
    const i = [...a].findIndex((c, n) => c !== b[n]), x = a[i], y = b[i];
    if (VOWELS.includes(x) && VOWELS.includes(y)) return together(PH.vowelAlike, x, y);
    return together(PH.consAlike, x, y) || (i === tailAt(a) && STOPS.includes(x) && STOPS.includes(y));
  }
  /** 听词找字。byVowel：优先用只差元音的词当干扰项（cat / cot / cut）。 */
  function hearWord(w, pool, byVowel) {
    const ok = pool.filter(y => y !== w && !soundAlike(w, y));
    const close = y => near(w, y) && (!byVowel || y[1] !== w[1]);
    const wrong = shuffle(ok.filter(close)).concat(shuffle(ok.filter(y => !close(y)))).slice(0, 3);
    return { key: `pfind:${w}`, say: w, rule: S.enSight, hint: '听一听，是哪个词？', options: shuffle([w, ...wrong]).map(asWord), answer: w };
  }
  /** 缺字母的题里，w 这个词不能用的干扰项。 */
  const gapNot = w => words(PH.gapNot[w]);
  /** 中间的元音是哪个字母。 */
  const mid = w => gap('mid', w, w[1], 1, VOWELS.filter(c => c !== w[1] && !together(PH.vowelAlike, c, w[1]) && !gapNot(w).includes(c)),
    S.enMid, '中间缺了哪个字母？');

  /** 一关 8 道：按 plan 里的题型一道道出，尽量不重复用词。pools 是每种题型能用的词。 */
  function planned(plan, pools, make) {
    const used = new Set();
    return plan.map(kind => {
      const pool = pools[kind];
      const w = shuffle(pool).find(x => !used.has(x)) || pick(pool);
      used.add(w);
      return make(kind, w);
    });
  }
  /** v 是一个元音；不给就是五个元音混在一起。 */
  function cvcSkill(v) {
    const pool = v ? CVC[v] : CVC_ALL, pics = v ? CVC_PIC[v] : CVC_PIC_ALL;
    const pools = { pfind: pool, mid: pool, pread: pics, pword: pics.filter(isCvc), pspell: pool };
    const make = (kind, w) => (kind === 'pfind' ? hearWord(w, pool, !v) : kind === 'mid' ? mid(w) : kind === 'pread' ? readPic(w, CVC_PIC_ALL)
      : kind === 'pword' ? picWord(w, pool, true) : spell(w));
    const plan = v ? ['pfind', 'pfind', 'pfind', 'pread', 'pread', 'pword', 'pspell', 'pspell']
      : ['pfind', 'pfind', 'mid', 'mid', 'pread', 'pread', 'pword', 'pspell'];
    const kinds = [...new Set(plan)];
    return { one: () => { const kind = pick(kinds); return make(kind, pick(pools[kind])); }, round: () => planned(plan, pools, make) };
  }

  // ---------- 一、二年级：按拼写规律分的词 ----------
  function setSkill(set) {
    const all = set.groups ? Object.values(set.groups).flatMap(words) : words(set.words);
    if (set.noPic) return soundSkill(all);
    const only = words(set.sayOnly);
    const plain = all.filter(w => !only.includes(w));
    const bitOf = w => (set.groups ? Object.keys(set.groups).find(c => words(set.groups[c]).includes(w)) : set.teams.find(t => w.includes(t)));
    const make = (kind, w) => {
      if (kind === 'chunk') {
        const c = bitOf(w);
        return gap('chunk', w, c, set.at === 'start' ? 0 : w.length - c.length,
          take(Object.keys(set.groups), 3, y => y !== c && !together(set.alike || [], c, y) && !gapNot(w).includes(y)), S.enChunk, '缺了哪两个字母？');
      }
      if (kind === 'team') {
        const t = bitOf(w);
        return gap('team', w, t, w.indexOf(t), take(PH.teamPool, 3, y => y !== t && !together(PH.teamSame, t, y) && !gapNot(w).includes(y)),
          S.enChunk, '缺了哪两个字母？');
      }
      return kind === 'phear' ? hearPic(w, plain) : kind === 'pread' ? readPic(w, plain) : kind === 'pword' ? picWord(w, plain) : spell(w);
    };
    const pools = { chunk: all, team: all, phear: plain, pread: plain, pword: plain, pspell: all.filter(canSpell) };
    const plan = set.groups ? ['chunk', 'chunk', 'chunk', 'phear', 'pread', 'pread', 'pword', 'pspell']
      : set.teams ? ['phear', 'team', 'team', 'pread', 'pread', 'pread', 'pword', 'pspell']
        : ['phear', 'phear', 'pread', 'pread', 'pread', 'pword', 'pword', 'pspell'];
    const kinds = [...new Set(plan)];
    return { one: () => { const kind = pick(kinds); return make(kind, pick(pools[kind])); }, round: () => planned(plan, pools, make) };
  }

  /** 结尾有没有 e：听一个词，在两对“短 / 长”里找出来。另一对用听起来不像的另一个元音，免得两对之间又有听不清的。 */
  const PAIRS = PH.magic.map(words);
  const vowelOf = p => [...p[0]].find(c => VOWELS.includes(c));
  function pairOf(p) {
    const w = pick(p);
    // 另一对的元音也不能是容易听混的（o 和 u）：词尾的 t、d 本来就听不清，cut 和 cod 放在一起就分不出来了
    const other = pick(PAIRS.filter(q => vowelOf(q) !== vowelOf(p) && !together(PH.vowelAlike, vowelOf(q), vowelOf(p))));
    return { key: `pair:${w}`, say: w, rule: S.enPair, hint: '听一听，是哪个词？', cols: 2, wide: true,
      options: shuffle([...p, ...other]).map(asWord), answer: w, after: p };
  }
  const pair = () => pairOf(pick(PAIRS));
  /** 词画不出来的一关（u_e）：全靠听。听词找字、这一关自己的短长对子（cub cube）、听写。 */
  function soundSkill(all) {
    const mine = PAIRS.filter(p => all.includes(p[1]));
    // 对子按短的那个词（cub）来记“用过了”：长的那个（cube）在这一关的词里，会被听词找字先用掉，一关里就凑不出三对不一样的
    const pools = { pfind: all, pair: mine.map(p => p[0]), pspell: all.filter(canSpell) };
    const make = (kind, w) => (kind === 'pfind' ? hearWord(w, all) : kind === 'pair' ? pairOf(mine.find(p => p[0] === w)) : spell(w));
    const plan = ['pfind', 'pfind', 'pfind', 'pair', 'pair', 'pair', 'pspell', 'pspell'];
    const kinds = [...new Set(plan)];
    return { one: () => { const kind = pick(kinds); return make(kind, pick(pools[kind])); }, round: () => planned(plan, pools, make) };
  }

  // ---------- 二年级：词的变化 ----------
  /** 复数：图上有两三个，选出“许多个”的写法。 */
  function plural(rows) {
    const [one, many, bad, bad2] = words(pick(rows));
    return { key: `plural:${one}`, prompt: `<div class="big-pic many">${pic(PIC[one]).repeat(pick([2, 3]))}</div>`, rule: S.enPlural,
      hint: '不止一个，怎么写？', help: many, cols: 1, options: shuffle(bad2 ? [many, bad, bad2] : [one, many, bad]).map(asWord), answer: many, after: many };
  }
  const COMPOUNDS = PH.compounds.map(g => g.map(s => s.split(' ')));
  const WHOLE = new Set(COMPOUNDS.flat().map(([a, b]) => a + b));
  const BACKS = [...new Set(COMPOUNDS.flat().map(c => c[1]))];
  /** 合成词：给前半和图，选后半。和前半也能拼成真词的后半不当干扰项。 */
  function compound(list) {
    const [a, b] = pick(list), not = words(PH.compoundNot[a]);
    return { key: `comp:${a}${b}`, prompt: bigPic(a + b) + wordBox(`${a} + ${BLANK}`), rule: S.enCompound, hint: '后面一半是哪个词？', help: a + b,
      cols: 2, wide: true, options: shuffle([b, ...take(BACKS, 3, y => y !== b && !not.includes(y) && !WHOLE.has(a + y))]).map(asWord),
      answer: b, after: a + b };
  }
  const partsOf = long => (long === 'cannot' ? ['can', 'not'] : long.split(' '));
  /** 缩写：两个方向都出。干扰项优先用带同一个词的（do not / does not / did not），要看清才选得对。 */
  function contraction() {
    const it = pick(PH.contractions), toShort = Math.random() < 0.5, side = toShort ? 1 : 0;
    const kin = c => partsOf(c[0]).some(p => partsOf(it[0]).includes(p));
    const rest = PH.contractions.filter(c => c !== it);
    const wrong = shuffle(rest.filter(kin)).concat(shuffle(rest.filter(c => !kin(c)))).slice(0, 3);
    return { key: `${toShort ? 'short' : 'long'}:${it[0]}`, prompt: wordBox(it[1 - side]), rule: toShort ? S.enShort : S.enLong,
      hint: toShort ? '缩短以后怎么写？' : '原来是哪两个词？', help: it[1 - side], cols: 2, wide: true,
      options: shuffle([it, ...wrong]).map(c => asWord(c[side])), answer: it[side], after: it };
  }

  // ---------- 关卡 ----------
  const skill = (id, name, icon, one, round) => ({ id: 'e-' + id, name, icon, one, round });
  const fromSets = isl => PH.sets.filter(s => s.isl === isl).map(s => { const k = setSkill(s); return skill(s.id, s.name, s.icon, k.one, k.round); });
  const CVC_SHOW = { a: ['cat', '🐱'], e: ['bed', '🛏️'], i: ['pig', '🐷'], o: ['dog', '🐶'], u: ['sun', '☀️'] };
  const mix = cvcSkill('');
  const islands = {
    sounds: [skill('rhyme', '押韵的词', '🎵', rhyme), skill('same', '开头的音一样', '👂', same),
      skill('first', '第一个字母', '🍎', first), skill('last', '最后一个字母', '🔚', last)],
    cvc: VOWELS.map(v => { const k = cvcSkill(v); return skill('cvc-' + v, `短 ${v}：${CVC_SHOW[v][0]}`, CVC_SHOW[v][1], k.one, k.round); })
      .concat(skill('cvc-mix', '短元音混在一起', '🔀', mix.one, mix.round)),
    digraph: fromSets('digraph'),
    magic: fromSets('magic').concat(skill('magic', '短还是长：cap、cape', '✨', pair)),
    team: fromSets('team'),
    team2: fromSets('team2'),
    change: [skill('plural', '复数：加 s 还是 es', '🐱', () => plural(PH.plurals.s.concat(PH.plurals.es))),
      skill('plural2', '不按规矩变的复数', '🦷', () => plural(PH.irregular)),
      skill('compound1', '合成词 1', '🌈', () => compound(COMPOUNDS[0])), skill('compound2', '合成词 2', '🏀', () => compound(COMPOUNDS[1])),
      skill('contract', "缩写：don't", '✂️', contraction)]
  };

  window.HZPhon = { islands, pic, PIC, spare, tiles, soundAlike, near, clash, together,
    make: { hearWord, hearPic, picWord, readPic, spell, mid, compound, plural } }; // make：自测用，指定用哪个词来出题
})();
