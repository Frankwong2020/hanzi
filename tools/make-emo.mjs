// 生成 js/emo.js（自己带的表情图）：node tools/make-emo.mjs
//
// 为什么要有它：旧 iPad（iOS 12）的系统表情只到 2018 年那一批（Emoji 11）。更新的表情——石头、椅子、风筝、黄色的圆点……
// 在上面显示成一个方框，孩子就看不到图了。所以内容里用到的这几个不靠系统，改用随程序带的图：
// js/emo.js 盯着页面，文字里一出现下面 LIST 里的表情，就换成对应的图。内容文件（data.js 等）照常写表情，不用改。
//
// 图从 Twemoji 下载（https://github.com/jdecked/twemoji，图形许可 CC-BY 4.0，见 vendor/NOTICE.txt）。需要联网。
// 以后内容里用了新的表情：自测（tools/test-park.mjs）会报出来，把它加到 LIST 里再运行一次本工具。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/svg/';

const LIST = [
  ['🪨', '石头'], ['🪵', '木头'], ['🧊', '冰块'], ['🪑', '椅子'], ['🧃', '果汁'], ['🪀', '悠悠球'], ['🪁', '风筝'], ['🩳', '短裤'],
  ['🦪', '牡蛎'], ['🥱', '打哈欠'], ['🩺', '听诊器'], ['🧍', '站着的人'], ['🧑‍🤝‍🧑', '两个人手拉手'], ['🤍', '白色的心'],
  ['🟡', '黄色的圆点'], ['🟢', '绿色的圆点'], ['🟣', '紫色的圆点'], ['🟤', '棕色的圆点'],
  // 下面四个 2018 年以前就有，旧 iPad 也认得；一起画是为了和上面四个圆点长得一样（“彩色世界”里它们排在一起）
  ['🔴', '红色的圆点'], ['🔵', '蓝色的圆点'], ['⚪', '白色的圆点'], ['⚫', '黑色的圆点']
];

const SHAPES = ['path', 'circle', 'ellipse', 'rect', 'polygon', 'g'];
const ATTRS = ['fill', 'd', 'cx', 'cy', 'r', 'rx', 'ry', 'x', 'y', 'width', 'height', 'transform', 'opacity', 'points', 'fill-opacity', 'fill-rule', 'clip-rule'];

