// 数学园、英语园、十万个为什么里所有会朗读的话。
// 浏览器里用它拼句子；tools/list-texts.mjs 也加载它来列出全部文本，交给 tools/make-audio.py 合成录音。
// 中文句子用中文声音，不含汉字的（英语）用英语声音，由 make-audio.py 按文本自动区分。
// 所以：改了这里、或者改了 math-gen.js / english-data.js / english-phonics-data.js / why-data.js 里的文字之后，要重新运行 make-audio.py。
(function () {
  'use strict';
  const D = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
  /** 0–100 的中文读法：写成汉字再交给语音，免得“2”被读成别的。 */
  function numZh(n) {
    if (n === 100) return '一百';
    if (n < 10) return D[n];
    const t = Math.floor(n / 10), o = n % 10;
    return (t === 1 ? '' : D[t]) + '十' + (o ? D[o] : '');
  }

  const SHAPES = ['圆形', '三角形', '正方形', '长方形', '五角星', '心形', '菱形', '椭圆形'];

  window.PARK_SAY = {
    NAME: '学习乐园',
    numZh, SHAPES,
    MAX_HEAR: 100,
    /** 听数找数字：“哪个是七？” */
    hear: n => `哪个是${numZh(n)}？`,
    shape: name => `哪个是${name}？`,
    /** 认字母：“Find the letter. B.”——字母单独成句。连着念（Find the letter E.）的时候字母又轻又短，
     *  还和 letter 末尾的 r 连在一起，E 听起来像 A；停一下再念，字母最响、最清楚。 */
    letterFind: L => `Find the letter. ${L}.`,
    /** “B is for ball.”；X 没有常见的 X 开头的词，用 box：“Box ends with X.” */
    letterWord: (L, word) => (L === 'X' ? `${word[0].toUpperCase()}${word.slice(1)} ends with X.` : `${L} is for ${word}.`),
    /** “Cat ends with T.” */
    endsWith: (word, L) => `${word[0].toUpperCase()}${word.slice(1)} ends with ${L}.`,

    fixed: {
      praise: ['真棒！', '答对啦！', '好厉害！', '太聪明了！'],
      enPraise: ['Great job!', 'You got it!', 'Awesome!', 'Well done!'],
      // 大门：今天先去哪个园
      gateHanzi: '今天先去汉字园，看看老朋友吧。',
      gateMath: '去数学园玩一玩吧。',
      gateEn: '去英语园玩一玩吧。',
      gateWhy: '去十万个为什么，看看新的问题吧。',
      // 答题器
      again: '再想一想。',
      showAnswer: '正确答案在这里。等一下再考你。',
      showOnly: '正确答案在这里。',
      round3: '全部答对，三颗星都是你的！',
      roundStar: '过关啦，星星是你的了！',
      roundTry: '做完啦！再练一练，就能拿到星星。',
      dailyDone: '今日一练完成，真棒！',
      islandDone: '这个小岛全部过关啦，太厉害了！',
      keyRule: '开门挑战。八道题里，第一次就答对六道，就能打开新的小岛。',
      keyWin: '挑战成功，新的小岛开启啦！',
      keyFail: '差一点点。先多练几关，再来挑战。',
      // 数学
      count: '数一数，有几个？',
      hearNum: '听一听，是哪个数字？',
      more: '哪一堆最多？',
      less: '哪一堆最少？',
      next: '接着数，下一个是几？',
      back: '倒着数，下一个是几？',
      addPic: '合起来，一共有几个？',
      subPic: '划掉的拿走了，还剩几个？',
      bond: '再添上几个，就凑成十个？',
      calc: '算一算，等于几？',
      miss: '想一想，方框里应该填几？',
      bigger: '哪个数最大？',
      smaller: '哪个数最小？',
      place: '一根长条是十，一个小方块是一。这是多少？',
      skip: '找一找规律，下一个数是几？',
      hearShape: '听一听，是哪个图形？',
      pattern: '找一找规律，接下来是哪一个？',
      clock: '看一看钟，现在是几点？',
      groups: '每一堆一样多。一共有多少个？',
      story: '听故事，算一算。',
      // 英语（提示用中文）
      enLetter: '听一听，找出这个字母。',
      enCase: '找出它的小写字母。',
      enFirst: '听一听，这个词的第一个字母是哪个？',
      enHearPic: '听一听，找出对应的图。',
      enReadPic: '自己读一读这个词，找出对应的图。',
      enPicWord: '看图，找出对应的词。',
      enSpell: '按顺序点字母，把这个词拼出来。',
      enSight: '听一听，找出这个词。',
      enSentence: '自己读一读句子，找出对应的图。读不出来，可以点喇叭。',
      enRhyme: '听一听，哪个词和它押韵？押韵就是结尾的音一样。',
      enSame: '听一听，哪个词开头的音和它一样？',
      enLast: '听一听，这个词的最后一个字母是哪个？',
      enMid: '听一听，中间缺了哪个字母？',
      enChunk: '听一听，缺了哪两个字母？',
      enPair: '听一听，是哪个词？看清楚结尾有没有多一个字母。',
      enPlural: '不止一个的时候，这个词怎么写？',
      enCompound: '两个词合成一个新词。后面一半是哪个？',
      enShort: '这两个词缩短以后怎么写？',
      enLong: '这个缩写，原来是哪两个词？',
      enRiddle: '自己读一读，猜一猜是什么。读不出来，可以点喇叭。',
      // 十万个为什么
      whyQuiz: '考考你。',
      whyGot: '答对了！这张知识卡是你的了。',
      whyMiss: '没关系，再听一遍，再来回答。',
      recallRule: '还记得吗？想一想再回答。',
      recallDone: '这些你都还记得，真了不起！',
      recallMiss: '忘记了没关系，再看一遍就记住了。'
    },

    /** 列出全部要录音的文本（去重）。win 上要有 HZMathGen、PARK_EN、PARK_PHON、PARK_WHY。 */
    all(win) {
      const out = new Set();
      const add = t => { if (typeof t === 'string' && t.trim()) out.add(t); };
      Object.values(this.fixed).forEach(v => (Array.isArray(v) ? v.forEach(add) : add(v)));
      for (let n = 0; n <= this.MAX_HEAR; n++) add(this.hear(n));
      SHAPES.forEach(s => add(this.shape(s)));
      win.HZMathGen.texts().forEach(add);
      const en = win.PARK_EN;
      en.letters.forEach(([L, word]) => { add(this.letterFind(L)); add(this.letterWord(L, word)); add(word); });
      en.sets.forEach(s => s.words.forEach(w => add(w[0])));
      en.sight.forEach(g => g.words.forEach(add));
      en.sentences.forEach(g => g.items.forEach(it => add(it.t)));
      const ph = win.PARK_PHON;
      ph.texts().forEach(add);
      // “第一个字母”“最后一个字母”答对以后念的那一句
      Object.values(ph.starts).forEach(g => g.split(' ').forEach(w => add(this.letterWord(w[0].toUpperCase(), w))));
      Object.keys(ph.lasts).forEach(L => ph.lasts[L].split(' ').forEach(w => add(this.endsWith(w, L))));
      win.PARK_WHY.items.forEach(it => {
        add(it.q);
        it.pages.forEach(p => add(p.t));
        add(it.quiz.q);
        it.quiz.o.forEach(o => add(o.t));
      });
      return [...out];
    }
  };
})();
