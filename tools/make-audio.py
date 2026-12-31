"""把程序里所有会朗读的话合成为 mp3 录音（微软在线神经语音），随程序离线使用。

用法:  python tools/make-audio.py          # 只合成新增/缺失的
       python tools/make-audio.py --force  # 全部重新合成（比如换了声音）
依赖:  ffmpeg（裁掉每段末尾的空白；没有也能跑，但拼句子时停顿会偏长）；
       pip install -U edge-tts（要 7.3.1 或更新；旧版本会被服务端拒绝，报 403）；需要联网；
       需要 node（用来列出全部文本）。

输出:  audio/<文本哈希>.mp3  和  js/audio-manifest.js（文本 → 文件名）。
文件名由“声音+语速+文本”的哈希决定：文本没变就不会重复合成，换声音会自动全部重做。
含汉字的文本用中文声音，不含汉字的（英语园的字母、单词、句子）用英语声音。
"""
import asyncio
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parent.parent
AUDIO_DIR = ROOT / "audio"
MANIFEST = ROOT / "js" / "audio-manifest.js"
VOICE = "zh-CN-XiaoxiaoNeural"  # 晓晓：温和清晰的女声
RATE = "-8%"                    # 比正常语速稍慢，适合孩子
EN_VOICE = "en-US-JennyNeural"  # 英语园用：清楚的美式女声
EN_RATE = "-12%"
HAS_HANZI = re.compile(r"[\u3400-\u9fff]")
CONCURRENCY = 6
RETRIES = 4
MIN_BYTES = 1500                # 小于这个大小多半是合成失败的空文件
# 合成出来的录音末尾带约 1 秒空白，几段拼着读会很拖。用 ffmpeg 裁掉，只留一点点停顿。
FFMPEG = shutil.which("ffmpeg")
TAIL_SILENCE = 0.15             # 每段末尾保留多少秒停顿
TRIM_TAG = f"trim{TAIL_SILENCE}" if FFMPEG else "raw"  # 进哈希：裁剪方式变了就全部重做
# 单念时合成器会读成另一个音的词：喂给合成器的写法换一下。程序里显示的字、清单里的文本都不变；
# 写法进哈希，改了会重新合成。
#   live：单念被读成 /laɪv/（“现场的”，和 five 押韵）；常见词表里教的是动词 /lɪv/（和 give 押韵）。
#         2026-12-31 量过元音：写 live 和 five、my 一档，写 liv 和 give、lived 一档。
# 同一批查过没问题的：read 单念是 /riːd/，does 是 /dʌz/。
SPEAK_AS = {"live": "liv"}
# 个别英语词换一个声音。EN_VOICE（Jenny）单念 v 开头的词时，开头的 v 很轻，听着像 b 或 th。
#   2026-12-31 对照：同一个词用五个声音各合成一遍，同一套机器听写（把原词和容易听错的词都写进提示，两种顺序各听一次）。
#   very、vase、van、vet 这四个，Jenny 都被听成 berry、base、than、bet；Aria、Ana、Michelle、Guy 都对（只有 van 有的对一半）。
#   句子里只有 Van 打头的 “Van ends with N.” 被听成 Dan，一起换。violin、“V is for van.” 这几条 Jenny 念得没问题，不换。
#   备用的声音选 Aria：裁掉结尾空白以后这五条它最干净（Michelle 的 vet 裁完会被听成 vets）。
#   不整体换声音：别的声音也有自己念不清的（Michelle 的 I've 被听成 eyes），而且 Jenny 的九百多条已经逐条查过。
#   别的存疑词（cot、chick、hole、rid）换哪个声音都一样被听错，是机器听写分不清，不是录音的毛病；did、hid 各个声音都只对一半，也没有换的依据。
# 声音进哈希，换了会重新合成、旧文件自动清掉。
EN_VOICE_ALT = "en-US-AriaNeural"
VOICE_AS = {t: EN_VOICE_ALT for t in ("very", "vase", "van", "vet", "Van ends with N.")}


def list_texts() -> list[str]:
    out = subprocess.run(
        ["node", str(ROOT / "tools" / "list-texts.mjs")],
        check=True, capture_output=True, encoding="utf-8",
    ).stdout
    texts = json.loads(out)
    if not isinstance(texts, list) or not all(isinstance(t, str) and t.strip() for t in texts):
        raise ValueError("list-texts.mjs 的输出不是非空字符串列表")
    return texts


def voice_for(text: str) -> tuple[str, str]:
    """这段文本用哪个声音、什么语速。和 js/core.js 里 isEnglish 的判断一致：不含汉字就是英语。"""
    return (VOICE, RATE) if HAS_HANZI.search(text) else (VOICE_AS.get(text, EN_VOICE), EN_RATE)


def file_id(text: str) -> str:
    voice, rate = voice_for(text)
    return hashlib.sha1(f"{voice}|{rate}|{TRIM_TAG}|{SPEAK_AS.get(text, text)}".encode("utf-8")).hexdigest()[:12]


