// “我会读了”：孩子自己读一个词或一句短句，从 4 幅图里找出意思对的那幅；读对了，画面才动、才放录音。
// 内容在 js/reads.js。操作前不朗读内容；点单个字可以听（算用过提示，不计入“第一次就读懂”）。
(function () {
  'use strict';
  const HZ = window.HZ;
  const HZR = window.HZR;
  const HZL = window.HZL;
  const { shuffle, speak, sfx, celebrate } = HZ;
  const S = window.HANZI_SAY.fixed;
  const GROUPS = window.HANZI_READS;
  const BY_CHAR = {};
  window.HANZI_THEMES.forEach(t => t.chars.forEach(x => { BY_CHAR[x.c] = x; }));

  const START_AT = 30;  // 认识这么多字之后开始
  const ROUNDS = 6;     // 一局几题
  const PER_GROUP = 2;  // 一局里同一组最多出几题
  const TAP_GUARD = 500; // 换了画面后这么多毫秒内不接受点击：连点两下时，第二下会落在新出现的图或按钮上

  const hanzi = t => [...t].filter(c => /[\u4e00-\u9fff]/.test(c));
  const canRead = t => hanzi(t).every(c => HZ.getStars(c)[0]);

  /** 现在能出的题：整句的字都认识，且同组至少两条能读。 */
  function available() {
    return GROUPS.flatMap((g, gi) => {
      const items = g.items.filter(x => canRead(x.t));
      return items.length < 2 ? [] : items.map(x => ({ t: x.t, s: x.s, g, gi }));
    });
  }

  /** 首页卡片要用的状态。 */
  function status() {
    const known = Object.keys(BY_CHAR).filter(c => HZ.getStars(c)[0]).length;
    const list = known >= START_AT ? available() : [];
    const reads = HZR.reads();
    return { open: list.length > 0, need: Math.max(0, START_AT - known), fresh: list.filter(x => !reads[x.t]).length, total: list.length };
  }

  /** 没读过的短句里，第一次就读懂了几句（家长页用；词不算）。 */
  function firstTime() {
    const reads = HZR.reads();
    const seen = GROUPS.filter(g => g.kind === 'sent').flatMap(g => g.items).map(x => reads[x.t]).filter(Boolean);
    return { ok: seen.filter(r => r.first).length, all: seen.length };
  }

  /** 从 list 里挑 n 条：没读过的优先，其次上次没读懂的；同一组最多 PER_GROUP 条。 */
  function pick(list, n) {
    const reads = HZR.reads();
    const rank = x => { const r = reads[x.t]; return !r ? 0 : r.ok ? 2 : 1; };
    const out = [];
    const used = {};
    shuffle(list).sort((a, b) => rank(a) - rank(b)).forEach(x => {
      if (out.length >= n || (used[x.gi] || 0) >= PER_GROUP) return;
      used[x.gi] = (used[x.gi] || 0) + 1;
      out.push(x);
    });
    return out;
  }

  /** 一局的题：先词后句。句子还没解锁时全是词。 */
  function rounds() {
    const list = available();
    const sents = pick(list.filter(x => x.g.kind === 'sent'), ROUNDS - 2);
    const words = pick(list.filter(x => x.g.kind === 'word'), ROUNDS - sents.length);
    return [...shuffle(words), ...shuffle(sents)];
  }

  const sceneHtml = s => s.i.map(([e, x, y, size, move]) =>
    `<span class="thing" style="left:${x}%;top:${y}%;font-size:${size}em"><i class="${move ? 'a-' + move : ''}">${e}</i></span>`).join('');

  function readingGame(root, opts) {
    const list = rounds();
    let idx = 0;
    let good = 0;
    HZL.begin('read', list.length);

    function finish() {
      HZL.end();
      HZR.activity();
      HZR.task('game');
      sfx.win();
      celebrate(36);
      speak(S.readsDone);
      root.innerHTML = window.HZGames.resultHtml({
        icon: '📖', title: '你会自己读啦！', detail: `${list.length} 道题里，有 <b>${good}</b> 道第一次就读懂了`,
        replay: true, replayLabel: '再读一组', backHash: '#/hanzi', backLabel: '回汉字园'
      });
      root.querySelector('[data-replay]').addEventListener('click', () => {
        HZL.add({ w: 'read', k: 'again' });
        opts.rerender();
      });
    }

    function round() {
      if (idx >= list.length) return finish();
      const { t, s, g } = list[idx];
      const scenes = shuffle([...g.items.map(x => x.s), ...g.more]);
      const since = Date.now();
      let helped = false; // 点字听过
      let wrongs = 0;
      let solved = false;

      root.innerHTML = `
        <div class="game">
          <div class="dots">${list.map((_, i) => `<i class="${i < idx ? 'done' : i === idx ? 'now' : ''}"></i>`).join('')}</div>
          <div class="sentence kai reads-text">${[...t].map(c => (BY_CHAR[c]
            ? `<button data-c="${c}">${c}</button>` : `<span>${c}</span>`)).join('')}</div>
          <div class="scenes">${scenes.map((x, i) =>
            `<button class="scene bg-${x.bg}" data-i="${i}" aria-label="图 ${i + 1}">${sceneHtml(x)}</button>`).join('')}</div>
          <div class="row reads-next"></div>
        </div>`;
      const box = root.querySelector('.scenes');
      if (idx === 0) speak(S.readRule); // 只讲玩法，不念内容

      root.querySelectorAll('.reads-text button').forEach(b => b.addEventListener('click', () => {
        if (!solved) helped = true;
        HZ.speakChar(BY_CHAR[b.dataset.c]);
      }));

      /** 只记第一次的选择。 */
      function record(ok) {
        const clean = ok && !helped;
        if (clean) good++;
        HZR.readResult(t, clean);
        HZL.add({ w: 'read', k: g.kind, c: t, ok, h: helped ? 1 : undefined, ms: Date.now() - since });
      }

      function play(btn) {
        btn.classList.remove('play');
        void btn.offsetWidth; // 让动画能重新开始
        btn.classList.add('play');
      }

      function solve(btn) {
        solved = true;
        const shown = Date.now();
        if (!wrongs) record(true);
        sfx.right();
        HZR.activity();
        btn.classList.add('right');
        box.classList.add('solved');
        play(btn);
        speak([t, window.HZGames.praise()]);
        idx++;
        HZL.at(idx, list.length);
        root.querySelector('.reads-next').innerHTML =
          `<button class="btn" data-again>🔊 再听一遍</button><button class="btn primary" data-next>${idx < list.length ? '下一个 ›' : '读完啦 🎉'}</button>`;
        root.querySelector('[data-again]').addEventListener('click', () => { play(btn); speak(t); });
        root.querySelector('[data-next]').addEventListener('click', () => {
          if (Date.now() - shown < TAP_GUARD) return;
          HZ.stopSpeak();
          round();
        });
      }

      box.querySelectorAll('.scene').forEach(btn => btn.addEventListener('click', () => {
        if (solved) { play(btn); speak(t); return; } // 读懂之后可以反复点着玩
        if (btn.disabled || Date.now() - since < TAP_GUARD) return;
        if (scenes[Number(btn.dataset.i)] === s) return solve(btn);
        if (!wrongs) record(false);
        wrongs++;
        btn.classList.add('wrong');
        btn.disabled = true;
        sfx.wrong();
        // 第二次还不对，就读给他听
        speak(wrongs < 2 ? S.readAgain : t);
      }));
    }
    round();
  }

  window.HZReading = { status, firstTime, readingGame };
})();
