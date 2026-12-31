// 页面与路由：大门（js/park.js）→ 汉字园首页 → 主题 → 学字卡（认、看笔顺、描红、默写）/ 游戏；
// 数学园、英语园、十万个为什么的页面在各自的文件里，这里只负责把地址分过去。
(function () {
  'use strict';
  const THEMES = window.HANZI_THEMES;
  const STROKES = window.HANZI_STROKES || {};
  const HZ = window.HZ;
  const HZR = window.HZR;
  const HZP = window.HZP;
  const app = document.getElementById('app');
  const ALL = THEMES.flatMap(t => t.chars);
  const WORLDS = window.HANZI_WORLDS;
  const TIPS = window.HANZI_TIPS || {}; // 字理小秘密和例句（js/tips.js）
  const SAY = window.HANZI_SAY;         // 所有朗读用语（js/say.js），和录音一一对应
  const S = SAY.fixed;
  const findTheme = id => THEMES.find(t => t.id === id);
  const MIN_PICS = 4; // 一个主题至少有这么多个带配图的字，才提供看图找字/看字找图/翻牌配对
  const picCount = theme => theme.chars.filter(x => x.pic).length;

  let writer = null; // 当前学字卡上的 HanziWriter 实例

  // 名字、声音名称等来自用户输入或系统的文字，插进页面前一律转义
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

  /** 顶栏。left（可选）放在左上角，代替返回按钮（大门用来显示当前是哪个小朋友）。 */
  function topbar(title, backHash, right, left) {
    return `
      <header class="topbar">
        ${backHash ? `<a class="back" href="${backHash}" aria-label="返回">‹</a>` : (left || '<span class="back ghost"></span>')}
        <h1>${title}</h1>
        <span class="topbar-right">${right || ''}</span>
      </header>`;
  }
  window.HZUI = { topbar, esc }; // 新园的页面也用同一个顶栏

  function themeCard(t, locked) {
    const got = HZ.countStars(t.chars);
    const max = HZ.maxStars(t.chars);
    const inner = `
      ${HZR.hasTrophy(t.id) ? '<span class="theme-trophy" title="已通过守关挑战">🏆</span>' : ''}
      <span class="theme-icon">${locked ? '🔒' : t.icon}</span>
      <span class="theme-name">${t.name}</span>
      <span class="theme-chars kai">${t.chars.slice(0, 5).map(x => x.c).join(' ')}</span>
      <span class="bar"><i style="width:${Math.round(got / max * 100)}%"></i></span>
      <span class="theme-count">★ ${got} / ${max}</span>`;
    return locked
      ? `<div class="theme-card locked" style="--c:${t.color}">${inner}</div>`
      : `<a class="theme-card" href="#/theme/${t.id}" style="--c:${t.color}">${inner}</a>`;
  }

  /** 一个世界：标题 + 守关进度 + 小岛卡片；没解锁时说明还差什么。 */
  function worldHtml(w, i) {
    const open = HZR.worldUnlocked(i);
    const p = HZR.worldProgress(i);
    const themes = w.themes.map(findTheme).filter(Boolean);
    let status;
    if (!open) {
      const prev = HZR.worldProgress(i - 1);
      const left = Math.max(0, prev.need - prev.got);
      status = HZR.worldUnlocked(i - 1)
        ? `🔒 在「${WORLDS[i - 1].name}」再通过 <b>${left}</b> 个守关挑战就能解锁`
        : `🔒 先解锁「${WORLDS[i - 1].name}」`;
    } else if (i < WORLDS.length - 1 && !HZR.worldUnlocked(i + 1)) {
      status = `守关奖杯 🏆 <b>${p.got}</b> / ${p.total}，拿到 ${p.need} 个就能开启「${WORLDS[i + 1].name}」`;
    } else {
      status = `守关奖杯 🏆 <b>${p.got}</b> / ${p.total}`;
    }
    return `
      <section class="world${open ? '' : ' locked'}">
        <header class="world-head">
          <span class="world-icon">${w.icon}</span>
          <div>
            <h2>第${'一二三四五六七八九十'[i] || i + 1}世界 · ${w.name}</h2>
            <p>${w.desc}</p>
          </div>
          <span class="world-status">${status}</span>
        </header>
        ${open || HZR.worldUnlocked(i - 1)
          ? `<div class="theme-grid">${themes.map(t => themeCard(t, !open)).join('')}</div>`
          // 更远的世界只列出小岛的名字，免得首页拉得太长
          : `<div class="theme-chips">${themes.map(t => `<span>${t.icon} ${t.name}</span>`).join('')}</div>`}
      </section>`;
  }

  // ---------- 汉字园首页 ----------
  function home() {
    const total = HZ.countStars(ALL);
    const lv = HZR.level();
    const streak = HZR.streakDays();
    const badges = HZR.badges();
    const rv = HZR.review();
    const tasks = HZR.dayTasks();
    const rd = window.HZReading.status();
    const sprout = HZR.settings().tier === 'sprout';
    const step = (ok, text) => `<span class="step${ok ? ' ok' : ''}">${ok ? '✅' : '⬜'} ${text}</span>`;
    app.innerHTML = `
      ${topbar('汉字园', '#/', `<span class="total">★ ${total}</span>`)}
      <main class="home">
        <section class="level-card">
          <div class="level-icon">${lv.cur.icon}</div>
          <div class="level-main">
            <div class="level-title">${lv.cur.name} <small>第 ${lv.index + 1} 级</small></div>
            <span class="bar"><i style="width:${lv.pct}%"></i></span>
            <div class="level-sub">${lv.next ? `再得 ${lv.need} 颗星，升级为「${lv.next.name}」` : '你已经是最高等级啦！'}</div>
          </div>
          <div class="streak${streak ? '' : ' off'}"><span>🔥</span><b>${streak}</b><small>天连续学习</small></div>
        </section>
        <section class="task-card${tasks.all ? ' done' : ''}">
          <b>${tasks.all ? '🎉 今日任务完成' : '📋 今日任务'}</b>
          ${step(tasks.review, `复习老朋友${rv.quota && !tasks.review ? ` ${rv.quota - rv.left}/${rv.quota}` : ''}`)}
          ${step(tasks.fresh >= tasks.target, `认识新字 ${Math.min(tasks.fresh, tasks.target)}/${tasks.target}`)}
          ${step(tasks.game, '玩一个游戏（哪个园都算）')}
        </section>
        ${rv.left ? `
          <a class="review-btn" href="#/review">
            <span>📚</span>
            <b>今日复习：${rv.size} 个字${rv.batches > 1 ? `（第 ${rv.no} 批，共 ${rv.batches} 批）` : ''}</b>
            <small>${rv.no > 1 ? '接着做下一批，做完可以再歇一会儿' : rv.batches > 1 ? '做完一批就可以歇一会儿' : '先看看这些老朋友还记不记得'}</small>
          </a>` : ''}
        <div class="quick">
          ${rd.open
            ? `<a class="quick-card reads" href="#/reads"><span>📖</span><b>我会读了</b><small>${rd.fresh ? `有 ${rd.fresh} 条还没读过` : '自己读，读懂了画面会动'}</small></a>`
            : `<div class="quick-card reads off"><span>📖</span><b>我会读了</b><small>${rd.need ? `再认识 ${rd.need} 个字就能开始` : '再多认识几个字就能开始'}</small></div>`}
          ${sprout ? '' : `<a class="quick-card timed" href="#/timed"><span>⏱️</span><b>限时挑战</b><small>最高纪录 ${HZR.best()} 题</small></a>`}
          <a class="quick-card" href="#/badges"><span>🏅</span><b>我的徽章</b><small>${badges.filter(b => b.got).length} / ${badges.length}</small></a>
        </div>
        <p class="slogan">选一个小岛，开始今天的汉字探险吧！</p>
        ${HZ.hasSpeech ? '' : '<p class="notice">这个浏览器不支持朗读，建议用 Edge、Chrome 或 Safari 打开。</p>'}
        ${WORLDS.map(worldHtml).join('')}
        <div class="footer-links"><a class="link" href="#/parent">👪 家长专区</a></div>
      </main>`;
  }

  // ---------- 主题页 ----------
  function themePage(theme) {
    const tileCrown = c => (HZ.hasGold(c) ? '<span class="tile-crown gold">👑</span>'
      : HZ.hasCrown(c) ? '<span class="tile-crown">👑</span>' : '');
    const hasSentences = theme.chars.some(x => (TIPS[x.c] || {}).sent);
    const enoughPics = picCount(theme) >= MIN_PICS; // 配图太少的主题不出看图类玩法
    const someReadOnly = theme.chars.some(x => !HZ.mustWrite(x.c));
    app.innerHTML = `
      ${topbar(`${theme.icon} ${theme.name}`, '#/hanzi')}
      <main class="theme" style="--c:${theme.color}">
        <p class="hint">星星：认一认、写一写、玩一玩。${someReadOnly ? '笔画多的字只要会认，写字是小一号的挑战星。' : ''}不看提示默写出来，还能拿到皇冠 👑</p>
        <div class="char-grid">
          ${theme.chars.map((x, i) => `
            <a class="char-tile" href="#/learn/${theme.id}/${i}">
              ${tileCrown(x.c)}
              <span class="py">${x.py}</span>
              <span class="kai">${x.c}</span>
              <span class="stars">${HZ.starsHtml(x.c)}</span>
            </a>`).join('')}
        </div>
        <h2 class="section">玩游戏</h2>
        <div class="game-grid">
          <a class="game-card" href="#/game/${theme.id}/listen"><span>👂</span>听音找字</a>
          <a class="game-card" href="#/game/${theme.id}/word"><span>🧩</span>听词填字</a>
          ${!enoughPics ? '' : `
          <a class="game-card" href="#/game/${theme.id}/picture"><span>🖼️</span>看图找字</a>
          <a class="game-card" href="#/game/${theme.id}/meaning"><span>🔍</span>看字找图</a>
          <a class="game-card" href="#/match/${theme.id}"><span>🃏</span>翻牌配对</a>`}
          ${hasSentences ? `<a class="game-card" href="#/read/${theme.id}"><span>📖</span>读句子</a>` : ''}
          <a class="game-card boss" href="#/boss/${theme.id}"><span>${HZR.hasTrophy(theme.id) ? '🏆' : '🐲'}</span>守关挑战</a>
        </div>
      </main>`;
  }

  // ---------- 学字卡 ----------
  function learnPage(theme, idx) {
    const x = theme.chars[idx];
    const prev = idx > 0 ? `#/learn/${theme.id}/${idx - 1}` : null;
    const next = idx < theme.chars.length - 1 ? `#/learn/${theme.id}/${idx + 1}` : null;
    const hasStrokes = !!STROKES[x.c];
    const strokeCount = hasStrokes ? STROKES[x.c].strokes.length : 0;
    const sprout = HZR.settings().tier === 'sprout';
    const needWrite = HZ.mustWrite(x.c); // 笔画多的字只要求会认
    const extra = TIPS[x.c] || {};
    const tipText = typeof extra.tip === 'string' ? extra.tip : '';
    const sentText = typeof extra.sent === 'string' ? extra.sent : '';

    app.innerHTML = `
      ${topbar(`${theme.icon} ${theme.name}`, `#/theme/${theme.id}`, `${idx + 1} / ${theme.chars.length}`)}
      <main class="learn" style="--c:${theme.color}">
        <section class="learn-info">
          <div class="pic">${x.pic || '💬'}</div>
          <div class="py big">${x.py}</div>
          <div class="stars big" id="stars"></div>
          <div class="words">
            ${x.words.map(w => `<button class="word" data-say="${w}">🔊 ${w}</button>`).join('')}
          </div>
          ${tipText ? `<button class="note" data-say="${tipText}"><b>💡 小秘密</b>${tipText}</button>` : ''}
          ${sentText ? `<button class="note" data-say="${sentText}"><b>📝 读句子</b>${sentText.split(x.c).join(`<em>${x.c}</em>`)}</button>` : ''}
          <button class="btn primary know" id="know"></button>
        </section>
        <section class="learn-write">
          <div class="grid-box" id="writer">${hasStrokes ? '' : `<span class="kai fallback">${x.c}</span>`}</div>
          <div class="stroke-dots" id="dots"></div>
          <p class="tip" id="tip">${!hasStrokes ? '这个字暂时没有笔顺数据' : needWrite ? '点下面的按钮，学写这个字' : `${S.readOnly}想挑战的话，也可以描一描。`}</p>
          <div class="actions">
            <button class="btn" data-act="say">🔊 读一读</button>
            <button class="btn" data-act="show" ${hasStrokes ? '' : 'disabled'}>👀 看笔顺</button>
            <button class="btn${needWrite ? ' primary' : ''}" data-act="trace" ${hasStrokes ? '' : 'disabled'}>✏️ 描一描</button>
            ${sprout ? '' : `<button class="btn" data-act="recall" ${hasStrokes ? '' : 'disabled'}>🧠 自己写</button>`}
          </div>
        </section>
        <nav class="pager">
          ${prev ? `<a class="btn" href="${prev}">‹ 上一个</a>` : '<span></span>'}
          ${next ? `<a class="btn" href="${next}">下一个 ›</a>` : `<a class="btn primary" href="#/theme/${theme.id}">学完啦 🎉</a>`}
        </nav>
      </main>`;

    const tip = document.getElementById('tip');
    const dots = document.getElementById('dots');
    const know = document.getElementById('know');
    const refreshStars = () => {
      document.getElementById('stars').innerHTML = HZ.starsHtml(x.c) +
        `<span class="crown${HZ.hasGold(x.c) ? ' gold' : HZ.hasCrown(x.c) ? ' on' : ''}" title="默写皇冠：当场默写是银色，隔天再默写成功变金色">👑</span>`;
      const known = HZ.getStars(x.c)[0];
      know.textContent = known ? '✅ 已经认识啦' : '🙋 我认识了！考考我';
      know.disabled = known;
    };
    /** 笔画进度：共几笔、写到第几笔。done<0 时清空。 */
    const showDots = done => {
      dots.innerHTML = done < 0 ? '' :
        Array.from({ length: strokeCount }, (_, i) => `<i class="${i < done ? 'on' : ''}"></i>`).join('') +
        `<small>${Math.min(done + 1, strokeCount)} / ${strokeCount} 笔</small>`;
    };

    HZR.activity();
    refreshStars();
    // 先读字，再读“小秘密”
    // 孩子一旦点了任何按钮，就不再自动接着读小秘密，免得盖住他正在做的事
    let autoTip = true;
    app.querySelector('.learn').addEventListener('click', e => { if (e.target.closest('button')) autoTip = false; }, true);
    HZ.speakChar(x, tipText ? () => { if (autoTip) HZ.speak(tipText); } : undefined);

    app.querySelectorAll('[data-say]').forEach(b =>
      b.addEventListener('click', () => HZ.speak(b.dataset.say)));

    if (hasStrokes) {
      const box = document.getElementById('writer');
      const size = Math.max(200, Math.min(400, box.clientWidth || 320));
      writer = window.HanziWriter.create(box, x.c, {
        width: size, height: size, padding: 20,
        showCharacter: true, showOutline: true,
        strokeColor: '#333', outlineColor: '#ddd',
        drawingColor: theme.color, drawingWidth: 18,
        highlightColor: '#ffb300',
        strokeAnimationSpeed: 0.8, delayBetweenStrokes: 350,
        charDataLoader: (ch, onLoad) => onLoad(STROKES[ch])
      });
    }

    // 默写时把左边的组词、小秘密、例句都藏起来，免得照着抄
    const maskInfo = on => app.querySelector('.learn-info').classList.toggle('masked', on);

    function startQuiz(withOutline) {
      writer.cancelQuiz();
      maskInfo(!withOutline);
      if (withOutline) writer.showOutline(); else writer.hideOutline();
      tip.textContent = withOutline ? S.trace : `${S.recallStart}${SAY.phrase(x)}${S.recallGoal}`;
      HZ.speak(withOutline ? S.trace : [S.recallStart, SAY.phrase(x), S.recallGoal]);
      showDots(0);
      writer.quiz({
        showHintAfterMisses: withOutline ? 1 : 3,
        leniency: sprout ? 1.8 : 1.4,
        onMistake: () => HZ.sfx.wrong(),
        onCorrectStroke: d => { HZ.sfx.right(); showDots(d.strokeNum + 1); },
        onComplete: summary => {
          writer.showOutline();
          maskInfo(false);
          showDots(-1);
          const miss = summary.totalMistakes;
          const fresh = HZ.earn(x.c, 'write');
          const crowned = !withOutline && miss <= 1 ? HZ.earnCrown(x.c) : false; // 'silver' | 'gold' | false
          if (!withOutline && miss === 0) HZR.perfectWrite();
          refreshStars();
          HZ.sfx.win();
          HZ.celebrate(fresh || crowned ? 30 : 14);
          // 屏幕上的文字可以带具体数字；朗读只用有录音的固定句子
          let say = [miss === 0 ? S.perfect : S.wrote];
          let shown = say[0];
          if (crowned === 'gold') { say = [S.goldCrown]; shown = S.goldCrown; }
          else if (crowned === 'silver') { say = [S.crowned, S.goldHint]; shown = S.crowned + S.goldHint; }
          else if (!withOutline && miss > 1 && !HZ.hasCrown(x.c)) { say = [S.wrote, S.tryCrown]; shown = `错了 ${miss} 笔。${S.tryCrown}`; }
          else if (withOutline && needWrite) { say.push(S.paper); shown += S.paper; } // 只认不写的字不催着去纸上练
          tip.textContent = shown;
          HZ.speak(say);
        }
      });
    }

    /** “认”星小测验：把字卡盖住，3 个字里第一次就找对才算认识。 */
    function readCheck() {
      if (writer) { writer.cancelQuiz(); writer.showOutline(); } // 可能正在默写：把遮住的东西都恢复
      maskInfo(false);
      showDots(-1);
      const opts = HZ.shuffle([x, ...HZ.distractors(x, theme.chars, 2, true)]);
      const ask = [S.findIt, SAY.phrase(x)];
      const modal = document.createElement('div');
      modal.className = 'modal';
      modal.innerHTML = `
        <div class="game">
          <div class="prompt"><button class="big-sound" data-ask aria-label="再听一遍">🔊</button>
            <p class="hint">听一听，找到刚才学的字</p></div>
          <div class="options three">${opts.map(o => `<button class="option kai" data-c="${o.c}">${o.c}</button>`).join('')}</div>
          <button class="link" data-close>先不考了，再看看</button>
        </div>`;
      app.appendChild(modal);
      HZ.speak(ask);
      const since = Date.now();
      const record = (ok, picked) => {
        const g = HZ.answer(x.c, ok, picked);
        window.HZL.add({ w: 'learn', k: 'check', c: x.c, ok, p: picked, ms: Date.now() - since, g });
      };
      modal.querySelector('[data-ask]').addEventListener('click', () => HZ.speak(ask));
      modal.querySelector('[data-close]').addEventListener('click', () => { modal.remove(); HZ.stopSpeak(); });
      modal.querySelectorAll('.option').forEach(btn => btn.addEventListener('click', () => {
        modal.remove();
        if (btn.dataset.c === x.c) {
          const fresh = HZ.earn(x.c, 'read');
          record(true);
          if (fresh) HZR.task('new');
          refreshStars();
          HZ.sfx.win();
          HZ.celebrate(24);
          // 新字学够了提醒一声，但不拦着：学得越多，明天要复习的越多
          const day = HZR.dayTasks();
          const say = fresh && day.fresh >= day.target ? [S.known, S.freshEnough] : [S.known];
          tip.textContent = say.join('');
          HZ.speak(say);
        } else {
          const picked = opts.find(o => o.c === btn.dataset.c);
          record(false, picked.c);
          HZ.sfx.wrong();
          const say = [S.justPicked, SAY.phrase(picked), S.lookAgain];
          tip.textContent = say.join('');
          HZ.speak(say);
        }
      }));
    }
    know.addEventListener('click', readCheck);

    const acts = {
      say: () => HZ.speakChar(x),
      show: () => {
        writer.cancelQuiz();
        writer.showOutline();
        maskInfo(false);
        showDots(-1);
        const say = [S.watch, SAY.strokes(strokeCount)];
        tip.textContent = say.join('');
        HZ.speak(say);
        writer.animateCharacter();
      },
      trace: () => startQuiz(true),
      recall: () => startQuiz(false)
    };
    app.querySelectorAll('[data-act]').forEach(b =>
      b.addEventListener('click', () => acts[b.dataset.act]()));
  }

  // ---------- 游戏页 ----------
  function gamePage(theme, mode) {
    const titles = { listen: '👂 听音找字', word: '🧩 听词填字', picture: '🖼️ 看图找字', meaning: '🔍 看字找图', match: '🃏 翻牌配对', boss: '🐲 守关挑战' };
    app.innerHTML = `${topbar(titles[mode], `#/theme/${theme.id}`)}<main id="stage" style="--c:${theme.color}"></main>`;
    const stage = document.getElementById('stage');
    const rerender = () => { HZ.clearTimers(); HZ.stopSpeak(); gamePage(theme, mode); };
    if (mode === 'match') window.HZGames.matchGame(stage, theme, rerender);
    else if (mode === 'boss') window.HZChallenge.bossGame(stage, theme, rerender);
    else window.HZGames.choiceGame(stage, {
      rounds: HZ.shuffle(theme.chars).slice(0, 8), pool: theme.chars, mode, rerender,
      backHash: `#/theme/${theme.id}`, backLabel: `回到${theme.name}`
    });
  }

  /** 今日复习：做当前这一批（今天的量做完了就回汉字园）。 */
  function reviewPage() {
    const chars = HZ.dueChars().slice(0, HZR.review().size);
    if (!chars.length) { location.replace('#/hanzi'); return; }
    app.innerHTML = `${topbar('📚 今日复习', '#/hanzi')}<main id="stage"></main>`;
    window.HZReview.reviewGame(document.getElementById('stage'), {
      chars, pool: ALL.filter(x => HZ.isOpen(x) && (HZ.getStars(x.c)[0] || HZ.info(x.c).seen > 0)),
      askParent, rerender: () => { HZ.clearTimers(); HZ.stopSpeak(); window.scrollTo(0, 0); reviewPage(); }
    });
  }

  /** 我会读了：自己读词和短句，选对画面。 */
  function readsPage() {
    if (!window.HZReading.status().open) { location.replace('#/hanzi'); return; }
    app.innerHTML = `${topbar('📖 我会读了', '#/hanzi')}<main id="stage"></main>`;
    window.HZReading.readingGame(document.getElementById('stage'), {
      rerender: () => { HZ.clearTimers(); HZ.stopSpeak(); window.scrollTo(0, 0); readsPage(); }
    });
  }

  /**
   * 读句子：把本主题每个字的例句一句一句读。已经认识的字标成彩色（“这些我都会读了”），
   * 字库里的字都可以点一下单独听。从“认字”走到“读句子”。
   */
  function readPage(theme) {
    const items = theme.chars.map(x => ({ x, sent: (TIPS[x.c] || {}).sent })).filter(it => typeof it.sent === 'string' && it.sent);
    if (!items.length) return themePage(theme);
    const byChar = {};
    ALL.forEach(x => { byChar[x.c] = x; });
    let i = 0;

    function show() {
      const { x, sent } = items[i];
      const last = i === items.length - 1;
      app.innerHTML = `
        ${topbar('📖 读句子', `#/theme/${theme.id}`, `${i + 1} / ${items.length}`)}
        <main class="read" style="--c:${theme.color}">
          <p class="hint">彩色的是你已经认识的字。点一个字可以单独听。</p>
          <div class="sentence kai">${[...sent].map(ch => {
            const known = byChar[ch];
            if (!known) return `<span>${esc(ch)}</span>`;
            const cls = (ch === x.c ? 'target ' : '') + (HZ.getStars(ch)[0] ? 'known' : 'inlib');
            return `<button class="${cls}" data-c="${ch}">${ch}</button>`;
          }).join('')}</div>
          <div class="row">
            <button class="btn" data-again>🔊 再听一遍</button>
            ${i > 0 ? '<button class="btn" data-prev>‹ 上一句</button>' : ''}
            <button class="btn primary" data-next>${last ? '读完啦 🎉' : '下一句 ›'}</button>
          </div>
        </main>`;
      HZ.speak(sent);
      app.querySelector('[data-again]').addEventListener('click', () => HZ.speak(sent));
      app.querySelectorAll('.sentence button').forEach(b =>
        b.addEventListener('click', () => HZ.speakChar(byChar[b.dataset.c])));
      const prev = app.querySelector('[data-prev]');
      if (prev) prev.addEventListener('click', () => { i--; show(); });
      app.querySelector('[data-next]').addEventListener('click', () => {
        if (!last) { i++; show(); return; }
        HZR.activity(); // 读句子可以一路点过去，所以不算进今日任务的“玩一个游戏”
        HZ.sfx.win();
        HZ.celebrate(30);
        app.querySelector('main').innerHTML = window.HZGames.resultHtml({
          icon: '📖', title: '句子都读完啦！', detail: `一共读了 <b>${items.length}</b> 句话`,
          backHash: `#/theme/${theme.id}`, backLabel: `回到${theme.name}`
        });
        HZ.speak(S.readDone);
      });
    }
    show();
  }

  function timedPage() {
    app.innerHTML = `${topbar('⏱️ 限时挑战', '#/hanzi')}<main id="stage"></main>`;
    const rerender = () => { HZ.clearTimers(); HZ.stopSpeak(); timedPage(); };
    window.HZChallenge.timedGame(document.getElementById('stage'), rerender);
  }

  function badgesPage() {
    const list = HZR.badges();
    app.innerHTML = `
      ${topbar('🏅 我的徽章', '#/hanzi', `${list.filter(b => b.got).length} / ${list.length}`)}
      <main>
        <p class="hint">完成下面的小目标，就能点亮徽章</p>
        <div class="badge-grid">
          ${list.map(b => `
            <div class="badge${b.got ? ' got' : ''}">
              <span class="badge-icon">${b.got ? b.icon : '🔒'}</span>
              <b>${b.name}</b>
              <small>${b.desc}</small>
            </div>`).join('')}
        </div>
      </main>`;
  }

  // ---------- 选小朋友 ----------
  function whoPage() {
    const cur = HZP.current();
    const list = HZP.list();
    app.innerHTML = `
      ${topbar(window.PARK_SAY.NAME, HZP.needPick() ? null : '#/')}
      <main class="who">
        <h2>谁来学习呀？</h2>
        <div class="who-grid">
          ${list.map(p => { const s = HZP.summary(p.id); return `
            <button class="who-card${p.id === cur.id ? ' current' : ''}" data-id="${p.id}">
              <span class="who-avatar">${p.avatar}</span>
              <b>${esc(p.name)}</b>
              <small>★ ${s.stars}　认识 ${s.read} 个字</small>
            </button>`; }).join('')}
        </div>
        ${list.length < 2 ? '<p class="hint">家里有几个小朋友一起学？请爸爸妈妈到家长专区添加，每人一份自己的进度。</p>' : ''}
        <div class="footer-links"><a class="link" href="#/parent">👪 家长专区：添加或管理小朋友</a></div>
      </main>`;
    HZ.speak(S.who);
    app.querySelectorAll('.who-card').forEach(b => b.addEventListener('click', () => HZP.switchTo(b.dataset.id)));
  }

  // ---------- 家长专区 ----------
  let parentOk = false; // 本次打开页面期间已通过验证

  /** 简单的家长验证（一道乘法题）：防止孩子误入，不是安全措施。用两位数乘一位数：数学园里会教到九九乘法表。 */
  function askParent() {
    const a = 12 + Math.floor(Math.random() * 8);
    const b = 6 + Math.floor(Math.random() * 4);
    const ans = window.prompt(`家长验证：${a} × ${b} = ?`);
    if (ans === null) return false;
    // 中文输入法下可能打出全角数字，先转成半角
    const typed = ans.trim().replace(/[０-９]/g, d => String.fromCharCode(d.charCodeAt(0) - 0xFEE0));
    return typed !== '' && Number(typed) === a * b;
  }

  /** 家长页“学习效果”：用来判断这套复习安排管不管用，数字都来自本机的作答记录。 */
  function effectHtml() {
    const s = window.HZL.summary(30);
    const rv = HZR.review();
    const first = window.HZReading.firstTime();
    const rate = (r, none) => (r.all ? `<b>${Math.round(r.ok / r.all * 100)}%</b>（${r.ok} / ${r.all}）` : none);
    const places = { review: '今日复习', game: '小游戏', boss: '守关挑战', timed: '限时挑战', read: '我会读了', math: '数学园', en: '英语园', why: '十万个为什么' };
    const exits = Object.keys(places).filter(w => s.exits[w]).sort((a, b) => s.exits[b] - s.exits[a])
      .map(w => `${places[w]} ${s.exits[w]} 次`).join('，');
    const rows = [
      ['还没复习的到期字', `<b>${rv.due}</b> 个${s.dueWeekAgo === null ? '' : `（一周前那天开始时 ${s.dueWeekAgo} 个）`}`],
      ['隔一周以上再考，第一次就答对', rate(s.weekLater, '还没有记录')],
      ['没见过的短句，第一次就读懂', rate(first, '还没有记录')],
      ['“我会读了”主动再玩', `<b>${s.again}</b> 次`],
      ['自己先读：孩子说读对', rate(s.self, '还没有记录')],
      ['自己先读：家长判读对', rate(s.parent, '还没有记录')],
      ['复习一题平均用时', s.perReviewSec === null ? '还没有记录' : `<b>${s.perReviewSec}</b> 秒`],
      ['中途退出', exits || '没有']
    ];
    return `<table class="effect">${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('')}</table>`;
  }

  function parentPage() {
    const read = ALL.filter(x => HZ.getStars(x.c)[0]).length;
    const solid = ALL.filter(x => HZ.info(x.c).box >= 3).length;
    const written = ALL.filter(x => HZ.getStars(x.c)[1]).length;
    const crowns = ALL.filter(x => HZ.hasCrown(x.c)).length;
    const hard = ALL.map(x => ({ x, i: HZ.info(x.c) })).filter(r => r.i.wrong > 0)
      .sort((p, q) => q.i.wrong - p.i.wrong).slice(0, 10);
    const s = HZR.settings();
    const top = hard[0];
    const advice = top
      ? (top.i.confused[0]
        ? `今天可以和孩子在纸上比一比「${top.x.c}」和「${top.i.confused[0]}」，说说哪里不一样。`
        : `今天可以陪孩子再看一看「${top.x.c}」这个字。`)
      : '还没有出错记录。孩子做过题之后，这里会列出最容易错的字。';
    const opt = (v, cur, label) => `<option value="${v}"${v === cur ? ' selected' : ''}>${label}</option>`;
    const vi = HZ.voiceInfo();
    const me = HZP.current();
    const kids = HZP.list();
    const avatarSelect = (cur, cls) => `<select class="${cls}" aria-label="头像">${HZP.AVATARS.map(a => `<option${a === cur ? ' selected' : ''}>${a}</option>`).join('')}</select>`;
    const freeAvatar = HZP.AVATARS.find(a => !kids.some(k => k.avatar === a)) || HZP.AVATARS[0];

    app.innerHTML = `
      ${topbar('👪 家长专区', '#/')}
      <main class="parent">
        <section class="panel">
          <h2>小朋友账户</h2>
          <p class="hint left">每个小朋友的进度、星星、复习计划和年龄档位各自独立。现在正在用的是 <b>${me.avatar} ${esc(me.name)}</b>，下面的掌握情况、设置和备份都是 TA 的。</p>
          <table class="accounts">
            ${kids.map(k => { const s = HZP.summary(k.id); return `
              <tr data-id="${k.id}"${k.id === me.id ? ' class="current"' : ''}>
                <td>${avatarSelect(k.avatar, 'acc-avatar')}</td>
                <td><input class="acc-name" maxlength="${HZP.NAME_MAX}" value="${esc(k.name)}" aria-label="名字"></td>
                <td class="acc-sum">★ ${s.stars}　认识 ${s.read} 字　写过 ${s.write} 字</td>
                <td class="acc-acts">
                  <button class="btn small" data-acc="save">保存</button>
                  ${k.id === me.id ? '<span class="acc-now">正在使用</span>' : '<button class="btn small" data-acc="switch">切换到 TA</button>'}
                  ${kids.length > 1 ? '<button class="btn small danger" data-acc="del">删除</button>' : ''}
                </td>
              </tr>`; }).join('')}
          </table>
          ${kids.length < HZP.MAX ? `
            <div class="acc-add">
              ${avatarSelect(freeAvatar, 'acc-avatar')}
              <input id="acc-new" maxlength="${HZP.NAME_MAX}" placeholder="新小朋友的名字" aria-label="新小朋友的名字">
              <button class="btn primary small" id="acc-add">＋ 添加小朋友</button>
            </div>` : `<p class="hint left">最多 ${HZP.MAX} 个账户。</p>`}
          <p class="acc-msg" id="acc-msg" role="status"></p>
        </section>
        <section class="panel">
          <h2>${me.avatar} ${esc(me.name)} 的掌握情况</h2>
          <div class="stat-row">
            <div class="stat"><b>${read}</b><small>认识（通过小测验）<br>共 ${ALL.length} 个字</small></div>
            <div class="stat"><b>${solid}</b><small>已巩固<br>隔几天还答对</small></div>
            <div class="stat"><b>${written}</b><small>写过<br>描红或默写完成</small></div>
            <div class="stat"><b>${crowns}</b><small>默写皇冠<br>不看提示写对</small></div>
          </div>
        </section>
        <section class="panel">
          <h2>汉字园的学习效果（最近 30 天）</h2>
          ${effectHtml()}
        </section>
        ${window.HZPark.parentHtml()}
        <section class="panel">
          <h2>最容易错的字</h2>
          ${hard.length ? `<table class="hard">
            <tr><th>字</th><th>答错次数</th><th>常错选成</th></tr>
            ${hard.map(r => `<tr><td class="kai">${r.x.c}</td><td>${r.i.wrong}</td><td class="kai">${r.i.confused.slice(0, 3).join(' ') || '—'}</td></tr>`).join('')}
          </table>` : ''}
          <p class="advice">💬 ${advice}</p>
        </section>
        <section class="panel">
          <h2>设置</h2>
          <label class="field">年龄档位
            <select id="set-tier">
              ${opt('sprout', s.tier, '萌芽（4–5 岁）：守关 4 选 1、5 颗心，不限时，只描红不默写')}
              ${opt('grow', s.tier, '成长（6 岁以上）：守关 6 选 1、3 颗心，有限时挑战和默写')}
            </select>
          </label>
          <p class="hint left">每天的复习分批做，每批 8 个字：萌芽最多 16 个字、8 分钟，成长最多 24 个字、10 分钟，没做完的第二天接着来。到期的字多的那天，建议的新字数会自动减少。</p>
          <label class="field">休息提醒
            <select id="set-rest">
              ${[10, 15, 20, 30].map(m => opt(String(m), String(s.rest), `连续使用 ${m} 分钟提醒休息`)).join('')}
              ${opt('0', String(s.rest), '不提醒')}
            </select>
          </label>
          <label class="field">朗读声音
            <select id="set-voice">
              <option value="">${vi.clips ? `自带录音（推荐，${vi.clips} 段自然人声，不用联网）` : `自动选择（当前：${vi.current || '无可用声音'}）`}</option>
              ${vi.list.map(v => `<option value="${esc(v.name)}"${v.name === vi.pref.name ? ' selected' : ''}>${esc(v.name)}${v.natural ? ' ★自然' : ''}</option>`).join('')}
            </select>
          </label>
          <label class="field">朗读语速
            <select id="set-rate">
              ${opt('0', String(vi.pref.rate), '自动')}
              ${vi.rates.map(r => opt(String(r), String(vi.pref.rate), ({ 0.7: '很慢', 0.8: '慢', 0.9: '稍慢', 1: '正常', 1.1: '稍快' })[r])).join('')}
            </select>
          </label>
          <label class="field">试听
            <button class="btn" id="voice-test">🔊 听一听</button>
          </label>
          ${vi.usingClips || vi.natural ? '' : '<p class="advice">💬 现在用的是系统自带的合成音，听起来会比较生硬。用 <b>Microsoft Edge</b> 浏览器打开本页面（需要联网），可以选到带「★自然」标记的声音（如 Xiaoxiao 晓晓），听感好很多。</p>'}
          <label class="field">世界解锁
            <button class="btn" id="unlock">${HZR.unlockAll() ? '已全部解锁，点击恢复按进度解锁' : '直接解锁全部世界（孩子已有基础时用）'}</button>
          </label>
        </section>
        <section class="panel">
          <h2>进度备份</h2>
          <p class="hint left">进度只保存在这台设备的这个浏览器里（从主屏幕图标打开的算单独一份），清除浏览器数据或换浏览器会丢失。建议定期导出；换设备时在旧设备导出、新设备导入。</p>
          <div class="row left">
            <button class="btn" id="export">⬇️ 导出进度文件</button>
            <button class="btn" id="import">⬆️ 导入进度文件</button>
            <input type="file" id="import-file" accept="application/json,.json" hidden>
            <button class="btn danger" id="reset">🗑️ 清空学习记录</button>
          </div>
        </section>
        <section class="panel">
          <h2>离线使用</h2>
          <p class="hint left" id="offline-status"></p>
          <div class="row left"><button class="btn" id="offline-sync"></button></div>
          <p class="hint left">装到平板或手机：iPad / iPhone 用 Safari 打开本页 → 点“分享” → “添加到主屏幕”；安卓用 Chrome → 菜单 → “安装应用”或“添加到主屏幕”。之后从主屏幕图标打开，等上面显示“可以离线使用”，没有网络也能学。</p>
        </section>
      </main>`;
    document.getElementById('offline-sync').addEventListener('click', () => { if (window.HZO) window.HZO.retry(); });
    offlineStatus();

    // ----- 账户管理 -----
    const accMsg = text => { document.getElementById('acc-msg').textContent = text; };
    app.querySelectorAll('[data-acc]').forEach(btn => btn.addEventListener('click', () => {
      const row = btn.closest('tr');
      const id = row.dataset.id;
      const kid = kids.find(k => k.id === id);
      if (btn.dataset.acc === 'save') {
        const r = HZP.update(id, row.querySelector('.acc-name').value, row.querySelector('.acc-avatar').value);
        if (!r.ok) return accMsg(r.error);
        parentPage();
        accMsg('已保存。');
      } else if (btn.dataset.acc === 'switch') {
        HZP.switchTo(id); // 会刷新页面
      } else if (btn.dataset.acc === 'del') {
        if (!window.confirm(`确定要删除「${kid.name}」和 TA 的全部学习记录吗？这个操作不能撤销。`)) return;
        const r = HZP.remove(id);
        if (!r.ok) return accMsg(r.error);
        if (r.needReload) { location.hash = '#/'; location.reload(); return; } // 删的是当前账户：换人后重新加载
        parentPage();
        accMsg('已删除。');
      }
    }));
    const addBtn = document.getElementById('acc-add');
    if (addBtn) addBtn.addEventListener('click', () => {
      const r = HZP.add(document.getElementById('acc-new').value, app.querySelector('.acc-add .acc-avatar').value);
      if (!r.ok) return accMsg(r.error);
      parentPage();
      accMsg(`已添加「${r.profile.name}」。回到大门点左上角的头像就能换人。`);
    });

    document.getElementById('set-tier').addEventListener('change', e => HZR.setSetting('tier', e.target.value));
    document.getElementById('set-rest').addEventListener('change', e => HZR.setSetting('rest', Number(e.target.value)));
    document.getElementById('unlock').addEventListener('click', () => { HZR.setUnlockAll(!HZR.unlockAll()); parentPage(); });
    window.HZPark.bindParent(parentPage);
    const demo = THEMES[1].chars[2]; // 山
    const sample = () => HZ.speak([SAY.phrase(demo), (TIPS[demo.c] || {}).tip, S.praise[0], S.bossWin]);
    const applyVoice = () => {
      HZ.setVoice(document.getElementById('set-voice').value, Number(document.getElementById('set-rate').value));
      sample();
    };
    document.getElementById('set-voice').addEventListener('change', applyVoice);
    document.getElementById('set-rate').addEventListener('change', applyVoice);
    document.getElementById('voice-test').addEventListener('click', sample);
    document.getElementById('reset').addEventListener('click', () => {
      if (window.confirm(`确定要清空「${me.name}」的所有星星和学习记录吗？这个操作不能撤销。`)) {
        HZ.resetProgress();
        HZR.reset();
        window.HZPark.reset();
        parentPage();
      }
    });
    document.getElementById('export').addEventListener('click', exportProgress);
    const file = document.getElementById('import-file');
    document.getElementById('import').addEventListener('click', () => file.click());
    file.addEventListener('change', () => {
      const f = file.files[0];
      file.value = ''; // 清掉，否则取消后再选同一个文件不会触发
      if (f) importProgress(f);
    });
  }

  /** 家长页“离线使用”一栏的状态；js/offline.js 的进度有变化时会再调一次。 */
  function offlineStatus() {
    const el = document.getElementById('offline-status');
    if (!el) return; // 不在家长页
    const o = window.HZO;
    el.textContent = o ? o.text() : '离线功能没有加载。';
    // 只有“没装好要重试”或“录音还没存全”时才给按钮；连同那一行一起藏，不留空隙
    const btn = document.getElementById('offline-sync');
    btn.textContent = o && o.state.ready ? '🔄 下载录音' : '🔄 再试一次';
    btn.parentElement.style.display = o && o.canRetry() ? '' : 'none';
  }
  document.addEventListener('hzo-change', offlineStatus);

  // 备份文件里用不带账户后缀的键名：导出的是当前小朋友，导入也只覆盖当前小朋友
  const BACKUP_KEYS = HZP.DATA_KEYS;
  const LOG_KEY = 'hanzi-log-v1';
  const PARK_KEY = window.HZPark.KEY; // 数学园等三个新园的记录；旧版本导出的文件里没有

  function exportProgress() {
    try {
      const data = { app: 'hanzi-leyuan', version: 1, date: HZ.today() };
      BACKUP_KEYS.forEach(k => { data[k] = JSON.parse(localStorage.getItem(HZP.key(k)) || '{}'); });
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `学习乐园进度-${HZP.current().name.replace(/[\\/:*?"<>|]/g, '_')}-${HZ.today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000); // iPad / iPhone 下载前会先弹确认，留够时间
    } catch (e) {
      console.warn('导出失败', e);
      window.alert('导出失败：' + e.message);
    }
  }

  function importProgress(file) {
    const reader = new FileReader();
    reader.onerror = () => window.alert('读取文件失败。');
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
        if (isObj(data) && data[LOG_KEY] === undefined) data[LOG_KEY] = {}; // 旧版本导出的文件没有作答记录
        // 旧版本导出的文件没有新园的记录：那就只导入汉字的部分，新园现有的记录原样留着，不清空
        const hasPark = isObj(data) && data[PARK_KEY] !== undefined;
        const keys = BACKUP_KEYS.filter(k => k !== PARK_KEY || hasPark);
        if (!isObj(data) || data.app !== 'hanzi-leyuan' || !keys.every(k => isObj(data[k]))) {
          throw new Error('这不是学习乐园（汉字乐园）导出的进度文件');
        }
        const name = HZP.current().name;
        if (!window.confirm(hasPark ? `导入会覆盖「${name}」现在的学习记录，确定吗？`
          : `这是旧版本导出的文件，只有汉字的记录。导入会覆盖「${name}」现在的汉字学习记录；数学园、英语园、十万个为什么的记录保持不变。确定吗？`)) return;
        // 写到一半存不下时要全部退回，不能留下一半新、一半旧的存档
        const old = keys.map(k => localStorage.getItem(HZP.key(k)));
        try {
          keys.forEach(k => localStorage.setItem(HZP.key(k), JSON.stringify(data[k])));
        } catch (e) {
          keys.forEach(k => localStorage.removeItem(HZP.key(k))); // 先腾出地方，再写回原来的
          keys.forEach((k, i) => { if (old[i] !== null) localStorage.setItem(HZP.key(k), old[i]); });
          throw e;
        }
        location.reload(); // 各模块启动时会重新读取并逐字段校验
      } catch (e) {
        console.warn('导入失败', e);
        window.alert('导入失败：' + e.message);
      }
    };
    reader.readAsText(file);
  }

  // ---------- 休息提醒 ----------
  let restStart = Date.now();   // 这一段连续使用是从什么时候开始的
  let lastActive = Date.now();
  document.addEventListener('pointerdown', () => {
    const now = Date.now();
    if (now - lastActive > 5 * 60000) restStart = now; // 中间离开过 5 分钟以上，算已经休息了
    lastActive = now;
  }, true);

  /** 只在回到大门、各园首页、主题页时检查，不打断正在进行的游戏或写字。 */
  function maybeRest() {
    const minutes = HZR.settings().rest;
    if (!minutes || Date.now() - restStart < minutes * 60000 || document.querySelector('.rest')) return;
    const el = document.createElement('div');
    el.className = 'rest';
    let left = 20;
    el.innerHTML = `<div class="rest-pic">🌳</div><h2>眼睛累了，休息一下</h2><p>看看窗外远一点的地方</p><b id="rest-left">${left}</b>`;
    document.body.appendChild(el);
    HZ.speak(S.rest);
    // 不用 HZ.later：切页不应该取消休息
    const timer = setInterval(() => {
      left--;
      const out = document.getElementById('rest-left');
      if (out) out.textContent = left;
      if (left <= 0) {
        clearInterval(timer);
        el.remove();
        restStart = Date.now();
      }
    }, 1000);
  }

  // ---------- 路由 ----------
  function route() {
    window.HZQuiz.leave(); // 新园最后一题答完、结算页还没出来就切走：把今日任务补记上
    window.HZL.leave(); // 一局没做完就切走：记下在哪里退出的
    HZ.clearTimers();
    HZ.stopSpeak();
    if (writer) { try { writer.cancelQuiz(); } catch (e) { console.warn(e); } writer = null; }
    window.scrollTo(0, 0);

    let parts = [];
    try {
      parts = decodeURIComponent(location.hash.replace(/^#\/?/, '')).split('/');
    } catch (e) {
      console.warn('地址无法解析，回到大门', e);
    }
    const page = parts[0];
    // 家里有几个小朋友时，每次打开先选“谁来学”（家长专区不拦，方便先去加人）
    if (HZP.needPick() && page !== 'who' && page !== 'parent') { location.replace('#/who'); return; }
    if (page === 'who') return whoPage();
    // 新园的地址先分出去：下面是按地址第二段找汉字主题的，不能让新园的关卡名撞上主题名
    const park = { __proto__: null, math: window.HZMath, en: window.HZEn, why: window.HZWhy }[page];
    if (park) {
      if (park.page(app, parts.slice(1))) maybeRest(); // 只在科目首页提醒休息，答题中不打断
      return;
    }
    if (page === 'hanzi') { home(); return maybeRest(); }
    const theme = findTheme(parts[1]);
    if (theme && !HZR.worldUnlocked(theme.world || 0)) {
      // 没解锁的世界进不去。把地址也改回汉字园，否则之后点同一个卡片不会触发跳转
      location.replace('#/hanzi');
      return;
    }
    if (page === 'theme' && theme) { themePage(theme); return maybeRest(); }
    if (page === 'learn' && theme) {
      const idx = Number(parts[2]);
      if (Number.isInteger(idx) && idx >= 0 && idx < theme.chars.length) return learnPage(theme, idx);
      return themePage(theme);
    }
    // 没有配图的主题（小帮手字）不出看图类的玩法
    if (theme && picCount(theme) < MIN_PICS && (page === 'match' || (page === 'game' && ['picture', 'meaning'].includes(parts[2])))) return themePage(theme);
    if (page === 'game' && theme && ['listen', 'word', 'picture', 'meaning'].includes(parts[2])) return gamePage(theme, parts[2]);
    if (page === 'match' && theme) return gamePage(theme, 'match');
    if (page === 'read' && theme) return readPage(theme);
    if (page === 'boss' && theme) return gamePage(theme, 'boss');
    if (page === 'review') return reviewPage();
    if (page === 'reads') return readsPage();
    if (page === 'timed') {
      if (HZR.settings().tier === 'sprout') { location.replace('#/hanzi'); return; } // 萌芽档没有限时挑战
      return timedPage();
    }
    if (page === 'badges') return badgesPage();
    if (page === 'parent') {
      if (!parentOk && !askParent()) { location.replace('#/'); return; }
      parentOk = true;
      return parentPage();
    }
    window.HZPark.gate(app);
    maybeRest();
  }

  window.addEventListener('hashchange', route);
  route();
})();