async def trim_tail(src: Path, dest: Path) -> None:
    """裁掉末尾的空白（倒过来裁开头再倒回去），重新编码成和原来一样的 24kHz 单声道 mp3。"""
    af = f"areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence={TAIL_SILENCE},areverse"
    proc = await asyncio.create_subprocess_exec(
        FFMPEG, "-y", "-loglevel", "error", "-i", str(src), "-af", af,
        "-c:a", "libmp3lame", "-b:a", "48k", "-ar", "24000", "-ac", "1", str(dest),
        stderr=asyncio.subprocess.PIPE,
    )
    _, err = await proc.communicate()
    if proc.returncode != 0:
        raise RuntimeError(f"ffmpeg 失败: {err.decode('utf-8', 'replace')[:200]}")


async def synth(text: str, dest: Path, sem: asyncio.Semaphore) -> str | None:
    """合成一条。成功返回 None，失败返回错误说明。先写临时文件，成功后再改名。"""
    tmp = dest.with_name(dest.stem + ".raw.mp3")   # 原始合成结果
    cut = dest.with_name(dest.stem + ".cut.mp3")   # 裁掉尾部空白之后
    async with sem:
        last = ""
        for attempt in range(1, RETRIES + 1):
            try:
                voice, rate = voice_for(text)
                await edge_tts.Communicate(SPEAK_AS.get(text, text), voice, rate=rate).save(str(tmp))
                if tmp.stat().st_size < MIN_BYTES:
                    raise ValueError(f"文件过小（{tmp.stat().st_size} 字节）")
                if FFMPEG:
                    await trim_tail(tmp, cut)
                    if cut.stat().st_size < MIN_BYTES:
                        raise ValueError("裁剪后文件过小")
                    cut.replace(dest)
                    tmp.unlink(missing_ok=True)
                else:
                    tmp.replace(dest)
                return None
            except Exception as e:  # 网络抖动、服务限流等：退避后重试
                last = f"{type(e).__name__}: {e}"
                tmp.unlink(missing_ok=True)
                cut.unlink(missing_ok=True)
                await asyncio.sleep(1.5 * attempt)
        return last


async def main() -> int:
    force = "--force" in sys.argv
    texts = list_texts()
    if not FFMPEG and "--no-trim" not in sys.argv:
        # 裁剪方式进了文件名哈希：没有 ffmpeg 就继续的话，现有录音会全部被判为过期而重做
        print("没找到 ffmpeg，已停止（没有改动任何文件）。请先安装 ffmpeg 并确认它在 PATH 里；\n"
              "如果确实想不裁剪末尾空白直接合成，加参数 --no-trim。", file=sys.stderr)
        return 2
    AUDIO_DIR.mkdir(exist_ok=True)
    ids = {t: file_id(t) for t in texts}
    todo = [t for t in texts if force or not (AUDIO_DIR / f"{ids[t]}.mp3").exists()]
    en = sum(1 for t in texts if voice_for(t)[0] != VOICE)
    print(f"文本 {len(texts)} 条（其中英语 {en} 条），需要合成 {len(todo)} 条"
          f"（中文 {VOICE} {RATE}，英语 {EN_VOICE} {EN_RATE}，其中 {len(VOICE_AS)} 条用 {EN_VOICE_ALT}）")

    sem = asyncio.Semaphore(CONCURRENCY)
    results = await asyncio.gather(*(synth(t, AUDIO_DIR / f"{ids[t]}.mp3", sem) for t in todo))
    failed = {t: err for t, err in zip(todo, results) if err}

    # 清单里只写真正存在的录音；缺的那几条程序会自动退回浏览器语音
    manifest = {t: ids[t] for t in texts if (AUDIO_DIR / f"{ids[t]}.mp3").exists()}
    MANIFEST.write_text(
        "// 由 tools/make-audio.py 生成，勿手改。朗读文本 → audio/ 下的录音文件名。\n"
        f"// 声音: {VOICE} {RATE}；英语: {EN_VOICE} {EN_RATE}（{'、'.join(VOICE_AS)} 用 {EN_VOICE_ALT}）\n"
        "window.HANZI_AUDIO = " + json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + ";\n",
        encoding="utf-8",
    )

    # 删掉不再使用的旧录音。有合成失败时不删：否则断网时重跑会把现有录音清空
    keep = set(manifest.values())
    removed = 0
    if failed:
        print("有合成失败，本次不清理旧录音。", file=sys.stderr)
    else:
        for f in AUDIO_DIR.glob("*.mp3"):
            if f.stem not in keep:
                f.unlink()
                removed += 1

    size_mb = sum(f.stat().st_size for f in AUDIO_DIR.glob("*.mp3")) / 1e6
    print(f"清单 {len(manifest)}/{len(texts)} 条，录音共 {size_mb:.1f} MB，清理旧文件 {removed} 个")
    if failed:
        print(f"失败 {len(failed)} 条（重跑本脚本会只补这些）:", file=sys.stderr)
        for t, err in list(failed.items())[:10]:
            print(f"  {t[:20]}… -> {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main()))
