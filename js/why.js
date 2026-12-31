// 十万个为什么：听讲解（一页一幅图一句话）→ 答一道小问题 → 收下知识卡；过几天“还记得吗”再问一次。
(function () {
  'use strict';
  const HZ = window.HZ;
  const P = window.HZPark;
  const S = window.PARK_SAY.fixed;
  const DATA = window.PARK_WHY;
  const ITEMS = DATA.items;
  const BY_ID = Object.create(null); // 不带原型：地址里写 constructor 之类的也查不到东西
  ITEMS.forEach(it => { BY_ID[it.id] = it; });
  const RECALL_MAX = 5;   // “还记得吗”一次最多问几张
  const TURN_GUARD = 500; // 翻页后这段时间里的点击不算（防连点一下翻过好几页）
  const cfg = { sub: 'why', icon: '💡', title: '十万个为什么', color: '#8e6bd6', total: ITEMS.length, has: id => id in BY_ID };
  P.register(cfg);
  const ui = () => window.HZUI;

  /** 下一个还没拿到知识卡的问题：先看知识卡最少的那一类，各类轮着来。 */
  function nextNew(skip) {
    const left = ITEMS.filter(it => !P.card(it.id) && it.id !== skip);
    if (!left.length) return null;
    const got = cat => ITEMS.filter(it => it.cat === cat && P.card(it.id)).length;
    return left.slice().sort((a, b) => got(a.cat) - got(b.cat))[0];
  }

  /** 讲解里孩子已经认识的字标出来（认识 = 汉字园里拿到了“认一认”的星）。 */
  function mark(text) {
    const lib = window.HANZI_THEMES.flatMap(t => t.chars);
    const known = new Set(lib.filter(x => HZ.getStars(x.c)[0]).map(x => x.c));
    return [...text].map(ch => (known.has(ch) ? `<b class="kn">${ch}</b>` : ui().esc(ch))).join('');
  }

  // ---------- 首页 ----------
  function home(app) {
    const due = P.dueCards().length;
    const next = nextNew();
    const got = P.cardCount();
    app.innerHTML = `
      ${ui().topbar(`${cfg.icon} ${cfg.title}`, '#/', `<span class="total">🃏 ${got} / ${cfg.total}</span>`)}
      <main class="park-sub why-home" style="--c:${cfg.color}">
        ${due ? `<a class="daily-btn recall" href="#/why/recall"><span>🧠</span><b>还记得吗？</b>
          <small>有 ${due} 张知识卡该复习了，答对了才记得牢</small></a>` : ''}
        ${next ? `<a class="daily-btn" href="#/why/${next.id}"><span>${next.icon}</span><b>${next.q}</b>
          <small>✨ 今天的新问题：听一听，答对小问题就能收下知识卡</small></a>`
          : '<p class="notice">🎉 所有的知识卡都收齐了！可以挑喜欢的问题再听一遍。</p>'}
        ${DATA.cats.map(cat => {
          const list = ITEMS.filter(it => it.cat === cat.id);
          const n = list.filter(it => P.card(it.id)).length;
          return `<section class="island">
            <h2 class="section">${cat.icon} ${cat.name} <small>${n} / ${list.length} 张知识卡${n === list.length ? ' 🏆' : ''}</small></h2>
            <div class="why-grid">${list.map(it => `
              <a class="why-card${P.card(it.id) ? ' got' : ''}" href="#/why/${it.id}">
                <span class="skill-icon">${it.icon}</span><b>${it.q}</b>${P.card(it.id) ? '<i class="why-got">🃏</i>' : ''}
              </a>`).join('')}</div>
          </section>`;
        }).join('')}
      </main>`;
  }

  // ---------- 小问题 ----------
  /** 把一个问题的小问题变成答题器的一道题。三个选项逐个朗读，不识字也能答。 */
  function quizOf(it, rule) {
    const opts = HZ.shuffle(it.quiz.o.map((o, i) => ({ o, i })));
    return {
      key: it.id, skill: it.id, rule, say: it.quiz.q,
      prompt: `<p class="why-q">${it.quiz.q}</p>`,
      options: opts.map(x => ({ key: String(x.i), cls: 'txt why-opt', say: x.o.t, html: `<span class="o-pic">${x.o.pic}</span><span>${x.o.t}</span>` })),
      answer: '0', cols: 1, rows: true, readOptions: true
    };
  }

  // ---------- 听讲解 ----------
  function read(app, it) {
    const cat = DATA.cats.find(c => c.id === it.cat);
    app.innerHTML = `${ui().topbar(`${cat.icon} ${cat.name}`, '#/why')}<main id="stage" class="park-stage why-stage" style="--c:${cfg.color}"></main>`;
    const stage = document.getElementById('stage');
    const restart = () => { HZ.clearTimers(); HZ.stopSpeak(); window.scrollTo(0, 0); read(app, it); };
    const result = (o, onReplay) => {
      stage.innerHTML = window.HZGames.resultHtml(Object.assign({ replay: true, backHash: '#/why', backLabel: `回到${cfg.title}` }, o));
      stage.querySelector('[data-replay]').addEventListener('click', onReplay);
    };

    function page(i) {
      const p = it.pages[i];
      const last = i === it.pages.length - 1;
      const shownAt = Date.now();
      stage.innerHTML = `
        <div class="why-read">
          <h2 class="why-title">${it.q}</h2>
          <div class="dots">${it.pages.map((_, n) => `<i class="${n < i ? 'done' : n === i ? 'now' : ''}"></i>`).join('')}</div>
          <div class="why-pic">${p.pic}</div>
          <p class="why-text">${mark(p.t)}</p>
          <div class="row">
            ${i > 0 ? '<button class="btn" data-go="-1">‹ 上一页</button>' : ''}
            <button class="btn" data-say>🔊 再听一遍</button>
            <button class="btn primary" data-go="1">${last ? '✏️ 考考你' : '下一页 ›'}</button>
          </div>
        </div>`;
      const say = () => HZ.speak(i === 0 ? [it.q, p.t] : p.t);
      say();
      stage.querySelector('[data-say]').addEventListener('click', say);
      stage.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => {
        if (Date.now() - shownAt < TURN_GUARD) return;
        HZ.stopSpeak();
        const to = i + Number(b.dataset.go);
        if (to >= it.pages.length) quiz(); else page(to);
      }));
    }

    function quiz() {
      window.HZQuiz.run(stage, {
        sub: 'why', lang: 'zh', retry: false, questions: [quizOf(it, S.whyQuiz)],
        // 小问题一判定就记账（见 quiz.js）：答对了没等“收下了”念完就走，知识卡也到手
        onScore(res) {
          const ok = res.first === 1;
          const fresh = ok && P.learnCard(it.id);
          P.whyDone(ok);
          return { ok, fresh };
        },
        onLeave: P.whyCredit,
        onFinish(res, { ok, fresh }) {
          P.whyCredit();
          if (!ok) {
            HZ.speak(S.whyMiss);
            result({ icon: '💪', title: '再听一遍吧', detail: '第一次就答对小问题，才能收下知识卡', replayLabel: '🔊 再听一遍' }, restart);
            return;
          }
          HZ.sfx.win();
          HZ.celebrate(fresh ? 36 : 12);
          HZ.speak(fresh ? S.whyGot : S.praise[1]);
          const next = nextNew(it.id);
          const o = {
            icon: '🃏', title: fresh ? '知识卡收下了！' : '答对啦！',
            detail: `${it.icon} ${it.q}${fresh ? '<br>过两天再来考考你，看你还记不记得' : ''}`
          };
          if (next) result(Object.assign(o, { replayLabel: '下一个问题' }), () => { location.hash = `#/why/${next.id}`; });
          else result(Object.assign(o, { replayLabel: '再听一遍' }), restart);
        }
      });
    }
    page(0);
  }

  // ---------- 还记得吗 ----------
  function recall(app) {
    const cards = P.dueCards().map(id => ({ id, due: P.card(id).due })).filter(c => BY_ID[c.id])
      .sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)).slice(0, RECALL_MAX);
    app.innerHTML = `${ui().topbar('🧠 还记得吗？', '#/why')}<main id="stage" class="park-stage why-stage" style="--c:${cfg.color}"></main>`;
    const stage = document.getElementById('stage');
    window.HZQuiz.run(stage, {
      sub: 'why', lang: 'zh', retry: false,
      questions: cards.map(c => quizOf(BY_ID[c.id], S.recallRule)),
      onScore(res) { res.per.forEach(p => { P.recallCard(p.skill, p.ok); P.whyDone(p.ok); }); },
      onLeave: P.whyCredit,
      onFinish(res) {
        P.whyCredit();
        const missed = res.per.filter(p => !p.ok).map(p => BY_ID[p.skill]);
        HZ.sfx.win();
        if (!missed.length) HZ.celebrate(30);
        HZ.speak(missed.length ? S.recallMiss : S.recallDone);
        stage.innerHTML = `
          <div class="result">
            <div class="result-pic">${missed.length ? '💪' : '🧠'}</div>
            <h2>${missed.length ? '有几张忘记了' : '全都记得！'}</h2>
            <p>${res.total} 张知识卡，记得 <b>${res.first}</b> 张</p>
            ${missed.length ? `<p class="retry-title">这几个问题再去听一听：</p>
              <div class="why-grid">${missed.map(it => `<a class="why-card" href="#/why/${it.id}"><span class="skill-icon">${it.icon}</span><b>${it.q}</b></a>`).join('')}</div>` : ''}
            <div class="row"><a class="btn primary" href="#/why">回到${cfg.title}</a></div>
          </div>`;
      }
    });
  }

  /** 路由。返回 true 表示显示的是首页（调用方据此决定要不要做休息提醒）。 */
  function page(app, parts) {
    const a = parts[0];
    if (a === 'recall' && P.dueCards().some(id => BY_ID[id])) { recall(app); return false; }
    if (a && BY_ID[a]) { read(app, BY_ID[a]); return false; }
    if (a) { location.replace('#/why'); return false; } // 地址不对：回首页并把地址改正
    home(app);
    return true;
  }

  window.HZWhy = { cfg, page, nextNew, quizOf };
})();
