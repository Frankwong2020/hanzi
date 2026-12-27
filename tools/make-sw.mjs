// 更新 sw.js 里的版本号和“程序本身”的文件清单（每个文件带内容指纹）。
// 改了任何程序文件（js/、css/、index.html、图标等）之后、发布之前都要运行一次：
//   node tools/make-sw.mjs          更新 sw.js
//   node tools/make-sw.mjs --check  只检查 sw.js 是不是最新，不是就以非零退出
// 录音（audio/）不在清单里，由 js/offline.js 按 js/audio-manifest.js 下载。
// 注意：指纹按文件的原始字节算，发布出去的文件必须和本机一字节不差
// （.gitattributes 里的 `* -text` 就是为了不让 git 改换行符）。
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const list = async (dir, ext) =>
  (await readdir(path.join(root, dir))).filter(f => f.endsWith(ext)).sort().map(f => `${dir}/${f}`);

const files = [
  'index.html',
  'manifest.webmanifest',
  ...await list('css', '.css'),
  ...await list('js', '.js'),
  ...await list('vendor', '.js'),
  ...await list('icons', '.png'),
];

const shell = {};
const all = createHash('sha256');
for (const f of files) {
  const digest = createHash('sha256').update(await readFile(path.join(root, f))).digest('base64');
  shell[f] = 'sha256-' + digest;
  all.update(f + '\n' + digest + '\n');
}
const version = all.digest('hex').slice(0, 12);

const swPath = path.join(root, 'sw.js');
const old = await readFile(swPath, 'utf8');
const block = /(\/\* @@SHELL-BEGIN[^\n]*\*\/\n)[\s\S]*?(\/\* @@SHELL-END \*\/)/;
if (!block.test(old)) {
  console.error('sw.js 里找不到 @@SHELL-BEGIN / @@SHELL-END 标记');
  process.exit(2);
}
const body = `const VERSION = '${version}';\nconst SHELL = ${JSON.stringify(shell, null, 2)};\n`;
const next = old.replace(block, (_, a, b) => a + body + b);

if (process.argv.includes('--check')) {
  if (next !== old) {
    console.error(`sw.js 不是最新的（应为版本 ${version}）。请运行 node tools/make-sw.mjs`);
    process.exit(1);
  }
  console.log(`sw.js 是最新的：版本 ${version}，${files.length} 个文件`);
} else {
  if (next !== old) await writeFile(swPath, next);
  console.log(`${next !== old ? '已更新' : '无变化'}：版本 ${version}，${files.length} 个文件`);
}
