// 下载 js/data.js 里所有汉字的笔画数据和 Hanzi Writer 库，生成离线可用的本地文件。
// 用法：node tools/fetch-strokes.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA_CDN = 'https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/';
const LIB_URL = 'https://cdn.jsdelivr.net/npm/hanzi-writer@3.7/dist/hanzi-writer.min.js';

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.text();
}

const src = await readFile(path.join(root, 'js/data.js'), 'utf8');
const win = {};
new Function('window', src)(win);
const chars = [...new Set(win.HANZI_THEMES.flatMap(t => t.chars.map(x => x.c)))];

const strokes = {};
const failed = [];
for (const c of chars) {
  try {
    const d = JSON.parse(await get(DATA_CDN + encodeURIComponent(c) + '.json'));
    if (!Array.isArray(d.strokes) || !Array.isArray(d.medians)) throw new Error('bad shape');
    strokes[c] = { strokes: d.strokes, medians: d.medians };
  } catch (e) {
    failed.push(`${c}: ${e.message}`);
  }
}

// 全部下载成功后才落盘，避免断网时把已有的好数据覆盖成残缺的。
if (failed.length) {
  console.error('下载失败，未改动任何文件：\n' + failed.join('\n'));
  process.exit(1);
}
const lib = await get(LIB_URL);

await writeFile(path.join(root, 'js/stroke-data.js'),
  '// 由 tools/fetch-strokes.mjs 生成，勿手改。数据来自 hanzi-writer-data (Make Me a Hanzi)。\n' +
  'window.HANZI_STROKES = ' + JSON.stringify(strokes) + ';\n');
await mkdir(path.join(root, 'vendor'), { recursive: true });
await writeFile(path.join(root, 'vendor/hanzi-writer.min.js'), lib);

console.log(`笔画数据：${Object.keys(strokes).length}/${chars.length} 个字`);
