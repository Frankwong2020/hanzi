// 复习安排的规则：每天复习多少、学几个新字，答对答错之后隔几天再考。
// 只有规则，不碰页面和存储（core.js、rewards.js 调用它），用 node tools/test-learning.mjs 可以单独测。
// 数值来自 2026-12-28 会议结论，是试运行值；家长页“学习效果”有真实数据后再调。
(function () {
  'use strict';
  const GAPS = [0, 1, 2, 4, 7, 15, 30]; // 掌握等级 → 隔几天再考
  const TOP = GAPS.length - 1;
  // steps: [当天开始时到期字数的上限, 当天新字数]；cap 当天最多复习几个；batch 每批几个；minutes 累计多久就停
  const TIERS = {
    grow: { steps: [[10, 3], [18, 2], [Infinity, 1]], cap: 24, batch: 8, minutes: 10 },
    sprout: { steps: [[8, 2], [Infinity, 1]], cap: 16, batch: 8, minutes: 8 }
  };

  // 存档可能被导入的文件改过：只接受非负整数，其它一律当 0
  const num = v => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const isDay = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
  const DAY = 86400000;
  // 日期都是“年-月-日”的字符串，按 UTC 算加减，不受夏令时影响
  const addDays = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10);
  const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

  /** 当天的安排。dueAtStart 是当天开始时到期的字数。 */
  function plan(dueAtStart, tier) {
    const t = TIERS[tier] || TIERS.grow;
    const due = num(dueAtStart);
    const quota = Math.min(due, t.cap);
    return { fresh: t.steps.find(s => due <= s[0])[1], quota, batch: t.batch, batches: Math.ceil(quota / t.batch), minutes: t.minutes };
  }

  /** 这个字今天是不是该复习（还没学过的字不算）。 */
  const isDue = (r, today) => isDay(r.due) && r.due <= today;

  /** 这次到期的复习，是隔了几天才考的（答错后都是隔 1 天，不管还在第几级）。 */
  function gapOf(r) {
    if (isDay(r.missDay) && isDay(r.due) && addDays(r.missDay, 1) === r.due) return 1;
    return GAPS[Math.min(TOP, num(r.box))] || 1;
  }

  /**
   * 按一次作答更新 r 的 box / due / lapse / missDay。
   * 答对：到期的（或第一次考的）字升一级；没到期的不变，所以当天补答对不会升级。
   * 答错：降一级（最低 1 级），明天再考；连续两次到期都答错，回到 1 级。同一天答错多次只降一次。
   */
  function grade(r, ok, today) {
    const ready = !isDay(r.due) || r.due <= today;
    const box = Math.min(TOP, num(r.box));
    if (ok) {
      if (!ready) return;
      r.box = Math.min(TOP, box + 1);
      r.due = addDays(today, GAPS[r.box]);
      delete r.lapse;
      return;
    }
    if (r.missDay === today) return;
    r.box = ready && num(r.lapse) > 0 ? 1 : Math.max(1, box - 1);
    if (ready) r.lapse = num(r.lapse) + 1; // 连续几次到期答错
    r.missDay = today;
    r.due = addDays(today, 1);
  }

  /** 复习的先后：逾期天数占间隔的比例越高、越常出错，越先考。 */
  function priority(r, today) {
    const gap = GAPS[Math.min(TOP, num(r.box))] || 1;
    const late = isDay(r.due) ? Math.max(0, daysBetween(r.due, today)) / gap : 0;
    const trouble = num(r.lapse) > 0 ? 1 : Math.min(1, num(r.wrong) / Math.max(1, num(r.seen))) / 2;
    return late + trouble;
  }

  window.HZSchedule = { GAPS, TIERS, num, isDay, addDays, daysBetween, plan, isDue, gapOf, grade, priority };
})();
