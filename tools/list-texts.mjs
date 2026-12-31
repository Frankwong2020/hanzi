// 列出程序里所有会朗读的文本，输出 JSON 数组到标准输出。供 tools/make-audio.py 调用。
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const win = {};
// 汉字园的文本，再加上数学园、英语园、十万个为什么的（js/park-say.js 的 all 负责收集）
for (const f of ['js/data.js', 'js/tips.js', 'js/reads.js', 'js/say.js',
  'js/park-say.js', 'js/math-gen.js', 'js/english-data.js', 'js/english-phonics-data.js', 'js/why-data.js']) {
  new Function('window', await readFile(path.join(root, f), 'utf8'))(win);
}
const texts = new Set(win.HANZI_SAY.all(win.HANZI_THEMES, win.HANZI_TIPS, win.HANZI_READS));
win.PARK_SAY.all(win).forEach(t => texts.add(t));
process.stdout.write(JSON.stringify([...texts]));
