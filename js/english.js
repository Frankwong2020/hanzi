// 英语园：出题 + 接到公共的科目页面（js/park.js）上。提示语是中文，内容是英语。
// 小岛按美国学校学读书的顺序排（Common Core 的 Reading: Foundational Skills，加上 Dolch 分级常见词）：
//   Pre-K：字母 → 看图认词
//   K 年级：听字母的音（押韵、开头和结尾）→ 常见词 → 短元音拼读 → 常见词 → 读句子
//   一年级：字母组合 → 结尾的 e → 常见词 → 元音组合 → 读句子
//   二年级：更多元音组合 → 词的变化（复数、合成词、缩写）→ 常见词 → 猜谜语
// 拼读和常见词穿插着来，美国课堂上也是两条线一起走。拼读的题在 js/english-phonics.js。
// 从哪个年级学起：家长页可以选；不选就看年龄档位（萌芽 Pre-K，成长 K 年级）。
// 按 Pre-K 学的时候，“看图认词”只出听词找图（不要求会读）；K 年级起加上读词、找词、拼词。
(function () {
  'use strict';
  const EN = window.PARK_EN;
  const PHON = window.HZPhon;
  const SAY = window.PARK_SAY;
  const S = SAY.fixed;
  const { shuffle, pick, uniquePick } = window.HZMathGen.util;
  const sprout = () => window.HZR.settings().tier === 'sprout';
  const hearOnly = () => level() === 'prek';
  const ROUND = 8;
  const pic = PHON.pic;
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
    // 拼单词：多给两个用不上的字母（怎么挑见 english-phonics.js 的 spare：不给“拼上去也说得通”的字母）
    spell: (set, w) => ({ key: `spell:${w[0]}`, type: 'tiles', prompt: bigPic(w[1]), say: w[0], rule: S.enSpell, hint: '按顺序点字母，把它拼出来',
      answer: w[0], tiles: shuffle([...w[0], ...PHON.spare(w[0])]), after: w[0] })
  };
  /** 一组词的一关：2 听 + 2 读 + 2 找词 + 2 拼（拼不了的词改成找词）；按 Pre-K 学的时候全是听词找图。 */
  function setRound(set) {
    const words = shuffle(set.words).slice(0, ROUND);
    if (hearOnly()) return words.map(w => KINDS.hear(set, w));
    const sp = words.filter(canSpell).slice(0, 2);
    const plan = ['hear', 'hear', 'read', 'read', 'word', 'word', 'spell', 'spell'];
    return words.filter(w => !sp.includes(w)).concat(sp)
      .map((w, i) => KINDS[plan[i] === 'spell' && !canSpell(w) ? 'word' : plan[i]](set, w));
  }
  function setOne(set) {
    const w = pick(set.words);
    const kinds = hearOnly() ? ['hear'] : ['hear', 'read', 'word'].concat(canSpell(w) ? ['spell'] : []);
    return KINDS[pick(kinds)](set, w);
  }

  // ---------- 常见词、读句子、猜一猜 ----------
  function sight(g, w = pick(g.words)) {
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
  /** 读句子、猜谜语（g.riddle）：自己读，选图。谜语有两三句，字小一号。 */
  function sentence(g, it = pick(g.items)) {
    return { key: `sent:${it.t}`, prompt: `<p class="en-sentence en${g.riddle ? ' riddle' : ''}">${it.t}</p>`,
      rule: g.riddle ? S.enRiddle : S.enSentence, hint: g.riddle ? '自己读一读，猜一猜是什么' : '自己读一读，找出对应的图',
      help: it.t, options: shuffle([it.a, ...it.o]).map(p => ({ key: p, html: sized(p), cls: 'pic-option' })), answer: it.a, after: it.t };
  }

  // ---------- 小岛和关卡 ----------
  // 年级：家长页的“英语从哪个年级学起”就是这几项
  const LEVELS = [{ id: 'prek', name: 'Pre-K（上学前）' }, { id: 'k', name: 'K 年级（学前班）' }, { id: 'g1', name: '一年级' }, { id: 'g2', name: '二年级' }];
  const rank = id => LEVELS.findIndex(l => l.id === id);
  const k = (id, name, icon, one, round) => ({ id: 'e-' + id, name, icon, one, round });
  const isl = (id, grade, name, icon, skills) => ({ id, grade, group: LEVELS[rank(grade)].name, name, icon, skills });
  const sightIsl = (id, grade, name, from, to) => isl(id, grade, name, '👀',
    EN.sight.slice(from, to).map(g => k(g.id, g.name, '👀', () => sight(g), () => shuffle(g.words).slice(0, ROUND).map(w => sight(g, w)))));
  // 常见词一组 8–10 个、句子一组正好 8 句：一关里每个只出一次
  const readIsl = (id, grade, name, icon, from, to) => isl(id, grade, name, icon,
    EN.sentences.slice(from, to).map(g => k(g.id, g.name, icon, () => sentence(g), () => shuffle(g.items).map(it => sentence(g, it)))));
  const ISLANDS = [
    isl('abc', 'prek', '字母', '🔤', [
      k('abc1', '听名字找字母（A–M）', '🔠', () => letterHear(LETTERS.slice(0, 13))),
      k('abc2', '听名字找字母（N–Z）', '🔠', () => letterHear(LETTERS.slice(13))),
      k('case', '大写和小写', '🔡', letterCase)
    ]),
    isl('words', 'prek', '看图认词', '🖼️', EN.sets.map(s => k(s.id, s.name, s.icon, () => setOne(s), () => setRound(s)))),
    isl('sounds', 'k', '听字母的音', '👂', PHON.islands.sounds),
    sightIsl('sight', 'k', '常见词（一）', 0, 5),
    isl('cvc', 'k', '拼读：短元音', '🐱', PHON.islands.cvc),
    sightIsl('sight2', 'k', '常见词（二）', 5, 11),
    readIsl('read', 'k', '读句子', '📖', 0, 3),
    isl('digraph', 'g1', '拼读：字母组合', '🚢', PHON.islands.digraph),
    isl('magic', 'g1', '拼读：结尾的 e', '✨', PHON.islands.magic),
    sightIsl('sight3', 'g1', '常见词（三）', 11, 16),
    isl('team', 'g1', '拼读：元音组合', '🐝', PHON.islands.team),
    readIsl('read2', 'g1', '读长一点的句子', '📖', 3, 5),
    isl('team2', 'g2', '拼读：更多元音组合', '🌙', PHON.islands.team2),
    isl('change', 'g2', '词的变化', '🔧', PHON.islands.change),
    sightIsl('sight4', 'g2', '常见词（四）', 16, 21),
    readIsl('riddle', 'g2', '读一读，猜一猜', '🤔', 5, 7)
  ];
  const ONE = {}, WHOLE = {};
  ISLANDS.forEach(island => island.skills.forEach(s => { ONE[s.id] = s.one; WHOLE[s.id] = s.round; }));
  const pickAll = ids => uniquePick(ONE, ids);
  function round(id) {
    if (!WHOLE[id]) return pickAll(Array(ROUND).fill(id));
    return WHOLE[id]().map(q => Object.assign(q, { skill: id }));
  }

  /** 现在按哪个年级：家长选了就用选的，没选看年龄档位。 */
  function level() {
    const v = window.HZPark.level('en');
    return rank(v) >= 0 ? v : sprout() ? 'prek' : 'k';
  }
  const cfg = {
    sub: 'en', icon: '🔤', title: '英语园', color: '#3aa76d', lang: 'en',
    islands: ISLANDS,
    levels: LEVELS, levelLabel: '英语从哪个年级学起', levelAuto: '自动：看年龄档位（萌芽从 Pre-K，成长从 K 年级）',
    // 默认开到所选年级的最后一个岛：前面年级的都能玩，后面的要一关关过，或者做开门挑战
    tierOpen: () => ISLANDS.filter(island => rank(island.grade) <= rank(level())).length,
    // 今日一练从所选年级的第一个岛出题
    startAt: () => ISLANDS.findIndex(island => island.grade === level()),
    compact: true, // 岛多：锁着的岛只有最近的那个列出关卡
    round, pick: pickAll
  };
  window.HZPark.register(cfg);
  window.HZEn = { cfg, ISLANDS, LEVELS, level, round, pick: pickAll, page: (app, parts) => window.HZPark.page(app, cfg, parts),
    make: { word: KINDS.word, spell: KINDS.spell, sight, sentence } }; // 自测用：指定哪个词、哪句话来出题
})();