/** 下载来的图是别人的文件，又要直接放进页面，所以只收“形状 + 颜色”：别的标签、属性、链接一概不要，有就停下来。 */
function clean(svg, name) {
  const body = svg.trim().replace(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 36 36">/, '<svg viewBox="0 0 36 36">');
  if (!body.startsWith('<svg viewBox="0 0 36 36">') || !body.endsWith('</svg>')) throw new Error(`${name}: 不是预期的 svg 开头或结尾`);
  const inner = body.slice('<svg viewBox="0 0 36 36">'.length, -'</svg>'.length);
  const rest = inner.replace(/<(\/?)([a-zA-Z]+)((?:\s+[a-zA-Z-]+="[^"<>]*")*)\s*(\/?)>/g, (tag, close, el, attrs) => {
    if (!SHAPES.includes(el)) throw new Error(`${name}: 不认识的标签 <${el}>`);
    if (close && attrs) throw new Error(`${name}: 结束标签里有属性`);
    for (const [, key, value] of attrs.matchAll(/\s+([a-zA-Z-]+)="([^"<>]*)"/g)) {
      if (!ATTRS.includes(key)) throw new Error(`${name}: 不认识的属性 ${key}`);
      // 值只收字母、数字和 # . , - 空格（颜色、数字、路径都够用了）；引号、反引号、反斜杠、分号、冒号这些能拼出代码或链接的一概不要
      if (!/^[-#\w.,\s]*$/.test(value) && !(key === 'transform' && /^[a-z]+\([-\d.,\s]+\)(\s+[a-z]+\([-\d.,\s]+\))*$/.test(value))) throw new Error(`${name}: 属性 ${key} 的值不对劲：${value.slice(0, 40)}`);
    }
    return '';
  });
  if (rest.trim()) throw new Error(`${name}: 有看不懂的内容：${rest.trim().slice(0, 60)}`);
  return body;
}

const hex = emoji => [...emoji].map(c => c.codePointAt(0).toString(16)).filter(h => h !== 'fe0f').join('-');

const pics = [];
for (const [emoji, name] of LIST) {
  const res = await fetch(SOURCE + hex(emoji) + '.svg');
  if (!res.ok) throw new Error(`${name}（${hex(emoji)}）下载失败：${res.status}`);
  pics.push([emoji, name, clean(await res.text(), name)]);
  console.log(`${emoji}  ${name}  ${hex(emoji)}`);
}

const out = `// 自己带的表情图。由 tools/make-emo.mjs 生成，不要手改（要加图：改那边的 LIST 再运行一次）。
// 旧 iPad（iOS 12）不认 2019 年以后才有的表情，会显示成方框。这里盯着页面，文字里一出现下面这些表情，就换成随程序带的图。
// 图来自 Twemoji（https://github.com/jdecked/twemoji），图形许可 CC-BY 4.0，见 vendor/NOTICE.txt。
(function () {
  const PICS = {
${pics.map(([emoji, name, svg]) => `    '${emoji}': '${svg}', // ${name}`).join('\n')}
  };
  window.HZ_EMO = { pics: PICS };
  if (typeof document === 'undefined' || !document.body || !window.MutationObserver) return;

  // 长的排前面：“两个人手拉手”是三个表情连在一起的，要整个换掉
  const FIND = new RegExp('(' + Object.keys(PICS).sort((a, b) => b.length - a.length).join('|') + ')\\\\uFE0F?', 'g');
  // 不换的地方：脚本和样式；下拉框的选项、输入框、标题里放不了图（选项换了还会把它的值弄丢）；已经换好的图
  const SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, OPTION: 1, TITLE: 1, 'HZ-EMO': 1 };
  /** 把一段文字里的这些表情换成图，别的字原样留着。 */
  function draw(node) {
    const text = node.nodeValue, home = node.parentNode;
    if (!home || SKIP[home.nodeName] || text.search(FIND) < 0) return;
    const out = document.createDocumentFragment();
    let at = 0;
    text.replace(FIND, (hit, key, i) => {
      if (i > at) out.appendChild(document.createTextNode(text.slice(at, i)));
      const pic = document.createElement('hz-emo');
      pic.setAttribute('data-e', key);
      pic.setAttribute('role', 'img');
      pic.setAttribute('aria-label', key); // 开着旁白的时候念得出来：名字就用原来那个表情
      pic.innerHTML = PICS[key];
      out.appendChild(pic);
      at = i + hit.length;
      return hit;
    });
    if (at < text.length) out.appendChild(document.createTextNode(text.slice(at)));
    home.replaceChild(out, node);
  }
  function scan(root) {
    if (root.nodeType === 3) { draw(root); return; }
    if (root.nodeType !== 1 || SKIP[root.nodeName]) return;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false), found = [];
    while (walk.nextNode()) found.push(walk.currentNode);
    found.forEach(draw);
  }
  // 页面每次换内容（包括只改了几个字）都会通知到这里；通知在画到屏幕上之前，所以看不到“先是方框、再变成图”
  new MutationObserver(list => list.forEach(m => {
    if (m.type === 'characterData') draw(m.target);
    else for (let i = 0; i < m.addedNodes.length; i++) scan(m.addedNodes[i]);
  })).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  scan(document.body);
})();
`;
fs.writeFileSync(path.join(ROOT, 'js', 'emo.js'), out);
console.log(`写好了 js/emo.js：${pics.length} 张图，${out.length} 个字符`);
