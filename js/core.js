// 公共能力：进度存储、朗读、音效、庆祝动画、小工具。
(function () {
  'use strict';

  const STORE_KEY = window.HZP.key('hanzi-progress-v1'); // 每个账户一份（js/profiles.js）
  const SKILLS = ['read', 'write', 'play']; // 认 / 写 / 玩

  // ---------- 进度 ----------
  let progress = {};
  let storageOk = true;
  let raw = null;
  try {
    raw = localStorage.getItem(STORE_KEY);
  } catch (e) {
    storageOk = false;
    console.warn('无法访问本地存储，本次进度不会保存', e);
  }
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) progress = parsed;
    } catch (e) {
      // 存档损坏：备份原文后从空进度重新开始，之后仍可正常保存
      console.warn('进度存档损坏，已备份并重置', e);
      try { localStorage.setItem(STORE_KEY + '-broken', raw); } catch (e2) { console.warn('备份失败', e2); }
    }
  }

  function save() {
    if (!storageOk) return;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(progress));
    } catch (e) {
      storageOk = false;
      console.warn('保存进度失败', e);
    }
  }

  function getStars(c) {
    const p = progress[c];
    const ok = p && typeof p === 'object';
    return SKILLS.map(s => !!(ok && p[s]));
  }

  /** 点亮一颗星；返回 true 表示这是新获得的。 */
  function earn(c, skill) {
    if (!SKILLS.includes(skill)) return false;
    if (!progress[c] || typeof progress[c] !== 'object') progress[c] = {};
    if (progress[c][skill]) return false;
    progress[c][skill] = true;
    save();
    changed();
    return true;
  }

  // 进度变化后通知奖励系统（rewards.js 设置 HZ.onChange）
  function changed() {
    if (typeof window.HZ.onChange === 'function') window.HZ.onChange();
  }

  // 默写皇冠：不看提示写对才有，不计入星星。
  // 第一次默写成功是银皇冠；隔了至少一天再默写成功，升级成金皇冠（说明不是靠刚看过的印象）。
  function hasCrown(c) {
    const p = progress[c];
    return !!(p && typeof p === 'object' && p.crown);
  }
  function hasGold(c) {
    const p = progress[c];
    return !!(p && typeof p === 'object' && p.crown && p.gold);
  }
  /** 默写成功时调用。返回 'silver'（新得银皇冠）、'gold'（升级成金皇冠）或 false（没有变化）。 */
  function earnCrown(c) {
    if (!progress[c] || typeof progress[c] !== 'object') progress[c] = {};
    const p = progress[c];
    let got = false;
    if (!p.crown) {
      p.crown = true;
      p.crownDay = today();
      got = 'silver';
    } else if (!p.gold && !(typeof p.crownDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.crownDay) && p.crownDay === today())) {
      // 只要不是“今天刚拿的银皇冠”就可以升级：老存档没有 crownDay、日期格式不对、
      // 或者日期在未来（当时电脑时钟不准）都按“以前拿的”算，免得永远升不了
      p.gold = true;
      got = 'gold';
    }
    if (got) { save(); changed(); }
    return got;
  }

  // 哪些字要求“会写”：笔画不超过 HANZI_WRITE_MAX 的字。其余的字写星是可选挑战，不计入满星。
  // 判断规则在 data.js 的 hanziMustWrite 里（按笔画数，个别字可单独指定）
  const mustWrite = c => window.hanziMustWrite(c);

  // ---------- 掌握度记录与间隔复习 ----------
  // 每个字：box 掌握等级(0 未测, 1-6)、due 下次复习日、seen/wrong 作答次数、confused 常错选成的字
  // lapse 连续几次到期答错、missDay 最近一次答错的日期。升降级的规则都在 schedule.js
  const SCH = window.HZSchedule;
  const num = SCH.num;
  function dayStr(d) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }
  const today = () => dayStr(new Date());
  function rec(c) {
    if (!progress[c] || typeof progress[c] !== 'object') progress[c] = {};
    return progress[c];
  }

  /**
   * 记录一次作答，并按 schedule.js 的规则安排下次复习。correct 指“第一次就选对”；picked 是答错时选的字。
   * spoken=true 表示这是开口读的结果（家长判定，或孩子自己说没读对）：只影响下次什么时候考，
   * 不混进选择题的作答/答错次数。
   * 还没在字卡上学过的字（没有“认”星、也没排过复习）在游戏里考到，只记作答次数，不排复习：
   * 否则玩一局游戏，第二天就多出一批没学过的字要复习，还会把新字数压下去。
   * 返回这次复习隔了几天（没到期返回 undefined），给作答记录用。
   */
  function answer(c, correct, picked, spoken) {
    if (typeof window.HZ.beforeAnswer === 'function') window.HZ.beforeAnswer(); // 先记下今天开始时有几个字到期
    const p = rec(c);
    const day = today();
    const gap = SCH.isDue(p, day) ? SCH.gapOf(p) : undefined;
    if (!spoken) {
      p.seen = num(p.seen) + 1;
      if (!correct) {
        p.wrong = num(p.wrong) + 1;
        if (picked && picked !== c) {
          if (!p.confused || typeof p.confused !== 'object') p.confused = {};
          p.confused[picked] = num(p.confused[picked]) + 1;
        }
      }
    }
    if (p.read || SCH.isDay(p.due)) SCH.grade(p, correct, day);
    save();
    if (gap !== undefined && typeof window.HZ.onDueAnswered === 'function') window.HZ.onDueAnswered();
    return gap;
  }

  /** 只读的掌握度信息（字段都做了兜底）。 */
  function info(c) {
    const p = progress[c] && typeof progress[c] === 'object' ? progress[c] : {};
    const confused = p.confused && typeof p.confused === 'object' ? p.confused : {};
    return {
      box: num(p.box), seen: num(p.seen), wrong: num(p.wrong), lapse: num(p.lapse),
      due: typeof p.due === 'string' ? p.due : '',
      // 只保留字库里真实存在的字：这些键会显示到页面上，不能信任存档里的任意字符串
      confused: Object.keys(confused).filter(k => ALL.some(x => x.c === k))
        .sort((a, b) => num(confused[b]) - num(confused[a]))
    };
  }

  /** 今天该复习的字（逾期比例高、反复出错的排前面）。 */
  function dueChars() {
    const t = today();
    const open = window.HZ.isOpen || (() => true); // 没解锁的世界里的字不拿来复习
    return ALL.filter(x => { const p = progress[x.c]; return p && typeof p === 'object' && SCH.isDue(p, t) && open(x); })
      .map(x => ({ x, score: SCH.priority(progress[x.c], t) }))
      .sort((a, b) => b.score - a.score).map(r => r.x);
  }

  /** 找到一个字所在的主题和序号（做“去字卡再看看”的链接用）。 */
  function locate(c) {
    for (const t of window.HANZI_THEMES) {
      const idx = t.chars.findIndex(x => x.c === c);
      if (idx >= 0) return { theme: t, idx };
    }
    return null;
  }

  // 其它模块用的小存储（读写失败只告警，不影响使用）
  const store = {
    get(key, fallback) {
      try {
        const v = JSON.parse(localStorage.getItem(key));
        return v && typeof v === 'object' && !Array.isArray(v) ? v : fallback;
      } catch (e) {
        console.warn('读取失败 ' + key, e);
        return fallback;
      }
    },
    set(key, val) {
      try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { console.warn('保存失败 ' + key, e); }
    }
  };

  // 干扰项：优先形近字，其次同一批字，最后全字库
  const ALL = window.HANZI_THEMES.flatMap(t => t.chars);
  const LOOK = window.HANZI_LOOKALIKE || [];

  // 旧存档迁移：以前打开字卡就给“认”星，这些字没有复习日期，补上后从今天开始排进复习
  (function migrate() {
    let dirty = false;
    ALL.forEach(x => {
      const p = progress[x.c];
      if (p && typeof p === 'object' && p.read && typeof p.due !== 'string') {
        p.box = 1;
        p.due = today();
        dirty = true;
      }
    });
    if (dirty) save();
  })();
  /** 组词里把这个字全部换成空格（叠词如“爸爸”两个都要换，否则等于露答案）。 */
  function blankWord(x) {
    // 叠词挖空后什么都不剩（“爸爸”→两个空格）时，换一个还留有线索的词；x.blank 可指定用哪个词
    const word = x.blank || clueWord(x);
    return word.split(x.c).join('<i class="blank"></i>');
  }
  /** 挖掉这个字之后还留有别的字的那个组词（“听词填字”用它：读出整个词，让孩子找缺的字）。 */
  function clueWord(x) {
    return x.words.find(w => w.split(x.c).join('') !== '') || x.words[0];
  }
  /** “听词填字”的题面：把词里的这个字换成空格。 */
  function blankOf(x, word) {
    return word.split(x.c).join('<i class="blank"></i>');
  }

  /** plain=true 时不加形近字（普通游戏用），但仍遵守 HANZI_AVOID。 */
  function distractors(answer, pool, n, plain, keep) {
    const ok = typeof keep === 'function' ? keep : () => true; // 额外的筛选条件（如“必须有配图”）
    // HZ.isOpen 由 rewards.js 提供：还没解锁的世界里的字不拿来当干扰项
    const open = window.HZ.isOpen || (() => true);
    // 孩子以前把它错选成过的字排最前，其次是形近字
    const looks = plain ? [] : [...info(answer.c).confused,
      ...shuffle(LOOK.filter(g => g.includes(answer.c)).flatMap(g => [...g]))]
      .map(c => ALL.find(x => x.c === c)).filter(x => x && open(x));
    const seen = new Set([answer.c, ...((window.HANZI_AVOID || {})[answer.c] || '')]);
    const out = [];
    for (const x of [...looks, ...shuffle(pool), ...shuffle(ALL.filter(open))]) {
      if (out.length >= n) break;
      if (seen.has(x.c) || !ok(x)) continue;
      seen.add(x.c);
      out.push(x);
    }
    return out;
  }

  /** 已得的星（只算要求的：认、玩，以及要求会写的字的写星）。 */
  function countStars(chars) {
    return chars.reduce((n, x) => {
      const [r, w, p] = getStars(x.c);
      return n + (r ? 1 : 0) + (p ? 1 : 0) + (w && mustWrite(x.c) ? 1 : 0);
    }, 0);
  }
  /** 这些字满星是多少颗。 */
  function maxStars(chars) {
    return chars.reduce((n, x) => n + (mustWrite(x.c) ? 3 : 2), 0);
  }

  function resetProgress() {
    progress = {};
    save();
  }

  // 页面切换时统一清掉的定时器
  let timers = [];
  function later(fn, ms) {
    const id = setTimeout(fn, ms);
    timers.push(id);
    return id;
  }
  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  let audioCtx = null;

  // ---------- 朗读 ----------
  const synth = window.speechSynthesis || null;
  let voice = null;
  // 声音偏好存在这台电脑上（不同电脑/浏览器能用的声音不一样，所以不跟进度一起导出）
  const VOICE_KEY = 'hanzi-voice-v1';
  const RATES = [0.7, 0.8, 0.9, 1, 1.1];
  let voicePref = { name: '', rate: 0 }; // name 空 = 自动选最好的；rate 0 = 按声音类型用默认语速
  try {
    const v = JSON.parse(localStorage.getItem(VOICE_KEY));
    if (v && typeof v === 'object') {
      voicePref = { name: typeof v.name === 'string' ? v.name : '', rate: RATES.includes(v.rate) ? v.rate : 0 };
    }
  } catch (e) {
    console.warn('读取声音设置失败，使用默认', e);
  }
  const isNatural = v => /natural|neural/i.test(v.name);
  /** 普通话声音打分：微软“自然语音”（Edge 自带）最自然，其次 Google 在线语音，最后是系统老式合成音。 */
  function voiceScore(v) {
    if (!/^zh[-_]CN$/i.test(v.lang)) return /^zh/i.test(v.lang) ? 1 : 0; // 方言/港台口音只作最后的兜底
    if (/xiaoxiao/i.test(v.name)) return 100;
    if (/xiaoyi/i.test(v.name)) return 95;
    if (isNatural(v)) return 90;
    if (/google/i.test(v.name)) return 70;
    if (/yaoyao|huihui/i.test(v.name)) return 50;
    return 40;
  }
  function zhVoices() {
    if (!synth) return [];
    return synth.getVoices().filter(v => voiceScore(v) > 1).sort((a, b) => voiceScore(b) - voiceScore(a));
  }
  // 英语园的词句没有录音时（清单缺了、文件没下载到）用的英语声音。平时都是放录音，这只是兜底
  let enVoice = null;
  function enScore(v) {
    if (!/^en[-_]US$/i.test(v.lang)) return /^en/i.test(v.lang) ? 1 : 0;
    if (/jenny|aria|ana\b/i.test(v.name)) return 100;
    if (isNatural(v)) return 90;
    if (/google/i.test(v.name)) return 70;
    if (/samantha/i.test(v.name)) return 60;
    return 40;
  }
  /** 不含汉字的文本就是英语（英语园的字母、单词、句子）。 */
  const isEnglish = text => !/[\u3400-\u9fff]/.test(text);
  function pickVoice() {
    if (!synth) return;
    const all = synth.getVoices();
    voice = all.find(v => v.name === voicePref.name && voiceScore(v) > 0) ||
      all.filter(v => voiceScore(v) > 0).sort((a, b) => voiceScore(b) - voiceScore(a))[0] || null;
    enVoice = all.filter(v => enScore(v) > 0).sort((a, b) => enScore(b) - enScore(a))[0] || null;
  }
  // 自然语音本身有抑扬顿挫，放慢太多反而拖沓；老式合成音慢一点更清楚
  const currentRate = () => voicePref.rate || (voice && isNatural(voice) ? 0.9 : 0.85);
  function setVoice(name, rate) {
    voicePref = { name: typeof name === 'string' ? name : '', rate: RATES.includes(rate) ? rate : 0 };
    try { localStorage.setItem(VOICE_KEY, JSON.stringify(voicePref)); } catch (e) { console.warn('保存声音设置失败', e); }
    pickVoice();
  }
  const voiceInfo = () => ({
    list: zhVoices().map(v => ({ name: v.name, natural: isNatural(v) })),
    current: voice ? voice.name : '', natural: !!(voice && isNatural(voice)),
    clips: Object.keys(window.HANZI_AUDIO || {}).length, // 自带录音条数
    usingClips: useClips(),
    pref: voicePref, rate: currentRate(), rates: RATES
  });
  if (synth) {
    pickVoice();
    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', pickVoice);
  }

  let currentUtterance = null;
  let speakGen = 0; // 每次新朗读/停止都递增，用来作废旧朗读的结束回调

  /**
   * 朗读。onDone（可选）在读完后调用一次；朗读不可用、被打断或迟迟不结束时，
   * 由兜底定时器保证它仍会被调用（定时器在切页时随 clearTimers 一起清掉）。
   */
  function speak(parts, onDone) {
    // parts 可以是一句话，也可以是几段话的数组（按顺序接着读）。
    // 每一段优先放自带的录音（audio/ 下，自然人声），没有录音的才用浏览器语音合成。
    const list = [].concat(parts).filter(t => typeof t === 'string' && t);
    const gen = ++speakGen;
    let called = false;
    const done = () => {
      if (called || !onDone) return;
      called = true;
      onDone();
    };
    // 兜底时间按字数估算，避免把还没读完的长句截断
    const canSpeak = !!synth || useClips();
    if (onDone) later(done, canSpeak ? 2500 + list.join('').length * 450 + list.length * 500 : 1200);
    halt();
    seqBusy = list.length > 0;
    const next = i => {
      if (gen !== speakGen) return; // 已被新的朗读或 stopSpeak 作废
      // 最后一段播完到 onDone 之间的这一小段空档也算“正在说话”，免得提示条趁机插话又被下一题截断
      if (i >= list.length) { later(() => { if (gen === speakGen) seqBusy = false; done(); }, 300); return; }
      const text = list[i];
      // 家长指定的浏览器声音是中文的，念不了英语：英语文本只要有录音就放录音
      const file = (useClips() || (hasClips && isEnglish(text))) && Object.prototype.hasOwnProperty.call(AUDIO, text) ? AUDIO[text] : '';
      if (file) playClip(file, text, gen, () => next(i + 1));
      else synthPart(text, gen, () => next(i + 1));
    };
    next(0);
  }

  // 自带录音：js/audio-manifest.js 提供“文本 → 文件名”，由 tools/make-audio.py 生成
  const AUDIO = window.HANZI_AUDIO || {};
  const hasClips = Object.keys(AUDIO).length > 0;
  // 家长在设置里指定了某个浏览器声音时，就不用录音
  // 只有“指定的那个浏览器声音此刻确实可用”才不用录音；它失效了（比如在线声音断网）就回到录音
  const useClips = () => hasClips && !(voicePref.name && voice && voice.name === voicePref.name);
  // 全程只用这一个播放器。iPad / iPhone 只放行“在点击里播放过”的那个播放器；每段录音都新建一个的话，
  // 不是由点击直接触发的朗读（切页后自动读、出题、徽章提示）会被系统拦下，变成合成音或没声音。
  let clipEl = null;
  const clipPlayer = () => clipEl || (clipEl = new Audio());
  let player = null;   // 放过或正在放录音时指向 clipEl；被 halt 打断后为 null
  let seqBusy = false; // 一串朗读从开始到 onDone 之前都为 true

  function playClip(file, text, gen, then) {
    let moved = false;
    const go = viaSynth => {
      if (moved) return;
      moved = true;
      if (gen !== speakGen) return;
      if (viaSynth) synthPart(text, gen, then); else then();
    };
    try {
      const a = clipPlayer();
      player = a;
      // 播放器是复用的：上一段迟到的“播完/出错”事件不能算到这一段头上，所以要看播放器此刻的真实状态
      a.onended = () => { if (a.ended) go(false); };
      a.onerror = () => { if (a.error) { console.warn('录音加载失败，改用浏览器语音：' + file); go(true); } };
      a.src = `audio/${file}.mp3`;
      // 换录音会把语速重置成默认值，所以两个都要设。录音本身就是“稍慢”的语速
      a.defaultPlaybackRate = a.playbackRate = voicePref.rate ? voicePref.rate / 0.9 : 1;
      const p = a.play();
      // 被新的朗读打断时这里也会 reject，那种情况 gen 已变，go 里直接忽略
      if (p && typeof p.catch === 'function') p.catch(() => go(true));
    } catch (e) {
      console.warn('录音播放失败，改用浏览器语音', e);
      go(true);
    }
  }

  function synthPart(text, gen, then) {
    if (!synth) { then(); return; }
    try {
      const u = new SpeechSynthesisUtterance(text);
      const en = isEnglish(text);
      u.lang = en ? 'en-US' : 'zh-CN';
      // 英语不能用中文声音念；没有英语声音时只设语言，让浏览器自己挑
      if (en) { if (enVoice) u.voice = enVoice; } else if (voice) u.voice = voice;
      u.rate = currentRate();
      u.onend = u.onerror = () => { if (gen === speakGen) then(); };
      currentUtterance = u; // 保留引用：有的浏览器会回收未引用的朗读对象，导致 onend 不触发
      synth.speak(u);
    } catch (e) {
      console.warn('朗读失败', e);
      then();
    }
  }

  /** 立刻停掉正在放的录音和语音合成（不改代际号）。 */
  function halt() {
    if (player) { try { player.pause(); } catch (e) { /* 无可恢复动作 */ } player = null; }
    if (synth) { try { synth.cancel(); } catch (e) { /* 无可恢复动作 */ } }
  }

  function stopSpeak() {
    speakGen++;
    seqBusy = false;
    halt();
  }

  /** “山，大山的山。” —— 带上组词，避免同音字听不出来。 */
  function speakChar(x, onDone) {
    speak(window.HANZI_SAY.phrase(x), onDone);
  }

  /** 只在当前没有别的朗读时才读（提示条用），避免打断表扬或题目。 */
  function speakIdle(parts, tries) {
    const left = typeof tries === 'number' ? tries : 12;
    const busy = seqBusy || (player && !player.paused && !player.ended) || (synth && (synth.speaking || synth.pending));
    if (!busy) { speak(parts); return; }
    // 正忙就等一会儿再试，而不是直接丢掉（否则“任务完成”“获得徽章”几乎永远听不到）。
    // 不用 later：提示条跨页面也要能读出来
    if (left > 0) setTimeout(() => speakIdle(parts, left - 1), 500);
  }

  // iOS 等浏览器要求第一次朗读/发声必须发生在“用户操作”里，所以头几次操作时各解锁一次。
  // 手指按下（pointerdown）在 iOS 上还不算用户操作，抬起（touchend）和 click 才算，所以都要听；
  // 等到一次肯定算数的操作之后才不再听。
  const UNLOCK_EVENTS = ['pointerdown', 'touchend', 'click', 'keydown'];
  let silence = '';
  /** 0.05 秒的静音（WAV），用来在点击里“开一次”录音播放器。 */
  function silentClip() {
    if (silence) return silence;
    const n = 400, v = new DataView(new ArrayBuffer(44 + n));
    const str = (at, s) => { for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true);
    v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true);
    v.setUint16(32, 1, true); v.setUint16(34, 8, true); str(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 0x80);
    silence = 'data:audio/wav;base64,' + btoa(String.fromCharCode.apply(null, new Uint8Array(v.buffer)));
    return silence;
  }
  let touched = false; // 这次打开页面后，有没有过一次算数的用户操作（之后不靠点击的朗读才放得出来）
  function unlock(ev) {
    if (ev.type !== 'pointerdown') {
      touched = true;
      UNLOCK_EVENTS.forEach(t => document.removeEventListener(t, unlock, true));
    }
    try {
      if (synth && !synth.speaking && !synth.pending) synth.speak(new SpeechSynthesisUtterance(''));
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) { audioCtx = audioCtx || new AC(); if (audioCtx.state === 'suspended') audioCtx.resume(); }
      // 录音播放器：正在放录音就不用管（那次播放本身就在解锁它）；否则放一小段静音。
      // 同一次点击里接着要放录音的话，会直接换掉这段静音，不受影响。
      const a = hasClips ? clipPlayer() : null;
      if (a && (a.paused || a.ended)) {
        a.src = silentClip();
        const p = a.play();
        if (p && typeof p.catch === 'function') p.catch(() => {}); // 被接下来的录音换掉，或系统不放行：都不用处理
      }
    } catch (e) {
      console.warn('解锁声音失败', e);
    }
  }
  UNLOCK_EVENTS.forEach(t => document.addEventListener(t, unlock, true));

  // ---------- 音效 ----------
  function tone(freqs, dur) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      freqs.forEach((f, i) => {
        const t = audioCtx.currentTime + i * dur;
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = f;
        gain.gain.setValueAtTime(0.18, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain).connect(audioCtx.destination);
        osc.start(t);
        osc.stop(t + dur);
      });
    } catch (e) {
      console.warn('音效播放失败', e);
    }
  }
  const sfx = {
    right: () => tone([660, 880], 0.14),
    wrong: () => tone([220, 180], 0.16),
    win: () => tone([523, 659, 784, 1047], 0.15)
  };

  // ---------- 庆祝动画 ----------
  const fx = document.getElementById('fx');
  function celebrate(count) {
    // 关闭动画时 animationend 不会触发，元素删不掉，干脆不放
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const icons = ['⭐', '🌟', '🎉', '🎈', '✨', '🌸'];
    for (let i = 0; i < (count || 24); i++) {
      const el = document.createElement('span');
      el.className = 'confetti';
      el.textContent = icons[Math.floor(Math.random() * icons.length)];
      el.style.left = Math.random() * 100 + 'vw';
      el.style.animationDelay = Math.random() * 0.6 + 's';
      el.style.fontSize = 20 + Math.random() * 24 + 'px';
      el.addEventListener('animationend', () => el.remove());
      fx.appendChild(el);
    }
  }

  // ---------- 小工具 ----------
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function starsHtml(c) {
    const [r, w, p] = getStars(c);
    const star = (on, title, cls) => `<span class="star${cls || ''}${on ? ' on' : ''}" title="${title}">★</span>`;
    // 只要求会认的字：写星画成小一号的“挑战星”，不计入满星
    const write = mustWrite(c) ? star(w, '写') : star(w, '写（挑战星，不算在满星里）', ' bonus');
    return star(r, '认') + write + star(p, '玩');
  }

  window.HZ = {
    getStars, earn, countStars, maxStars, mustWrite, resetProgress, hasCrown, hasGold, earnCrown,
    store, distractors, blankWord, clueWord, blankOf,
    answer, info, dueChars, locate, today, speakIdle, setVoice, voiceInfo,
    speak, speakChar, stopSpeak, touched: () => touched, hasSpeech: !!synth || hasClips,
    sfx, celebrate, shuffle, later, clearTimers, starsHtml
  };
})();
