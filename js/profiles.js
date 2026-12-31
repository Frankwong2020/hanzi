// 多账户：家里每个孩子一份独立的进度。必须在 core.js 之前加载。
// 做法：每个账户的数据存在带账户后缀的 localStorage 键里；切换账户 = 改“当前账户”后刷新页面，
// 这样 core.js / rewards.js 启动时按新的键重新读取，不需要到处处理“中途换人”。
(function () {
  'use strict';
  const KEY = 'hanzi-profiles-v1';
  const PICKED = 'hanzi-who-picked'; // sessionStorage：这次打开页面后是否已经选过“谁在学”
  const FIRST_ID = 'p0';             // 第一个账户沿用没有后缀的旧键，升级前的学习记录自然归它
  const MAX = 6;
  const NAME_MAX = 8;
  const AVATARS = ['🐼', '🐯', '🐰', '🦊', '🐸', '🐵', '🦁', '🐧', '🐶', '🐱'];

  const cleanName = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '');
  const cleanAvatar = v => (AVATARS.includes(v) ? v : AVATARS[0]);

  // ---------- 读取（逐字段校验；坏了就退回只有一个默认账户，不影响已有进度） ----------
  function load() {
    let raw = null;
    try {
      raw = JSON.parse(localStorage.getItem(KEY));
    } catch (e) {
      console.warn('读取账户列表失败，使用默认账户', e);
    }
    const list = [];
    const seen = new Set();
    if (raw && Array.isArray(raw.list)) {
      raw.list.slice(0, MAX).forEach(p => {
        if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !/^p\d{1,6}$/.test(p.id) || seen.has(p.id)) return;
        seen.add(p.id);
        list.push({ id: p.id, name: cleanName(p.name) || '小朋友', avatar: cleanAvatar(p.avatar) });
      });
    }
    if (!list.length) list.push({ id: FIRST_ID, name: '小朋友', avatar: AVATARS[0] });
    const current = raw && list.some(p => p.id === raw.current) ? raw.current : list[0].id;
    return { list, current };
  }
  let state = load();

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      console.warn('保存账户列表失败', e);
      return false;
    }
  }

  /**
   * 修改账户列表的统一入口：
   * 1) 先从存储重新读一遍列表——同一台电脑上可能开着两个窗口，另一个窗口加过/删过人，
   *    不同步就会分到重复的编号、把别的孩子的进度当残留删掉；
   * 2) 保存失败（比如存储满了）就把内存状态改回去，免得界面显示和实际数据对不上。
   */
  function mutate(fn) {
    const fresh = load();
    state = { list: fresh.list, current: fresh.list.some(p => p.id === state.current) ? state.current : fresh.current };
    const backup = JSON.stringify(state);
    const result = fn();
    if (result && result.ok && !save()) {
      state = JSON.parse(backup);
      return { ok: false, error: '保存失败（浏览器存储可能已满）' };
    }
    if (!result || !result.ok) state = JSON.parse(backup);
    return result;
  }

  // 另一个窗口改了账户列表：本窗口刷新，避免拿着过期的列表继续操作
  window.addEventListener('storage', e => { if (e.key === KEY) location.reload(); });

  const suffix = id => (id === FIRST_ID ? '' : ':' + id);
  /** 某个基础键在指定账户（默认当前账户）下的实际 localStorage 键。 */
  const key = (base, id) => base + suffix(id || state.current);

  // ---------- 选人 / 切换 ----------
  function picked() {
    try { return sessionStorage.getItem(PICKED) === '1'; } catch (e) { return true; } // 读不了就别反复拦
  }
  function markPicked() {
    try { sessionStorage.setItem(PICKED, '1'); } catch (e) { console.warn('记录选择失败', e); }
  }
  /** 有多个账户、而这次打开还没选过人时，要先去选人。 */
  const needPick = () => state.list.length > 1 && !picked();

  /** 切换到另一个账户并刷新页面（各模块按新账户重新读取数据）。 */
  function switchTo(id) {
    if (id === state.current) { markPicked(); location.hash = '#/'; return; }
    const r = mutate(() => {
      if (!state.list.some(p => p.id === id)) return { ok: false, error: '找不到这个账户' };
      state.current = id;
      return { ok: true };
    });
    if (!r.ok) { window.alert('换人失败：' + r.error); return; }
    markPicked();
    location.hash = '#/';
    location.reload();
  }

  // ---------- 管理（家长专区用） ----------
  /** 清掉某个账户编号下的全部数据（含存档损坏时留下的备份）。 */
  function wipe(id) {
    DATA_KEYS.forEach(base => {
      [key(base, id), key(base, id) + '-broken'].forEach(k => {
        try { localStorage.removeItem(k); } catch (e) { console.warn('清理失败 ' + k, e); }
      });
    });
  }

  function add(name, avatar) {
    const n = cleanName(name);
    if (!n) return { ok: false, error: '请填写名字' };
    return mutate(() => {
      if (state.list.length >= MAX) return { ok: false, error: `最多 ${MAX} 个账户` };
      let num = 1;
      while (state.list.some(p => p.id === 'p' + num)) num++;
      const profile = { id: 'p' + num, name: n, avatar: cleanAvatar(avatar) };
      // 这个编号以前可能用过又删了：清掉残留数据，新账户从零开始。
      // （mutate 已先同步过最新列表，所以这个编号此刻确实没人在用）
      wipe(profile.id);
      state.list.push(profile);
      return { ok: true, profile };
    });
  }

  function update(id, name, avatar) {
    const n = cleanName(name);
    if (!n) return { ok: false, error: '请填写名字' };
    return mutate(() => {
      const p = state.list.find(q => q.id === id);
      if (!p) return { ok: false, error: '找不到这个账户' };
      p.name = n;
      p.avatar = cleanAvatar(avatar);
      return { ok: true };
    });
  }

  // 进度、奖励和设置、作答记录（js/log.js）、数学园等三个新园的记录（js/park.js）。前两个的顺序 summary 里要用，新的只能加在后面
  const DATA_KEYS = ['hanzi-progress-v1', 'hanzi-meta-v1', 'hanzi-log-v1', 'hanzi-park-v1'];

  /** 删除账户和它的全部学习记录。至少保留一个账户。返回 needReload 表示删的是当前账户。 */
  function remove(id) {
    const r = mutate(() => {
      if (state.list.length <= 1) return { ok: false, error: '至少要保留一个账户' };
      if (!state.list.some(p => p.id === id)) return { ok: false, error: '找不到这个账户' };
      const wasCurrent = id === state.current;
      state.list = state.list.filter(p => p.id !== id);
      if (wasCurrent) state.current = state.list[0].id;
      return { ok: true, needReload: wasCurrent };
    });
    if (!r.ok) return r;
    wipe(id); // 列表保存成功之后才删数据
    // 删的是正在用的账户：下次进来重新问“谁来学”，免得别的孩子不知不觉用了哥哥姐姐的账户
    if (r.needReload) { try { sessionStorage.removeItem(PICKED); } catch (e) { console.warn(e); } }
    return r;
  }

  /** 任意账户的学习概况（直接读它的存档，只数数，不信任其中的任何字符串）。 */
  function summary(id) {
    const out = { read: 0, write: 0, stars: 0, crowns: 0, streak: 0 };
    try {
      const prog = JSON.parse(localStorage.getItem(key(DATA_KEYS[0], id))) || {};
      // 和 core.js 的口径一致：笔画多的字写星是挑战星，不计入星星数
      Object.keys(prog).forEach(c => {
        const p = prog[c];
        if (!p || typeof p !== 'object') return;
        if (p.read) { out.read++; out.stars++; }
        if (p.write) {
          out.write++;
          if (window.hanziMustWrite(c)) out.stars++;
        }
        if (p.play) out.stars++;
        if (p.crown) out.crowns++;
      });
      const meta = JSON.parse(localStorage.getItem(key(DATA_KEYS[1], id))) || {};
      const days = meta.streak && Number.isFinite(meta.streak.days) ? Math.floor(meta.streak.days) : 0;
      out.streak = days > 0 ? days : 0; // 仅作概览：不判断是否已经断签
    } catch (e) {
      console.warn('读取账户概况失败 ' + id, e);
    }
    return out;
  }

  window.HZP = {
    AVATARS, MAX, NAME_MAX, DATA_KEYS,
    list: () => state.list.map(p => ({ id: p.id, name: p.name, avatar: p.avatar })),
    current: () => { const p = state.list.find(q => q.id === state.current); return { id: p.id, name: p.name, avatar: p.avatar }; },
    key, needPick, markPicked, switchTo, add, update, remove, summary
  };
})();
