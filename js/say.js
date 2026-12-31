// 程序里所有会朗读的话都集中在这里。
// 浏览器里用它拼句子；tools/list-texts.mjs 也加载它来列出全部文本，交给 tools/make-audio.py 合成录音。
// 所以：改了这里的文字、或者改了字库/小秘密/例句之后，要重新运行 `python tools/make-audio.py`。
window.HANZI_SAY = {
  /** 一个字的标准读法：“山，大山的山。”——带上组词，避免同音字听不出来。 */
  // 个别字（的、了）套这个格式会很别扭，可以在字库里用 say 字段指定读法
  phrase: x => x.say || `${x.c}，${x.words[0]}的${x.c}。`,
  /** “这个字一共 N 笔。” */
  strokes(n) {
    const d = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    const cn = n === 2 ? '两' : n < 10 ? d[n] : n < 20 ? '十' + d[n - 10] : d[Math.floor(n / 10)] + '十' + d[n % 10];
    return `这个字一共${cn}笔。`; // 写成汉字，避免语音把“2笔”读成“二笔”
  },
  MAX_STROKES: 30,

  fixed: {
    praise: ['真棒！', '答对啦！', '好厉害！', '太聪明了！'],
    // 普通游戏
    thisIs: '这个是',
    findAgain: '再找找看。',
    gameDone: '你完成啦，真了不起！',
    // 今日复习
    reviewDone: '复习完成，你真棒！',
    batchDone: '这一批做完啦！可以接着做，也可以先歇一会儿再来。',
    reviewEnough: '今天复习得够久啦，剩下的明天再来。',
    readAloud: '大声读一读这个字，读完再点喇叭，听听对不对。',
    readGood: '读得真好！等会儿再考考你。',
    readMiss: '没关系，再看一看它的样子，等会儿再来。',
    // 我会读了
    readRule: '自己读一读，再找出是哪幅图。不认识的字，可以点一点它。',
    readAgain: '再读一读，看看是哪幅图。',
    readsDone: '这些你都会自己读啦，真了不起！',
    matchRule: '翻开两张牌，把汉字和图画配成一对。',
    matchDone: '全部配对成功，真了不起！',
    // 守关
    bossRule3: '这一关每道题只能选一次，选错会少一颗心。一共有三颗心，想好了再点。',
    bossRule5: '这一关每道题只能选一次，选错会少一颗心。一共有五颗心，想好了再点。',
    right: '答对了！',
    youPicked: '你选的是',
    itIs: '要找的是',
    bossWin: '守关成功，你太厉害了！',
    bossLose: '差一点点，再练一练，你一定可以！',
    // 限时
    timedRule: '六十秒限时挑战。看图找字，越快越好。答错一次会扣三秒。准备好了就点开始。',
    newRecord: '新纪录！你太快了！',
    timeUp: '时间到！',
    // 学字卡
    findIt: '找一找：',
    known: '答对了，你认识它了！',
    justPicked: '刚才选的是',
    lookAgain: '再看一看它的样子，再来考。',
    freshEnough: '今天的新字学够啦，明天再来认识新的字吧。',
    watch: '仔细看，每一笔从哪里开始。',
    trace: '照着浅色的字，一笔一笔描。',
    recallStart: '不看提示自己写：',
    recallGoal: '最多只错一笔，就能拿到皇冠！',
    perfect: '一笔都没错，太棒了！',
    wrote: '写完啦，真不错！',
    crowned: '默写成功，皇冠是你的了！',
    goldHint: '明天再来默写一次，皇冠就会变成金色。',
    goldCrown: '隔了一天还记得，金皇冠是你的了！',
    readOnly: '这个字笔画比较多，认识它就很棒啦。',
    readDone: '句子都读完啦，你真棒！',
    tryCrown: '再试一次，最多错一笔就能拿到皇冠！',
    paper: '现在拿出纸和笔，在纸上也写三遍吧。',
    // 其它
    badge: '你得到了一枚新徽章！',
    levelUp: '升级啦！',
    newWorld: '新世界开启啦！回到汉字园看看有哪些新的小岛吧。',
    taskDone: '今天的任务完成啦，去休息一下眼睛吧。',
    rest: '眼睛累了，休息一下。看看窗外远一点的地方。',
    who: '谁来学习呀？点一点自己的头像。'
  },

  /** 列出全部要录音的文本（去重）。themes = HANZI_THEMES，tips = HANZI_TIPS，reads = HANZI_READS。 */
  all(themes, tips, reads) {
    const out = new Set();
    const add = t => { if (typeof t === 'string' && t.trim()) out.add(t); };
    Object.values(this.fixed).forEach(v => (Array.isArray(v) ? v.forEach(add) : add(v)));
    for (let n = 1; n <= this.MAX_STROKES; n++) add(this.strokes(n));
    themes.forEach(t => t.chars.forEach(x => {
      add(this.phrase(x));
      x.words.forEach(add);
      const tip = (tips || {})[x.c] || {};
      add(tip.tip);
      add(tip.sent);
    }));
    reads.forEach(g => g.items.forEach(it => add(it.t)));
    return [...out];
  }
};
