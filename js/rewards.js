// 成就系统：称号等级、徽章、连续学习天数、守关奖杯、限时挑战纪录。
(function () {
  'use strict';
  const HZ = window.HZ;
  const THEMES = window.HANZI_THEMES;
  const ALL = THEMES.flatMap(t => t.chars);
  const KEY = window.HZP.key('hanzi-meta-v1'); // 每个账户一份（js/profiles.js）
  const S = window.HANZI_SAY.fixed;
  const SCH = window.HZSchedule;
  const HZL = window.HZL;

  const WORLDS = window.HANZI_WORLDS;
  const MAX_STARS = HZ.maxStars(ALL);
  // 等级门槛：前几级用固定的小数目（刚开始要升得快，孩子才有劲头），后面逐级拉大；
  // 最后一级是全部满星。字库很小时，超过满星数的中间等级会自动去掉。
  const LEVELS = [
    { at: 0, icon: '🌱', name: '汉字小芽' },
    { at: 10, icon: '🐣', name: '识字小兵' },
    { at: 30, icon: '📖', name: '小书童' },
    { at: 70, icon: '🎒', name: '小秀才' },
    { at: 150, icon: '🎋', name: '小举人' },
    { at: 300, icon: '🏮', name: '小进士' },
    { at: 500, icon: '🎓', name: '小状元' },
    { at: 800, icon: '📜', name: '小翰林' }
  ].filter(l => l.at < MAX_STARS).concat([{ at: MAX_STARS, icon: '🐉', name: '汉字大师' }]);

  const BADGES = [
    { id: 'read1', icon: '🌱', name: '初次见面', desc: '认识第 1 个字', ok: s => s.read >= 1 },
    { id: 'read20', icon: '📚', name: '识字小能手', desc: '认识 20 个字', ok: s => s.read >= 20 },
    { id: 'readAll', icon: '🎓', name: '识字大王', desc: `认识全部 ${ALL.length} 个字`, ok: s => s.read >= ALL.length },
    { id: 'write1', icon: '✏️', name: '小小书法家', desc: '写完第 1 个字', ok: s => s.write >= 1 },
    { id: 'write20', icon: '🖌️', name: '妙笔生花', desc: '写完 20 个字', ok: s => s.write >= 20 },
    { id: 'perfect5', icon: '💯', name: '一笔不错', desc: '5 次默写一笔不错', ok: s => s.perfect >= 5 },
    { id: 'crown5', icon: '👑', name: '默写高手', desc: '拿到 5 个默写皇冠', ok: s => s.crowns >= 5 },
    { id: 'crown20', icon: '🤴', name: '默写大王', desc: '拿到 20 个默写皇冠', ok: s => s.crowns >= 20 },
    { id: 'gold5', icon: '🏅', name: '过目不忘', desc: '5 个字隔天还能默写出来（金皇冠）', ok: s => s.golds >= 5 },
    { id: 'combo5', icon: '🔥', name: '五连对', desc: '连续答对 5 题', ok: s => s.maxCombo >= 5 },
    { id: 'combo10', icon: '⚡', name: '十连对', desc: '连续答对 10 题', ok: s => s.maxCombo >= 10 },
    { id: 'full1', icon: '⭐', name: '满星小岛', desc: '把一个小岛的星星全部点亮', ok: s => s.fullThemes >= 1 },
    { id: 'trophy1', icon: '🏆', name: '守关勇士', desc: '通过 1 次守关挑战', ok: s => s.trophies >= 1 },
    { id: 'world2', icon: WORLDS[1].icon, name: `${WORLDS[1].name}探险家`, desc: `解锁第二世界「${WORLDS[1].name}」`, ok: s => s.worlds >= 2 },
    { id: 'world3', icon: WORLDS[2].icon, name: `${WORLDS[2].name}开拓者`, desc: `解锁第三世界「${WORLDS[2].name}」`, ok: s => s.worlds >= 3 },
    // 第四个世界起按世界表自动生成
    ...WORLDS.slice(3).map((w, k) => ({ id: `world${k + 4}`, icon: w.icon, name: `${w.name}开拓者`,
      desc: `解锁第${'一二三四五六七八九十'[k + 3] || k + 4}世界「${w.name}」`, ok: s => s.worlds >= k + 4 })),
    { id: 'trophyAll', icon: '🐲', name: '全岛征服者', desc: `通过全部 ${THEMES.length} 个守关挑战`, ok: s => s.trophies >= THEMES.length },
    { id: 'speed10', icon: '⏱️', name: '快手', desc: '限时挑战答对 10 题', ok: s => s.best >= 10 },
    { id: 'speed20', icon: '🚀', name: '闪电侠', desc: '限时挑战答对 20 题', ok: s => s.best >= 20 },
    { id: 'streak3', icon: '📅', name: '坚持 3 天', desc: '连续 3 天来学习', ok: s => s.streak >= 3 },
    { id: 'streak7', icon: '🗓️', name: '坚持 7 天', desc: '连续 7 天来学习', ok: s => s.streak >= 7 }
  ];

  // ---------- 存档（逐字段校验，坏字段用默认值） ----------
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const num = v => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0); // 只接受非负整数
  function load() {
    const raw = HZ.store.get(KEY, {});
    const streak = obj(raw.streak);
    return {
      badges: obj(raw.badges),
      trophies: obj(raw.trophies),
      streak: { last: typeof streak.last === 'string' ? streak.last : '', days: num(streak.days) },
      best: num(raw.best), perfect: num(raw.perfect), maxCombo: num(raw.maxCombo), level: num(raw.level),
      worlds: Math.max(1, num(raw.worlds)), // 已经庆祝过的解锁世界数
      unlockAll: raw.unlockAll === true,    // 家长手动全部解锁
      settings: readSettings(raw.settings),
      day: readDay(raw.day),
      reads: readReads(raw.reads)
    };
  }
  // 家长设置：tier 年龄档位（sprout 萌芽 4-5 岁 / grow 成长 6 岁以上）、rest 连续使用多少分钟提醒休息（0 关闭）
  function readSettings(v) {
    const s = obj(v);
    return {
      tier: s.tier === 'sprout' ? 'sprout' : 'grow',
      rest: [0, 10, 15, 20, 30].includes(s.rest) ? s.rest : 15
    };
  }
  // 今日任务的完成情况
  function readDay(v) {
    const d = obj(v);
    return {
      date: typeof d.date === 'string' ? d.date : '',
      review: d.review === true, fresh: num(d.fresh), game: d.game === true, done: d.done === true,
      due0: Number.isFinite(d.due0) && d.due0 >= 0 ? Math.floor(d.due0) : null, // 当天开始时到期的字数
      reviewed: num(d.reviewed), // 今天已经考过几个到期的字（复习、游戏里考到的都算）
      ms: num(d.ms)              // 今天复习累计用时
    };
  }
  // “我会读了”每个词/短句的情况：n 做过几次、first 第一次就读懂、ok 最近一次读懂。只认内容表里有的文本
  function readReads(v) {
    const all = obj(v);
    const out = {};
    window.HANZI_READS.forEach(g => g.items.forEach(({ t }) => {
      const r = obj(all[t]);
      if (num(r.n)) out[t] = { n: num(r.n), first: r.first === true, ok: r.ok === true };
    }));
    return out;
  }
  let meta = load();
  const save = () => HZ.store.set(KEY, meta);

  // ---------- 日期与连续天数 ----------
  function dayStr(d) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  const today = () => dayStr(new Date());
  const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dayStr(d); };

  function streakDays() {
    const { last, days } = meta.streak;
    return last === today() || last === yesterday() ? days : 0;
  }

  /** 今天有学习行为：更新连续天数。 */
  function activity() {
    if (meta.streak.last === today()) return;
    meta.streak.days = meta.streak.last === yesterday() ? meta.streak.days + 1 : 1;
    meta.streak.last = today();
    save();
    check();
  }

  // ---------- 今日任务：复习 → 学几个新字 → 玩一个游戏 ----------
  function rollDay() {
    if (meta.day.date !== today()) meta.day = Object.assign(readDay(null), { date: today() });
    if (meta.day.due0 !== null) return;
    // 当天第一次打开（或当天刚升级到这一版）：记下现在有几个字到期，今天的复习量和新字数由它决定
    meta.day.due0 = HZ.dueChars().length;
    save();
    HZL.add({ w: 'day', k: 'day', due: meta.day.due0 });
  }
  /** 今天的复习做到哪了。规则在 schedule.js。 */
  function review() {
    rollDay();
    const d = meta.day;
    const p = SCH.plan(d.due0, meta.settings.tier);
    const due = HZ.dueChars().length;
    const timeUp = d.ms >= p.minutes * 60000;
    const left = d.review || timeUp ? 0 : Math.max(0, Math.min(p.quota - d.reviewed, due));
    return {
      quota: p.quota, fresh: p.fresh, due, left, timeUp, done: left === 0,
      size: Math.min(p.batch, left),                                      // 下一批几个字
      no: Math.min(p.batches, Math.floor(d.reviewed / p.batch) + 1), batches: p.batches // 第几批 / 共几批
    };
  }
  function dayTasks() {
    const r = review();
    return { review: r.done, fresh: meta.day.fresh, target: r.fresh, game: meta.day.game, done: meta.day.done,
      all: r.done && meta.day.fresh >= r.fresh && meta.day.game };
  }
  /** 复习用时累计（毫秒）；一题超过上限按走开了算。 */
  function reviewTime(ms) {
    rollDay();
    meta.day.ms += Math.min(HZL.MAX_MS, num(ms));
    save();
  }
  /** 上报完成了一步：'review' 今天的复习量做完、'new' 新认识一个字、'game' 玩完一个游戏。 */
  function task(kind) {
    rollDay();
    if (kind === 'review') meta.day.review = true;
    else if (kind === 'new') meta.day.fresh++;
    else if (kind === 'game') meta.day.game = true;
    if (!meta.day.done && dayTasks().all) {
      meta.day.done = true;
      toast('🎉', '今天的任务完成啦！', '去休息一下眼睛吧', S.taskDone);
    }
    save();
  }
  function setSetting(key, value) {
    meta.settings = readSettings(Object.assign({}, meta.settings, { [key]: value }));
    save();
  }

  // ---------- 世界解锁 ----------
  /** 世界 i 的守关进度：已拿奖杯数 / 解锁下一个世界需要的数量。 */
  function worldProgress(i) {
    const w = WORLDS[i];
    return { got: w.themes.filter(id => meta.trophies[id]).length, need: w.need, total: w.themes.length };
  }
  /** 只按守关进度算是否解锁（不看家长开关）：徽章和“新世界开启”提示以它为准。 */
  function earnedWorld(i) {
    if (i <= 0) return true;
    if (!earnedWorld(i - 1)) return false;
    const p = worldProgress(i - 1);
    return p.got >= p.need;
  }
  const worldUnlocked = i => meta.unlockAll || earnedWorld(i);
  const earnedCount = () => WORLDS.filter((_, i) => earnedWorld(i)).length;
  function setUnlockAll(on) {
    meta.unlockAll = !!on; // 只影响能不能进，不发徽章、不动庆祝记录
    save();
  }
  // 出题时只用已解锁世界里的字做干扰项
  const worldOfChar = {};
  THEMES.forEach(t => t.chars.forEach(x => { if (!(x.c in worldOfChar)) worldOfChar[x.c] = t.world || 0; }));
  HZ.isOpen = x => worldUnlocked(worldOfChar[x.c] || 0);
  HZ.beforeAnswer = rollDay;
  HZ.onDueAnswered = () => { meta.day.reviewed++; save(); };

  // ---------- 统计、等级 ----------
  function stats() {
    const count = i => ALL.filter(x => HZ.getStars(x.c)[i]).length;
    return {
      stars: HZ.countStars(ALL),
      read: count(0), write: count(1), play: count(2),
      crowns: ALL.filter(x => HZ.hasCrown(x.c)).length,
      golds: ALL.filter(x => HZ.hasGold(x.c)).length,
      fullThemes: THEMES.filter(t => HZ.countStars(t.chars) === HZ.maxStars(t.chars)).length,
      trophies: THEMES.filter(t => meta.trophies[t.id]).length,
      worlds: earnedCount(),
      best: meta.best, perfect: meta.perfect, maxCombo: meta.maxCombo, streak: streakDays()
    };
  }

  function level() {
    const stars = HZ.countStars(ALL);
    let index = 0;
    LEVELS.forEach((l, i) => { if (stars >= l.at) index = i; });
    const cur = LEVELS[index];
    const next = LEVELS[index + 1] || null;
    const pct = next ? Math.round((stars - cur.at) / (next.at - cur.at) * 100) : 100;
    return { index, cur, next, stars, pct, need: next ? next.at - stars : 0 };
  }

  // ---------- 提示条 ----------
  const queue = [];
  let showing = false;
  /** say 是提示条出现时朗读的话（有录音的固定句子）。 */
  function toast(icon, title, sub, say) {
    queue.push({ icon, title, sub, say });
    if (!showing) nextToast();
  }
  function nextToast() {
    const t = queue.shift();
    if (!t) { showing = false; return; }
    showing = true;
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<span class="toast-icon">${t.icon}</span><span><b>${t.title}</b><small>${t.sub}</small></span>`;
    document.getElementById('fx').appendChild(el);
    HZ.sfx.win();
    HZ.celebrate(16);
    // 不识字的孩子也能知道得到了什么。稍等一下再读：此刻正在说表扬语或题目时就不抢话
    setTimeout(() => HZ.speakIdle(t.say || t.title), 400);
    // 不用 HZ.later：切页时提示条也要正常消失
    setTimeout(() => { el.remove(); nextToast(); }, 2800);
  }

  /** 检查有没有新徽章 / 升级，有就记下并弹提示。 */
  function check(quiet) {
    const s = stats();
    let dirty = false;
    BADGES.forEach(b => {
      if (!meta.badges[b.id] && b.ok(s)) {
        meta.badges[b.id] = today();
        dirty = true;
        if (!quiet) toast(b.icon, `获得徽章：${b.name}`, b.desc, S.badge);
      }
    });
    const lv = level();
    if (lv.index > meta.level) {
      meta.level = lv.index;
      dirty = true;
      if (!quiet) toast(lv.cur.icon, `升级啦：${lv.cur.name}`, `已经有 ${lv.stars} 颗星`, S.levelUp);
    }
    while (meta.worlds < s.worlds) { // 一次跨过多个世界时逐个提示
      const w = WORLDS[meta.worlds];
      meta.worlds++;
      dirty = true;
      if (!quiet) toast(w.icon, `新世界开启：${w.name}`, '回到汉字园看看有哪些新的小岛吧', S.newWorld);
    }
    if (dirty) save();
  }

  // ---------- 各玩法上报 ----------
  function combo(n) {
    if (n > meta.maxCombo) { meta.maxCombo = n; save(); check(); }
  }
  function perfectWrite() {
    meta.perfect++;
    save();
    check();
  }
  function trophy(themeId) {
    if (meta.trophies[themeId]) return false;
    meta.trophies[themeId] = today();
    save();
    check();
    return true;
  }
  /** 上报限时挑战得分；返回 true 表示破纪录。 */
  function timedScore(n) {
    if (n <= meta.best) return false;
    meta.best = n;
    save();
    check();
    return true;
  }

  /** 记一次“我会读了”的结果。ok = 没听提示、第一次就选对。返回 true 表示这是第一次见到这个词/句。 */
  function readResult(t, ok) {
    const old = meta.reads[t];
    meta.reads[t] = { n: (old ? old.n : 0) + 1, first: old ? old.first : !!ok, ok: !!ok };
    save();
    return !old;
  }

  function reset() {
    // 只清学习记录，家长设置保留
    meta = { badges: {}, trophies: {}, streak: { last: '', days: 0 }, best: 0, perfect: 0, maxCombo: 0, level: 0,
      worlds: 1, unlockAll: meta.unlockAll, settings: meta.settings, day: readDay(null), reads: {} };
    save();
    HZL.reset();
  }

  HZ.onChange = () => check();
  check(true); // 启动时静默补齐：已有的进度直接算数，不弹一串提示
  rollDay();

  window.HZR = {
    level, streakDays, activity, combo, perfectWrite, trophy, timedScore, reset,
    worldProgress, worldUnlocked, setUnlockAll, dayTasks, task, setSetting,
    review, reviewTime, readResult,
    reads: () => meta.reads,
    settings: () => meta.settings,
    unlockAll: () => meta.unlockAll,
    hasTrophy: id => !!meta.trophies[id],
    best: () => meta.best,
    badges: () => BADGES.map(b => ({ icon: b.icon, name: b.name, desc: b.desc, got: !!meta.badges[b.id] }))
  };
})();
