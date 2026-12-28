// 作答记录：首次答案、用时、题型、在哪里中途退出。只存在本机（每个账户一份），随“导出进度文件”一起带走。
// 家长页的“学习效果”由它算出来；复习安排不依赖它，丢了也不影响学习。
(function () {
  'use strict';
  const HZ = window.HZ;
  const SCH = window.HZSchedule;
  const KEY = window.HZP.key('hanzi-log-v1');
  const MAX = 3000;          // 只留最近这么多条（每条约 60 字节），免得把浏览器存储占满、连累进度存档
  const MAX_MS = 90000;      // 一题超过这么久多半是走开了，按这个数记
  const FIRST = ['listen', 'word', 'picture', 'meaning']; // 选择题的首次作答；补答、热身、自评用别的 k

  // 一条记录：d 日期、w 在哪（review/game/boss/timed/learn/read）、k 题型或事件、c 字或句子、ok 1/0、
  // p 错选成的字、ms 用时、g 这次复习隔了几天（没到期不记）、h 1=读句子时点字听过、i/n 退出时做到第几题/共几题
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : null);
  function load() {
    const raw = HZ.store.get(KEY, {});
    const list = (Array.isArray(raw.list) ? raw.list : [])
      .filter(e => obj(e) && SCH.isDay(e.d) && typeof e.k === 'string' && typeof e.w === 'string').slice(-MAX);
    const open = obj(raw.open);
    return { list, open: open && SCH.isDay(open.d) && typeof open.w === 'string' ? open : null };
  }
  const data = load();

  function save() {
    if (data.list.length > MAX) data.list = data.list.slice(-MAX);
    HZ.store.set(KEY, data);
  }

  const cleanMs = ms => Math.min(MAX_MS, SCH.num(ms));
  function add(entry) {
    const e = Object.assign({ d: HZ.today() }, entry);
    if ('ok' in e) e.ok = e.ok ? 1 : 0;
    if ('ms' in e) e.ms = cleanMs(e.ms);
    Object.keys(e).forEach(k => { if (e[k] === undefined) delete e[k]; });
    data.list.push(e);
    save();
  }

  // ---------- 在哪里退出 ----------
  // 开始一局时记下“正在做”，做完清掉；切走页面、或者下次打开时发现还留着，就是中途退出
  function begin(w, n) { leave(); data.open = { d: HZ.today(), w, i: 0, n }; save(); }
  function at(i, n) { if (data.open) { data.open.i = i; data.open.n = n; save(); } }
  function end() { if (data.open) { data.open = null; save(); } }
  function leave() {
    if (!data.open) return;
    const { d, w, i, n } = data.open;
    data.open = null;
    if (SCH.num(n) && SCH.num(i) >= SCH.num(n)) { save(); return; } // 题都做完了，只是没等到结算页
    add({ d, w, k: 'exit', i: SCH.num(i), n: SCH.num(n) });
  }
  leave();

  /** 最近 days 天的学习效果（家长页用）。只输出数字和固定的场所代号，不带出存档里的文字。 */
  function summary(days) {
    const from = SCH.addDays(HZ.today(), 1 - days);
    const list = data.list.filter(e => e.d >= from);
    const rate = rows => ({ ok: rows.filter(e => e.ok === 1).length, all: rows.length });
    const daysRows = list.filter(e => e.k === 'day');
    const weekAgo = SCH.addDays(HZ.today(), -7);
    const before = daysRows.filter(e => e.d <= weekAgo).pop();
    const exits = {};
    list.filter(e => e.k === 'exit').forEach(e => { exits[e.w] = (exits[e.w] || 0) + 1; });
    const reviewMs = list.filter(e => e.w === 'review' && e.ms > 0);
    return {
      dueWeekAgo: before ? SCH.num(before.due) : null,
      // 隔了一周以上才考、第一次就答对。自己先读时没读对、或由家长判定的，也是那次复习的结果
      weekLater: rate(list.filter(e => [...FIRST, 'self', 'parent'].includes(e.k) && SCH.num(e.g) >= 7)),
      self: rate(list.filter(e => e.k === 'self')),
      parent: rate(list.filter(e => e.k === 'parent')),
      again: list.filter(e => e.w === 'read' && e.k === 'again').length,
      perReviewSec: reviewMs.length ? Math.round(reviewMs.reduce((s, e) => s + SCH.num(e.ms), 0) / reviewMs.length / 1000) : null,
      exits
    };
  }

  function reset() { data.list = []; data.open = null; save(); }

  window.HZL = { add, begin, at, end, leave, summary, reset, MAX_MS };
})();
