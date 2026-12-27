// 离线支持（页面这一侧）：注册 sw.js，并在后台把全部录音存到这台设备上，之后没有网络也能用。
// 直接双击 index.html（file://）打开时没有这项功能，程序照常能用。
window.HZO = (function () {
  'use strict';
  const AUDIO_CACHE = 'hanzi-audio-v1'; // 与 sw.js 里的名字保持一致（何时改成 v2 见 sw.js 的说明）
  const PARALLEL = 4;
  const GIVE_UP_AFTER = 12;  // 连续失败这么多次就先停（多半是断网了），等恢复联网或家长点重试
  const TIMEOUT_MS = 30000;  // 一段录音最多等这么久；不设的话弱网下会一直挂着，也没法重试

  const files = Array.from(new Set(Object.values(window.HANZI_AUDIO || {})));
  const supported = /^https?:$/.test(location.protocol) && 'serviceWorker' in navigator && 'caches' in window;
  const state = {
    supported,
    ready: false,      // 程序本身已存好，没网也能打开
    total: files.length,
    saved: 0,          // 已存到这台设备上的录音段数
    running: false,
    checked: false,    // 至少清点过一次
    waiting: false,    // 浏览器开了“省流量”，缺的录音等家长手动点下载
    error: '',
  };
  let starting = false;
  const urlOf = f => new URL(`audio/${f}.mp3`, location.href).href;
  const changed = () => document.dispatchEvent(new CustomEvent('hzo-change'));
  const complete = () => state.checked && state.total > 0 && state.saved >= state.total;

  async function saveClip(cache, u) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(u, { signal: ctl.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      await cache.put(u, res); // 读完整段内容才算完，所以超时也管着这一步
    } finally {
      clearTimeout(timer);
    }
  }

  /** 清点已存的录音，补上缺的，删掉字库里已经不用的。manual：家长点了按钮，开着省流量也下载。 */
  async function sync(manual) {
    if (!supported || state.running) return;
    if (!files.length) return; // 录音清单没读到：什么都不做，尤其不能把已存的录音当成“不用了”删掉
    state.running = true;
    state.error = '';
    changed();
    try {
      // 请浏览器别在空间紧张时清掉这些数据（不保证答应）
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      const cache = await caches.open(AUDIO_CACHE);
      const want = new Set(files.map(urlOf));
      const have = new Set();
      for (const req of await cache.keys()) {
        if (want.has(req.url)) have.add(req.url); else await cache.delete(req);
      }
      state.saved = have.size;
      state.checked = true;
      const todo = Array.from(want).filter(u => !have.has(u));
      const c = navigator.connection;
      state.waiting = !manual && todo.length > 0 && !!(c && c.saveData);
      changed();
      if (state.waiting) return;
      let next = 0, streak = 0, lastTick = 0;
      const worker = async () => {
        while (next < todo.length && streak < GIVE_UP_AFTER) {
          const u = todo[next++];
          try {
            await saveClip(cache, u);
            state.saved++;
            streak = 0;
          } catch (e) {
            streak++;
            state.error = e && e.name === 'QuotaExceededError' ? '这台设备的存储空间不够' : '下载中断，可能是网络不通';
            console.warn('录音没存下来：' + u, e);
          }
          const now = Date.now();
          if (now - lastTick > 500) { lastTick = now; changed(); }
        }
      };
      await Promise.all(Array.from({ length: PARALLEL }, worker));
      if (state.saved >= state.total) state.error = '';
    } catch (e) {
      state.error = '离线录音保存失败';
      console.warn('离线录音保存失败', e);
    } finally {
      state.running = false;
      changed();
    }
  }

  /** 装离线脚本。第一次装的时候要下载程序的全部文件，网络不稳可能失败，所以要能重来。 */
  function start() {
    if (!supported || state.ready || starting) return;
    starting = true;
    state.error = '';
    changed();
    navigator.serviceWorker.register('sw.js').then(reg => {
      const sw = reg.installing;
      if (sw && !reg.active) {
        sw.addEventListener('statechange', () => {
          if (sw.state !== 'redundant' || reg.active || state.ready) return;
          starting = false;
          state.error = '离线功能没装好，可能是网络不稳。联网后点下面的按钮再试。';
          changed();
        });
      }
      return navigator.serviceWorker.ready;
    }).then(() => {
      starting = false;
      if (state.ready) return; // 重试过的话这里会进来不止一次
      state.ready = true;
      state.error = '';
      changed();
      setTimeout(sync, 2500); // 让首屏先加载完
    }).catch(e => {
      starting = false;
      state.error = '离线功能没能启动。联网后点下面的按钮再试。';
      console.warn('离线功能没能启动', e);
      changed();
    });
  }

  /** 恢复联网、回到前台时：没装好的接着装，没存全的接着存。 */
  function resume() {
    if (!state.ready) start();
    else if (!state.waiting && !complete()) sync();
  }

  /** 家长页的按钮。 */
  function retry() {
    if (!state.ready) start(); else sync(true);
  }
  const canRetry = () => supported && state.total > 0 && !state.running && !starting &&
    (state.ready ? state.checked && !complete() : !!state.error);

  /** 给家长页显示的一句话状态。 */
  function text() {
    const s = state;
    if (!s.supported) return '现在这种打开方式不支持离线使用（要通过 https 网址打开）。';
    if (!s.total) return '没有读到录音清单，离线录音不可用。重新打开本页试试。';
    if (!s.ready) return s.error || '正在准备离线功能……';
    if (s.running) return `正在把录音存到这台设备：${s.saved} / ${s.total} 段。存完之前请保持联网。`;
    if (complete()) {
      // 苹果设备上，Safari 里存的和“主屏幕图标”里存的是分开的两份（navigator.standalone 只有苹果设备有）
      if (navigator.standalone === false) {
        return `全部 ${s.total} 段录音已存到 Safari 里。要在没网时用：先“添加到主屏幕”，再联网从主屏幕图标打开一次，等那里也显示存好了。`;
      }
      return `✅ 这台设备已经可以离线使用：全部 ${s.total} 段录音都存好了。`;
    }
    if (s.waiting) return `浏览器开着“省流量”，还有 ${s.total - s.saved} 段录音没下载。连上 Wi-Fi 后点下面的按钮。`;
    if (s.checked) return `⚠️ 还有 ${s.total - s.saved} 段录音没存下来${s.error ? '：' + s.error : ''}。联网后点下面的按钮再试。`;
    return '正在检查离线录音……';
  }

  if (supported) {
    if (document.readyState === 'complete') start(); else window.addEventListener('load', start);
    window.addEventListener('online', resume);
    // 苹果设备从后台回来不一定触发 online
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resume(); });
  }

  return { state, sync, retry, canRetry, text };
})();
