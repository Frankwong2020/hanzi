// 列出程序里所有会朗读的文本，输出 JSON 数组到标准输出。供 tools/make-audio.py 调用。
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const win = {};
for (const f of ['js/data.js', 'js/tips.js', 'js/reads.js', 'js/say.js']) {
  new Function('window', await readFile(path.join(root, f), 'utf8'))(win);
}
process.stdout.write(JSON.stringify(win.HANZI_SAY.all(win.HANZI_THEMES, win.HANZI_TIPS, win.HANZI_READS)));
