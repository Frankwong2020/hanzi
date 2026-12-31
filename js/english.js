// 英语园：出题 + 接到公共的科目页面（js/park.js）上。提示语是中文，内容是英语。
// 四个岛：字母 → 看图认词 → 常见词 → 读句子。萌芽档的“看图认词”只出听词找图（不要求会读）。
(function () {
  'use strict';
  const EN = window.PARK_EN;
  const SAY = window.PARK_SAY;
  const S = SAY.fixed;
  const { shuffle, pick, uniquePick } = window.HZMathGen.util;
  const sprout = () => window.HZR.settings().tier === 'sprout';
  const ROUND = 8;

  /** 一个“图”：表情符号、色块（c:#rrggbb）或数字（n:7）。 */
  const pic = p => (p.startsWith('c:') ? `<i class="swatch" style="background:${p.slice(2)}"></i>`
    : p.startsWith('n:') ? `<b class="numpic">${p.slice(2)}</b>` : p);
  const others = (list, x, n, ok) => shuffle(list.filter(y => y !== x && (!ok || ok(y)))).slice(0, n);
  const bigPic = p => `<div class="big-pic">${pic(p)}</div>`;

  // ---------- 字母 ----------
  const LETTERS = EN.letters.map(([L, word, p]) => ({ L, word, p }));
  const upper = x => ({ key: x.L, html: x.L, cls: 'num en' });
  function letterHear(pool) {
    const x = pick(pool);
    const alike = y => EN.HEAR_ALIKE.some(g => g.includes(x.L) && g.includes(y.L));
    return { key: `abc:${x.L}`, say: SAY.letterFind(x.L), rule: S.enLetter, hint: '听一听，是哪个字母？',
      options: shuffle([x, ...others(pool, x, 3, y => !alike(y))]).map(upper), answer: x.L, after: SAY.letterWord(x.L, x.word) };
  }
  function letterCase() {
    const x = pick(LETTERS), bad = EN.CASE_AVOID[x.L] || '';
    return { key: `case:${x.L}`, prompt: `<div class="en-letter en">${x.L}</div>`, rule: S.enCase, hint: '哪个是它的小写字母？',
      options: shuffle([x, ...others(LETTERS, x, 3, y => !bad.includes(y.L))]).map(y => ({ key: y.L, html: y.L.toLowerCase(), cls: 'num en' })),
      answer: x.L };
  }
  function letterFirst() {
    const x = pick(LETTERS.filter(y => y.L !== 'X')), bad = EN.FIRST_AVOID[x.L] || '';
    return { key: `first:${x.L}`, prompt: bigPic(x.p), say: x.word, rule: S.enFirst, hint: '第一个字母是哪个？',
      options: shuffle([x, ...others(LETTERS, x, 3, y => !bad.includes(y.L))]).map(upper), answer: x.L,
      after: SAY.letterWord(x.L, x.word) };
  }

  // ---------- 看图认词：四种题 ----------
  const asPic = w => ({ key: w[0], html: pic(w[1]), cls: 'pic-option' });
  const asWord = w => ({ key: w[0], html: w[0], cls: 'txt en' });
  const four = (set, w, as) => shuffle([w, ...others(set.words, w, 3)]).map(as);
  const canSpell = w => /^[a-z]{2,6}$/.test(w[0]);
  const KINDS = {
    // 听词找图：不用会读
    hear: (set, w) => ({ key: `hear:${w[0]}`, say: w[0], rule: S.enHearPic, hint: '听一听，找出对应的图', options: four(set, w, asPic), answer: w[0] }),
    // 看词找图：自己读；点喇叭求助就不算第一次答对
    read: (set, w) => ({ key: `read:${w[0]}`, prompt: `<div class="en-word en">${w[0]}</div>`, rule: S.enReadPic, hint: '自己读一读，找出对应的图',
      help: w[0], options: four(set, w, asPic), answer: w[0], after: w[0] }),
    // 看图找词：四个词排成两行两列——strawberry 这样的长词，四个并排放不下
    word: (set, w) => ({ key: `word:${w[0]}`, prompt: bigPic(w[1]), rule: S.enPicWord, hint: '找出对应的词',
      help: w[0], cols: 2, wide: true, options: four(set, w, asWord), answer: w[0], after: w[0] }),
    // 拼单词：多给两个用不上的字母
    spell(set, w) {
      const spare = shuffle([...'abcdefghijklmnopqrstuvwxyz'].filter(c => !w[0].includes(c))).slice(0, 2);
      return { key: `spell:${w[0]}`, type: 'tiles', prompt: bigPic(w[1]), say: w[0], rule: S.enSpell, hint: '按顺序点字母，把它拼出来',
        answer: w[0], tiles: shuffle([...w[0], ...spare]), after: w[0] };
    }
  };
  /** 一组词的一关：成长档 2 听 + 2 读 + 2 找词 + 2 拼（拼不了的词改成找词）；萌芽档全是听词找图。 */
  function setRound(set) {
    const words = shuffle(set.words).slice(0, ROUND);
    if (sprout()) return words.map(w => KINDS.hear(set, w));
    const sp = words.filter(canSpell).slice(0, 2);
    const plan = ['hear', 'hear', 'read', 'read', 'word', 'word', 'spell', 'spell'];
    return words.filter(w => !sp.includes(w)).concat(sp)
      .map((w, i) => KINDS[plan[i] === 'spell' && !canSpell(w) ? 'word' : plan[i]](set, w));
  }
  function setOne(set) {
    const w = pick(set.words);
    const kinds = sprout() ? ['hear'] : ['hear', 'read', 'word'].concat(canSpell(w) ? ['spell'] : []);
    return KINDS[pick(kinds)](set, w);
  }

  // ---------- 常见词、读句子 ----------
  function sight(g) {
    const w = pick(g.words);
    return { key: `sight:${w}`, say: w, rule: S.enSight, hint: '听一听，是哪个词？',
      options: shuffle([w, ...others(g.words, w, 3)]).map(t => ({ key: t, html: t, cls: 'txt en' })), answer: w };
  }
  /** 读句子的图：big: / small: 画大画小；一幅里有几个图（两只青蛙）时排成两列，免得挤出格子。 */
  const sized = p => {
    const m = /^(big|small):(.+)$/.exec(p);
    if (m) return `<span class="sz-${m[1]}">${m[2]}</span>`;
    const parts = [...p].reduce((a, ch) => { if (ch === '\uFE0F' && a.length) a[a.length - 1] += ch; else a.push(ch); return a; }, []);
    return parts.length < 2 ? p : `<span class="pics n${parts.length}">${parts.map(x => `<i>${x}</i>`).join('')}</span>`;
  };
  function sentence(g, it = pick(g.items)) {
    return { key: `sent:${it.t}`, prompt: `<p class="en-sentence en">${it.t}</p>`, rule: S.enSentence, hint: '自己读一读，找出对应的图',
      help: it.t, options: shuffle([it.a, ...it.o]).map(p => ({ key: p, html: sized(p), cls: 'pic-option' })), answer: it.a, after: it.t };
  }

  // ---------- 小岛和关卡 ----------
  const k = (id, name, icon, one, round) => ({ id: 'e-' + id, name, icon, one, round });
  const ISLANDS = [
    { id: 'abc', name: '字母', icon: '🔤', skills: [
      k('abc1', '听名字找字母（A–M）', '🔠', () => letterHear(LETTERS.slice(0, 13))),
      k('abc2', '听名字找字母（N–Z）', '🔠', () => letterHear(LETTERS.slice(13))),
      k('case', '大写和小写', '🔡', letterCase),
      k('first', '第一个字母', '🍎', letterFirst)
    ] },
    { id: 'words', name: '看图认词', icon: '🖼️', skills: EN.sets.map(s => k(s.id, s.name, s.icon, () => setOne(s), () => setRound(s))) },
    { id: 'sight', name: '常见词', icon: '👀', skills: EN.sight.map(g => k(g.id, g.name, '👀', () => sight(g))) },
    { id: 'read', name: '读句子', icon: '📖', skills: EN.sentences.map(g => k(g.id, g.name, '📖', () => sentence(g))) }
  ];
  const ONE = {}, WHOLE = {};
  ISLANDS.forEach(isl => isl.skills.forEach(s => { ONE[s.id] = s.one; WHOLE[s.id] = s.round; }));
  const pickAll = ids => uniquePick(ONE, ids);
  function round(id) {
    if (!WHOLE[id]) return pickAll(Array(ROUND).fill(id));
    return WHOLE[id]().map(q => Object.assign(q, { skill: id }));
  }

  const cfg = {
    sub: 'en', icon: '🔤', title: '英语园', color: '#3aa76d', lang: 'en',
    islands: ISLANDS,
    // 默认开几个岛：萌芽档到“看图认词”，成长档全开（上了学的孩子多半已经在读）
    tierOpen: () => (sprout() ? 2 : 4),
    round, pick: pickAll
  };
  window.HZPark.register(cfg);
  window.HZEn = { cfg, ISLANDS, round, pick: pickAll, page: (app, parts) => window.HZPark.page(app, cfg, parts),
    make: { word: KINDS.word, sentence } }; // 自测用：指定哪个词、哪句话来出题
})();
