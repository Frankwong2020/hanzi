// 今日复习：每次做一小批（量和先后由 schedule.js、rewards.js 定），做完一批可以停。
// 一批里有三种题：4 选 1；“自己先读”（约两成的字：先大声读，再听录音核对）；当场答错的字隔几题再考一次。
(function () {
  'use strict';
  const HZ = window.HZ;
  const HZR = window.HZR;
  const HZL = window.HZL;
  const { shuffle, speak, sfx, celebrate } = HZ;
  const SAY = window.HANZI_SAY;
  const S = SAY.fixed;
  const G = window.HZGames;

  const SELF_SHARE = 0.2;      // 多少比例的字先自己读
  const GAP_MIN = 3;           // 答错/自读之后，至少隔几题再考
  const GAP_MAX = 5;
  const TAP_GUARD = 500;       // 新按钮出现后这么多毫秒内不接受点击：孩子常连点两下，第二下会落在刚换上来的按钮上

  /** 常错的字排在前半段（答错了还来得及隔几题再考），但第一题先来个容易的。 */
  function arrange(chars) {
    const hard = x => { const i = HZ.info(x.c); return i.lapse > 0 || i.wrong * 3 >= Math.max(1, i.seen); };
    const easy = shuffle(chars.filter(x => !hard(x)));
    return [...easy.slice(0, 1), ...shuffle(chars.filter(hard)), ...easy.slice(1)];
  }

  /** 平均每批两成的字改成“自己先读”（不放在第一题）。 */
  function makeQueue(chars) {
    const queue = arrange(chars).map(x => ({ x, kind: 'ask' }));
    const n = Math.floor(queue.length * SELF_SHARE + Math.random());
    // 没在字卡上学过的字（旧版本会把游戏里考到的也排进复习）不让孩子自己读
    shuffle(queue.slice(1).filter(q => HZ.getStars(q.x.c)[0])).slice(0, n).forEach(q => { q.kind = 'self'; });
    return queue;
  }

  /**
   * opts: chars 这一批的字；pool 出干扰项和热身题的范围；askParent() 家长验证；rerender 接着做下一批
   */
  function reviewGame(root, opts) {
    const st = HZR.review();
    const queue = makeQueue(opts.chars);
    const missed = [];
    let done = 0;
    let first = 0;       // 选择题第一次就答对的
    let asked = 0;
    let combo = 0;
    let lastMode = '';
    let parentJudge = false; // 这一批里由家长来判
    let since = Date.now();
    HZL.begin('review', queue.length);

    /** 过几题再考 item。后面的题不够时，拿已经会的字垫几题（只热身，不影响复习安排）。 */
    function later(item) {
      const busy = new Set([item.x.c, ...queue.map(q => q.x.c), ...HZ.dueChars().map(x => x.c)]);
      const spare = shuffle(opts.pool.filter(x => !busy.has(x.c)));
      while (queue.length < GAP_MIN && spare.length) queue.push({ x: spare.pop(), kind: 'pad' });
      const gap = GAP_MIN + Math.floor(Math.random() * (GAP_MAX - GAP_MIN + 1));
      queue.splice(Math.min(gap, queue.length), 0, item);
    }

    function next() {
      if (done) HZR.reviewTime(Date.now() - since); // 上一题连同讲解的用时
      since = Date.now();
      if (!queue.length || HZR.review().timeUp) return finish();
      const item = queue.shift();
      HZL.at(done, done + queue.length + 1);
      if (item.kind === 'self') selfRead(item); else choose(item);
      done++;
    }

    function frame(item, body) {
      const left = queue.length;
      root.innerHTML = `
        <div class="game">
          <div class="dots">${Array.from({ length: done + 1 + left }, (_, i) => `<i class="${i < done ? 'done' : i === done ? 'now' : ''}"></i>`).join('')}</div>
          <div class="boss-bar">
            <span>${st.batches > 1 ? `第 ${st.no} 批 / 共 ${st.batches} 批` : ''}</span>
            <span>${item.kind === 'retry' ? '再试一次这个字' : ''}</span>
            <span class="combo${combo >= 2 ? '' : ' off'}">🔥 连对 ×${combo}</span>
          </div>
          ${body}
        </div>`;
    }

    // ---------- 4 选 1 ----------
    function choose(item) {
      const a = item.x;
      const q = G.makeQuestion(a, opts.pool, G.mixMode(a, lastMode), item.kind !== 'pad');
      lastMode = q.kind;
      let locked = false;
      frame(item, `<div class="prompt">${q.prompt}</div><div class="options">${q.optionsHtml}</div><div class="compare" id="compare"></div>`);
      const say = root.querySelector('[data-say]');
      if (say) say.addEventListener('click', () => { if (!locked) q.ask(); });
      if (q.spoken) q.ask();

      root.querySelectorAll('.option').forEach(btn => btn.addEventListener('click', () => {
        if (locked) return;
        locked = true;
        const ok = btn.dataset.c === a.c;
        const picked = q.options.find(o => o.c === btn.dataset.c);
        // 补答和热身题只留记录，不动复习安排：补答对了也不升级
        const real = item.kind === 'ask';
        const g = real ? HZ.answer(a.c, ok, ok ? undefined : picked.c) : undefined;
        HZL.add({ w: 'review', k: real ? q.kind : item.kind, c: a.c, ok, p: ok ? undefined : picked.c, ms: Date.now() - since, g });
        HZR.activity();
        if (real) asked++;
        if (ok) {
          btn.classList.add('right');
          sfx.right();
          combo++;
          if (real) { first++; HZ.earn(a.c, 'play'); HZR.combo(combo); }
          HZL.at(done, done + queue.length); // 这题答完了：听讲解时离开，不算漏做这题
          speak([G.praise(), SAY.phrase(a)], next);
          return;
        }
        combo = 0;
        btn.classList.add('wrong');
        root.querySelector(`.option[data-c="${a.c}"]`).classList.add('right');
        if (q.kind !== 'meaning') {
          document.getElementById('compare').innerHTML =
            `<span class="kai bad">${picked.c}</span><span class="vs">不是</span><span class="kai good">${a.c}</span>`;
        }
        sfx.wrong();
        if (real) { missed.push(a.c); later({ x: a, kind: 'retry' }); }
        HZL.at(done, done + queue.length);
        speak([S.youPicked, SAY.phrase(picked), S.itIs, SAY.phrase(a)], next);
      }));
    }

    // ---------- 自己先读 ----------
    function selfRead(item) {
      const a = item.x;
      frame(item, `
        <div class="prompt"><div class="big-char kai">${a.c}</div><p class="hint" id="self-hint">自己大声读一读，再点喇叭听一听</p></div>
        <div class="row" id="self-acts"><button class="btn primary" data-reveal>🔊 我读好了，听一听</button></div>
        <div id="self-parent"></div>`);
      speak(S.readAloud); // 只说玩法，不念这个字
      const acts = document.getElementById('self-acts');
      const parentRow = document.getElementById('self-parent');
      let judged = false;

      /** who: 'self' 孩子自己说 | 'parent' 家长判 */
      function judge(who, ok) {
        if (judged) return;
        judged = true;
        // 孩子说“读对了”不升级，过几题再用选择题考，由那次的结果决定；其余情况直接算这次复习的结果
        const settle = who === 'parent' || !ok;
        const g = settle ? HZ.answer(a.c, ok, undefined, true) : undefined;
        HZL.add({ w: 'review', k: who, c: a.c, ok, ms: Date.now() - since, g });
        HZR.activity();
        if (ok) sfx.right();
        if (!ok) { missed.push(a.c); later({ x: a, kind: 'retry' }); }
        else if (!settle) later({ x: a, kind: 'ask' });
        HZL.at(done, done + queue.length);
        acts.innerHTML = '';
        parentRow.innerHTML = '';
        speak(!ok ? S.readMiss : settle ? G.praise() : S.readGood, next);
      }

      function buttons() {
        const shown = Date.now();
        acts.innerHTML = parentJudge
          ? '<b class="self-who">👪 家长来判：</b><button class="btn" data-ok="1">✅ 读对了</button><button class="btn" data-ok="0">❌ 没读对</button>'
          : '<button class="btn" data-ok="1">👍 我读对了</button><button class="btn" data-ok="0">🤔 没读对</button>';
        acts.querySelectorAll('[data-ok]').forEach(b => b.addEventListener('click', () => {
          if (Date.now() - shown >= TAP_GUARD) judge(parentJudge ? 'parent' : 'self', b.dataset.ok === '1');
        }));
        parentRow.innerHTML = parentJudge ? '<button class="link" data-kid>家长走开了：换回孩子自己说</button>' : '<button class="link" data-parent>👪 家长在旁边听：由家长来判</button>';
        const p = parentRow.querySelector('[data-parent]');
        const kid = parentRow.querySelector('[data-kid]');
        if (kid) kid.addEventListener('click', () => { if (!judged) { parentJudge = false; buttons(); } });
        if (p) p.addEventListener('click', () => { if (!judged && opts.askParent()) { parentJudge = true; buttons(); } });
      }

      acts.querySelector('[data-reveal]').addEventListener('click', () => {
        document.getElementById('self-hint').innerHTML = `<b class="py big">${a.py}</b>　${a.words.join('　')}`;
        HZ.speakChar(a);
        buttons();
      });
    }

    function finish() {
      HZL.end();
      const now = HZR.review();
      if (now.done) HZR.task('review');
      sfx.win();
      celebrate(now.done ? 36 : 20);
      speak(!now.done ? S.batchDone : now.timeUp && now.due ? S.reviewEnough : S.reviewDone);
      const score = asked ? `${asked} 道选择题里，有 <b>${first}</b> 道一次就答对了` : '';
      const rest = !now.done ? `还有 <b>${now.left}</b> 个字，想接着做，还是先歇一会儿？`
        : now.due ? '今天的量够啦，剩下的明天再复习。' : '';
      root.innerHTML = G.resultHtml({
        title: now.done ? '今天的复习做完啦！' : `第 ${st.no} 批做完啦！`,
        detail: [score, rest].filter(Boolean).join('<br>') || '做得真好！',
        missed: [...new Set(missed)], replay: !now.done, replayLabel: '接着做',
        backHash: '#/hanzi', backLabel: now.done ? '回汉字园' : '先歇一会儿'
      });
      const btn = root.querySelector('[data-replay]');
      if (btn) btn.addEventListener('click', opts.rerender);
    }

    next();
  }

  window.HZReview = { reviewGame };
})();
