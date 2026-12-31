// 挑战玩法：主题守关（答错不能重选，会掉一颗心）和 60 秒限时挑战。
(function () {
  'use strict';
  const HZ = window.HZ;
  const HZR = window.HZR;
  const { shuffle, later, sfx, speak, speakChar, blankWord } = HZ;
  const ALL = window.HANZI_THEMES.flatMap(t => t.chars);
  const SAY = window.HANZI_SAY;
  const S = SAY.fixed;
  const HZL = window.HZL;

  const optionsHtml = opts => opts.map(o => `<button class="option kai" data-c="${o.c}">${o.c}</button>`).join('');

  /**
   * 守关挑战：本主题所有字各考一次。
   * 成长档：3 颗心、6 选 1、形近字干扰；萌芽档（4-5 岁）：5 颗心、4 选 1、不用形近字。
   * 答错的字会放到队尾再考一次（再考时答错不扣心），给孩子一次改正的机会。
   */
  function bossGame(root, theme, rerender) {
    const sprout = HZR.settings().tier === 'sprout';
    const MAX = sprout ? 5 : 3;
    const N_OPT = sprout ? 4 : 6;
    const total = theme.chars.length;
    const queue = shuffle(theme.chars).map(x => ({ x, retry: false }));
    const missed = [];
    let hearts = MAX;
    let combo = 0;
    let right = 0;
    let asked = 0;

    // 规则先讲清楚（并朗读）：这里和普通游戏不一样，选错不能重选
    const rule = sprout ? S.bossRule5 : S.bossRule3;
    root.innerHTML = `
      <div class="result">
        <div class="result-pic">🐲</div>
        <h2>守关挑战</h2>
        <p class="rule">${'❤️'.repeat(MAX)}<br>每道题<b>只能选一次</b>，选错会少一颗心。<br>想好了再点哦！</p>
        <div class="row">
          <button class="btn" data-rule>🔊 再听一遍</button>
          <button class="btn primary" data-go>我准备好了！</button>
        </div>
      </div>`;
    speak(rule);
    root.querySelector('[data-rule]').addEventListener('click', () => speak(rule));
    root.querySelector('[data-go]').addEventListener('click', () => { HZ.stopSpeak(); HZL.begin('boss', total); ask(); }); // 规则没读完也别盖住第一题

    function end(win) {
      HZL.end();
      const fresh = win && HZR.trophy(theme.id);
      if (win) { sfx.win(); HZ.celebrate(fresh ? 50 : 24); speak(S.bossWin); }
      else speak(S.bossLose);
      HZR.task('game');
      root.innerHTML = window.HZGames.resultHtml({
        icon: win ? '🏆' : '💪',
        title: win ? '守关成功！' : '差一点点！',
        detail: win ? `还剩 ${'❤️'.repeat(hearts)}，${theme.name}的奖杯是你的了`
          : `答对了 <b>${right}</b> / ${total} 题，去练一练再来挑战吧`,
        missed, replay: true, backHash: `#/theme/${theme.id}`, backLabel: `回到${theme.name}`
      });
      root.querySelector('[data-replay]').addEventListener('click', rerender);
    }

    function ask() {
      if (hearts <= 0) return end(false);
      if (!queue.length) return end(true);
      const { x: a, retry } = queue.shift();
      asked++;
      // 有图的字：听音 / 看图 各一半；没图的字：听音 / 听词填字 各一半
      const half = Math.random() < 0.5;
      const kind = a.pic ? (HZ.hasSpeech && half ? 'listen' : 'picture') : (HZ.hasSpeech && half ? 'listen' : 'word');
      const word = HZ.clueWord(a);
      const sayIt = () => (kind === 'word' ? speak(word) : speakChar(a));
      const opts = shuffle([a, ...HZ.distractors(a, theme.chars, N_OPT - 1, sprout)]);
      const since = Date.now();
      let locked = false;
      const record = (ok, picked) => {
        const g = HZ.answer(a.c, ok, picked);
        HZL.add({ w: 'boss', k: kind, c: a.c, ok, p: picked, ms: Date.now() - since, g });
      };
      HZL.at(Math.min(asked, total) - 1, total);

      root.innerHTML = `
        <div class="game">
          <div class="boss-bar">
            <span class="hearts">${'❤️'.repeat(hearts)}${'🤍'.repeat(MAX - hearts)}</span>
            <span>${retry ? '再试一次这个字' : `第 ${Math.min(asked, total)} / ${total} 题`}</span>
            <span class="combo${combo >= 2 ? '' : ' off'}">🔥 连对 ×${combo}</span>
          </div>
          <div class="prompt">${{
            listen: '<button class="big-sound" data-say aria-label="再听一遍">🔊</button><p class="hint">听一听，是哪个字？</p>',
            word: `<button class="big-sound" data-say aria-label="再听一遍">🔊</button><p class="hint word-clue kai">${HZ.blankOf(a, word)}</p>`,
            picture: `<div class="big-pic">${a.pic}</div><p class="hint">${blankWord(a)}</p>`
          }[kind]}
          </div>
          <div class="options ${N_OPT === 6 ? 'six' : ''}">${optionsHtml(opts)}</div>
          <div class="compare" id="compare"></div>
        </div>`;

      const say = root.querySelector('[data-say]');
      if (say) say.addEventListener('click', () => { if (!locked) sayIt(); });
      if (kind !== 'picture') sayIt();

      root.querySelectorAll('.option').forEach(btn => btn.addEventListener('click', () => {
        if (locked) return;
        locked = true;
        if (btn.dataset.c === a.c) {
          btn.classList.add('right');
          sfx.right();
          if (!retry) { right++; combo++; HZ.earn(a.c, 'play'); record(true); HZR.combo(combo); }
          HZR.activity();
          speak([S.right, SAY.phrase(a)], ask);
        } else {
          const picked = opts.find(o => o.c === btn.dataset.c);
          combo = 0;
          if (!retry) {
            hearts--;
            record(false, picked.c);
            missed.push(a.c);
            queue.push({ x: a, retry: true }); // 放到队尾再考一次
            // 马上让孩子看到少了一颗心，不等下一题
            root.querySelector('.hearts').textContent = '❤️'.repeat(hearts) + '🤍'.repeat(MAX - hearts);
          }
          btn.classList.add('wrong');
          root.querySelector(`.option[data-c="${a.c}"]`).classList.add('right');
          // 两个字并排放大，让孩子看清差别
          document.getElementById('compare').innerHTML =
            `<span class="kai bad">${picked.c}</span><span class="vs">不是</span><span class="kai good">${a.c}</span>`;
          sfx.wrong();
          speak([S.youPicked, SAY.phrase(picked), S.itIs, SAY.phrase(a)], ask);
        }
      }));
    }
  }

  /** 限时挑战：60 秒内看图找字，答错扣 3 秒。题目来自已经认识的字。 */
  function timedGame(root, rerender) {
    const TOTAL = 60000;
    const PENALTY = 3000;
    // 限时是看图题：只用有配图、已经认识、而且所在世界已解锁的字
    let pool = ALL.filter(x => x.pic && HZ.getStars(x.c)[0] && HZ.isOpen(x));
    const starter = pool.length < 8; // 认识的字还太少：先用第一个主题的字
    if (starter) pool = window.HANZI_THEMES[0].chars;

    let deadline = 0;
    let score = 0;
    let combo = 0;
    let last = null;
    let over = false;

    const rule = S.timedRule;
    root.innerHTML = `
      <div class="result">
        <div class="result-pic">⏱️</div>
        <h2>60 秒限时挑战</h2>
        <p>看图找字，越快越好！答错一次扣 3 秒。<br>${starter ? `你认识的字还不多，先用「${window.HANZI_THEMES[0].name}」的` : '题目来自你认识的'} <b>${pool.length}</b> 个字，最高纪录 <b>${HZR.best()}</b> 题</p>
        <div class="row">
          <button class="btn" data-rule>🔊 听规则</button>
          <button class="btn primary" data-start>开始！</button>
          <a class="btn" href="#/hanzi">回汉字园</a>
        </div>
      </div>`;
    speak(rule);
    root.querySelector('[data-rule]').addEventListener('click', () => speak(rule));
    root.querySelector('[data-start]').addEventListener('click', start);

    function start() {
      HZ.stopSpeak();
      HZL.begin('timed', 0);
      root.innerHTML = `
        <div class="game">
          <div class="boss-bar"><span id="t-left">60 秒</span><span id="t-score">答对 0 题</span><span class="combo off" id="t-combo"></span></div>
          <div class="timer"><i id="t-bar"></i></div>
          <div id="t-q" class="game"></div>
        </div>`;
      deadline = Date.now() + TOTAL;
      tick();
      question();
    }

    function tick() {
      if (over) return;
      const left = deadline - Date.now();
      if (left <= 0) return finish();
      document.getElementById('t-left').textContent = Math.ceil(left / 1000) + ' 秒';
      const bar = document.getElementById('t-bar');
      bar.style.width = Math.max(0, left / TOTAL * 100) + '%';
      bar.classList.toggle('low', left < 10000);
      later(tick, 200);
    }

    function hud() {
      document.getElementById('t-score').textContent = `答对 ${score} 题`;
      const c = document.getElementById('t-combo');
      c.textContent = `🔥 连对 ×${combo}`;
      c.classList.toggle('off', combo < 2);
    }

    function question() {
      if (over) return;
      let a;
      do { a = pool[Math.floor(Math.random() * pool.length)]; } while (a === last && pool.length > 1);
      last = a;
      const opts = shuffle([a, ...HZ.distractors(a, pool, 3)]);
      const q = document.getElementById('t-q');
      let locked = false;
      let missed = false;
      const since = Date.now();
      const record = (ok, picked) => {
        const g = HZ.answer(a.c, ok, picked);
        HZL.add({ w: 'timed', k: 'picture', c: a.c, ok, p: picked, ms: Date.now() - since, g });
      };
      q.innerHTML = `
        <div class="prompt"><div class="big-pic">${a.pic}</div><p class="hint">${blankWord(a)}</p></div>
        <div class="options">${optionsHtml(opts)}</div>`;
      q.querySelectorAll('.option').forEach(btn => btn.addEventListener('click', () => {
        if (locked || over || btn.disabled) return;
        if (Date.now() >= deadline) return finish(); // 时间已到，这一下不算
        if (btn.dataset.c === a.c) {
          locked = true;
          btn.classList.add('right');
          sfx.right();
          score++;
          if (!missed) { // 只有第一次就选对才算真会
            combo++;
            HZ.earn(a.c, 'play');
            record(true);
            HZR.combo(combo);
          }
          HZR.activity();
          hud();
          later(question, 250);
        } else {
          if (!missed) record(false, btn.dataset.c);
          missed = true;
          btn.classList.add('wrong');
          btn.disabled = true;
          sfx.wrong();
          combo = 0;
          deadline -= PENALTY;
          hud();
          if (Date.now() >= deadline) finish();
        }
      }));
    }

    function finish() {
      if (over) return;
      over = true;
      HZL.end();
      const record = HZR.timedScore(score);
      sfx.win();
      if (record) HZ.celebrate(50);
      speak(record ? S.newRecord : S.timeUp); // 具体题数看屏幕（数字没法逐个录音）
      HZR.task('game');
      root.innerHTML = window.HZGames.resultHtml({
        icon: record ? '🚀' : '⏱️',
        title: record ? '新纪录！' : '时间到！',
        detail: `答对了 <b>${score}</b> 题，最高纪录 <b>${HZR.best()}</b> 题`,
        replay: true, backHash: '#/hanzi', backLabel: '回汉字园'
      });
      root.querySelector('[data-replay]').addEventListener('click', rerender);
    }
  }

  window.HZChallenge = { bossGame, timedGame };
})();
