/* OneHub (One创世) SPA Application v2 */
(function () {
  'use strict';

  const API = window.OneHubAPI;
  const Modal = window.OneModal;
  const Toast = window.OneToast;

  const appRoot = document.getElementById('app-root');
  const navUserSlot = document.getElementById('nav-user-slot');
  const modeBadge = document.getElementById('mode-badge');
  const searchForm = document.getElementById('global-search-form');
  const searchInput = document.getElementById('global-search-input');
  const themeToggle = document.getElementById('theme-toggle');

  const CATEGORIES = ['全部', '操作系统', '3D游戏', '实用工具', '动画音乐', '其他'];
  const CATEGORY_ICONS = {
    '全部': '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    '操作系统': '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    '3D游戏': '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2"/><line x1="12" y1="22" x2="12" y2="12"/><polyline points="22 8.5 12 12 2 8.5"/></svg>',
    '实用工具': '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>',
    '动画音乐': '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
    '其他': '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/></svg>'
  };

  const AVATAR_PRESETS = [
    { label: 'One 极光蓝', src: './assets/avatars/default.svg' },
    { label: 'One 霓虹紫', src: './assets/avatars/one-neon.svg' },
    { label: 'One 翠影青', src: './assets/avatars/one-emerald.svg' },
    { label: 'One 曜金橙', src: './assets/avatars/one-amber.svg' },
    { label: 'One 赛博黑', src: './assets/avatars/one-cyber.svg' }
  ];

  const state = {
    category: '全部',
    sort: 'hot',
    q: '',
    heroIndex: 0,
    activeCleanup: null
  };

  // --- Utilities ---
  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return '在线运行';
    if (n < 1024) return `${n} B`;
    if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
    if (n < 1073741824) return `${(n / 1048576).toFixed(2)} MB`;
    return `${(n / 1073741824).toFixed(2)} GB`;
  }

  function formatNum(num) {
    const n = Number(num) || 0;
    if (n >= 10000) return (n / 10000).toFixed(1) + 'w';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'k';
    return String(n);
  }

  function timeAgo(iso) {
    if (!iso) return '';
    const diff = Date.now() - new Date(iso).getTime();
    const min = Math.floor(diff / 60000);
    if (min < 1) return '刚刚';
    if (min < 60) return `${min} 分钟前`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr} 小时前`;
    const day = Math.floor(hr / 24);
    if (day < 30) return `${day} 天前`;
    return new Date(iso).toLocaleDateString('zh-CN');
  }

  function calcAgeZodiacClient(birthday) {
    if (!birthday || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return '';
    const [y, m, d] = birthday.split('-').map(Number);
    const now = new Date();
    let age = now.getFullYear() - y;
    if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
    const signs = [
      ['摩羯座', 1, 19], ['水瓶座', 2, 18], ['双鱼座', 3, 20],
      ['白羊座', 4, 19], ['金牛座', 5, 20], ['双子座', 6, 21],
      ['巨蟹座', 7, 22], ['狮子座', 8, 22], ['处女座', 9, 22],
      ['天秤座', 10, 23], ['天蝎座', 11, 22], ['射手座', 12, 21],
      ['摩羯座', 12, 31]
    ];
    let z = '摩羯座';
    for (let i = 0; i < signs.length; i++) {
      if (m === signs[i][1]) {
        z = d <= signs[i][2] ? signs[i][0] : signs[(i + 1) % signs.length][0];
        break;
      }
    }
    return age >= 0 && age <= 150 ? `${age}岁 · ${z}` : z;
  }

  function toast(msg, type = 'info') {
    Toast.show(msg, type);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        return true;
      } catch (__) {
        return false;
      } finally {
        ta.remove();
      }
    }
  }

  function emptyStateHtml(title, desc, actionHtml = '') {
    return `
      <div class="empty-state">
        <div style="margin:0 auto 14px;width:54px;height:54px;border-radius:16px;background:var(--primary-soft);display:flex;align-items:center;justify-content:center;">
          <img src="./assets/brand/one-logo.svg" width="34" height="34" alt="One">
        </div>
        <h3 style="margin:0 0 8px;color:var(--text);">${esc(title)}</h3>
        <p style="margin:0 0 16px;">${esc(desc)}</p>
        ${actionHtml}
      </div>
    `;
  }

  function requireAuth(actionDesc, onAuthed) {
    if (API.currentUser) return true;
    openAuthModal('sms', actionDesc, onAuthed);
    return false;
  }

  // --- Theme ---
  function initTheme() {
    const saved = localStorage.getItem('onehub_theme');
    const theme = saved || 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    themeToggle.addEventListener('click', () => {
      const cur = document.documentElement.getAttribute('data-theme');
      const next = cur === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('onehub_theme', next);
      try {
        const existingIde = JSON.parse(localStorage.getItem('onehub_ide:theme') || '{}');
        localStorage.setItem('onehub_ide:theme', JSON.stringify(Object.assign({}, existingIde, { gui: next })));
      } catch (_) {}
    });
  }

  // --- Service Worker & Idle Prewarming for Instant IDE/Publish ---
  function initServiceWorkerAndPrewarm() {
    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
    }
    const prewarm = () => {
      const urls = [
        './editor/js/onehub1/1017.c0e56b97a3de7f568ffe.js',
        './editor/js/onehub1/9106.af272f6f3ba7164dd8f5.js',
        './editor/js/onehub1/editor.5a6ad79acc8accb73e6a.js?v=20261227c',
        './player/scaffolding-min.js',
        './extensions/onehub-community.js',
        './extensions/onehub-mmo2.js'
      ];
      urls.forEach((u, idx) => {
        setTimeout(() => {
          fetch(u, { credentials: 'same-origin' }).catch(() => {});
        }, idx * 450);
      });
    };
    if (window.location.protocol !== 'file:') {
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(() => setTimeout(prewarm, 1800), { timeout: 5000 });
      } else {
        setTimeout(prewarm, 2500);
      }
    }
  }

  let latestMmoStats = null;

  async function refreshMmoStatusBadge() {
    latestMmoStats = await API.getMmoStats();
    renderModeBadge();
    const card = document.getElementById('mmo-node-status-card');
    if (card) updateMmoStatusCard(card, latestMmoStats);
  }

  function updateMmoStatusCard(el, st) {
    if (!el || !st) return;
    const isServer = API.mode === 'server' && st.ok;
    const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const endpoint = isServer ? `${wsProto}//${window.location.host}/mmo` : 'BroadcastChannel 同源多标签页 / 可填自建 ws(s)://';
    el.innerHTML = `
      <div class="mmo-node-left">
        <span class="mmo-node-dot ${isServer ? 'is-online' : 'is-static'}"></span>
        <div>
          <div class="mmo-node-title">OneMMO 2.0 百人联机引擎 · ${isServer ? 'RFC 6455 节点在线' : '静态同源联机就绪'}</div>
          <div class="mmo-node-sub">
            ${isServer
              ? `当前在线 <strong>${st.onlinePlayers}</strong> 人 · 活跃房间 <strong>${st.activeRooms}</strong> 个 · 20Hz 差分广播 · 端点 <code>${esc(endpoint)}</code>`
              : `纯静态托管自动启用同源多标签页实时联机 + 20 人模拟房间压测，亦可在积木中填写任意自建 <code>ws://</code> / <code>wss://</code> 地址`}
          </div>
        </div>
      </div>
      <a href="./editor/" class="btn btn-sm btn-primary">在 IDE 中使用联机 2.0</a>
    `;
  }

  // --- Navbar & Auth UI ---
  function renderModeBadge() {
    if (API.mode === 'server') {
      const online = latestMmoStats && typeof latestMmoStats.onlinePlayers === 'number' ? latestMmoStats.onlinePlayers : 0;
      const rooms = latestMmoStats && typeof latestMmoStats.activeRooms === 'number' ? latestMmoStats.activeRooms : 0;
      modeBadge.className = 'mode-badge is-server';
      modeBadge.title = `已连接全栈 Node.js 后端 + OneMMO 2.0 百人联机节点（在线 ${online} 人 / ${rooms} 房间 · 20Hz RFC 6455）`;
      modeBadge.innerHTML = `<span class="mode-dot"></span><span class="mode-label">联机 2.0 · ${online}人</span>`;
    } else {
      modeBadge.className = 'mode-badge is-static';
      modeBadge.title = '纯静态展示模式：作品与互动保存在本地，OneMMO 2.0 自动启用同源多标签页实时联机';
      modeBadge.innerHTML = '<span class="mode-dot"></span><span class="mode-label">联机 2.0 · 同源就绪</span>';
    }
  }

  function renderNavUser() {
    const user = API.currentUser;
    if (!user) {
      navUserSlot.innerHTML = `<button class="btn btn-sm" id="btn-open-auth" type="button">登录 / 注册</button>`;
      document.getElementById('btn-open-auth').addEventListener('click', () => openAuthModal('sms'));
      return;
    }

    navUserSlot.innerHTML = `
      <div class="user-menu-wrap">
        <button class="user-chip" id="user-menu-btn" type="button" title="UID: ${esc(user.uid)} · One币: ${user.coins || 0}">
          <img src="${esc(user.avatar)}" alt="${esc(user.displayName)}">
          <span>${esc(user.displayName)}</span>
        </button>
        <div class="user-dropdown" id="user-dropdown">
          <div style="padding:8px 12px 6px;border-bottom:1px solid var(--border);margin-bottom:4px;">
            <div style="font-weight:700;font-size:13.5px;">${esc(user.displayName)}</div>
            <div style="display:flex;align-items:center;justify-content:space-between;margin-top:4px;gap:6px;">
              <span class="uid-chip" id="dd-copy-uid" title="点击复制固定 UID">UID ${esc(user.uid)}</span>
              <span class="coin-pill" title="One 币余额">🪙 ${user.coins || 0}</span>
            </div>
          </div>
          <button type="button" id="btn-daily-checkin">${user.checkedInToday ? '✓ 今日已签到 (+5 One币)' : '🎁 每日签到领 5 One币'}</button>
          <a href="#/user/${encodeURIComponent(user.id)}">我的主页</a>
          <a href="#/publish">发布新作品</a>
          <button type="button" id="btn-edit-profile">个人资料设置</button>
          <div class="sep"></div>
          <button type="button" id="btn-logout" style="color:var(--danger)">退出登录</button>
        </div>
      </div>
    `;

    const btn = document.getElementById('user-menu-btn');
    const dd = document.getElementById('user-dropdown');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      dd.classList.toggle('open');
    });
    const onDocClick = (ev) => {
      if (!dd.contains(ev.target) && ev.target !== btn) dd.classList.remove('open');
    };
    document.addEventListener('click', onDocClick);
    dd.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => dd.classList.remove('open')));

    const uidBtn = document.getElementById('dd-copy-uid');
    if (uidBtn) {
      uidBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (await copyText(user.uid)) toast(`已复制固定 UID: ${user.uid}`, 'success');
      });
    }

    document.getElementById('btn-daily-checkin').addEventListener('click', async () => {
      dd.classList.remove('open');
      try {
        const res = await API.checkin();
        if (res.alreadyCheckedIn) {
          toast('今天已经签到过啦，明天再来领取 One 币！', 'info');
        } else {
          toast(`签到成功！获得 +${res.reward} 枚 One 币（当前余额 ${res.coins}）`, 'success');
          renderNavUser();
        }
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('btn-edit-profile').addEventListener('click', () => {
      dd.classList.remove('open');
      openProfileEditModal();
    });
    document.getElementById('btn-logout').addEventListener('click', async () => {
      dd.classList.remove('open');
      await API.logout();
      renderNavUser();
      toast('已退出登录');
      renderRoute();
    });
  }

  // --- Unified Auth Modal: Phone + SMS Code (Default) & Legacy Account Login ---
  function openAuthModal(defaultTab = 'sms', hint = '', onAuthed = null) {
    let tab = defaultTab === 'login' ? 'sms' : defaultTab;
    let countdown = 0;
    let countdownTimer = null;

    function clearTimer() {
      if (countdownTimer) {
        clearInterval(countdownTimer);
        countdownTimer = null;
      }
    }

    function draw() {
      clearTimer();
      Modal.open(
        `
        <div class="modal-box" role="dialog" aria-modal="true">
          <div class="modal-head">
            <div style="display:flex;align-items:center;gap:8px;">
              <img src="./assets/brand/one-logo.svg" width="24" height="24" alt="One">
              <h3>${tab === 'sms' ? '手机号验证码登录 / 注册' : '老账号密码登录'}</h3>
            </div>
            <button class="icon-btn" data-close-modal type="button" aria-label="关闭">✕</button>
          </div>
          <form id="auth-form">
            <div class="modal-body">
              ${hint ? `<div style="font-size:13px;color:var(--primary);background:var(--primary-soft);padding:8px 12px;border-radius:8px;">${esc(hint)}</div>` : ''}
              <div class="auth-switch">
                <button type="button" data-tab="sms" class="${tab === 'sms' ? 'active' : ''}">手机号验证码</button>
                <button type="button" data-tab="password" class="${tab === 'password' ? 'active' : ''}">账号密码登录</button>
              </div>
              ${tab === 'sms' ? `
                <div class="form-field">
                  <label>11 位手机号码</label>
                  <input type="text" name="phone" id="auth-phone" inputmode="numeric" maxlength="11" required placeholder="输入 11 位手机号（新号自动注册并分配永久 6 位 UID）">
                </div>
                <div class="form-field">
                  <label>6 位短信验证码</label>
                  <div class="sms-input-row">
                    <input type="text" name="code" id="auth-sms-code" inputmode="numeric" maxlength="6" required placeholder="输入 6 位验证码">
                    <button type="button" class="btn btn-sm" id="btn-send-sms">获取验证码</button>
                  </div>
                  <small style="color:var(--text-muted);font-size:12px;">未配置第三方短信网关时，将自动在页面顶部弹出站内模拟短信验证码（支持一键填入）</small>
                </div>
              ` : `
                <div class="form-field">
                  <label>用户名 / 固定 UID / 手机号</label>
                  <input type="text" name="username" required autocomplete="username" placeholder="体验账号: yanghai_one 或 UID 100001">
                </div>
                <div class="form-field">
                  <label>密码</label>
                  <input type="password" name="password" required autocomplete="current-password" placeholder="体验密码: onehub123456">
                </div>
              `}
              <div id="auth-err" style="color:var(--danger);font-size:13px;display:none;"></div>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn" data-close-modal>取消</button>
              <button type="submit" class="btn btn-primary" id="auth-submit">${tab === 'sms' ? '验证并登录' : '立即登录'}</button>
            </div>
          </form>
        </div>
        `,
        { onClose: clearTimer }
      );

      document.querySelectorAll('#modal-root [data-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          tab = b.dataset.tab;
          draw();
        });
      });

      const sendBtn = document.getElementById('btn-send-sms');
      if (sendBtn) {
        sendBtn.addEventListener('click', async () => {
          const phoneInput = document.getElementById('auth-phone');
          const errBox = document.getElementById('auth-err');
          const phone = String(phoneInput.value || '').trim();
          errBox.style.display = 'none';
          if (!/^1[3-9]\d{9}$/.test(phone)) {
            errBox.textContent = '请输入正确的 11 位中国大陆手机号';
            errBox.style.display = 'block';
            phoneInput.focus();
            return;
          }
          sendBtn.disabled = true;
          try {
            const res = await API.sendSmsCode(phone);
            countdown = res.cooldown || 60;
            sendBtn.textContent = `${countdown}s 后重发`;
            countdownTimer = setInterval(() => {
              countdown--;
              if (countdown <= 0) {
                clearTimer();
                sendBtn.disabled = false;
                sendBtn.textContent = '重新获取';
              } else {
                sendBtn.textContent = `${countdown}s 后重发`;
              }
            }, 1000);

            if (res.simulatedCode) {
              Modal.showSmsBanner({
                phone,
                code: res.simulatedCode,
                onFill: (code) => {
                  const codeInp = document.getElementById('auth-sms-code');
                  if (codeInp) codeInp.value = code;
                }
              });
            } else {
              toast(res.message || '验证码已发送', 'success');
            }
          } catch (err) {
            sendBtn.disabled = false;
            errBox.textContent = err.message;
            errBox.style.display = 'block';
          }
        });
      }

      document.getElementById('auth-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const errBox = document.getElementById('auth-err');
        const submitBtn = document.getElementById('auth-submit');
        errBox.style.display = 'none';
        submitBtn.disabled = true;
        try {
          if (tab === 'sms') {
            const res = await API.verifySmsCode({ phone: fd.get('phone'), code: fd.get('code') });
            clearTimer();
            Modal.close();
            renderNavUser();
            if (res.isNewUser) {
              toast(`欢迎加入 OneHub！已为你分配永久固定 UID: ${res.user.uid}`, 'success');
              setTimeout(() => openProfileEditModal(true, onAuthed), 200);
            } else {
              toast(`欢迎回来，${res.user.displayName} (UID ${res.user.uid})`, 'success');
              if (onAuthed) onAuthed();
              else renderRoute();
            }
          } else {
            const u = await API.login({ username: fd.get('username'), password: fd.get('password') });
            clearTimer();
            Modal.close();
            renderNavUser();
            toast(`登录成功，欢迎 ${u.displayName} (UID ${u.uid})`, 'success');
            if (onAuthed) onAuthed();
            else renderRoute();
          }
        } catch (err) {
          errBox.textContent = err.message;
          errBox.style.display = 'block';
        } finally {
          submitBtn.disabled = false;
        }
      });
    }

    draw();
  }

  // --- Profile Settings Modal (UID immutable + copyable, Nickname, Gender, Birthday+Age/Zodiac, Bio, One Avatars) ---
  function openProfileEditModal(isFirstSetup = false, onDone = null) {
    const user = API.currentUser;
    if (!user) return;
    let avatarData = user.avatar || './assets/avatars/default.svg';

    Modal.open(`
      <div class="modal-box modal-lg" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>${isFirstSetup ? '欢迎加入 OneHub · 完善你的创作者资料' : '个人资料设置'}</h3>
          <button class="icon-btn" data-close-modal type="button">✕</button>
        </div>
        <form id="profile-form">
          <div class="modal-body">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 14px;border-radius:12px;background:var(--primary-soft);border:1px solid rgba(99,102,241,0.3);">
              <div>
                <div style="font-size:12px;color:var(--text-muted);">永久固定数字 UID（全站唯一 · 不可修改）</div>
                <strong style="font-size:20px;font-family:ui-monospace,monospace;color:var(--primary);letter-spacing:0.06em;">${esc(user.uid)}</strong>
              </div>
              <button type="button" class="btn btn-sm" id="btn-copy-profile-uid">一键复制 UID</button>
            </div>

            <div>
              <label style="font-size:13px;font-weight:600;color:var(--text-secondary);display:block;margin-bottom:8px;">One 风格定制头像</label>
              <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap;">
                <img id="edit-avatar-preview" src="${esc(avatarData)}" alt="头像" style="width:64px;height:64px;border-radius:50%;object-fit:cover;border:2px solid var(--primary);">
                <div>
                  <div class="avatar-preset-grid" id="avatar-preset-grid">
                    ${AVATAR_PRESETS.map((av) => `
                      <button type="button" class="avatar-preset-btn ${avatarData === av.src ? 'selected' : ''}" data-avatar-src="${esc(av.src)}" title="${esc(av.label)}">
                        <img src="${esc(av.src)}" alt="${esc(av.label)}">
                      </button>
                    `).join('')}
                  </div>
                  <div style="margin-top:8px;">
                    <label class="btn btn-sm" style="cursor:pointer;">
                      上传自定义头像
                      <input type="file" id="edit-avatar-file" accept="image/*" hidden>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <div class="form-grid" style="margin-top:4px;">
              <div class="form-field">
                <label>创作者昵称 *</label>
                <input type="text" name="displayName" required value="${esc(user.displayName)}" maxlength="32">
              </div>
              <div class="form-field">
                <label>性别</label>
                <select name="gender">
                  <option value="保密" ${user.gender === '保密' || !user.gender ? 'selected' : ''}>保密</option>
                  <option value="男" ${user.gender === '男' ? 'selected' : ''}>男</option>
                  <option value="女" ${user.gender === '女' ? 'selected' : ''}>女</option>
                </select>
              </div>
              <div class="form-field full">
                <label>生日（自动计算年龄与星座，可在 One 社区扩展积木中读取）</label>
                <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
                  <input type="date" name="birthday" id="edit-birthday" value="${esc(user.birthday || '')}" style="flex:1;min-width:180px;padding:9px 12px;border-radius:8px;border:1px solid var(--border);background:var(--surface-2);">
                  <span id="birthday-preview" class="meta-pill">${esc(calcAgeZodiacClient(user.birthday || '') || '未设置生日')}</span>
                </div>
              </div>
              <div class="form-field full">
                <label>个性签名</label>
                <textarea name="bio" rows="3" maxlength="240" placeholder="介绍一下你的创作方向...">${esc(user.bio || '')}</textarea>
              </div>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn" data-close-modal>${isFirstSetup ? '稍后设置' : '取消'}</button>
            <button type="submit" class="btn btn-primary">保存资料</button>
          </div>
        </form>
      </div>
    `);

    document.getElementById('btn-copy-profile-uid').addEventListener('click', async () => {
      if (await copyText(user.uid)) toast(`已复制固定 UID: ${user.uid}`, 'success');
    });

    document.querySelectorAll('#avatar-preset-grid .avatar-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        avatarData = btn.dataset.avatarSrc;
        document.getElementById('edit-avatar-preview').src = avatarData;
        document.querySelectorAll('#avatar-preset-grid .avatar-preset-btn').forEach((b) => b.classList.toggle('selected', b === btn));
      });
    });

    document.getElementById('edit-avatar-file').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        avatarData = reader.result;
        document.getElementById('edit-avatar-preview').src = avatarData;
        document.querySelectorAll('#avatar-preset-grid .avatar-preset-btn').forEach((b) => b.classList.remove('selected'));
      };
      reader.readAsDataURL(f);
    });

    const bdInput = document.getElementById('edit-birthday');
    const bdPreview = document.getElementById('birthday-preview');
    bdInput.addEventListener('change', () => {
      bdPreview.textContent = calcAgeZodiacClient(bdInput.value) || '未设置生日';
    });

    document.getElementById('profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await API.updateProfile({
          displayName: fd.get('displayName'),
          gender: fd.get('gender'),
          birthday: fd.get('birthday'),
          bio: fd.get('bio'),
          avatar: avatarData
        });
        Modal.close();
        renderNavUser();
        toast('个人资料已保存并实时同步至 One 社区扩展', 'success');
        if (onDone) onDone();
        else renderRoute();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  // --- Local .sb3 Instant Open (Play or Edit with Zero Upload) ---
  function openLocalSb3Modal() {
    let chosenFile = null;
    let activeLocalBlobUrl = null;
    let activeLocalMsgListener = null;

    const cleanupLocal = () => {
      if (activeLocalMsgListener) {
        window.removeEventListener('message', activeLocalMsgListener);
        activeLocalMsgListener = null;
      }
      if (activeLocalBlobUrl) {
        URL.revokeObjectURL(activeLocalBlobUrl);
        activeLocalBlobUrl = null;
      }
    };

    Modal.open(
      `
      <div class="modal-box modal-lg" role="dialog" aria-modal="true">
        <div class="modal-head">
          <div style="display:flex;align-items:center;gap:8px;">
            <img src="./assets/brand/one-logo.svg" width="24" height="24" alt="One">
            <h3>本地秒开 .sb3（无需登录 · 无需上传）</h3>
          </div>
          <button class="icon-btn" data-close-modal type="button">✕</button>
        </div>
        <div class="modal-body">
          <div class="dropzone" id="local-sb3-dropzone" style="padding:26px 16px;">
            <div class="dropzone-icon">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
              </svg>
            </div>
            <h3 id="local-sb3-title">拖拽本地 .sb3 文件到这里，或点击选择</h3>
            <p id="local-sb3-sub">支持任意大小工程文件 · 浏览器本地直读毫秒级启动</p>
            <input type="file" id="local-sb3-input" accept=".sb3,.zip" hidden>
          </div>
          <div id="local-sb3-actions" style="display:none;margin-top:8px;">
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary" id="btn-local-play-now" style="flex:1;">▶ 立即全屏试玩</button>
              <button type="button" class="btn" id="btn-local-edit-ide" style="flex:1;">✎ 在 OneHub IDE 中编辑</button>
            </div>
          </div>
          <div id="local-player-box" style="display:none;margin-top:10px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
              <strong id="local-playing-name" style="font-size:14px;"></strong>
              <button type="button" class="btn btn-sm" id="btn-local-fs">全屏游玩</button>
            </div>
            <iframe id="local-player-iframe" class="local-player-frame" allow="fullscreen; autoplay; pointer-lock" allowfullscreen></iframe>
          </div>
        </div>
      </div>
      `,
      { onClose: cleanupLocal }
    );

    const dz = document.getElementById('local-sb3-dropzone');
    const inp = document.getElementById('local-sb3-input');
    const titleEl = document.getElementById('local-sb3-title');
    const subEl = document.getElementById('local-sb3-sub');
    const actBox = document.getElementById('local-sb3-actions');

    async function pickFile(file) {
      if (!file) return;
      const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      if (head.length < 2 || head[0] !== 0x50 || head[1] !== 0x4b) {
        toast('该文件不是合法的 .sb3（ZIP 格式）作品', 'error');
        return;
      }
      chosenFile = file;
      titleEl.textContent = `已就绪：${file.name}`;
      subEl.textContent = `文件大小 ${formatBytes(file.size)} · 请选择立即试玩或进入 IDE 编辑`;
      actBox.style.display = 'block';
    }

    dz.addEventListener('click', () => inp.click());
    inp.addEventListener('change', (e) => pickFile(e.target.files && e.target.files[0]));
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      pickFile(e.dataTransfer.files && e.dataTransfer.files[0]);
    });

    document.getElementById('btn-local-play-now').addEventListener('click', () => {
      if (!chosenFile) return;
      cleanupLocal();
      const box = document.getElementById('local-player-box');
      const frame = document.getElementById('local-player-iframe');
      document.getElementById('local-playing-name').textContent = chosenFile.name;
      box.style.display = 'block';
      activeLocalBlobUrl = URL.createObjectURL(chosenFile);
      const modalBox = document.querySelector('#modal-root .modal-box');
      if (modalBox) modalBox.classList.add('modal-xl');

      let sent = false;
      activeLocalMsgListener = (ev) => {
        if (ev.data && ev.data.type === 'ONEHUB_PLAYER_READY' && !sent && frame.contentWindow) {
          sent = true;
          frame.contentWindow.postMessage({
            type: 'ONEHUB_LOAD_SB3',
            blobUrl: activeLocalBlobUrl,
            config: {
              id: 'local_preview',
              title: chosenFile.name.replace(/\.sb3$/i, ''),
              width: 800,
              height: 450,
              fps: 60,
              interpolation: true,
              hq: true,
              autoplay: true,
              username: API.currentUser ? API.currentUser.displayName : 'OneHubPlayer'
            }
          }, '*');
        }
      };
      window.addEventListener('message', activeLocalMsgListener);
      const qs = new URLSearchParams({
        title: chosenFile.name.replace(/\.sb3$/i, ''),
        autoplay: '1',
        username: API.currentUser ? API.currentUser.displayName : 'OneHubPlayer'
      });
      frame.src = `./player/index.html?${qs.toString()}`;
      document.getElementById('btn-local-fs').onclick = () => {
        if (frame.requestFullscreen) frame.requestFullscreen();
      };
    });

    document.getElementById('btn-local-edit-ide').addEventListener('click', async () => {
      if (!chosenFile) return;
      try {
        await API.saveLocalOpenSb3(chosenFile, { title: chosenFile.name.replace(/\.sb3$/i, '') });
        Modal.close();
        window.location.href = './editor/?localOpen=1';
      } catch (err) {
        toast('打开失败: ' + err.message, 'error');
      }
    });
  }

  // --- Custom .com Domain Setup Modal ---
  function openCustomDomainGuide() {
    const dnsRecords = '185.199.108.153\n185.199.109.153\n185.199.110.153\n185.199.111.153';
    Modal.info({
      title: '自定义 .com 域名一键绑定指引',
      confirmText: '完成',
      html: `
        <p class="one-modal-msg">OneHub 已内置 <code>public/CNAME.example</code> 与相对路径适配，可直接无缝绑定任意 <code>.com</code> 自定义域名（如 <code>onehub.example.com</code> 或 <code>www.yourdomain.com</code>）：</p>
        <div class="form-field">
          <label>步骤 1：在域名服务商处添加 DNS 解析</label>
          <div style="font-size:12.5px;color:var(--text-secondary);background:var(--surface-2);padding:10px 12px;border-radius:8px;border:1px solid var(--border);line-height:1.7;">
            <div>• 子域名（如 <code>www</code>）：添加 <strong>CNAME</strong> 记录指向 <code>onegame111.github.io</code></div>
            <div>• 根域名（<code>@</code>）：添加 4 条 <strong>A 记录</strong>：<code>185.199.108.153</code> ~ <code>111.153</code></div>
          </div>
        </div>
        <div class="form-field">
          <label>步骤 2：在仓库 <code>public/CNAME</code> 写入你的域名</label>
          <div style="display:flex;gap:8px;">
            <input type="text" id="domain-preview-inp" value="www.onehub.com" placeholder="输入你的 .com 域名">
            <button type="button" class="btn btn-sm" id="btn-copy-dns">复制 A 记录</button>
          </div>
        </div>
        <div style="font-size:12.5px;color:var(--text-muted);">然后在 GitHub 仓库 Settings → Pages → Custom domain 填入相同域名并勾选 Enforce HTTPS；自托管 Node.js 服务器直接反代至 3456 端口（含 <code>/mmo</code> WebSocket Upgrade）即可。</div>
      `
    });
    const copyBtn = document.getElementById('btn-copy-dns');
    if (copyBtn) {
      copyBtn.addEventListener('click', async () => {
        if (await copyText(dnsRecords)) toast('GitHub Pages 4 条 A 记录已复制', 'success');
      });
    }
  }

  // --- Shared Card Component ---
  function renderProjectCard(p) {
    return `
      <article class="project-card">
        <a class="card-thumb" href="#/project/${encodeURIComponent(p.id)}">
          <img src="${esc(p.cover)}" alt="${esc(p.title)}" loading="lazy">
          <div class="thumb-badges">
            <div style="display:flex;gap:5px;align-items:center;">
              <span class="thumb-chip">${esc(p.category)}</span>
              ${p.allowRemix ? '<span class="thumb-chip is-opensource">开源</span>' : ''}
            </div>
            <span class="thumb-chip">${p.width}×${p.height} · ${formatBytes(p.sb3Size)}</span>
          </div>
          <div class="thumb-play">
            <span class="thumb-play-circle">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z"/></svg>
            </span>
          </div>
        </a>
        <div class="card-body">
          <a class="card-title" href="#/project/${encodeURIComponent(p.id)}" title="${esc(p.title)}">${esc(p.title)}</a>
          <div class="card-meta">
            <a class="card-author" href="#/user/${encodeURIComponent(p.author.id)}">
              <img src="${esc(p.author.avatar)}" alt="${esc(p.author.displayName)}">
              <span>${esc(p.author.displayName)}</span>
            </a>
            <div class="card-stats">
              <span title="播放次数">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="6 4 20 12 6 20 6 4"/></svg>
                ${formatNum(p.views)}
              </span>
              <span title="点赞数">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="${p.liked ? 'var(--like)' : 'none'}" stroke="${p.liked ? 'var(--like)' : 'currentColor'}" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                ${formatNum(p.likesCount)}
              </span>
            </div>
          </div>
        </div>
      </article>
    `;
  }

  // --- View 1: Home Discovery ---
  async function renderHome() {
    setActiveNav('home');
    const data = await API.getProjects({ q: state.q, category: state.category, sort: state.sort });
    const allRes = state.category === '全部' && !state.q ? data : await API.getProjects({ sort: 'hot' });
    const heroSlides = (allRes.projects || []).filter((p) => p.featured).slice(0, 3);
    const slides = heroSlides.length ? heroSlides : (allRes.projects || []).slice(0, 2);
    if (state.heroIndex >= slides.length) state.heroIndex = 0;

    const currentSlide = slides[state.heroIndex];

    appRoot.innerHTML = `
      ${!state.q && currentSlide ? `
        <section class="hero-grid">
          <div class="hero-carousel" id="hero-carousel">
            <img class="hero-slide-bg" id="hero-bg" src="${esc(currentSlide.cover)}" alt="${esc(currentSlide.title)}">
            <div class="hero-scrim"></div>
            <div class="hero-content" id="hero-content">
              <span class="hero-tag">精选推荐 · ${esc(currentSlide.category)}${currentSlide.allowRemix ? ' · 开源' : ''}</span>
              <h1>${esc(currentSlide.title)}</h1>
              <p>${esc(currentSlide.summary || currentSlide.description.slice(0, 110))}</p>
              <div class="hero-actions">
                <a href="#/project/${encodeURIComponent(currentSlide.id)}" class="btn btn-primary">立即在线游玩</a>
                <a href="#/user/${encodeURIComponent(currentSlide.author.id)}" class="btn" style="background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.28);color:#fff;">
                  作者：${esc(currentSlide.author.displayName)}
                </a>
              </div>
            </div>
            ${slides.length > 1 ? `
              <div class="hero-dots" id="hero-dots">
                ${slides.map((_, i) => `<button type="button" class="hero-dot ${i === state.heroIndex ? 'active' : ''}" data-slide="${i}" aria-label="切换推荐 ${i + 1}"></button>`).join('')}
              </div>
            ` : ''}
          </div>
          <div class="hero-side">
            <a href="./editor/" class="quick-card">
              <div>
                <h3>OneHub IDE 创作中心</h3>
                <p>内置联机 2.0、One 社区扩展（云存档/排行榜/成就）与实时自动防丢保存，秒开创作。</p>
              </div>
              <div class="quick-card-foot">
                <span>立即打开 OneHub IDE</span>
                <span>→</span>
              </div>
            </a>
            <a href="#/publish" class="quick-card">
              <div>
                <h3>发布你的 .sb3 作品</h3>
                <p>支持不限大小分片流式上传、自由控制开源改编权限与版本更新日志。</p>
              </div>
              <div class="quick-card-foot">
                <span>前往发布 Studio</span>
                <span>→</span>
              </div>
            </a>
          </div>
        </section>
      ` : ''}

      ${state.q ? `
        <div class="active-search-bar">
          <span>搜索关键词：“${esc(state.q)}” — 共找到 ${data.projects.length} 个作品</span>
          <button type="button" class="btn btn-sm" id="btn-clear-search">清除搜索</button>
        </div>
      ` : ''}

      <section class="filter-bar">
        <div class="category-pills" id="category-pills">
          ${CATEGORIES.map((cat) => `
            <button type="button" class="pill ${state.category === cat ? 'active' : ''}" data-cat="${esc(cat)}">
              ${CATEGORY_ICONS[cat] || ''}
              <span>${esc(cat)}</span>
            </button>
          `).join('')}
        </div>
        <div class="sort-group">
          <select class="sort-select" id="sort-select" aria-label="排序方式">
            <option value="hot" ${state.sort === 'hot' ? 'selected' : ''}>最热推荐</option>
            <option value="new" ${state.sort === 'new' ? 'selected' : ''}>最新发布</option>
            <option value="favorites" ${state.sort === 'favorites' ? 'selected' : ''}>最多收藏</option>
            <option value="views" ${state.sort === 'views' ? 'selected' : ''}>最多播放</option>
          </select>
        </div>
      </section>

      ${data.projects.length ? `
        <section class="projects-grid">
          ${data.projects.map(renderProjectCard).join('')}
        </section>
      ` : emptyStateHtml('暂无符合条件的作品', '换个关键词试试，或者成为第一个在此分类发布作品的创作者。', '<a href="#/publish" class="btn btn-primary">发布新作品</a>')}
    `;

    document.querySelectorAll('#category-pills .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.category = btn.dataset.cat;
        renderHome();
      });
    });
    document.getElementById('sort-select').addEventListener('change', (e) => {
      state.sort = e.target.value;
      renderHome();
    });
    const clearBtn = document.getElementById('btn-clear-search');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        state.q = '';
        searchInput.value = '';
        renderHome();
      });
    }

    if (slides.length > 1 && !state.q) {
      const switchSlide = (idx) => {
        state.heroIndex = idx % slides.length;
        const s = slides[state.heroIndex];
        const bg = document.getElementById('hero-bg');
        const content = document.getElementById('hero-content');
        if (!bg || !content) return;
        bg.src = s.cover;
        bg.alt = s.title;
        content.innerHTML = `
          <span class="hero-tag">精选推荐 · ${esc(s.category)}${s.allowRemix ? ' · 开源' : ''}</span>
          <h1>${esc(s.title)}</h1>
          <p>${esc(s.summary || s.description.slice(0, 110))}</p>
          <div class="hero-actions">
            <a href="#/project/${encodeURIComponent(s.id)}" class="btn btn-primary">立即在线游玩</a>
            <a href="#/user/${encodeURIComponent(s.author.id)}" class="btn" style="background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.28);color:#fff;">
              作者：${esc(s.author.displayName)}
            </a>
          </div>
        `;
        document.querySelectorAll('#hero-dots .hero-dot').forEach((d, i) => d.classList.toggle('active', i === state.heroIndex));
      };
      document.querySelectorAll('#hero-dots .hero-dot').forEach((dot) => {
        dot.addEventListener('click', () => switchSlide(Number(dot.dataset.slide)));
      });
      const timer = setInterval(() => switchSlide(state.heroIndex + 1), 6500);
      state.activeCleanup = () => clearInterval(timer);
    }
  }

  // --- Author Edit Project / Push New Version Modal ---
  function openProjectEditModal(project, onUpdated) {
    let newSb3File = null;
    Modal.open(`
      <div class="modal-box modal-lg" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>编辑作品设置 / 发布新版本</h3>
          <button class="icon-btn" data-close-modal type="button">✕</button>
        </div>
        <form id="edit-project-form">
          <div class="modal-body">
            <div class="remix-toggle-card">
              <div>
                <strong>允许开源改编 / 查看源码</strong>
                <span>开启后，社区玩家可在 OneHub IDE 中改编本作品并下载 .sb3 源码</span>
              </div>
              <label class="one-switch">
                <input type="checkbox" name="allowRemix" id="edit-allow-remix" ${project.allowRemix ? 'checked' : ''}>
                <span class="one-switch-slider"></span>
              </label>
            </div>

            <div class="form-grid" style="margin-top:4px;">
              <div class="form-field full">
                <label>作品标题 *</label>
                <input type="text" name="title" required value="${esc(project.title)}" maxlength="80">
              </div>
              <div class="form-field">
                <label>分类</label>
                <select name="category">
                  ${CATEGORIES.filter((c) => c !== '全部').map((c) => `<option value="${esc(c)}" ${project.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
                </select>
              </div>
              <div class="form-field">
                <label>标签（空格分隔）</label>
                <input type="text" name="tags" value="${esc((project.tags || []).join(' '))}">
              </div>
              <div class="form-field full">
                <label>作品介绍</label>
                <textarea name="description" rows="3" maxlength="4000">${esc(project.description || '')}</textarea>
              </div>
              <div class="form-field">
                <label>新版本号（可选）</label>
                <input type="text" name="version" placeholder="例如 v1.2（当前 ${esc(project.version || 'v1.0')}）" maxlength="24">
              </div>
              <div class="form-field">
                <label>上传新版本 .sb3（可选，不限大小）</label>
                <label class="btn btn-sm" style="cursor:pointer;justify-content:center;">
                  <span id="edit-sb3-label">选择新的 .sb3 文件</span>
                  <input type="file" id="edit-sb3-input" accept=".sb3,.zip" hidden>
                </label>
              </div>
              <div class="form-field full">
                <label>本次版本更新日志（可选）</label>
                <textarea name="versionNote" rows="2" maxlength="400" placeholder="例如：修复卡顿问题，新增排行榜成就..."></textarea>
              </div>
            </div>
            <div id="edit-upload-prog" style="font-size:12.5px;color:var(--primary);display:none;"></div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn" data-close-modal>取消</button>
            <button type="submit" class="btn btn-primary" id="btn-save-project-edit">保存更新</button>
          </div>
        </form>
      </div>
    `);

    document.getElementById('edit-sb3-input').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      newSb3File = f;
      document.getElementById('edit-sb3-label').textContent = `${f.name} (${formatBytes(f.size)})`;
    });

    document.getElementById('edit-project-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const saveBtn = document.getElementById('btn-save-project-edit');
      const progEl = document.getElementById('edit-upload-prog');
      saveBtn.disabled = true;
      try {
        let uploadPatch = {};
        if (newSb3File) {
          progEl.style.display = 'block';
          const up = await API.uploadSb3(newSb3File, (p) => {
            progEl.textContent = `${p.stage} (${p.percent}%)`;
          });
          uploadPatch = { uploadFileId: up.fileId, sb3Name: up.originalName, sb3Size: up.size };
        }
        const tags = String(fd.get('tags') || '').split(/[\s,，]+/).map((t) => t.trim()).filter(Boolean).slice(0, 6);
        await API.updateProject(project.id, Object.assign({
          title: fd.get('title'),
          category: fd.get('category'),
          tags,
          description: fd.get('description'),
          allowRemix: document.getElementById('edit-allow-remix').checked,
          version: String(fd.get('version') || '').trim(),
          versionNote: String(fd.get('versionNote') || '').trim()
        }, uploadPatch));
        Modal.close();
        toast('作品设置与版本已更新！', 'success');
        if (onUpdated) onUpdated();
      } catch (err) {
        toast(err.message, 'error');
        saveBtn.disabled = false;
      }
    });
  }

  // --- View 2: Project Detail & TurboWarp Stage ---
  async function renderProjectDetail(projectId) {
    setActiveNav('');
    let project;
    try {
      project = await API.getProject(projectId);
    } catch (err) {
      appRoot.innerHTML = emptyStateHtml('未找到该作品', err.message, '<a href="#/" class="btn btn-primary">返回发现页</a>');
      return;
    }

    API.syncProjectContext(project);

    const [commentsData, relatedData, lbData, achData] = await Promise.all([
      API.getComments(projectId),
      API.getProjects({ sort: 'hot' }),
      API.getLeaderboard(projectId).catch(() => ({ board: '默认榜', boards: ['默认榜'], entries: [] })),
      API.getAchievements(projectId).catch(() => ({ definitions: [], myUnlocks: [] }))
    ]);
    const related = (relatedData.projects || []).filter((p) => p.id !== project.id).slice(0, 4);

    const ratio = project.width / Math.max(1, project.height);
    let viewportClass = 'ratio-wide';
    if (ratio < 0.85) viewportClass = 'ratio-portrait';
    else if (ratio < 1.45) viewportClass = 'ratio-tablet';

    let iframeSrc = '';
    const isSb3Player = project.playMode === 'sb3';
    if (isSb3Player) {
      const qs = new URLSearchParams({
        projectId: project.id,
        title: project.title,
        authorName: project.author.displayName,
        authorUid: project.authorUid || project.author.uid || '',
        width: String(project.width),
        height: String(project.height),
        fps: String(project.fps),
        interp: project.interpolation ? '1' : '0',
        hq: project.hq ? '1' : '0',
        autoplay: '1',
        username: API.currentUser ? API.currentUser.displayName : 'OneHubPlayer'
      });
      if (API.mode === 'server' && project.sb3Url) {
        const playSrc = project.playToken
          ? `${project.sb3Url}?mode=play&playToken=${encodeURIComponent(project.playToken)}`
          : project.sb3Url;
        qs.set('src', playSrc);
      }
      iframeSrc = `./player/index.html?${qs.toString()}`;
    } else {
      iframeSrc = project.playUrl;
    }

    const isSelfAuthor = Boolean(
      API.currentUser &&
      (API.currentUser.id === project.author.id || (project.authorUid && String(API.currentUser.uid) === String(project.authorUid)))
    );
    const canShowSource = Boolean(project.allowRemix === true || isSelfAuthor);

    appRoot.innerHTML = `
      <div class="breadcrumb">
        <a href="#/">发现</a>
        <span>/</span>
        <span>${esc(project.category)}</span>
        <span>/</span>
        <strong style="color:var(--text);">${esc(project.title)}</strong>
      </div>

      <div class="detail-layout">
        <div class="detail-main">
          <section class="stage-card">
            <div class="stage-toolbar">
              <div class="stage-controls">
                <button type="button" class="stage-btn" id="btn-stage-restart" title="点击绿旗重新启动">
                  <svg width="14" height="14" viewBox="0 0 16 17" fill="#22c55e"><path d="M1 2a6 6 0 017 0 6 6 0 007 0v9a6 6 0 01-7 0 6 6 0 00-7 0z"/><path d="M1 16V1" stroke="#16a34a" stroke-width="1.6"/></svg>
                  运行 / 重开
                </button>
                ${isSb3Player ? `
                  <button type="button" class="stage-btn" id="btn-stage-stop" title="停止运行">
                    <svg width="12" height="12" viewBox="0 0 14 14" fill="#ef4444"><rect width="14" height="14" rx="2.5"/></svg>
                    停止
                  </button>
                  <button type="button" class="stage-btn" id="btn-stage-turbo" title="切换加速模式">加速</button>
                ` : ''}
                <button type="button" class="stage-btn" id="btn-stage-fullscreen" title="全屏游玩">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>
                  全屏
                </button>
              </div>
              <div class="stage-badges">
                <span class="spec-pill">${esc(project.version || 'v1.0')}</span>
                <span class="spec-pill">${project.width}×${project.height}</span>
                <span class="spec-pill">${project.fps}FPS</span>
                ${project.interpolation ? '<span class="spec-pill">补帧</span>' : ''}
                ${project.hq ? '<span class="spec-pill">高清画笔</span>' : ''}
                ${project.allowRemix ? '<span class="spec-pill" style="color:var(--success);border-color:rgba(16,185,129,0.4);">开源</span>' : ''}
              </div>
            </div>

            <div class="stage-viewport ${viewportClass}" id="stage-viewport">
              <div class="stage-frame-wrap">
                <iframe
                  id="stage-iframe"
                  class="stage-iframe"
                  src="${esc(iframeSrc)}"
                  allow="fullscreen; autoplay; clipboard-read; clipboard-write; microphone; camera; pointer-lock"
                  allowfullscreen
                  title="${esc(project.title)}"
                ></iframe>
              </div>
            </div>

            <div class="detail-header">
              <div class="detail-title-row">
                <div>
                  <h1>${esc(project.title)}</h1>
                  <div class="detail-submeta">
                    <span>播放 ${formatNum(project.views)}</span>
                    <span>大小 ${formatBytes(project.sb3Size)}</span>
                    <span>版本 ${esc(project.version || 'v1.0')}</span>
                    <span>更新于 ${timeAgo(project.updatedAt || project.createdAt)}</span>
                  </div>
                </div>
                ${isSelfAuthor ? `
                  <button type="button" class="btn btn-sm" id="btn-edit-project">⚙ 编辑设置 / 更新版本</button>
                ` : ''}
              </div>

              <div class="action-bar">
                <button type="button" class="action-btn ${project.liked ? 'liked' : ''}" id="btn-like">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="${project.liked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                  <span>点赞</span>
                  <strong id="like-count">${project.likesCount}</strong>
                </button>

                <button type="button" class="action-btn ${project.myCoinsOnProject > 0 ? 'coined' : ''}" id="btn-coin" title="投 One 币支持作者">
                  <span>🪙 投 One 币</span>
                  <strong id="coin-count">${project.coinsCount || 0}</strong>
                </button>

                <button type="button" class="action-btn ${project.favorited ? 'favorited' : ''}" id="btn-fav">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="${project.favorited ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                  <span>收藏</span>
                  <strong id="fav-count">${project.favoritesCount}</strong>
                </button>

                <button type="button" class="action-btn" id="btn-share">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                  <span>转发 / 嵌入</span>
                  <strong id="share-count">${project.sharesCount}</strong>
                </button>

                <div class="action-spacer"></div>

                ${canShowSource ? `
                  ${project.hasSb3 ? `<button type="button" class="btn btn-sm" id="btn-download-sb3">下载 .sb3 源码</button>` : ''}
                  <a href="./editor/?projectId=${encodeURIComponent(project.id)}" class="btn btn-sm btn-primary" id="btn-remix">在编辑器中改编 / 查看代码</a>
                ` : `
                  <span class="closed-source-pill" id="closed-source-hint" title="作者未开启开源改编权限">🔒 作者未开放源码</span>
                `}

                ${project.canDelete ? `
                  <button type="button" class="btn btn-sm btn-danger" id="btn-delete-project">删除</button>
                ` : ''}
              </div>
            </div>
          </section>

          <section class="detail-section">
            <h2>作品介绍</h2>
            <p class="project-desc">${esc(project.description || project.summary || '创作者暂未填写详细介绍。')}</p>
            ${project.tags && project.tags.length ? `
              <div class="tag-list">
                ${project.tags.map((t) => `<span class="tag-chip"># ${esc(t)}</span>`).join('')}
              </div>
            ` : ''}
            ${project.changelog && project.changelog.length ? `
              <div class="changelog-list">
                <strong style="font-size:13.5px;">版本更新日志</strong>
                ${project.changelog.slice(0, 6).map((log) => `
                  <div class="changelog-item">
                    <span class="changelog-ver">${esc(log.version)}</span>
                    <div>
                      <div>${esc(log.note)}</div>
                      <small style="color:var(--text-muted);">${timeAgo(log.createdAt)}</small>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </section>

          <section class="detail-section" id="achievements-section">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
              <h2 style="margin:0;">🏆 作品成就墙</h2>
              <span style="font-size:12px;color:var(--text-muted);">由 One 社区扩展实时联动</span>
            </div>
            <div id="achievements-wall"></div>
          </section>

          <section class="detail-section" id="comments-section">
            <h2>评论区 (<span id="comments-total">${commentsData.total}</span>)</h2>
            <form class="comment-form" id="root-comment-form">
              <textarea id="root-comment-input" placeholder="${API.currentUser ? '写下你对这个作品的想法或建议...' : '登录后即可发表评论与回复...'}" maxlength="1000"></textarea>
              <div class="comment-form-foot">
                <span style="font-size:12px;color:var(--text-muted);">友善交流，支持楼中楼回复与评论点赞</span>
                <button type="submit" class="btn btn-primary btn-sm">发表评论</button>
              </div>
            </form>
            <div id="comments-list"></div>
          </section>
        </div>

        <aside class="detail-side">
          <div class="side-card">
            <div class="author-box">
              <a href="#/user/${encodeURIComponent(project.author.id)}">
                <img src="${esc(project.author.avatar)}" alt="${esc(project.author.displayName)}">
              </a>
              <div style="min-width:0;">
                <div class="author-name-row">
                  <a href="#/user/${encodeURIComponent(project.author.id)}"><strong>${esc(project.author.displayName)}</strong></a>
                  ${project.author.badge ? `<span class="badge-chip">${esc(project.author.badge)}</span>` : ''}
                </div>
                <div style="font-size:12px;color:var(--text-muted);display:flex;gap:8px;align-items:center;margin-top:2px;">
                  ${project.author.uid ? `<span>UID ${esc(project.author.uid)}</span>` : ''}
                  <span>粉丝 <strong id="author-followers-count" style="color:var(--text);">${project.author.followersCount}</strong></span>
                </div>
              </div>
            </div>
            <p class="author-bio">${esc(project.author.bio || '这位创作者还没有填写简介。')}</p>
            <div class="author-card-actions">
              ${!isSelfAuthor ? `
                <button type="button" class="btn ${project.author.isFollowing ? '' : 'btn-primary'} btn-sm" id="btn-follow-author">
                  ${project.author.isFollowing ? '已关注' : '+ 关注作者'}
                </button>
              ` : ''}
              <a href="#/user/${encodeURIComponent(project.author.id)}" class="btn btn-sm">查看主页</a>
            </div>
          </div>

          <div class="side-card" id="leaderboard-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;">
              <h3 style="margin:0;font-size:15px;">🏅 实时排行榜</h3>
              <select id="lb-board-select" class="sort-select" style="height:28px;font-size:12px;padding:0 8px;"></select>
            </div>
            <div id="leaderboard-list" class="lb-list"></div>
          </div>

          <div class="side-card">
            <h3 style="margin:0 0 12px;font-size:15px;">社区更多作品</h3>
            ${related.map((item) => `
              <a class="related-item" href="#/project/${encodeURIComponent(item.id)}">
                <img src="${esc(item.cover)}" alt="${esc(item.title)}">
                <div class="related-info">
                  <strong>${esc(item.title)}</strong>
                  <span>${esc(item.author.displayName)} · ${formatNum(item.views)} 播放</span>
                </div>
              </a>
            `).join('')}
          </div>
        </aside>
      </div>
    `;

    const iframe = document.getElementById('stage-iframe');
    const viewport = document.getElementById('stage-viewport');
    let blobUrlToRevoke = null;
    let turboEnabled = false;
    let sentSb3ToPlayer = false;

    // Render Leaderboard Panel
    const lbSelect = document.getElementById('lb-board-select');
    const lbListEl = document.getElementById('leaderboard-list');
    function drawLeaderboard(res) {
      const boards = (res && res.boards && res.boards.length) ? res.boards : ['默认榜'];
      const curBoard = (res && res.board) || boards[0];
      lbSelect.innerHTML = boards.map((b) => `<option value="${esc(b)}" ${b === curBoard ? 'selected' : ''}>${esc(b)}</option>`).join('');
      const entries = (res && res.entries) || [];
      if (!entries.length) {
        lbListEl.innerHTML = `<div style="font-size:12.5px;color:var(--text-muted);text-align:center;padding:16px 0;">暂无上榜记录，游玩使用「One 社区扩展」积木即可自动上榜</div>`;
        return;
      }
      lbListEl.innerHTML = entries.slice(0, 10).map((e, idx) => `
        <div class="lb-row">
          <span class="lb-rank ${idx < 3 ? 'r' + (idx + 1) : ''}">${idx + 1}</span>
          <img src="${esc(e.avatar || './assets/avatars/default.svg')}" alt="${esc(e.displayName)}">
          <div class="lb-user">
            <strong>${esc(e.displayName)}</strong>
            <small>UID ${esc(e.uid)}</small>
          </div>
          <span class="lb-score">${formatNum(e.score)}</span>
        </div>
      `).join('');
    }
    drawLeaderboard(lbData);
    lbSelect.addEventListener('change', async () => {
      const fresh = await API.getLeaderboard(project.id, lbSelect.value).catch(() => null);
      if (fresh) drawLeaderboard(fresh);
    });

    // Render Achievement Wall Panel
    const achWallEl = document.getElementById('achievements-wall');
    function drawAchievements(res) {
      const defs = (res && res.definitions) || [];
      if (!defs.length) {
        achWallEl.innerHTML = `<div style="font-size:13px;color:var(--text-muted);text-align:center;padding:16px 0;">该作品暂未解锁成就，创作者可使用「One 社区扩展」解锁成就积木点亮此墙。</div>`;
        return;
      }
      achWallEl.innerHTML = `
        <div class="ach-grid">
          ${defs.map((d) => `
            <div class="ach-card ${d.unlocked ? 'unlocked' : ''}">
              <div class="ach-icon">${d.unlocked ? '★' : '🔒'}</div>
              <div class="ach-info">
                <strong>${esc(d.title || d.id)}</strong>
                <small>${d.unlocked ? '你已解锁' : '待解锁'} · ${d.unlockedByCount || 0} 人达成</small>
              </div>
            </div>
          `).join('')}
        </div>
      `;
    }
    drawAchievements(achData);

    // Push context to iframe & listen for player/extension events
    const pushContextToPlayer = () => {
      if (!iframe || !iframe.contentWindow) return;
      try {
        iframe.contentWindow.postMessage({
          type: 'ONEHUB_CONTEXT_UPDATE',
          user: API.currentUser,
          project: {
            id: project.id,
            title: project.title,
            authorName: project.author.displayName,
            authorUid: project.authorUid || project.author.uid || '',
            likesCount: project.likesCount,
            favoritesCount: project.favoritesCount,
            views: project.views
          }
        }, '*');
      } catch (_) {}
    };

    const onMessage = async (ev) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'ONEHUB_PLAYER_READY') {
        pushContextToPlayer();
        if (isSb3Player && API.mode === 'static' && !sentSb3ToPlayer) {
          sentSb3ToPlayer = true;
          try {
            const blob = await API.getSb3Blob(project);
            if (!blob) {
              toast('未能从本地 IndexedDB 读取该 .sb3 文件', 'error');
              return;
            }
            blobUrlToRevoke = URL.createObjectURL(blob);
            iframe.contentWindow.postMessage({
              type: 'ONEHUB_LOAD_SB3',
              blobUrl: blobUrlToRevoke,
              config: {
                id: project.id,
                title: project.title,
                width: project.width,
                height: project.height,
                fps: project.fps,
                interpolation: project.interpolation,
                hq: project.hq,
                autoplay: true,
                username: API.currentUser ? API.currentUser.displayName : 'OneHubPlayer'
              }
            }, '*');
          } catch (err) {
            toast('加载本地 .sb3 失败: ' + err.message, 'error');
          }
        }
      } else if (ev.data.type === 'ONEHUB_LEADERBOARD_UPDATED' && ev.data.projectId === project.id) {
        const fresh = await API.getLeaderboard(project.id, ev.data.board || '').catch(() => null);
        if (fresh) drawLeaderboard(fresh);
      } else if (ev.data.type === 'ONEHUB_ACHIEVEMENT_UNLOCKED' && ev.data.projectId === project.id) {
        if (ev.data.newlyUnlocked) Toast.achievement(ev.data.title || ev.data.achievementId);
        const fresh = await API.getAchievements(project.id).catch(() => null);
        if (fresh) drawAchievements(fresh);
      }
    };
    window.addEventListener('message', onMessage);

    state.activeCleanup = () => {
      window.removeEventListener('message', onMessage);
      if (blobUrlToRevoke) {
        URL.revokeObjectURL(blobUrlToRevoke);
        blobUrlToRevoke = null;
      }
    };

    // Stage controls
    document.getElementById('btn-stage-restart').addEventListener('click', () => {
      if (isSb3Player && iframe.contentWindow) {
        iframe.contentWindow.postMessage({ type: 'ONEHUB_GREEN_FLAG' }, '*');
      } else {
        iframe.src = iframe.src;
      }
    });
    const stopBtn = document.getElementById('btn-stage-stop');
    if (stopBtn) {
      stopBtn.addEventListener('click', () => {
        iframe.contentWindow && iframe.contentWindow.postMessage({ type: 'ONEHUB_STOP_ALL' }, '*');
      });
    }
    const turboBtn = document.getElementById('btn-stage-turbo');
    if (turboBtn) {
      turboBtn.addEventListener('click', () => {
        turboEnabled = !turboEnabled;
        turboBtn.classList.toggle('active', turboEnabled);
        iframe.contentWindow && iframe.contentWindow.postMessage({ type: 'ONEHUB_SET_TURBO', value: turboEnabled }, '*');
      });
    }
    document.getElementById('btn-stage-fullscreen').addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen && document.exitFullscreen();
      else if (viewport.requestFullscreen) viewport.requestFullscreen();
      else if (iframe.requestFullscreen) iframe.requestFullscreen();
    });

    // Author Edit / Version Update
    const editProjBtn = document.getElementById('btn-edit-project');
    if (editProjBtn) {
      editProjBtn.addEventListener('click', () => openProjectEditModal(project, () => renderProjectDetail(project.id)));
    }

    // Like
    const likeBtn = document.getElementById('btn-like');
    likeBtn.addEventListener('click', async () => {
      if (!requireAuth('登录后即可为作品点赞')) return;
      try {
        const res = await API.toggleLike(project.id);
        likeBtn.classList.toggle('liked', res.liked);
        likeBtn.querySelector('svg').setAttribute('fill', res.liked ? 'currentColor' : 'none');
        document.getElementById('like-count').textContent = res.likesCount;
        likeBtn.classList.remove('pop');
        void likeBtn.offsetWidth;
        likeBtn.classList.add('pop');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Tip One Coins (1 or 2)
    const coinBtn = document.getElementById('btn-coin');
    coinBtn.addEventListener('click', () => {
      if (!requireAuth('登录后即可给作品投 One 币支持作者')) return;
      if (isSelfAuthor) {
        toast('不能给自己的作品投 One 币哦', 'info');
        return;
      }
      Modal.open(`
        <div class="modal-box" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>🪙 投 One 币支持《${esc(project.title)}》</h3>
            <button class="icon-btn" data-close-modal type="button">✕</button>
          </div>
          <div class="modal-body">
            <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;color:var(--text-secondary);">
              <span>当前余额：<strong style="color:#f59e0b;">${API.currentUser.coins || 0} One 币</strong></span>
              <span>每作品上限 2 枚</span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
              <button type="button" class="btn btn-lg" data-tip-coin="1" style="height:64px;flex-direction:column;gap:2px;">
                <strong>🪙 投 1 枚</strong>
                <small style="font-size:11.5px;color:var(--text-muted);">鼓励创作</small>
              </button>
              <button type="button" class="btn btn-primary btn-lg" data-tip-coin="2" style="height:64px;flex-direction:column;gap:2px;">
                <strong>🪙🪙 投 2 枚</strong>
                <small style="font-size:11.5px;opacity:0.9;">超级赞赏</small>
              </button>
            </div>
          </div>
        </div>
      `);
      document.querySelectorAll('[data-tip-coin]').forEach((b) => {
        b.addEventListener('click', async () => {
          const amt = Number(b.dataset.tipCoin);
          try {
            const res = await API.tipCoin(project.id, amt);
            document.getElementById('coin-count').textContent = res.coinsCount;
            coinBtn.classList.add('coined');
            renderNavUser();
            Modal.close();
            toast(`已投出 ${amt} 枚 One 币支持作者！剩余 ${res.userCoins} 枚`, 'success');
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });
    });

    // Favorite
    const favBtn = document.getElementById('btn-fav');
    favBtn.addEventListener('click', async () => {
      if (!requireAuth('登录后即可收藏作品到个人收藏夹')) return;
      try {
        const res = await API.toggleFavorite(project.id);
        favBtn.classList.toggle('favorited', res.favorited);
        favBtn.querySelector('svg').setAttribute('fill', res.favorited ? 'currentColor' : 'none');
        document.getElementById('fav-count').textContent = res.favoritesCount;
        toast(res.favorited ? '已加入收藏夹' : '已取消收藏', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Share / Repost + External Iframe Embed Code
    document.getElementById('btn-share').addEventListener('click', () => {
      const shareUrl = `${window.location.href.split('#')[0]}#/project/${encodeURIComponent(project.id)}`;
      const shareText = `我在 OneHub 发现了一个超棒的作品《${project.title}》，点击在线体验：${shareUrl}`;
      const absEmbedSrc = new URL(iframeSrc, window.location.href).href;
      const embedCode = `<iframe src="${absEmbedSrc}" width="${project.width}" height="${project.height}" frameborder="0" allowfullscreen allow="autoplay; fullscreen"></iframe>`;

      Modal.open(`
        <div class="modal-box modal-lg" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>转发分享 & 外站嵌入代码</h3>
            <button class="icon-btn" data-close-modal type="button">✕</button>
          </div>
          <div class="modal-body">
            <div class="form-field">
              <label>站内转发附言（可选）</label>
              <textarea id="repost-note" rows="2" placeholder="说说推荐理由，将同步展示在你的个人主页转发动态中..." maxlength="280"></textarea>
            </div>
            <div class="form-field">
              <label>专属分享链接</label>
              <div style="display:flex;gap:8px;">
                <input type="text" readonly value="${esc(shareUrl)}">
                <button type="button" class="btn btn-sm" id="btn-copy-link">复制链接</button>
              </div>
            </div>
            <div class="form-field">
              <label>嵌入外部网站 &lt;iframe&gt; 代码</label>
              <textarea id="embed-code-ta" rows="2" readonly style="font-family:ui-monospace,monospace;font-size:12px;">${esc(embedCode)}</textarea>
              <div style="display:flex;justify-content:flex-end;">
                <button type="button" class="btn btn-sm" id="btn-copy-embed">一键复制嵌入代码</button>
              </div>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn" id="btn-copy-text">复制分享文案</button>
            <button type="button" class="btn btn-primary" id="btn-confirm-repost">立即转发</button>
          </div>
        </div>
      `);

      document.getElementById('btn-copy-link').addEventListener('click', async () => {
        if (await copyText(shareUrl)) toast('链接已复制到剪贴板', 'success');
      });
      document.getElementById('btn-copy-embed').addEventListener('click', async () => {
        if (await copyText(embedCode)) toast('iframe 嵌入代码已复制', 'success');
      });
      document.getElementById('btn-copy-text').addEventListener('click', async () => {
        if (await copyText(shareText)) toast('分享文案已复制', 'success');
      });
      document.getElementById('btn-confirm-repost').addEventListener('click', async () => {
        const note = document.getElementById('repost-note').value;
        try {
          const res = await API.shareProject(project.id, note);
          document.getElementById('share-count').textContent = res.sharesCount;
          await copyText(res.shareUrl || shareUrl);
          Modal.close();
          toast(API.currentUser ? '已转发到个人动态并复制链接' : '已记录分享并复制链接', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    // Download .sb3 (Only shown when allowRemix || isSelfAuthor)
    const dlBtn = document.getElementById('btn-download-sb3');
    if (dlBtn) {
      dlBtn.addEventListener('click', async () => {
        try {
          const blob = await API.getSb3Blob(project, { forDownload: true });
          if (!blob) throw new Error('未找到 .sb3 源文件');
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = project.sb3Name || `${project.title}.sb3`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 5000);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    // Delete project (Uses OneModal.confirm — ZERO browser confirm!)
    const delBtn = document.getElementById('btn-delete-project');
    if (delBtn) {
      delBtn.addEventListener('click', async () => {
        const ok = await Modal.askConfirm({
          title: '永久删除作品',
          message: `确定永久删除作品《${project.title}》吗？删除后源码、评论与排行榜数据将一并清除且不可恢复。`,
          confirmText: '确认删除',
          cancelText: '再想想',
          danger: true
        });
        if (!ok) return;
        try {
          await API.deleteProject(project.id);
          toast('作品已删除', 'success');
          window.location.hash = '#/';
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    // Follow Author
    const followBtn = document.getElementById('btn-follow-author');
    if (followBtn) {
      followBtn.addEventListener('click', async () => {
        if (!requireAuth('登录后即可关注创作者')) return;
        try {
          const res = await API.toggleFollow(project.author.id);
          followBtn.textContent = res.following ? '已关注' : '+ 关注作者';
          followBtn.classList.toggle('btn-primary', !res.following);
          document.getElementById('author-followers-count').textContent = res.followersCount;
          toast(res.following ? `已关注 ${project.author.displayName}` : '已取消关注', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    // Comments Renderer
    const commentsListEl = document.getElementById('comments-list');
    const commentsTotalEl = document.getElementById('comments-total');

    function renderCommentItem(c, isReply = false) {
      return `
        <div class="comment-item" data-cid="${esc(c.id)}">
          <div class="comment-row">
            <a href="#/user/${encodeURIComponent(c.author.id)}">
              <img class="comment-avatar" src="${esc(c.author.avatar)}" alt="${esc(c.author.displayName)}">
            </a>
            <div class="comment-main">
              <div class="comment-head">
                <a href="#/user/${encodeURIComponent(c.author.id)}"><strong>${esc(c.author.displayName)}</strong></a>
                ${c.author.badge ? `<span class="badge-chip">${esc(c.author.badge)}</span>` : ''}
                <span class="comment-time">${timeAgo(c.createdAt)}</span>
              </div>
              <p class="comment-body">${c.replyToUser ? `<span class="reply-mention">@${esc(c.replyToUser.displayName)}</span>` : ''}${esc(c.content)}</p>
              <div class="comment-actions">
                <button type="button" class="comment-act-btn ${c.liked ? 'liked' : ''}" data-c-like="${esc(c.id)}">赞 <span>${c.likesCount}</span></button>
                <button type="button" class="comment-act-btn" data-c-reply="${esc(c.id)}" data-c-root="${esc(isReply ? c.parentId : c.id)}" data-c-user="${esc(c.author.id)}" data-c-uname="${esc(c.author.displayName)}">回复</button>
                ${c.canDelete ? `<button type="button" class="comment-act-btn" data-c-del="${esc(c.id)}" style="color:var(--danger);">删除</button>` : ''}
              </div>
              <div class="reply-slot" id="reply-slot-${esc(c.id)}"></div>
            </div>
          </div>
          ${!isReply && c.replies && c.replies.length ? `<div class="comment-replies">${c.replies.map((r) => renderCommentItem(r, true)).join('')}</div>` : ''}
        </div>
      `;
    }

    async function refreshComments() {
      const fresh = await API.getComments(project.id);
      commentsTotalEl.textContent = fresh.total;
      if (!fresh.comments.length) {
        commentsListEl.innerHTML = `<div style="text-align:center;padding:24px 0;color:var(--text-muted);">还没有评论，快来发表第一条留言吧。</div>`;
        return;
      }
      commentsListEl.innerHTML = fresh.comments.map((c) => renderCommentItem(c, false)).join('');

      commentsListEl.querySelectorAll('[data-c-like]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!requireAuth('登录后即可点赞评论')) return;
          try {
            const res = await API.toggleCommentLike(btn.dataset.cLike);
            btn.classList.toggle('liked', res.liked);
            btn.querySelector('span').textContent = res.likesCount;
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });

      commentsListEl.querySelectorAll('[data-c-del]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const ok = await Modal.askConfirm({ title: '删除评论', message: '确定删除这条评论吗？', confirmText: '删除', danger: true });
          if (!ok) return;
          try {
            await API.deleteComment(btn.dataset.cDel);
            toast('评论已删除');
            refreshComments();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      });

      commentsListEl.querySelectorAll('[data-c-reply]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (!requireAuth('登录后即可回复评论')) return;
          const slot = document.getElementById(`reply-slot-${btn.dataset.cReply}`);
          if (slot.innerHTML) { slot.innerHTML = ''; return; }
          slot.innerHTML = `
            <form class="inline-reply-box">
              <input type="text" required maxlength="1000" placeholder="回复 @${esc(btn.dataset.cUname)}...">
              <button type="submit" class="btn btn-primary btn-sm">发送</button>
            </form>
          `;
          const inp = slot.querySelector('input');
          inp.focus();
          slot.querySelector('form').addEventListener('submit', async (e) => {
            e.preventDefault();
            try {
              await API.addComment(project.id, { content: inp.value, parentId: btn.dataset.cRoot, replyToUserId: btn.dataset.cUser });
              toast('回复成功', 'success');
              refreshComments();
            } catch (err) {
              toast(err.message, 'error');
            }
          });
        });
      });
    }

    refreshComments();

    document.getElementById('root-comment-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!requireAuth('登录后即可发表评论')) return;
      const inp = document.getElementById('root-comment-input');
      const txt = inp.value.trim();
      if (!txt) { toast('请输入评论内容', 'error'); return; }
      try {
        await API.addComment(project.id, { content: txt });
        inp.value = '';
        toast('评论发表成功', 'success');
        refreshComments();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  // --- View 3: Publish Studio ---
  async function renderPublishStudio(fromIde = false) {
    setActiveNav('');
    let selectedFile = null;
    let coverDataUrl = './assets/covers/default.svg';
    let ideDraft = null;

    try { ideDraft = await API.getIdeDraft(); } catch (_) { ideDraft = null; }
    const useDraft = Boolean(ideDraft && ideDraft.blob && (fromIde || (Date.now() - (ideDraft.savedAt || 0) < 30 * 60 * 1000)));
    const draftMeta = useDraft ? (ideDraft.meta || {}) : null;

    appRoot.innerHTML = `
      <div class="studio-wrap">
        <div class="studio-head">
          <h1>发布作品到 OneHub</h1>
          <p>支持从 <strong>OneHub IDE</strong> 一键直通发布，或上传任意大小的 <code>.sb3</code> 工程文件，可自主控制是否开放开源改编权限。</p>
        </div>

        ${useDraft ? `
          <div class="ide-draft-banner" id="ide-draft-banner">
            <div>
              <strong>已从 OneHub IDE 自动导入作品：</strong>
              <span>《${esc(draftMeta.title || '未命名作品')}》 (${formatBytes(ideDraft.blob.size)} · ${draftMeta.width || 800}×${draftMeta.height || 450})</span>
            </div>
            <div style="display:flex;gap:8px;">
              <a href="./editor/" class="btn btn-sm">返回继续编辑</a>
              <button type="button" class="btn btn-sm" id="btn-discard-draft">丢弃草稿</button>
            </div>
          </div>
        ` : ''}

        ${!API.currentUser ? `
          <div class="studio-card" style="text-align:center;padding:40px 24px;">
            <img src="./assets/brand/one-logo.svg" width="44" height="44" alt="One" style="margin:0 auto 12px;">
            <h3 style="margin:0 0 8px;">请先登录创作者账号</h3>
            <p style="margin:0 0 18px;color:var(--text-muted);">${useDraft ? '你的 OneHub IDE 作品已安全暂存在本地，手机号验证码登录后将自动填充表单一键发布！' : '手机号验证码 5 秒注册即获永久 6 位固定 UID，立即上传不限大小 .sb3 作品。'}</p>
            <button type="button" class="btn btn-primary" id="btn-studio-login">手机号登录 / 注册</button>
          </div>
        ` : `
          <form class="studio-card" id="publish-form">
            <div class="dropzone" id="sb3-dropzone">
              <div class="dropzone-icon">
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="17 8 12 3 7 8"/>
                  <line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
              </div>
              <h3>${useDraft ? '已自动载入 OneHub IDE 导出的 .sb3（点击可替换为其他文件）' : '拖拽 .sb3 文件到这里，或点击选择文件'}</h3>
              <p>支持 OneHub IDE / TurboWarp / Scratch 3.0 工程文件</p>
              <span class="unlimited-pill">
                ${API.mode === 'server' ? '不限制文件大小 · 分片流式上传 (每片 2MB)' : '不限制文件大小 · 浏览器 IndexedDB 无限存储'}
              </span>
              <input type="file" id="sb3-file-input" accept=".sb3,.zip" hidden>
            </div>

            <div class="upload-status-box" id="upload-status-box" style="display:none;">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
                <strong id="file-info-name">未选择文件</strong>
                <span id="file-info-size" style="font-size:12.5px;color:var(--text-muted);"></span>
              </div>
              <div class="upload-bar-track"><div class="upload-bar-fill" id="upload-bar-fill"></div></div>
              <div id="upload-stage-text" style="font-size:12.5px;color:var(--text-muted);">准备就绪</div>
            </div>

            <div class="form-grid">
              <div class="form-field full">
                <div class="remix-toggle-card">
                  <div>
                    <strong>允许开源改编 / 查看源码</strong>
                    <span>默认关闭以保护你的作品版权；开启后作品卡片将标注「开源」徽章，并允许他人在编辑器中查看代码或下载 .sb3。</span>
                  </div>
                  <label class="one-switch">
                    <input type="checkbox" name="allowRemix" id="pub-allow-remix">
                    <span class="one-switch-slider"></span>
                  </label>
                </div>
              </div>

              <div class="form-field full">
                <label>作品标题 *</label>
                <input type="text" name="title" id="pub-title" required maxlength="80" placeholder="给你的作品起一个清晰响亮的名字">
              </div>

              <div class="form-field">
                <label>分类</label>
                <select name="category" id="pub-category">
                  ${CATEGORIES.filter((c) => c !== '全部').map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
                </select>
              </div>

              <div class="form-field">
                <label>标签（空格或逗号分隔，最多 6 个）</label>
                <input type="text" name="tags" placeholder="例如：3D 跑酷 60FPS 联机">
              </div>

              <div class="form-field full">
                <label>封面图（16:9 推荐）</label>
                <div class="cover-picker">
                  <img class="cover-preview" id="pub-cover-preview" src="./assets/covers/default.svg" alt="封面预览">
                  <div style="display:flex;flex-direction:column;gap:8px;">
                    <div style="display:flex;gap:8px;flex-wrap:wrap;">
                      <label class="btn btn-sm" style="cursor:pointer;">
                        上传封面图
                        <input type="file" id="pub-cover-file" accept="image/*" hidden>
                      </label>
                      <button type="button" class="btn btn-sm" id="btn-gen-cover">自动生成 One 几何封面</button>
                    </div>
                    <span style="font-size:12px;color:var(--text-muted);">支持 PNG / JPG / WebP，或一键生成 One 品牌渐变封面</span>
                  </div>
                </div>
              </div>

              <div class="form-field full">
                <label>作品简介与操作说明</label>
                <textarea name="description" rows="4" maxlength="4000" placeholder="介绍作品玩法、按键操作、创作灵感..."></textarea>
              </div>

              <div class="form-field full">
                <label>舞台分辨率预设</label>
                <div class="preset-btns">
                  <button type="button" class="btn btn-sm" data-res="800x450">宽屏 800×450</button>
                  <button type="button" class="btn btn-sm" data-res="720x540">平板 720×540</button>
                  <button type="button" class="btn btn-sm" data-res="360x780">手机竖屏 360×780</button>
                  <button type="button" class="btn btn-sm" data-res="480x360">经典 480×360</button>
                </div>
              </div>

              <div class="form-field">
                <label>舞台宽度 (px)</label>
                <input type="number" name="width" id="pub-width" value="800" min="240" max="3840">
              </div>

              <div class="form-field">
                <label>舞台高度 (px)</label>
                <input type="number" name="height" id="pub-height" value="450" min="180" max="2160">
              </div>

              <div class="form-field">
                <label>运行帧率 (FPS)</label>
                <select name="fps" id="pub-fps">
                  <option value="60" selected>60 FPS（推荐）</option>
                  <option value="30">30 FPS（Scratch 默认）</option>
                  <option value="120">120 FPS（高刷）</option>
                </select>
              </div>

              <div class="form-field">
                <label>引擎增强参数</label>
                <div class="check-row">
                  <label><input type="checkbox" name="interpolation" id="pub-interp" checked> 开启补帧</label>
                  <label><input type="checkbox" name="hq" id="pub-hq" checked> 高清画笔</label>
                </div>
              </div>
            </div>

            <div style="display:flex;justify-content:flex-end;gap:12px;margin-top:24px;padding-top:18px;border-top:1px solid var(--border);">
              <a href="#/" class="btn">取消</a>
              <button type="submit" class="btn btn-primary btn-lg" id="btn-submit-publish">发布并运行作品</button>
            </div>
          </form>
        `}
      </div>
    `;

    const discardBtn = document.getElementById('btn-discard-draft');
    if (discardBtn) {
      discardBtn.addEventListener('click', async () => {
        await API.clearIdeDraft();
        toast('已清除 IDE 暂存草稿');
        window.location.hash = '#/publish';
        renderPublishStudio(false);
      });
    }

    const loginBtn = document.getElementById('btn-studio-login');
    if (loginBtn) {
      loginBtn.addEventListener('click', () => openAuthModal('sms', '手机号登录后即可发布作品', () => renderPublishStudio(fromIde)));
      return;
    }

    const dropzone = document.getElementById('sb3-dropzone');
    const fileInput = document.getElementById('sb3-file-input');
    const statusBox = document.getElementById('upload-status-box');
    const nameEl = document.getElementById('file-info-name');
    const sizeEl = document.getElementById('file-info-size');
    const barFill = document.getElementById('upload-bar-fill');
    const stageText = document.getElementById('upload-stage-text');
    const titleInput = document.getElementById('pub-title');

    function handleSelectedFile(file, sourceNote) {
      if (!file) return;
      selectedFile = file;
      statusBox.style.display = 'block';
      nameEl.textContent = file.name;
      sizeEl.textContent = formatBytes(file.size);
      barFill.style.width = '0%';
      stageText.textContent = sourceNote || '已选择文件，点击下方“发布并运行作品”开始上传';
      if (!titleInput.value.trim()) titleInput.value = file.name.replace(/\.sb3$/i, '').slice(0, 60);
    }

    if (useDraft && ideDraft && ideDraft.blob) {
      const fname = draftMeta.filename || `${draftMeta.title || 'OneHub_Project'}.sb3`;
      const draftFile = new File([ideDraft.blob], fname, { type: 'application/x.scratch.sb3' });
      if (draftMeta.title) titleInput.value = draftMeta.title;
      if (draftMeta.width) document.getElementById('pub-width').value = draftMeta.width;
      if (draftMeta.height) document.getElementById('pub-height').value = draftMeta.height;
      if (draftMeta.fps) {
        const fpsSel = document.getElementById('pub-fps');
        const fpsVal = String(draftMeta.fps);
        if ([...fpsSel.options].some((o) => o.value === fpsVal)) fpsSel.value = fpsVal;
      }
      document.getElementById('pub-interp').checked = draftMeta.interpolation !== false;
      document.getElementById('pub-hq').checked = draftMeta.hq !== false;
      if (draftMeta.coverDataUrl && draftMeta.coverDataUrl.startsWith('data:image/')) {
        coverDataUrl = draftMeta.coverDataUrl;
        document.getElementById('pub-cover-preview').src = coverDataUrl;
      }
      handleSelectedFile(draftFile, '已从 OneHub IDE 自动载入 .sb3 工程，完善信息后即可一键发布！');
    }

    dropzone.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (e) => handleSelectedFile(e.target.files && e.target.files[0]));
    dropzone.addEventListener('dragover', (e) => { e.preventDefault(); dropzone.classList.add('dragover'); });
    dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
    dropzone.addEventListener('drop', (e) => {
      e.preventDefault();
      dropzone.classList.remove('dragover');
      handleSelectedFile(e.dataTransfer.files && e.dataTransfer.files[0]);
    });

    document.querySelectorAll('[data-res]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [w, h] = btn.dataset.res.split('x');
        document.getElementById('pub-width').value = w;
        document.getElementById('pub-height').value = h;
      });
    });

    document.getElementById('pub-cover-file').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        coverDataUrl = reader.result;
        document.getElementById('pub-cover-preview').src = coverDataUrl;
      };
      reader.readAsDataURL(f);
    });

    document.getElementById('btn-gen-cover').addEventListener('click', () => {
      const title = titleInput.value.trim() || 'OneHub 作品';
      const cat = document.getElementById('pub-category').value;
      const palettes = [
        ['#0f172a', '#4f46e5', '#06b6d4'],
        ['#1e1b4b', '#6366f1', '#38bdf8'],
        ['#064e3b', '#0d9488', '#22d3ee'],
        ['#1e1b4b', '#7c3aed', '#ec4899']
      ];
      const pal = palettes[Math.floor(Math.random() * palettes.length)];
      const canvas = document.createElement('canvas');
      canvas.width = 800;
      canvas.height = 450;
      const ctx = canvas.getContext('2d');
      const grad = ctx.createLinearGradient(0, 0, 800, 450);
      grad.addColorStop(0, pal[0]);
      grad.addColorStop(0.55, pal[1]);
      grad.addColorStop(1, pal[2]);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 800, 450);

      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(650, 225, 110, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.beginPath(); ctx.arc(130, 390, 170, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(60, 118, 128, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(cat, 78, 141);

      ctx.font = 'bold 46px sans-serif';
      ctx.fillText(title.slice(0, 18), 60, 232);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '20px sans-serif';
      ctx.fillText('OneHub · One创世 60FPS', 60, 278);

      coverDataUrl = canvas.toDataURL('image/png');
      document.getElementById('pub-cover-preview').src = coverDataUrl;
      toast('已生成 One 品牌几何封面', 'success');
    });

    document.getElementById('publish-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!selectedFile) {
        toast('请先选择要上传的 .sb3 作品文件', 'error');
        return;
      }
      const submitBtn = document.getElementById('btn-submit-publish');
      submitBtn.disabled = true;
      submitBtn.textContent = '上传发布中...';

      try {
        const fd = new FormData(e.target);
        const uploaded = await API.uploadSb3(selectedFile, (prog) => {
          barFill.style.width = `${prog.percent}%`;
          stageText.textContent = `${prog.stage} (${prog.percent}%)`;
        });
        const tags = String(fd.get('tags') || '').split(/[\s,，]+/).map((t) => t.trim()).filter(Boolean).slice(0, 6);
        const created = await API.createProject({
          title: fd.get('title'),
          category: fd.get('category'),
          tags,
          description: fd.get('description'),
          summary: String(fd.get('description') || '').slice(0, 140),
          cover: coverDataUrl,
          uploadFileId: uploaded.fileId,
          sb3Name: uploaded.originalName,
          sb3Size: uploaded.size,
          width: Number(fd.get('width')) || 800,
          height: Number(fd.get('height')) || 450,
          fps: Number(fd.get('fps')) || 60,
          interpolation: fd.get('interpolation') === 'on',
          hq: fd.get('hq') === 'on',
          allowRemix: document.getElementById('pub-allow-remix').checked
        });

        if (useDraft) await API.clearIdeDraft();
        toast('作品发布成功！正在跳转运行舞台...', 'success');
        window.location.hash = `#/project/${encodeURIComponent(created.id)}`;
      } catch (err) {
        toast(err.message, 'error');
        stageText.textContent = '上传失败：' + err.message;
        submitBtn.disabled = false;
        submitBtn.textContent = '发布并运行作品';
      }
    });
  }

  // --- View 4: Create Center ---
  function renderCreateCenter() {
    setActiveNav('create');
    appRoot.innerHTML = `
      <section class="create-hero">
        <div>
          <h1>OneHub IDE 创作中心</h1>
          <p>全新 One 品牌可视化编程 IDE：内置百人联机 2.0、One 社区扩展（固定 UID/云存档/排行榜/成就）与实时自动防丢保存，秒开创作一键上线。</p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <a href="./editor/" class="btn btn-lg" style="background:#fff;color:#4338ca;border-color:#fff;">立即打开 OneHub IDE</a>
          <button type="button" class="btn btn-lg" id="btn-create-local-open" style="background:rgba(255,255,255,0.16);color:#fff;border-color:rgba(255,255,255,0.35);">本地秒开 .sb3</button>
          <a href="#/publish" class="btn btn-lg" style="background:rgba(255,255,255,0.16);color:#fff;border-color:rgba(255,255,255,0.35);">上传已有 .sb3</a>
        </div>
      </section>

      <section class="mmo-node-bar" id="mmo-node-status-card"></section>

      <h2 style="margin:0 0 14px;font-size:18px;">快速舞台模板（站内 OneHub IDE 直启）</h2>
      <section class="preset-grid">
        <div class="preset-card">
          <h3>宽屏桌面 / 3D 游戏 (800×450)</h3>
          <p>默认推荐分辨率，适合操作系统模拟、横版动作、3D FPS 与宽屏交互演示，默认开启 60FPS 与补帧。</p>
          <a href="./editor/?size=800x450&new=1" class="btn btn-primary btn-sm">以此模板启动 IDE</a>
        </div>
        <div class="preset-card">
          <h3>平板 4:3 大屏 (720×540)</h3>
          <p>黄金 4:3 平板触控比例，适合桌面应用、策略卡牌与大视野交互界面开发。</p>
          <a href="./editor/?size=720x540&new=1" class="btn btn-primary btn-sm">以此模板启动 IDE</a>
        </div>
        <div class="preset-card">
          <h3>全面屏竖屏应用 (360×780)</h3>
          <p>专为移动端触控交互、竖屏系统 UI 与手机小游戏设计的比例。</p>
          <a href="./editor/?size=360x780&new=1" class="btn btn-primary btn-sm">以此模板启动 IDE</a>
        </div>
        <div class="preset-card">
          <h3>经典 Scratch 比例 (480×360)</h3>
          <p>100% 兼容全部传统 Scratch 作品与小游戏，支持高清画笔与无限制克隆数。</p>
          <a href="./editor/?size=480x360&new=1" class="btn btn-primary btn-sm">以此模板启动 IDE</a>
        </div>
      </section>

      <section class="detail-section">
        <h2>超越共创世界的 OneHub 生态能力</h2>
        <div class="preset-grid" style="margin-bottom:0;">
          <div>
            <strong>1. One 社区扩展（云存档 / 排行榜 / 成就）</strong>
            <p style="margin:6px 0 0;color:var(--text-muted);font-size:13px;">在 IDE 扩展库第 2 位即可添加，积木直读用户固定 UID、生日、性别，并实时联动作品详情页高分榜与成就墙。</p>
          </div>
          <div>
            <strong>2. 实时自动防丢保存 & 历史快照</strong>
            <p style="margin:6px 0 0;color:var(--text-muted);font-size:13px;">积木改动 1.5s 自动静默存入 IndexedDB，刷新浏览器或意外关闭后再次打开自动恢复，保留最近 5 个历史快照。</p>
          </div>
          <div>
            <strong>3. 开源权限保护与版本更新日志</strong>
            <p style="margin:6px 0 0;color:var(--text-muted);font-size:13px;">默认保护源码防盗改，作者随时可一键开启「开源改编」或无缝推送新版本 .sb3 与更新日志。</p>
          </div>
        </div>
      </section>
    `;
    const localBtn = document.getElementById('btn-create-local-open');
    if (localBtn) localBtn.addEventListener('click', openLocalSb3Modal);
    const mmoCard = document.getElementById('mmo-node-status-card');
    if (mmoCard) {
      if (latestMmoStats) updateMmoStatusCard(mmoCard, latestMmoStats);
      refreshMmoStatusBadge();
    }
  }

  // --- View 5: User Profile ---
  async function renderUserProfile(userId, activeTab = 'projects') {
    setActiveNav('');
    let data;
    try {
      data = await API.getUserProfile(userId);
    } catch (err) {
      appRoot.innerHTML = emptyStateHtml('未找到该用户', err.message, '<a href="#/" class="btn btn-primary">返回首页</a>');
      return;
    }

    const u = data.user;
    const isSelf = API.currentUser && API.currentUser.id === u.id;

    function renderTabBody(tab) {
      if (tab === 'projects') {
        return data.projects.length
          ? `<div class="projects-grid">${data.projects.map(renderProjectCard).join('')}</div>`
          : emptyStateHtml('还没有发布任何作品', isSelf ? '点击下方按钮发布你的第一个作品吧！' : '这位创作者还没有公开作品。', isSelf ? '<a href="#/publish" class="btn btn-primary">去发布作品</a>' : '');
      }
      if (tab === 'favorites') {
        return data.favorites.length
          ? `<div class="projects-grid">${data.favorites.map(renderProjectCard).join('')}</div>`
          : emptyStateHtml('收藏夹还是空的', '在发现页看到喜欢的作品，点击收藏即可保存到这里。');
      }
      if (tab === 'reposts') {
        return data.reposts.length
          ? data.reposts.map((r) => `
              <div class="repost-card">
                <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:6px;">${timeAgo(r.createdAt)} 转发了作品</div>
                <p class="repost-note">${esc(r.note)}</p>
                <a class="repost-ref" href="#/project/${encodeURIComponent(r.project.id)}">
                  <img src="${esc(r.project.cover)}" alt="${esc(r.project.title)}">
                  <div>
                    <strong style="font-size:15px;">${esc(r.project.title)}</strong>
                    <div style="font-size:12.5px;color:var(--text-muted);margin-top:4px;">作者：${esc(r.project.author.displayName)} · ${formatNum(r.project.views)} 播放</div>
                  </div>
                </a>
              </div>
            `).join('')
          : emptyStateHtml('还没有转发动态', '转发喜欢的作品并写下推荐理由，会展示在这里。');
      }
      const list = tab === 'followers' ? data.followers : data.following;
      return list.length
        ? `<div class="user-list-grid">
            ${list.map((person) => `
              <a class="user-card" href="#/user/${encodeURIComponent(person.id)}">
                <img src="${esc(person.avatar)}" alt="${esc(person.displayName)}">
                <div style="min-width:0;">
                  <div style="display:flex;align-items:center;gap:6px;">
                    <strong>${esc(person.displayName)}</strong>
                    ${person.badge ? `<span class="badge-chip">${esc(person.badge)}</span>` : ''}
                  </div>
                  <div style="font-size:12px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">UID ${esc(person.uid)} · ${esc(person.bio || '@' + person.username)}</div>
                </div>
              </a>
            `).join('')}
          </div>`
        : emptyStateHtml(tab === 'followers' ? '还没有粉丝' : '还没有关注任何人', '多发布优质作品，结识更多 OneHub 创作者吧。');
    }

    appRoot.innerHTML = `
      <section class="profile-banner">
        <div class="profile-cover-strip"></div>
        <div class="profile-head-inner">
          <div class="profile-id">
            <img src="${esc(u.avatar)}" alt="${esc(u.displayName)}">
            <div>
              <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                <h1>${esc(u.displayName)}</h1>
                ${u.badge ? `<span class="badge-chip">${esc(u.badge)}</span>` : ''}
                <span class="uid-chip" id="btn-copy-page-uid" title="点击复制永久固定 UID">UID ${esc(u.uid)}</span>
              </div>
              <div style="font-size:13px;color:var(--text-muted);margin-top:3px;">${esc(u.bio || 'OneHub 创作者')}</div>
              <div class="profile-meta-pills">
                ${u.gender && u.gender !== '保密' ? `<span class="meta-pill">${esc(u.gender)}</span>` : ''}
                ${u.age !== null && u.age !== undefined ? `<span class="meta-pill">${u.age} 岁</span>` : ''}
                ${u.zodiac ? `<span class="meta-pill">${esc(u.zodiac)}</span>` : ''}
                <span class="coin-pill">🪙 ${u.coins || 0} One币</span>
              </div>
            </div>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            ${isSelf
              ? `
                <button type="button" class="btn btn-sm" id="btn-profile-checkin">${u.checkedInToday ? '✓ 今日已签到' : '🎁 每日签到 (+5)'}</button>
                <button type="button" class="btn btn-primary btn-sm" id="btn-profile-edit">编辑个人资料</button>
              `
              : `<button type="button" class="btn ${u.isFollowing ? '' : 'btn-primary'}" id="btn-profile-follow">${u.isFollowing ? '已关注' : '+ 关注'}</button>`}
          </div>
        </div>
        <div class="profile-stats">
          <div class="stat-cell"><strong>${u.stats.projectsCount}</strong><span>作品</span></div>
          <div class="stat-cell"><strong>${u.stats.totalLikes}</strong><span>获赞</span></div>
          <div class="stat-cell"><strong id="profile-followers-num">${u.stats.followersCount}</strong><span>粉丝</span></div>
          <div class="stat-cell"><strong>${u.stats.followingCount}</strong><span>关注</span></div>
          <div class="stat-cell"><strong>${u.stats.favoritesCount}</strong><span>收藏</span></div>
        </div>
      </section>

      <div class="tabs-bar" id="profile-tabs">
        <button type="button" class="tab-btn ${activeTab === 'projects' ? 'active' : ''}" data-ptab="projects">作品 (${data.projects.length})</button>
        <button type="button" class="tab-btn ${activeTab === 'favorites' ? 'active' : ''}" data-ptab="favorites">收藏 (${data.favorites.length})</button>
        <button type="button" class="tab-btn ${activeTab === 'reposts' ? 'active' : ''}" data-ptab="reposts">转发 (${data.reposts.length})</button>
        <button type="button" class="tab-btn ${activeTab === 'following' ? 'active' : ''}" data-ptab="following">关注 (${data.following.length})</button>
        <button type="button" class="tab-btn ${activeTab === 'followers' ? 'active' : ''}" data-ptab="followers">粉丝 (${data.followers.length})</button>
      </div>

      <div id="profile-tab-content">${renderTabBody(activeTab)}</div>
    `;

    document.getElementById('btn-copy-page-uid').addEventListener('click', async () => {
      if (await copyText(u.uid)) toast(`已复制固定 UID: ${u.uid}`, 'success');
    });

    document.querySelectorAll('#profile-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.ptab;
        document.querySelectorAll('#profile-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.getElementById('profile-tab-content').innerHTML = renderTabBody(nextTab);
      });
    });

    const checkinBtn = document.getElementById('btn-profile-checkin');
    if (checkinBtn) {
      checkinBtn.addEventListener('click', async () => {
        try {
          const res = await API.checkin();
          if (res.alreadyCheckedIn) toast('今日已签到，明天再来哦！');
          else {
            toast(`签到成功！获得 +${res.reward} One币`, 'success');
            renderNavUser();
            renderUserProfile(userId, activeTab);
          }
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }

    const editBtn = document.getElementById('btn-profile-edit');
    if (editBtn) editBtn.addEventListener('click', () => openProfileEditModal(false));

    const followBtn = document.getElementById('btn-profile-follow');
    if (followBtn) {
      followBtn.addEventListener('click', async () => {
        if (!requireAuth('登录后即可关注该作者')) return;
        try {
          const res = await API.toggleFollow(u.id);
          followBtn.textContent = res.following ? '已关注' : '+ 关注';
          followBtn.classList.toggle('btn-primary', !res.following);
          document.getElementById('profile-followers-num').textContent = res.followersCount;
          toast(res.following ? `已关注 ${u.displayName}` : '已取消关注', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    }
  }

  // --- Router ---
  function setActiveNav(key) {
    document.querySelectorAll('.nav-link').forEach((a) => a.classList.toggle('active', a.dataset.nav === key));
  }

  async function renderRoute() {
    if (state.activeCleanup) {
      try { state.activeCleanup(); } catch (_) {}
      state.activeCleanup = null;
    }

    const hash = (window.location.hash || '#/').replace(/^#/, '');
    const parts = hash.split('/').filter(Boolean);

    try {
      if (parts.length === 0) await renderHome();
      else if (parts[0] === 'project' && parts[1]) await renderProjectDetail(decodeURIComponent(parts[1]));
      else if (parts[0] === 'publish-from-ide') await renderPublishStudio(true);
      else if (parts[0] === 'publish') await renderPublishStudio(false);
      else if (parts[0] === 'create') renderCreateCenter();
      else if (parts[0] === 'user' && parts[1]) await renderUserProfile(decodeURIComponent(parts[1]));
      else await renderHome();
    } catch (err) {
      console.error('[OneHub Route Error]', err);
      appRoot.innerHTML = emptyStateHtml('页面加载出错', err.message, '<a href="#/" class="btn btn-primary">返回首页</a>');
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // --- Bootstrap ---
  async function boot() {
    initTheme();
    initServiceWorkerAndPrewarm();

    const localOpenBtn = document.getElementById('btn-local-open');
    if (localOpenBtn) localOpenBtn.addEventListener('click', openLocalSb3Modal);

    const domainBtn = document.getElementById('btn-domain-guide');
    if (domainBtn) domainBtn.addEventListener('click', openCustomDomainGuide);

    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      state.q = searchInput.value.trim();
      if (window.location.hash && window.location.hash !== '#/') window.location.hash = '#/';
      else renderHome();
    });

    await API.init();
    renderModeBadge();
    renderNavUser();
    refreshMmoStatusBadge();
    if (API.mode === 'server') setInterval(refreshMmoStatusBadge, 15000);

    window.addEventListener('message', (ev) => {
      if (ev.data && ev.data.type === 'ONEHUB_IDE_PUBLISH_READY') {
        window.location.hash = '#/publish-from-ide';
      }
    });

    window.addEventListener('hashchange', renderRoute);
    await renderRoute();
  }

  boot();
})();
