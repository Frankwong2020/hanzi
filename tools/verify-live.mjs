// 发布后的线上核对：node tools/verify-live.mjs [网址]
// 每次推送、等 GitHub Pages 建好之后跑一遍。检查线上的 sw.js 和本机一致、清单里每个文件的内容指纹对得上
// （对不上的话，设备上的新版本会装不上，一直停在旧版）、录音抽查、分段读取。
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = (process.argv[2] || 'https://frankwong2020.github.io/hanzi/').replace(/\/?$/, '/');
let problems = 0;
const check = (ok, label) => { if (!ok) problems++; console.log((ok ? 'PASS ' : 'FAIL ') + label); };

const sw = await (await fetch(base + 'sw.js', { cache: 'no-store' })).text();
const local = await readFile(path.join(root, 'sw.js'), 'utf8');
const version = (/const VERSION = '([0-9a-f]+)'/.exec(sw) || [])[1];
check(sw === local, `线上 sw.js 与本机一致（线上版本 ${version}）。不一致多半是还没建好，等一两分钟再跑`);
const shell = JSON.parse(/const SHELL = (\{[\s\S]*?\});/.exec(sw)[1]);
const wrong = [];
for (const [f, sri] of Object.entries(shell)) {
  const r = await fetch(base + f, { cache: 'no-store' });
  const got = 'sha256-' + createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('base64');
  if (!r.ok || got !== sri) wrong.push(`${f}(${r.status})`);
}
check(wrong.length === 0, `程序文件 ${Object.keys(shell).length} 个，内容指纹全部对得上` + (wrong.length ? '；对不上：' + wrong.join('、') : ''));
const home = await fetch(base, { cache: 'no-store' });
check(home.ok && (await home.text()).includes('name="robots" content="noindex"'), '首页能打开，带“不让搜索引擎收录”的标记');
const mf = await fetch(base + 'manifest.webmanifest');
check(mf.ok && /manifest\+json/.test(mf.headers.get('content-type') || ''), '应用清单能取到，类型正确');

const win = {};
new Function('window', await readFile(path.join(root, 'js', 'audio-manifest.js'), 'utf8'))(win);
const names = [...new Set(Object.values(win.HANZI_AUDIO))];
const step = Math.max(1, Math.floor(names.length / 12));
const pick = names.filter((_, i) => i % step === 0);
const audioBad = [];
for (const n of pick) {
  const r = await fetch(`${base}audio/${n}.mp3`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (!r.ok || !buf.equals(await readFile(path.join(root, 'audio', n + '.mp3')))) audioBad.push(`${n}(${r.status})`);
}
check(audioBad.length === 0, `录音抽查 ${pick.length} 段，与本机一致` + (audioBad.length ? '；不一致：' + audioBad.join('、') : ''));
const part = await fetch(`${base}audio/${names[0]}.mp3`, { headers: { Range: 'bytes=0-1' } });
check(part.status === 206, '线上支持分段读取录音（206）');

console.log(problems ? `\n有 ${problems} 项没通过` : '\n全部通过');
process.exit(problems ? 1 : 0);
