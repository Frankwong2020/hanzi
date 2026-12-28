// “我会读了”的内容：先读词，再读短句。孩子自己读，从 4 幅图里找出意思对的那幅；读对了，画面才动起来。
//
// 每组共用一套画面，词/句之间只差一个字（或者换了位置），不读就选不对。
//   items: { t 文本, s 画面 }；more: 只有画面、没有文字的干扰图（凑够 4 幅，免得靠猜）
//   画面 s: { bg 背景, i: [ [emoji, x, y, 大小, 动作] … ] }，x/y 是图中心的位置（百分比），大小以画面宽度的十分之一为 1
//   动作（css/style.css 的 .a-*）：hop 跳、fly 飞、go 往左走、drive 开车、shake 摇、grow 变大、fall 落下、swim 游
// 解锁：句子里每个字孩子都通过了“认”，而且同组至少有两条能读，才会出这一组（否则答案总是同一个）。
// 改了这里的文字要重跑 tools/make-audio.py；node tools/test-learning.mjs 会检查用字和画面。
(function () {
  'use strict';
  const at = (e, x, y, size, move) => [e, x, y, size, move || ''];
  const scene = (bg, ...i) => ({ bg, i });
  const word = (items, more) => ({ kind: 'word', items, more: more || [] });
  const sent = (items, more) => ({ kind: 'sent', items, more: more || [] });
  const it = (t, s) => ({ t, s });

  // ---------- 拼画面用的小工具 ----------
  const one = (e, size, move, bg) => scene(bg || 'plain', at(e, 50, 52, size, move));
  const people = list => scene('grass', ...list.map((e, k) => at(e, 50 + (k - (list.length - 1) / 2) * 15, 58, 1.7, 'hop')));
  const field = (e, move) => scene('field', ...[[20, 45], [50, 40], [80, 45], [32, 76], [66, 76]].map(([x, y]) => at(e, x, y, 1.7, move)));
  const drops = (n, size) => scene('grey', at('☁️', 50, 26, size),
    ...Array.from({ length: n }, (_, k) => at('💧', 50 + (k - (n - 1) / 2) * 11, k % 2 ? 80 : 64, 1.1, 'fall')));
  const car = (e, place) => (place === 'up'
    ? scene('road', at('🚗', 50, 66, 4, 'drive'), at(e, 50, 22, 1.9, 'hop'))
    : scene('road', at('🚗', 50, 38, 4, 'drive'), at(e, 50, 86, 1.7, 'hop')));
  const hill = (e, move) => scene('sky', at('⛰️', 50, 66, 4.8), at(e, 50, 19, 2.2, move));
  const come = (e, size) => scene('grass', at('🏠', 20, 58, 3), at(e, 70, 62, size, 'go'));
  const pair = (bg, a, sa, b, sb, move) => scene(bg, at(a, 27, 58, sa, move), at(b, 74, 58, sb, move));
  const many = (a, na, b, nb) => {
    const spots = [[14, 26], [36, 26], [14, 54], [36, 54], [14, 82], [36, 82]];
    return scene('plain', ...spots.slice(0, na).map(([x, y]) => at(a, x, y, 1.6, 'shake')),
      ...spots.slice(0, nb).map(([x, y]) => at(b, x + 50, y, 1.6, 'shake')));
  };
  const inside = e => scene('grass', at('🏠', 50, 44, 5), at(e, 50, 76, 2, 'hop'));
  const eat = (who, what) => scene('plain', at(who, 30, 50, 3.6, 'shake'), at(what, 72, 60, 2.8, 'hop'));
  const meal = (when, what) => scene(when === 'day' ? 'sky' : 'night',
    at(when === 'day' ? '☀️' : '🌙', 22, 26, 2.4, 'shake'), at(what, 60, 64, 3.4, 'hop'));

  window.HANZI_READS = [
    // ---------- 词：约 30 字起 ----------
    word([
      it('水果', scene('plain', at('🍎', 28, 60, 2.6, 'hop'), at('🍌', 54, 40, 2.6, 'hop'), at('🍇', 76, 66, 2.6, 'hop'))),
      it('木头', one('🪵', 5, 'shake')),
      it('石头', one('🪨', 5, 'shake')),
      it('花草', scene('grass', at('🌷', 26, 60, 2.4, 'shake'), at('🌿', 50, 64, 2.4, 'shake'), at('🌼', 74, 60, 2.4, 'shake')))
    ]),
    word([
      it('三口人', people(['👨', '👩', '👧'])),
      it('四口人', people(['👨', '👩', '👧', '👦'])),
      it('五口人', people(['👵', '👨', '👩', '👧', '👦'])),
      it('六口人', people(['👴', '👵', '👨', '👩', '👧', '👦']))
    ]),
    word([
      it('口水', one('🤤', 5, 'shake')),
      it('雨水', drops(5, 3.4)),
      it('山水', scene('sky', at('⛰️', 34, 44, 4), at('⛰️', 68, 50, 3), at('🌊', 26, 86, 2.2, 'swim'), at('🌊', 50, 86, 2.2, 'swim'), at('🌊', 74, 86, 2.2, 'swim'))),
      it('水牛', scene('grass', at('🐃', 50, 54, 4.8, 'go')))
    ]),
    word([
      it('牛头', one('🐮', 5, 'shake')),
      it('马头', one('🐴', 5, 'shake')),
      it('虎头', one('🐯', 5, 'shake')),
      it('龙头', one('🐲', 5, 'shake'))
    ]),
    word([
      it('大鱼', one('🐟', 5.6, 'swim', 'water')),
      it('小鱼', one('🐟', 1.6, 'swim', 'water')),
      it('大鸟', one('🐦', 5.6, 'fly', 'sky')),
      it('小鸟', one('🐦', 1.6, 'fly', 'sky'))
    ]),
    word([
      it('大风', scene('grey', at('🌬️', 26, 46, 3.6, 'shake'), at('🍃', 60, 34, 1.7, 'fly'), at('🍃', 78, 58, 1.7, 'fly'), at('🍃', 56, 76, 1.7, 'fly'))),
      it('大雨', drops(8, 4.4)),
      it('小雨', drops(2, 2.2)),
      it('大山', scene('sky', at('⛰️', 50, 54, 6, 'grow')))
    ]),
    word([
      it('火车', scene('road', at('🚂', 26, 58, 3, 'drive'), at('🚃', 54, 58, 3, 'drive'), at('🚃', 82, 58, 3, 'drive'))),
      it('火山', scene('sky', at('🌋', 50, 54, 5.6, 'shake'))),
      it('大火', one('🔥', 6, 'shake')),
      it('小火', one('🔥', 1.6, 'shake'))
    ]),
    word([
      it('瓜田', field('🍉', 'hop')),
      it('花田', field('🌷', 'shake'))
    ], [field('🌲'), field('🐑')]),

    // ---------- 短句：前 70 字 ----------
    sent([
      it('牛大，羊小。', pair('grass', '🐄', 4.2, '🐑', 1.5, 'hop')),
      it('牛小，羊大。', pair('grass', '🐄', 1.5, '🐑', 4.2, 'hop'))
    ], [pair('grass', '🐄', 3.8, '🐑', 3.8), pair('grass', '🐄', 1.5, '🐑', 1.5)]),
    sent([
      it('花多，草少。', many('🌸', 6, '🌿', 1)),
      it('花少，草多。', many('🌸', 1, '🌿', 6))
    ], [many('🌸', 6, '🌿', 6), many('🌸', 1, '🌿', 1)]),
    sent([
      it('鸟在车上。', car('🐦', 'up')),
      it('鸟在车下。', car('🐦', 'down')),
      it('虫在车上。', car('🐛', 'up')),
      it('虫在车下。', car('🐛', 'down'))
    ]),
    sent([
      it('山上有雨。', hill('🌧️', 'shake')),
      it('山上有鸟。', hill('🐦', 'fly')), // 不用“云”：下雨那幅也有云，会两幅都对
      it('山上有火。', hill('🔥', 'shake')),
      it('山上有花。', hill('🌼', 'grow'))
    ]),
    sent([
      it('小鸟来了。', come('🐦', 1.5)),
      it('大鸟来了。', come('🐦', 4.4)),
      it('小马来了。', come('🐎', 1.5)),
      it('大马来了。', come('🐎', 4.4))
    ]),
    sent([
      it('马在左，牛在右。', pair('grass', '🐎', 3, '🐄', 3, 'hop')),
      it('牛在左，马在右。', pair('grass', '🐄', 3, '🐎', 3, 'hop'))
    ], [pair('grass', '🐎', 3, '🐑', 3), pair('grass', '🐑', 3, '🐄', 3)]),
    sent([
      // 不写“他不在家”：画面里只要没有他，这句话就都说得通
      it('他在家。', inside('👦')),
      it('他在山上。', hill('👦', 'hop'))
    ], [inside('🐄'), hill('🐄', 'hop')]),

    // ---------- 短句：学到 100–150 字 ----------
    sent([
      it('红球大，蓝球小。', pair('plain', '🔴', 4, '🔵', 1.4, 'hop')),
      it('红球小，蓝球大。', pair('plain', '🔴', 1.4, '🔵', 4, 'hop'))
    ], [pair('plain', '🔴', 3.6, '🔵', 3.6), pair('plain', '🔴', 1.4, '🔵', 1.4)]),
    sent([
      it('爸爸吃面。', eat('👨', '🍜')),
      it('爸爸喝茶。', eat('👨', '🍵')),
      it('妈妈吃面。', eat('👩', '🍜')),
      it('妈妈喝茶。', eat('👩', '🍵'))
    ]),
    sent([
      it('早上吃蛋。', meal('day', '🥚')),
      it('早上吃面。', meal('day', '🍜')),
      it('晚上吃蛋。', meal('night', '🥚')),
      it('晚上吃面。', meal('night', '🍜'))
    ])
  ];
})();
