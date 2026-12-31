// 数学园、英语园、十万个为什么共用的部分：存档、星星、小岛开没开、今日推荐，以及大门页面和科目页面。
// 存档是每个账户一个键 hanzi-park-v1，和汉字的进度分开放，互不影响。
(function () {
  'use strict';
  const HZ = window.HZ;
  const HZR = window.HZR;
  const HZP = window.HZP;
  const SCH = window.HZSchedule;
  const SAY = window.PARK_SAY;
  const S = SAY.fixed;
  const KEY = HZP.key('hanzi-park-v1');
  const SUBS = ['math', 'en', 'why'];
  const KEEP_DAYS = 14;        // 每天的练习量只留最近这么多天（家长页看最近 7 天）
  const PASS_SHARE = 0.7;      // 一个岛上这么大比例的关卡拿到星，下一个岛开启
  const KEY_PASS = 6;          // 开门挑战：8 道题里第一次就答对这么多道
  const WHY_GAPS = [2, 7, 21]; // 知识卡过几天再问；三次都答对就不再问
  const WHY_TASK = 2;          // 一天看完这么多个问题，才算“玩一个游戏”（一个问题点几下就过去了）
  const ROUND = 8;
  const VERSION = 2;           // 存档的版本。没有这个字段的是第 1 版
  // 第 1 版的英语园只有 4 个岛（字母、看图认词、常见词、读句子）。第 2 版按美国的年级排成 16 个岛：
  // 旧的“常见词”现在排第 3（前面加了“听字母的音”），旧的“读句子”排第 6。
  // 孩子用开门挑战打开过的岛要一直开着，连同排在它前面的新岛：旧的第几个岛 → 现在的哪几个岛
  const KEY_MOVES = { en: { 1: [1], 2: [2, 3], 3: [2, 3, 4, 5, 6] } };

  // ---------- 存档：读的时候逐字段校验 ----------
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const num = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
  const isDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const date = v => (isDate(v) ? v : '');
  const each = (v, fn) => Object.keys(obj(v)).forEach(k => fn(k, v[k]));

  function readSub(v) {
    const skills = {}, keys = {};
    each(obj(v).skills, (id, r) => {
      const x = obj(r);
      skills[id] = { s: Math.min(3, num(x.s)), n: num(x.n), d: date(x.d), ok: num(x.ok), all: num(x.all) };
    });
    // 钥匙的键是岛的编号：别的键名一律不收（旧存档挪钥匙时要拿它去查表，constructor 这种名字会查到别的东西）
    each(obj(v).keys, (i, on) => { if (on === true && /^\d+$/.test(i)) keys[i] = true; });
    return { skills, keys };
  }
  function readCards(v) {
    const out = {};
    each(v, (id, r) => {
      const x = obj(r);
      if (isDate(x.d)) out[id] = { d: x.d, n: Math.min(WHY_GAPS.length, num(x.n)), due: date(x.due) };
    });
    return out;
  }
  const readStat = v => ({ n: num(obj(v).n), ok: num(obj(v).ok), all: num(obj(v).all) });
  function readDays(v) {
    const out = {};
    // 晚于今天的日期不要（平板的时间调快过又调回来）：否则它们一直占着这 14 个位置，今天的反而留不下
    Object.keys(obj(v)).filter(d => isDate(d) && d <= HZ.today()).sort().slice(-KEEP_DAYS).forEach(d => {
      out[d] = {};
      SUBS.forEach(s => { out[d][s] = readStat(obj(v[d])[s]); });
    });
    return out;
  }
  /** 旧版本存档里“打开过的岛”换成现在的编号。 */
  function moveKeys(sub, keys) {
    const map = KEY_MOVES[sub];
    if (!map) return keys;
    const out = {};
    Object.keys(keys).forEach(i => (Object.prototype.hasOwnProperty.call(map, i) ? map[i] : []).forEach(n => { out[n] = true; }));
    return out;
  }
  function read(raw) {
    const r = obj(raw);
    const last = {}, level = {};
    SUBS.forEach(s => {
      last[s] = date(obj(r.last)[s]);
      const lv = obj(r.level)[s];
      if (typeof lv === 'string' && /^[a-z0-9]{1,8}$/.test(lv)) level[s] = lv;
    });
    const out = {
      v: VERSION,
      math: readSub(r.math), en: readSub(r.en), why: { cards: readCards(obj(r.why).cards) },
      days: readDays(r.days), last,
      open: r.open === true, // 家长手动把三个园的小岛全部打开
      level                  // 家长选的“从哪个年级学起”（现在只有英语园有）；没选就没有这一项
    };
    if (num(r.v) < VERSION) ['math', 'en'].forEach(s => { out[s].keys = moveKeys(s, out[s].keys); });
    return out;
  }
  // 存档不是合法的 JSON：先把原文另存一份，免得下一次保存把它盖掉（和汉字进度的做法一样，清空账户时一起清）
  (function keepBroken() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      try { JSON.parse(raw); } catch (e) {
        console.warn('新园的存档损坏，已备份并重置', e);
        localStorage.setItem(KEY + '-broken', raw);
      }
    } catch (e) { console.warn('读不了本地存储', e); }
  })();
  let data = read(HZ.store.get(KEY, {}));
  const save = () => HZ.store.set(KEY, data);

  // ---------- 关卡记录 ----------
  const EMPTY = { s: 0, n: 0, d: '', ok: 0, all: 0 };
  const skill = (sub, id) => data[sub].skills[id] || EMPTY;
  function own(sub, id) {
    if (!data[sub].skills[id]) data[sub].skills[id] = Object.assign({}, EMPTY);
    return data[sub].skills[id];
  }
  function today(sub) {
    const d = HZ.today();
    if (!data.days[d]) {
      data.days[d] = {};
      SUBS.forEach(s => { data.days[d][s] = readStat(null); });
      data.days = readDays(data.days); // 顺手丢掉太旧的
    }
    return data.days[d][sub];
  }
  function tally(sub, first, total) {
    const t = today(sub);
    t.n++; t.ok += first; t.all += total;
    data.last[sub] = HZ.today();
  }
  /** 做完一关：记下星星（只升不降）。返回这次几颗星、是不是比以前多。 */
  function finishRound(sub, id, first, total) {
    const r = own(sub, id);
    const stars = window.HZQuiz.starsFor(first, total);
    const better = stars > r.s;
    r.n++; r.d = HZ.today(); r.ok += first; r.all += total;
    if (better) r.s = stars;
    tally(sub, first, total);
    save();
    return { stars, better };
  }
  /** 做完一组混合题（今日一练、开门挑战）：不改星星，只给每道题所属的关卡记账。 */
  function finishMixed(sub, res) {
    res.per.forEach(p => {
      if (!p.skill) return;
      const r = own(sub, p.skill);
      r.all++;
      if (p.ok) r.ok++;
    });
    tally(sub, res.first, res.total);
    save();
  }
  const stars = sub => Object.values(data[sub].skills).reduce((n, r) => n + r.s, 0);
  // 内容表里已经没有的卡（以后删掉或改了名的问题）不算数，免得“有 1 张该复习了”点进去却没有题
  const knownCard = id => !(PARKS.why && PARKS.why.has) || PARKS.why.has(id);
  const cardCount = () => Object.keys(data.why.cards).filter(knownCard).length;
  const totalStars = () => stars('math') + stars('en') + cardCount();

  // ---------- 小岛开没开 ----------
  const passed = (sub, island) => island.skills.filter(k => skill(sub, k.id).s > 0).length;
  const need = island => Math.ceil(island.skills.length * PASS_SHARE);
  function isOpen(cfg, i) {
    if (i <= 0 || data.open || data[cfg.sub].keys[i] || i < cfg.tierOpen()) return true;
    // 玩过的岛不再锁上（比如家长把年龄档位调小了）
    if (cfg.islands[i].skills.some(k => skill(cfg.sub, k.id).n > 0)) return true;
    return isOpen(cfg, i - 1) && passed(cfg.sub, cfg.islands[i - 1]) >= need(cfg.islands[i - 1]);
  }
  function setOpenAll(on) { data.open = !!on; save(); }
  /** 家长选的年级；没选（自动）是空字符串。各园自己决定“自动”是什么（英语园看年龄档位）。 */
  const level = sub => data.level[sub] || '';
  function setLevel(sub, id) {
    const ok = PARKS[sub] && (PARKS[sub].levels || []).some(l => l.id === id);
    if (ok) data.level[sub] = id; else delete data.level[sub];
    save();
  }

  // ---------- 知识卡 ----------
  const card = id => data.why.cards[id] || null;
  /** 第一次答对小问题：收下知识卡，过两天再问。 */
  function learnCard(id) {
    if (data.why.cards[id]) return false;
    data.why.cards[id] = { d: HZ.today(), n: 0, due: SCH.addDays(HZ.today(), WHY_GAPS[0]) };
    save();
    return true;
  }
  /** “还记得吗”的结果：答对往后排，三次都对就不再问；答错明天再问。 */
  function recallCard(id, ok) {
    const c = data.why.cards[id];
    if (!c) return;
    if (ok) {
      c.n = Math.min(WHY_GAPS.length, c.n + 1);
      c.due = c.n < WHY_GAPS.length ? SCH.addDays(HZ.today(), WHY_GAPS[c.n]) : '';
    } else c.due = SCH.addDays(HZ.today(), 1);
    save();
  }
  const dueCards = () => Object.keys(data.why.cards)
    .filter(id => knownCard(id) && data.why.cards[id].due && data.why.cards[id].due <= HZ.today());
  /** 看完一个问题或做完一道“还记得吗”：记练习量。 */
  function whyDone(ok) {
    tally('why', ok ? 1 : 0, 1);
    save();
  }
  /** 连续天数和今日任务。会弹提示条，所以和结算页一起出，不跟着 whyDone 立刻做。 */
  function whyCredit() {
    HZR.activity();
    if (today('why').n >= WHY_TASK) HZR.task('game');
  }

  // ---------- 今日推荐 ----------
  /** 汉字的复习和新字没做完 → 汉字园；三步都做完了 → 不推荐；否则推荐最久没去的那个园。 */
  function recommend() {
    const t = HZR.dayTasks();
    if (!t.review || t.fresh < t.target) return 'hanzi';
    if (t.all) return '';
    return SUBS.slice().sort((a, b) => (data.last[a] < data.last[b] ? -1 : data.last[a] > data.last[b] ? 1 : 0))[0];
  }

  /** 最近 days 天某个园练了几组、第一次就答对多少。 */
  function recent(sub, days) {
    const from = SCH.addDays(HZ.today(), 1 - days);
    const out = { n: 0, ok: 0, all: 0 };
    Object.keys(data.days).filter(d => d >= from && d <= HZ.today()).forEach(d => {
      const t = data.days[d][sub];
      out.n += t.n; out.ok += t.ok; out.all += t.all;
    });
    return out;
  }

  /** 清空学习记录。“全部打开”和年级是家长的设置，保留（汉字园清空时也保留设置）。 */
  function reset() {
    data = Object.assign(read({}), { open: data.open, level: data.level });
    save();
  }

  // ---------- 页面 ----------
  const PARKS = {};       // 各园登记的配置（math.js / english.js / why.js 加载时登记）
  const register = cfg => { PARKS[cfg.sub] = cfg; };
  const ui = () => window.HZUI;
  const qStars = n => window.HZQuiz.starsHtml(n);
  let spoken = '';        // 大门今天已经说过哪句推荐

  function gate(app) {
    const me = HZP.current();
    const all = window.HANZI_THEMES.flatMap(t => t.chars);
    const hanziStars = HZ.countStars(all);
    const rv = HZR.review();
    const t = HZR.dayTasks();
    const rec = recommend();
    const due = dueCards().length;
    const passedAll = sub => PARKS[sub].islands.reduce((n, isl) => n + passed(sub, isl), 0);
    const cards = [
      { id: 'hanzi', icon: '<i class="kai">字</i>', name: '汉字园', color: '#ff8a5c',
        line: rv.left ? `今天要复习 ${rv.left} 个字` : `认识 ${all.filter(x => HZ.getStars(x.c)[0]).length} 个字` },
      { id: 'math', icon: '🔢', name: '数学园', color: '#4aa8e8', line: `★ ${stars('math')}　过了 ${passedAll('math')} 关` },
      { id: 'en', icon: '🔤', name: '英语园', color: '#3aa76d', line: `★ ${stars('en')}　过了 ${passedAll('en')} 关` },
      { id: 'why', icon: '💡', name: '十万个为什么', color: '#8e6bd6',
        line: `知识卡 ${cardCount()} / ${PARKS.why.total}${due ? `　${due} 张该复习了` : ''}` }
    ];
    const step = (ok, text) => `<span class="step${ok ? ' ok' : ''}">${ok ? '✅' : '⬜'} ${text}</span>`;
    app.innerHTML = `
      ${ui().topbar(SAY.NAME, null, `<span class="total">★ ${hanziStars + totalStars()}</span>`,
        `<a class="who-chip" href="#/who" title="换一个小朋友"><span>${me.avatar}</span><b>${ui().esc(me.name)}</b></a>`)}
      <main class="gate">
        <section class="task-card${t.all ? ' done' : ''}">
          <b>${t.all ? '🎉 今日任务完成' : '📋 今日任务'}</b>
          ${step(t.review, `复习老朋友${rv.quota && !t.review ? ` ${rv.quota - rv.left}/${rv.quota}` : ''}`)}
          ${step(t.fresh >= t.target, `认识新字 ${Math.min(t.fresh, t.target)}/${t.target}`)}
          ${step(t.game, '玩一个游戏（哪个园都算）')}
        </section>
        <div class="gate-grid">
          ${cards.map(c => `
            <a class="gate-card${c.id === rec ? ' rec' : ''}" href="#/${c.id}" style="--c:${c.color}">
              ${c.id === rec ? '<em class="rec-tag">👉 今天先来这里</em>' : ''}
              <span class="gate-icon">${c.icon}</span>
              <b>${c.name}</b>
              <small>${c.line}</small>
            </a>`).join('')}
        </div>
        ${HZ.hasSpeech ? '' : '<p class="notice">这个浏览器不支持朗读，建议用 Edge、Chrome 或 Safari 打开。</p>'}
        <div class="footer-links"><a class="link" href="#/parent">👪 家长专区</a></div>
      </main>`;
    // 不识字的孩子靠这一句知道今天先去哪；同一句一天只说一次。
    // iPad 上页面刚打开（或刚换了小朋友）、还没人点过屏幕时系统不让出声：这一次不算说过，回到大门时再说
    const line = { hanzi: S.gateHanzi, math: S.gateMath, en: S.gateEn, why: S.gateWhy }[rec];
    if (line && spoken !== HZ.today() + rec) {
      if (HZ.touched()) spoken = HZ.today() + rec;
      HZ.speak(line);
    }
  }

  /** 数学园 / 英语园的首页：今日一练 + 一个个小岛。 */
  function home(app, cfg) {
    const sub = cfg.sub;
    const firstLocked = cfg.islands.findIndex((_, i) => !isOpen(cfg, i));
    // 按年级分段的园（英语）：今日一练下面一排年级的小按钮，点一下滚到那个年级——岛多，从二年级学起的孩子不用翻四五屏；正在学的年级标出来
    const firstOf = cfg.islands.map((isl, i) => i).filter(i => cfg.islands[i].group && (i === 0 || cfg.islands[i - 1].group !== cfg.islands[i].group));
    const at = cfg.startAt ? cfg.startAt() : -1;
    const jump = firstOf.length > 1 ? `<nav class="grade-jump">${firstOf.map(i => `
          <button type="button" data-grade="${i}"${i === at ? ' class="on"' : ''}>${cfg.islands[i].group.replace(/（.*）/, '')}</button>`).join('')}</nav>` : '';
    app.innerHTML = `
      ${ui().topbar(`${cfg.icon} ${cfg.title}`, '#/', `<span class="total">★ ${stars(sub)}</span>`)}
      <main class="park-sub" style="--c:${cfg.color}">
        <a class="daily-btn" href="#/${sub}/daily">
          <span>🎯</span><b>今日一练</b>
          <small>${ROUND} 道题，新的和学过的混着来${today(sub).n ? `　今天练了 ${today(sub).n} 组` : ''}</small>
        </a>
        ${jump}
        ${cfg.islands.map((isl, i) => {
          const open = isOpen(cfg, i);
          const got = passed(sub, isl);
          // 按年级分段的园（英语）：每个年级的第一个岛前面加一条年级的标签
          const tag = firstOf.includes(i) ? `<h3 class="grade-tag" id="grade-${i}"><span>${isl.group}</span></h3>` : '';
          const head = `<h2 class="section">${isl.icon} ${isl.name}
            <small>${open ? `${got} / ${isl.skills.length} 关有星${got === isl.skills.length ? ' 🏆' : ''}` : '🔒 还没开启'}</small></h2>`;
          if (open) {
            return `${tag}<section class="island">${head}<div class="skill-grid">${isl.skills.map(k => `
              <a class="skill-card" href="#/${sub}/${k.id}">
                <span class="skill-icon">${k.icon}</span><b>${k.name}</b>${qStars(skill(sub, k.id).s)}
              </a>`).join('')}</div></section>`;
          }
          const prev = cfg.islands[i - 1];
          const more = Math.max(1, need(prev) - passed(sub, prev));
          // 岛多的园（英语有 16 个）：锁着的岛只有最近的那个列出关卡，后面的只留一行名字
          const chips = cfg.compact && i !== firstLocked ? ''
            : `<div class="theme-chips">${isl.skills.map(k => `<span>${k.icon} ${k.name}</span>`).join('')}</div>`;
          return `${tag}<section class="island locked">${head}
            ${chips}
            ${i === firstLocked ? `<p class="hint left">在「${prev.name}」再拿到 ${more} 关的星星就开启。已经会了？
              <a class="btn small" href="#/${sub}/key/${i}">🗝️ 开门挑战</a></p>` : ''}
          </section>`;
        }).join('')}
      </main>`;
    app.querySelectorAll('.grade-jump button').forEach(b => b.addEventListener('click', () => {
      const tag = document.getElementById('grade-' + b.dataset.grade);
      if (!tag) return;
      // 滚到哪儿自己算：顶栏是吸顶的，要让出它的高度。不用 scrollIntoView 加 scroll-margin-top——iOS 14 以前的 Safari 不认后者，标签会钻到顶栏底下
      const bar = app.querySelector('.topbar');
      const top = Math.max(0, Math.round(tag.getBoundingClientRect().top + window.pageYOffset - (bar ? bar.offsetHeight : 0) - 12));
      if ('scrollBehavior' in document.documentElement.style) window.scrollTo({ top, behavior: 'smooth' });
      else window.scrollTo(0, top); // 老浏览器不会慢慢滚，直接到位
    }));
  }

  // ---------- 出题：今日一练、开门挑战 ----------
  const openSkills = cfg => cfg.islands.flatMap((isl, i) => (isOpen(cfg, i) ? isl.skills : []));
  /** 今日一练：5 道“正在学的”（两关）+ 3 道已经过关的。 */
  function dailyQuestions(cfg) {
    const list = openSkills(cfg);
    const sub = cfg.sub;
    const s = k => skill(sub, k.id).s;
    const from = i => Math.max(0, list.indexOf(cfg.islands[Math.max(0, i)].skills[0]));
    let ahead;
    if (cfg.startAt) {
      // 能选年级的园（英语）：从所选年级的第一个岛起，按顺序找还没拿过星的关卡，再是没到三星的；这个年级以后的都三星了，才轮到前面年级的。
      // 不按“最远过关处”：小岛重新排过、中间插了新岛（旧版本玩过“读句子”的孩子），新岛也不会被跳过去
      const at = from(cfg.startAt()), after = list.slice(at);
      ahead = after.filter(k => s(k) === 0).concat(after.filter(k => s(k) > 0), list.slice(0, at)).filter(k => s(k) < 3);
    } else {
      // 最远过关处的后面两关。还没有任何过关记录：从年龄档位对应的那个岛开始，不让大孩子从“数到 5”做起
      const far = list.reduce((m, k, i) => (s(k) > 0 ? i : m), -1);
      const start = far >= 0 ? far + 1 : from(cfg.tierOpen() - 2);
      ahead = list.slice(start).concat(list.slice(0, start)).filter(k => s(k) < 3);
    }
    // 全部三星了：随机挑两关，不要老是最前面的“数到 5”
    const front = (ahead.length ? ahead : HZ.shuffle(list)).slice(0, 2);
    const done = HZ.shuffle(list.filter(k => s(k) > 0 && !front.includes(k))).slice(0, 3);
    const plan = [...done, front[0], front[0], front[0], ...Array(ROUND).fill(front[front.length - 1])].slice(0, ROUND);
    return cfg.pick(plan.map(k => k.id));
  }
  /** 开门挑战：上一个岛的各关轮着出。 */
  function keyQuestions(cfg, i) {
    const ids = HZ.shuffle(cfg.islands[i - 1].skills).map(k => k.id);
    return cfg.pick(Array.from({ length: ROUND }, (_, n) => ids[n % ids.length]).sort());
  }

  /** 做一组题并出结算页。mode: { kind: 'skill', skill, island } | { kind: 'daily' } | { kind: 'key', i } */
  function play(app, cfg, mode) {
    const sub = cfg.sub;
    const title = mode.kind === 'daily' ? '🎯 今日一练' : mode.kind === 'key' ? '🗝️ 开门挑战' : `${mode.skill.icon} ${mode.skill.name}`;
    app.innerHTML = `${ui().topbar(title, `#/${sub}`)}<main id="stage" class="park-stage" style="--c:${cfg.color}"></main>`;
    const stage = document.getElementById('stage');
    const again = () => { HZ.clearTimers(); HZ.stopSpeak(); play(app, cfg, mode); };
    const questions = mode.kind === 'daily' ? dailyQuestions(cfg)
      : mode.kind === 'key' ? keyQuestions(cfg, mode.i) : cfg.round(mode.skill.id);
    const result = o => {
      stage.innerHTML = window.HZGames.resultHtml(Object.assign({ replay: true, backHash: `#/${sub}`, backLabel: `回到${cfg.title}` }, o));
      const btn = stage.querySelector('[data-replay]'); // 开门成功时没有“再来一次”
      if (btn) btn.addEventListener('click', again);
    };
    // 今日任务和连续天数会弹提示条：平时和结算页一起出；表扬还没念完就走了的，由 onLeave 补记
    const credit = () => { HZR.task('game'); HZR.activity(); };
    window.HZQuiz.run(stage, {
      sub, lang: cfg.lang, questions, intro: mode.kind === 'key' ? S.keyRule : '',
      // 最后一题判定的那一刻就记账：星星、练习量、开门
      onScore(res) {
        if (mode.kind === 'skill') {
          const before = passed(sub, mode.island);
          const r = finishRound(sub, mode.skill.id, res.first, res.total);
          const whole = r.better && before < mode.island.skills.length && passed(sub, mode.island) === mode.island.skills.length;
          return { r, whole };
        }
        finishMixed(sub, res);
        const win = mode.kind === 'key' && res.first >= KEY_PASS;
        if (win) { data[sub].keys[mode.i] = true; save(); }
        return { win };
      },
      onLeave: credit,
      onFinish(res, got) {
        const count = `${res.total} 道题里，第一次就答对了 <b>${res.first}</b> 道`;
        credit();
        HZ.sfx.win();
        if (mode.kind === 'skill') {
          const { r, whole } = got;
          HZ.celebrate(r.stars ? 36 : 10);
          HZ.speak(whole ? S.islandDone : r.stars === 3 ? S.round3 : r.stars ? S.roundStar : S.roundTry);
          result({
            icon: whole ? '🏝️' : r.stars ? '🏆' : '💪',
            title: whole ? `「${mode.island.name}」全部过关！` : r.stars === 3 ? '全部答对，太厉害了！' : r.stars ? '过关啦！' : '做完啦，再练一练！',
            detail: `${qStars(r.stars)}<br>${count}${r.stars ? '' : '<br>第一次就答对 6 道，就能拿到星星'}`,
            replayLabel: r.stars === 3 ? '再玩一次' : '再练一次'
          });
          return;
        }
        if (mode.kind === 'daily') {
          HZ.celebrate(30);
          HZ.speak(S.dailyDone);
          result({ icon: '🎯', title: '今日一练完成！', detail: count, replayLabel: '再练一组' });
          return;
        }
        const win = got.win;
        if (win) HZ.celebrate(40);
        HZ.speak(win ? S.keyWin : S.keyFail);
        result({
          icon: win ? '🗝️' : '💪', replay: !win, replayLabel: '再挑战一次',
          title: win ? `「${cfg.islands[mode.i].name}」开启啦！` : '差一点点',
          detail: `${count}${win ? '' : `<br>要答对 ${KEY_PASS} 道才能开门`}`
        });
      }
    });
  }

  /**
   * 数学园 / 英语园的路由。parts 是地址里科目后面的部分。
   * 返回 true 表示显示的是科目首页（调用方据此决定要不要做休息提醒）。
   */
  function page(app, cfg, parts) {
    const [a, b] = parts;
    if (a === 'daily') { play(app, cfg, { kind: 'daily' }); return false; }
    if (a === 'key') {
      const i = Number(b);
      if (Number.isInteger(i) && i > 0 && i < cfg.islands.length && !isOpen(cfg, i) && isOpen(cfg, i - 1)) {
        play(app, cfg, { kind: 'key', i });
        return false;
      }
    } else if (a) {
      const at = cfg.islands.findIndex(isl => isl.skills.some(k => k.id === a));
      if (at >= 0 && isOpen(cfg, at)) {
        play(app, cfg, { kind: 'skill', island: cfg.islands[at], skill: cfg.islands[at].skills.find(k => k.id === a) });
        return false;
      }
    }
    // 地址不对或小岛还没开：回到科目首页，并把地址改正，免得再点同一张卡片不触发跳转
    if (a) { location.replace(`#/${cfg.sub}`); return false; }
    home(app, cfg);
    return true;
  }

  // ---------- 家长页 ----------
  const withLevels = () => SUBS.map(s => PARKS[s]).filter(c => c && c.levels);
  function parentHtml() {
    const rate = r => (r.all ? `${Math.round(r.ok / r.all * 100)}%（${r.ok} / ${r.all}）` : '—');
    const row = sub => {
      const cfg = PARKS[sub];
      const all = cfg.islands.reduce((n, isl) => n + isl.skills.length, 0);
      const got = cfg.islands.reduce((n, isl) => n + passed(sub, isl), 0);
      const r = recent(sub, 7);
      return `<tr><th>${cfg.icon} ${cfg.title}</th><td><b>${got}</b> / ${all} 关（★ ${stars(sub)}）</td><td>${r.n} 组</td><td>${rate(r)}</td></tr>`;
    };
    const w = recent('why', 7);
    return `
      <section class="panel">
        <h2>数学园 · 英语园 · 十万个为什么</h2>
        <table class="effect park-table">
          <tr><th></th><td>已经过关</td><td>最近 7 天</td><td>第一次就答对</td></tr>
          ${row('math')}${row('en')}
          <tr><th>${PARKS.why.icon} ${PARKS.why.title}</th><td><b>${cardCount()}</b> / ${PARKS.why.total} 张知识卡</td><td>${w.n} 个问题</td><td>${rate(w)}</td></tr>
        </table>
        <p class="hint left">一关 8 道题，第一次就答对 6 道以上才有星星；一个岛上七成的关卡有星，下一个岛开启。一开始打开几个小岛：数学园看年龄档位（在下面的设置里，萌芽 2 个，成长 4 个）；英语园按美国学校的进度分成 Pre-K、K 年级、一年级、二年级，开到下面所选的年级为止，今日一练也从这个年级出题。孩子已经会了的内容，可以让孩子做“开门挑战”，或者在这里直接全部打开。</p>
        ${withLevels().map(c => `<label class="field">${c.levelLabel}
          <select id="park-level-${c.sub}">
            <option value="">${c.levelAuto}</option>
            ${c.levels.map(l => `<option value="${l.id}"${level(c.sub) === l.id ? ' selected' : ''}>${l.name}</option>`).join('')}
          </select>
        </label>`).join('')}
        <label class="field">小岛解锁
          <button class="btn" id="park-open">${data.open ? '已全部打开，点击恢复按进度开启' : '直接打开三个园的全部小岛'}</button>
        </label>
      </section>`;
  }
  function bindParent(rerender) {
    document.getElementById('park-open').addEventListener('click', () => { setOpenAll(!data.open); rerender(); });
    withLevels().forEach(c => document.getElementById(`park-level-${c.sub}`)
      .addEventListener('change', e => { setLevel(c.sub, e.target.value); rerender(); }));
  }

  window.HZPark = {
    KEY: 'hanzi-park-v1', ROUND, SUBS, WHY_GAPS,
    register, gate, page, parentHtml, bindParent, reset,
    skill, stars, totalStars, isOpen, finishRound, finishMixed, recommend, recent,
    card, learnCard, recallCard, dueCards, whyDone, whyCredit, cardCount,
    openAll: () => data.open, setOpenAll, level, setLevel,
    dailyQuestions, keyQuestions,
    _read: read // 自测用
  };
})();
