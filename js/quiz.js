// 通用答题器：一组题，三种作答方式（选择 / 数字键盘 / 字母拼块）。数学园、英语园、十万个为什么共用。
//
// 一道题（由各园的出题函数生成）：
//   prompt   题面（HTML）。里面可以有一个 [data-slot]，答对或亮出答案时把答案填进去
//   hint     题面下面的一行小字
//   rule     玩法提示（朗读）。和上一题不一样时才读，免得每题重复
//   say      题目本身要读的内容（听数、听词、故事），每题都读；auto:false 表示不自动读
//   help     求助时读的内容（“自己读”的题）。点了喇叭就不算第一次答对
//   after    答对以后读的内容；不给就随机说一句表扬
//   type     'choice'（缺省）| 'pad' | 'tiles'
//   options  [{ key, html, cls, say }]，answer 是正确选项的 key；cols 每行几个；rows 排成一行一个；
//            wide 格子加宽（一个格子里放得多时用：一堆图、长单词）
//   readOptions  读完题目后逐个朗读选项并高亮（给不识字的孩子）
//   answer   pad：一个非负整数；tiles：一个单词，tiles 是打乱的字母
//   skill    这道题属于哪个关卡（混合练习时用来分别记账）
(function () {
  'use strict';
  const HZ = window.HZ;
  const { speak, sfx } = HZ;
  const S = window.PARK_SAY.fixed;
  const HZL = window.HZL;
  const TAP_GUARD = 500; // 题目刚换出来的这段时间里的点击不算（防连点）
  const MAX_RETRY = 3;   // 一组最多补考几道
  const pick = list => list[Math.floor(Math.random() * list.length)];
  let current = null; // 正在显示的这道题，流程自测用
  let pending = null; // 最后一题已经判定、结算页还没出来：这时切走页面，由 leave() 收尾
  /** 切换页面时调用（app.js 的 route）。 */
  function leave() { const f = pending; pending = null; if (f) f(); }

  /** 第一次就答对 first 道（共 total 道）给几颗星：全对 3 颗，错 1 道 2 颗，错 2 道 1 颗。 */
  function starsFor(first, total) {
    if (total < 6) return 0;
    const miss = total - first;
    return miss <= 0 ? 3 : miss === 1 ? 2 : miss === 2 ? 1 : 0;
  }
  const starsHtml = n => `<span class="q-stars">${[0, 1, 2].map(i => `<i class="${i < n ? 'on' : ''}">★</i>`).join('')}</span>`;

  /**
   * 开始一组题。o: { sub 哪个园（作答记录用）, lang 'en' 时用英语表扬, questions, intro 开场白,
   *   retry:false 答错的题不排到后面补考,
   *   onScore({first,total,per}) 最后一题判定的那一刻调用：只记账，不动页面、不出声；返回值原样交给下面两个,
   *   onFinish(res, scored) 表扬念完后调用：出结算页,
   *   onLeave(res, scored) 表扬还没念完就切走了页面（onFinish 不会来了）：补上 onFinish 里页面以外的事 }
   * per 是每道题（不含补考）的 { skill, ok }。
   */
  function run(root, o) {
    const queue = o.questions.map(q => ({ q, retry: false }));
    const total = queue.length;
    const per = [];
    let pos = 0, first = 0, retries = 0, lastRule = '', tok = 0;
    const praise = () => pick(o.lang === 'en' ? S.enPraise : S.praise);
    leave();
    HZL.begin(o.sub, total);

    function show() {
      const item = queue[pos];
      const q = item.q;
      const type = q.type || 'choice';
      const shownAt = Date.now();
      const my = ++tok;
      let wrong = 0, helped = false, locked = false;
      current = { q, retry: item.retry, pos, n: (current ? current.n : 0) + 1 };
      const sound = q.help
        ? '<button class="say-btn help" data-say>🔊 帮帮我</button>'
        : (q.say || q.rule) ? `<button class="${q.prompt ? 'say-btn' : 'big-sound'}" data-say aria-label="再听一遍">🔊</button>` : '';
      root.innerHTML = `
        <div class="game quiz">
          <div class="dots">${queue.map((it, i) => `<i class="${i < pos ? 'done' : i === pos ? 'now' : ''}"></i>`).join('')}</div>
          ${item.retry ? '<p class="quiz-tag">再试一次</p>' : ''}
          <div class="prompt">${q.prompt || ''}${sound}${q.hint ? `<p class="hint">${q.hint}</p>` : ''}</div>
          ${body(q, type)}
        </div>`;
      const slot = root.querySelector('[data-slot]');
      const btns = [...root.querySelectorAll('.option')];
      fitOptions(btns);
      const alive = () => my === tok && !locked;

      // ---- 朗读 ----
      let readTok = 0; // 每次重新读题、答错、结算都加一，作废还没读完的那一串
      const stopReading = () => { readTok++; btns.forEach(b => b.classList.remove('reading')); };
      const readOptions = i => {
        btns.forEach(b => b.classList.remove('reading'));
        if (!alive() || !q.readOptions || i >= btns.length) return;
        const t = ++readTok;
        btns[i].classList.add('reading');
        speak(q.options[i].say, () => { if (t === readTok) readOptions(i + 1); });
      };
      /** 读题；读完接着逐个读选项（要求读选项的题）。 */
      const say = parts => {
        stopReading();
        const t = readTok;
        if (parts.length) speak(parts, () => { if (t === readTok) readOptions(0); });
        else readOptions(0);
      };
      const intro = [];
      if (pos === 0 && o.intro) intro.push(o.intro);
      if (q.rule && q.rule !== lastRule) intro.push(q.rule);
      if (q.say && q.auto !== false) intro.push(...[].concat(q.say));
      if (q.rule) lastRule = q.rule;
      if (intro.length || q.readOptions) say(intro);
      const sayBtn = root.querySelector('[data-say]');
      if (sayBtn) sayBtn.addEventListener('click', () => {
        if (locked) return;
        if (q.help) { helped = true; speak(q.help); return; }
        say([].concat(q.say || q.rule || []));
      });

      // ---- 判定 ----
      const settle = ok => {
        locked = true;
        stopReading();
        if (!item.retry) {
          const clean = ok && wrong === 0 && !helped;
          if (clean) first++;
          per.push({ skill: q.skill, ok: clean });
        }
        HZL.at(pos + 1, queue.length);
        const res = { first, total, per };
        let scored;
        if (pos + 1 === queue.length) {
          // 最后一道一判定就记账：表扬还没念完就点了返回，这一组也算数
          if (o.onScore) scored = o.onScore(res);
          pending = () => { if (o.onLeave) o.onLeave(res, scored); };
        }
        let moved = false;
        return () => {
          if (moved) return;
          moved = true;
          pos++;
          if (pos < queue.length) { show(); return; }
          pending = null;
          HZL.end();
          o.onFinish(res, scored);
        };
      };
      const fill = () => { if (slot) { slot.textContent = q.answerText !== undefined ? q.answerText : q.answer; slot.classList.add('filled'); } };
      const right = () => {
        const go = settle(true);
        fill();
        sfx.right();
        speak(q.after || praise(), go);
      };
      const reveal = () => {
        const again = o.retry !== false && !item.retry && retries < MAX_RETRY;
        if (again) { retries++; queue.push({ q, retry: true }); }
        const go = settle(false);
        fill();
        if (slot) slot.classList.add('shown');
        speak(again ? S.showAnswer : S.showOnly, () => HZ.later(go, 400));
      };
      const tryAgain = () => {
        stopReading();
        const t = readTok;
        speak(S.again, () => { if (t === readTok && alive() && q.say && q.auto !== false) say([].concat(q.say)); });
      };
      const tooSoon = () => Date.now() - shownAt < TAP_GUARD;

      if (type === 'choice') {
        btns.forEach(btn => btn.addEventListener('click', () => {
          if (locked || btn.disabled || tooSoon()) return;
          const opt = q.options[Number(btn.dataset.i)];
          if (opt.key === q.answer) { btn.classList.add('right'); right(); return; }
          wrong++;
          btn.classList.add('wrong');
          btn.disabled = true;
          sfx.wrong();
          if (wrong >= 2 || btns.filter(b => !b.disabled).length <= 1) {
            btns.find(b => q.options[Number(b.dataset.i)].key === q.answer).classList.add('right');
            reveal();
          } else tryAgain();
        }));
      } else if (type === 'pad') {
        padInput(root, q, slot, { tooSoon, isLocked: () => locked, right, reveal, tryAgain, miss: () => ++wrong });
      } else {
        tileInput(root, q, { tooSoon, isLocked: () => locked, right, miss: () => ++wrong });
      }
    }
    show();
  }

  function body(q, type) {
    if (type === 'pad') {
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'];
      const face = { del: '⌫', ok: '✔' };
      return `<div class="pad">${keys.map(k =>
        `<button class="key${k === 'ok' ? ' ok' : ''}" data-k="${k}"${k === 'ok' ? ' disabled' : ''} aria-label="${k === 'del' ? '删除' : k === 'ok' ? '确定' : k}">${face[k] || k}</button>`).join('')}</div>`;
    }
    if (type === 'tiles') {
      return `<div class="spell">${[...q.answer].map(() => '<i></i>').join('')}</div>
        <div class="tiles">${q.tiles.map((ch, i) => `<button class="tile" data-i="${i}">${ch}</button>`).join('')}</div>`;
    }
    const cols = q.cols || Math.min(4, q.options.length);
    return `<div class="options c${cols}${q.rows ? ' rows' : ''}${q.wide ? ' wide' : ''}">${q.options.map((opt, i) =>
      `<button class="option ${opt.cls || ''}" data-i="${i}">${opt.html}</button>`).join('')}</div>`;
  }

  /**
   * 保险：选项里的字或图比格子宽、或者一堆图里单个图比自己那一列宽时（个别设备的字体特别宽），
   * 整组一起缩小——比例相同，“大鱼小鱼”的大小关系不变。
   * 样式本身已经按格子宽度定字号（css/park.css），正常情况下这里什么都不做。
   * 只管横向：纵向量到的是字体的整行高度，而不认 aspect-ratio 的旧 iPad 上格子高度本身跟着字号走，越缩格子越矮，永远“放不下”。
   * 最多缩到原来的六成：再小就看不清了，宁可挨着边。
   */
  function fitOptions(btns) {
    const MIN = 0.6;
    const sized = b => b.querySelector('.things') || b; // 一堆东西的字号定在 .things 上
    let base = null, scale = 1;
    for (let pass = 0; pass < 8 && scale > MIN; pass++) { // 每一遍至少缩 3%，放得下就停
      let k = 1;
      btns.forEach(b => {
        const range = document.createRange();
        range.selectNodeContents(b);
        const c = range.getBoundingClientRect(), w = b.clientWidth;
        if (!c.width || !w) return;
        const left = b.getBoundingClientRect().left + b.clientLeft;
        // 两边伸出去的加起来算：居中的图两边各伸一半，放不下的长单词只往右伸
        const over = Math.max(0, left - c.left) + Math.max(0, c.right - left - w);
        if (over > 0.5) k = Math.min(k, w / (w + over));
        // 一堆东西：图比自己那一列宽，相邻的就叠在一起（最外面的只探出半个，上面量不出来），孩子数不清
        const pile = b.querySelector('.things');
        if (pile) {
          const col = parseFloat(getComputedStyle(pile).gridTemplateColumns);
          const widest = Math.max(0, ...[...pile.children].map(e => e.getBoundingClientRect().width));
          if (widest > col + 0.5) k = Math.min(k, col / widest);
        }
      });
      if (k >= 1) return;
      base = base || btns.map(b => parseFloat(getComputedStyle(sized(b)).fontSize));
      scale = Math.max(MIN, scale * k * 0.97);
      btns.forEach((b, i) => { sized(b).style.fontSize = (base[i] * scale).toFixed(1) + 'px'; });
    }
  }

  /** 数字键盘：按数字、删除、确定。答错一次清空重来，第二次亮出答案。 */
  function padInput(root, q, slot, h) {
    const maxLen = Math.min(3, String(q.answer).length + 1);
    const okBtn = root.querySelector('.key.ok');
    let typed = '';
    const paint = () => {
      if (slot) { slot.textContent = typed || '?'; slot.classList.toggle('typing', !!typed); }
      okBtn.disabled = !typed;
    };
    root.querySelectorAll('.key').forEach(btn => btn.addEventListener('click', () => {
      if (h.isLocked() || h.tooSoon()) return;
      const k = btn.dataset.k;
      if (k === 'del') { typed = typed.slice(0, -1); paint(); return; }
      if (k !== 'ok') { if (typed.length < maxLen) typed = typed === '0' ? k : typed + k; paint(); return; }
      if (!typed) return;
      if (Number(typed) === q.answer) { h.right(); return; }
      sfx.wrong();
      if (slot) { slot.classList.remove('shake'); void slot.offsetWidth; slot.classList.add('shake'); }
      typed = '';
      if (h.miss() >= 2) { h.reveal(); return; }
      paint();
      h.tryAgain();
    }));
  }

  /** 字母拼块：按顺序点字母。点错不扣东西，只是不算第一次答对；错三次后把该点的那个字母亮出来。 */
  function tileInput(root, q, h) {
    const slots = [...root.querySelectorAll('.spell i')];
    const tiles = [...root.querySelectorAll('.tile')];
    let at = 0;
    tiles.forEach(btn => btn.addEventListener('click', () => {
      if (h.isLocked() || btn.disabled || h.tooSoon()) return;
      const ch = q.tiles[Number(btn.dataset.i)];
      if (ch === q.answer[at]) {
        slots[at].textContent = ch;
        btn.disabled = true;
        tiles.forEach(b => b.classList.remove('hint'));
        at++;
        if (at === q.answer.length) h.right();
        return;
      }
      sfx.wrong();
      btn.classList.remove('shake'); void btn.offsetWidth; btn.classList.add('shake');
      if (h.miss() >= 3) {
        const need = tiles.find(b => !b.disabled && q.tiles[Number(b.dataset.i)] === q.answer[at]);
        if (need) need.classList.add('hint');
      }
    }));
  }

  window.HZQuiz = { run, leave, starsFor, starsHtml, MAX_RETRY, current: () => current };
})();
