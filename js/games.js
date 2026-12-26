// 小游戏：选择题（听音找字 / 看图找字 / 看字找图 / 今日复习）和翻牌配对。
(function () {
  'use strict';
  const HZ = window.HZ;
  const { earn, speak, speakChar, sfx, celebrate, shuffle } = HZ;

  const SAY = window.HANZI_SAY;
  const S = SAY.fixed;
  const praise = () => S.praise[Math.floor(Math.random() * S.praise.length)];

  function charLink(c) {
    const at = HZ.locate(c);
    return at ? `<a class="btn kai retry-char" href="#/learn/${at.theme.id}/${at.idx}">${c}</a>` : '';
  }

  /** 结算页。missed 是没有一次答对的字，列出来方便回字卡再看。 */
  function resultHtml(o) {
    const again = o.missed && o.missed.length
      ? `<p class="retry-title">这几个字再去看一看：</p><div class="row">${o.missed.map(charLink).join('')}</div>` : '';
    return `
      <div class="result">
        <div class="result-pic">${o.icon || '🏆'}</div>
        <h2>${o.title}</h2>
        <p>${o.detail}</p>
        ${again}
        <div class="row">
          ${o.replay ? '<button class="btn primary" data-replay>再玩一次</button>' : ''}
          <a class="btn${o.replay ? '' : ' primary'}" href="${o.backHash}">${o.backLabel}</a>
        </div>
      </div>`;
  }

  /**
   * 选择题。opts:
   *   rounds   本局要考的字
   *   pool     出干扰项的范围
   *   mode     'listen' 听音找字 | 'picture' 看图找字 | 'meaning' 看字找图 | 'mix' 每题随机
   *   review   true 时是“今日复习”：用易错字/形近字做干扰项
   *   backHash/backLabel 结算页的返回按钮；rerender 重新开始；onFinish 结束时回调
   */
  function choiceGame(root, opts) {
    const rounds = opts.rounds;
    const missedChars = [];
    let idx = 0;
    let firstTry = 0;
    let combo = 0;

    function finish() {
      sfx.win();
      celebrate(36);
      speak(opts.review ? S.reviewDone : S.gameDone);
      window.HZR.task(opts.review ? 'review' : 'game');
      root.innerHTML = resultHtml({
        title: opts.review ? '复习完成！' : '闯关成功！',
        detail: `${rounds.length} 道题里，有 <b>${firstTry}</b> 道一次就答对了`,
        missed: missedChars, replay: !opts.review,
        backHash: opts.backHash, backLabel: opts.backLabel
      });
      const btn = root.querySelector('[data-replay]');
      if (btn) btn.addEventListener('click', opts.rerender);
    }

    function pickMode(answer) {
      let mode = opts.mode;
      if (mode === 'mix') {
        const withPic = answer.pic ? ['picture', 'meaning'] : [];
        const all = HZ.hasSpeech ? ['listen', 'word', ...withPic] : withPic;
        mode = all[Math.floor(Math.random() * all.length)] || 'word'; // 没语音又没图：至少还有文字题面
      }
      // 没有配图的字出不了看图类的题：改成“听词填字”
      if ((mode === 'picture' || mode === 'meaning') && !answer.pic) mode = 'word';
      return mode;
    }

    function round() {
      if (idx >= rounds.length) return finish();
      const answer = rounds[idx];
      const mode = pickMode(answer);
      // 看字找图时选项是图，图一样的字不能同时出现
      const others = HZ.distractors(answer, opts.pool, 3, !opts.review,
        x => mode !== 'meaning' || (!!x.pic && x.pic !== answer.pic));
      const options = shuffle([answer, ...others]);
      let missed = false;
      let locked = false;
      let wrongTok = 0; // 连续点错时，只有最近一次讲解读完才重播题目

      const word = HZ.clueWord(answer); // “听词填字”：读整个词，题面是挖掉这个字的词
      const ask = () => (mode === 'word' ? speak(word) : speakChar(answer));
      const prompts = {
        listen: '<button class="big-sound" data-say aria-label="再听一遍">🔊</button><p class="hint">听一听，是哪个字？</p>',
        word: `<button class="big-sound" data-say aria-label="再听一遍">🔊</button><p class="hint word-clue kai">${HZ.blankOf(answer, word)}</p>`,
        picture: `<div class="big-pic">${answer.pic}</div><p class="hint">${HZ.blankWord(answer)}</p>`,
        meaning: `<div class="big-char kai">${answer.c}</div><p class="hint">这个字是哪幅图？</p>`
      };
      const face = o => (mode === 'meaning' ? o.pic : o.c);

      root.innerHTML = `
        <div class="game">
          <div class="dots">${rounds.map((_, i) => `<i class="${i < idx ? 'done' : i === idx ? 'now' : ''}"></i>`).join('')}</div>
          <div class="combo${combo >= 2 ? '' : ' off'}">🔥 连对 ×${combo}</div>
          <div class="prompt">${prompts[mode]}</div>
          <div class="options">${options.map(o =>
            `<button class="option ${mode === 'meaning' ? 'pic-option' : 'kai'}" data-c="${o.c}">${face(o)}</button>`).join('')}</div>
        </div>`;

      const say = root.querySelector('[data-say]');
      // 答对后不再重读：否则会打断表扬语，下一题要等兜底定时器才出来
      if (say) say.addEventListener('click', () => { if (!locked) { wrongTok++; ask(); } });
      if (mode === 'listen' || mode === 'word') ask();

      root.querySelectorAll('.option').forEach(btn => btn.addEventListener('click', () => {
        if (locked || btn.disabled) return;
        if (btn.dataset.c === answer.c) {
          locked = true;
          btn.classList.add('right');
          sfx.right();
          if (!missed) {
            firstTry++;
            combo++;
            earn(answer.c, 'play');
            HZ.answer(answer.c, true);
            window.HZR.combo(combo);
          }
          window.HZR.activity();
          idx++;
          speak([praise(), SAY.phrase(answer)], round);
        } else {
          // 答错：告诉孩子点的是什么字，再让他接着找（只记第一次错）
          const picked = options.find(o => o.c === btn.dataset.c);
          if (!missed) {
            HZ.answer(answer.c, false, picked.c);
            missedChars.push(answer.c);
          }
          missed = true;
          combo = 0;
          btn.classList.add('wrong');
          btn.disabled = true;
          sfx.wrong();
          const tok = ++wrongTok;
          speak([S.thisIs, SAY.phrase(picked), S.findAgain],
            () => { if (tok === wrongTok && !locked && (mode === 'listen' || mode === 'word')) ask(); });
        }
      }));
    }
    round();
  }

  /** 翻牌配对：汉字牌 ↔ 图画牌。轻松玩法，可以靠试，所以不发星、不记掌握度。 */
  function matchGame(root, theme, rerender) {
    const picks = shuffle(theme.chars.filter(x => x.pic)).slice(0, 6); // 只用有配图的字
    const cards = shuffle(picks.flatMap(x => [
      { key: x.c, face: x.c, kind: 'char', x },
      { key: x.c, face: x.pic, kind: 'pic', x }
    ]));
    let open = [];
    let busy = false;
    let matched = 0;
    let flips = 0;

    root.innerHTML = `
      <div class="game">
        <p class="hint">翻开两张牌，把汉字和图画配成一对</p>
        <div class="match-grid">${cards.map((c, i) => `
          <button class="card" data-i="${i}" aria-label="牌">
            <span class="card-back">？</span>
            <span class="card-face ${c.kind === 'char' ? 'kai' : 'pic'}">${c.face}</span>
          </button>`).join('')}
        </div>
      </div>`;
    speak(S.matchRule);

    function finish() {
      sfx.win();
      celebrate(36);
      speak(S.matchDone);
      window.HZR.task('game');
      root.innerHTML = resultHtml({
        title: '全部配对成功！', detail: `一共翻了 <b>${flips}</b> 次牌`, replay: true,
        backHash: `#/theme/${theme.id}`, backLabel: `回到${theme.name}`
      });
      root.querySelector('[data-replay]').addEventListener('click', rerender);
    }

    root.querySelectorAll('.card').forEach(el => el.addEventListener('click', () => {
      const card = cards[Number(el.dataset.i)];
      if (busy || el.classList.contains('open')) return;
      el.classList.add('open');
      flips++;
      if (card.kind === 'char') speakChar(card.x); // 单读一个字容易读错多音字，所以带上组词
      open.push({ el, card });
      if (open.length < 2) return;

      const [a, b] = open;
      open = [];
      if (a.card.key === b.card.key) {
        a.el.classList.add('matched');
        b.el.classList.add('matched');
        sfx.right();
        window.HZR.activity();
        matched++;
        // 翻字牌时已经读过这个字了，配对成功只说一句表扬
        speak(praise(), matched === picks.length ? finish : undefined);
      } else {
        busy = true;
        sfx.wrong();
        HZ.later(() => {
          a.el.classList.remove('open');
          b.el.classList.remove('open');
          busy = false;
        }, 1000);
      }
    }));
  }

  window.HZGames = { choiceGame, matchGame, resultHtml };
})();
