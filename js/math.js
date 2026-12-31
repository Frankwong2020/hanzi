// 数学园：把出题（js/math-gen.js）接到公共的科目页面（js/park.js）上。
(function () {
  'use strict';
  const G = window.HZMathGen;
  const cfg = {
    sub: 'math', icon: '🔢', title: '数学园', color: '#4aa8e8', lang: 'zh',
    islands: G.ISLANDS,
    // 默认开几个岛：萌芽档到“图形和规律”，成长档到“20 以内”；后面的靠过关或开门挑战
    tierOpen: () => (window.HZR.settings().tier === 'sprout' ? 2 : 4),
    round: G.round,
    pick: G.pick
  };
  window.HZPark.register(cfg);
  window.HZMath = { cfg, page: (app, parts) => window.HZPark.page(app, cfg, parts) };
})();
