/* OneHub (One创世) SPA Application */
(function () {
  'use strict';

  const API = window.OneHubAPI;
  const appRoot = document.getElementById('app-root');
  const modalRoot = document.getElementById('modal-root');
  const toastRoot = document.getElementById('toast-root');
  const navUserSlot = document.getElementById('nav-user-slot');
  const modeBadge = document.getElementById('mode-badge');
  const searchForm = document.getElementById('global-search-form');
  const searchInput = document.getElementById('global-search-input');
  const themeToggle = document.getElementById('theme-toggle');

  const CATEGORIES = ['全部', '操作系统', '3D游戏', '实用工具', '动画音乐', '其他'];

  const state = {
    category: '全部',
    sort: 'hot',
    q: '',
    heroIndex: 0,
    heroTimer: null,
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

  function toast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    toastRoot.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.2s';
      setTimeout(() => el.remove(), 220);
    }, 2800);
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

  function closeModal() {
    modalRoot.innerHTML = '';
  }

  function openModal(html) {
    modalRoot.innerHTML = `<div class="modal-backdrop" id="modal-backdrop">${html}</div>`;
    const bd = document.getElementById('modal-backdrop');
    bd.addEventListener('click', (e) => {
      if (e.target === bd) closeModal();
    });
    modalRoot.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', closeModal);
    });
  }

  function requireAuth(actionDesc, onAuthed) {
    if (API.currentUser) return true;
    openAuthModal('login', actionDesc, onAuthed);
    return false;
  }

  // --- Theme ---
  function initTheme() {
    const saved = localStorage.getItem('onehub_theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = saved || (prefersDark ? 'dark' : 'dark');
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
      document.getElementById('btn-open-auth').addEventListener('click', () => openAuthModal('login'));
      return;
    }

    navUserSlot.innerHTML = `
      <div class="user-menu-wrap">
        <button class="user-chip" id="user-menu-btn" type="button">
          <img src="${esc(user.avatar)}" alt="${esc(user.displayName)}">
          <span>${esc(user.displayName)}</span>
        </button>
        <div class="user-dropdown" id="user-dropdown">
          <a href="#/user/${encodeURIComponent(user.id)}">我的主页</a>
          <a href="#/publish">发布新作品</a>
          <button type="button" id="btn-edit-profile">编辑个人资料</button>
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
    document.addEventListener('click', () => dd.classList.remove('open'), { once: true });
    dd.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => dd.classList.remove('open')));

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

  function openAuthModal(defaultTab = 'login', hint = '', onAuthed = null) {
    let tab = defaultTab;

    function draw() {
      openModal(`
        <div class="modal-box" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>${tab === 'login' ? '登录 OneHub' : '注册创作者账号'}</h3>
            <button class="icon-btn" data-close-modal type="button" aria-label="关闭">✕</button>
          </div>
          <form id="auth-form">
            <div class="modal-body">
              ${hint ? `<div style="font-size:13px;color:var(--primary);background:var(--primary-soft);padding:8px 12px;border-radius:8px;">${esc(hint)}</div>` : ''}
              <div class="auth-switch">
                <button type="button" data-tab="login" class="${tab === 'login' ? 'active' : ''}">账号登录</button>
                <button type="button" data-tab="register" class="${tab === 'register' ? 'active' : ''}">注册新账号</button>
              </div>
              <div class="form-field">
                <label>用户名</label>
                <input type="text" name="username" required autocomplete="username" placeholder="${tab === 'login' ? '用户名或昵称（体验账号: yanghai_one）' : '3~32 位字母/数字/下划线'}">
              </div>
              ${tab === 'register' ? `
                <div class="form-field">
                  <label>展示昵称</label>
                  <input type="text" name="displayName" placeholder="在社区显示的名称">
                </div>
              ` : ''}
              <div class="form-field">
                <label>密码</label>
                <input type="password" name="password" required autocomplete="${tab === 'login' ? 'current-password' : 'new-password'}" placeholder="${tab === 'login' ? '默认体验密码: onehub123456' : '至少 6 位密码'}">
              </div>
              <div id="auth-err" style="color:var(--danger);font-size:13px;display:none;"></div>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn" data-close-modal>取消</button>
              <button type="submit" class="btn btn-primary" id="auth-submit">${tab === 'login' ? '立即登录' : '注册并登录'}</button>
            </div>
          </form>
        </div>
      `);

      modalRoot.querySelectorAll('[data-tab]').forEach((b) => {
        b.addEventListener('click', () => {
          tab = b.dataset.tab;
          draw();
        });
      });

      document.getElementById('auth-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const errBox = document.getElementById('auth-err');
        const submitBtn = document.getElementById('auth-submit');
        errBox.style.display = 'none';
        submitBtn.disabled = true;
        try {
          if (tab === 'login') {
            await API.login({ username: fd.get('username'), password: fd.get('password') });
            toast('登录成功', 'success');
          } else {
            await API.register({
              username: fd.get('username'),
              displayName: fd.get('displayName'),
              password: fd.get('password')
            });
            toast('注册成功，欢迎加入 OneHub', 'success');
          }
          closeModal();
          renderNavUser();
          if (onAuthed) onAuthed();
          else renderRoute();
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

  function openProfileEditModal() {
    const user = API.currentUser;
    if (!user) return;
    let avatarData = user.avatar;

    openModal(`
      <div class="modal-box" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>编辑个人资料</h3>
          <button class="icon-btn" data-close-modal type="button">✕</button>
        </div>
        <form id="profile-form">
          <div class="modal-body">
            <div style="display:flex;align-items:center;gap:14px;">
              <img id="edit-avatar-preview" src="${esc(avatarData)}" alt="头像" style="width:58px;height:58px;border-radius:50%;object-fit:cover;border:2px solid var(--border);">
              <div>
                <label class="btn btn-sm" style="cursor:pointer;">
                  更换头像
                  <input type="file" id="edit-avatar-file" accept="image/*" hidden>
                </label>
                <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">支持 PNG / JPG / WebP</div>
              </div>
            </div>
            <div class="form-field">
              <label>昵称</label>
              <input type="text" name="displayName" required value="${esc(user.displayName)}" maxlength="32">
            </div>
            <div class="form-field">
              <label>个人简介</label>
              <textarea name="bio" rows="3" maxlength="240">${esc(user.bio || '')}</textarea>
            </div>
          </div>
          <div class="modal-foot">
            <button type="button" class="btn" data-close-modal>取消</button>
            <button type="submit" class="btn btn-primary">保存修改</button>
          </div>
        </form>
      </div>
    `);

    document.getElementById('edit-avatar-file').addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        avatarData = reader.result;
        document.getElementById('edit-avatar-preview').src = avatarData;
      };
      reader.readAsDataURL(f);
    });

    document.getElementById('profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await API.updateProfile({
          displayName: fd.get('displayName'),
          bio: fd.get('bio'),
          avatar: avatarData
        });
        closeModal();
        renderNavUser();
        toast('个人资料已更新', 'success');
        renderRoute();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  // --- Shared Card Component ---
  function renderProjectCard(p) {
    return `
      <article class="project-card">
        <a class="card-thumb" href="#/project/${encodeURIComponent(p.id)}">
          <img src="${esc(p.cover)}" alt="${esc(p.title)}" loading="lazy">
          <div class="thumb-badges">
            <span class="thumb-chip">${esc(p.category)}</span>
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
    const data = await API.getProjects({
      q: state.q,
      category: state.category,
      sort: state.sort
    });
    const allRes = state.category === '全部' && !state.q
      ? data
      : await API.getProjects({ sort: 'hot' });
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
              <span class="hero-tag">精选推荐 · ${esc(currentSlide.category)}</span>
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
            <a href="#/publish" class="quick-card">
              <div>
                <h3>发布你的 .sb3 作品</h3>
                <p>不限制文件大小，支持分片流式上传与内置 TurboWarp 60FPS 引擎即时运行。</p>
              </div>
              <div class="quick-card-foot">
                <span>前往发布 Studio</span>
                <span>→</span>
              </div>
            </a>
            <a href="./editor/" class="quick-card">
              <div>
                <h3>OneHub IDE 创作中心</h3>
                <p>自托管 Gandi 风格 60FPS 补帧编辑器，默认 800×450 宽屏，一键发布到社区。</p>
              </div>
              <div class="quick-card-foot">
                <span>立即打开 OneHub IDE</span>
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
            <button type="button" class="pill ${state.category === cat ? 'active' : ''}" data-cat="${esc(cat)}">${esc(cat)}</button>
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
      ` : `
        <div class="empty-state">
          <h3 style="margin:0 0 8px;color:var(--text);">暂无符合条件的作品</h3>
          <p style="margin:0 0 16px;">换个关键词试试，或者成为第一个在此分类发布作品的创作者。</p>
          <a href="#/publish" class="btn btn-primary">发布新作品</a>
        </div>
      `}
    `;

    // Bind filters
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

    // Hero carousel switcher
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
          <span class="hero-tag">精选推荐 · ${esc(s.category)}</span>
          <h1>${esc(s.title)}</h1>
          <p>${esc(s.summary || s.description.slice(0, 110))}</p>
          <div class="hero-actions">
            <a href="#/project/${encodeURIComponent(s.id)}" class="btn btn-primary">立即在线游玩</a>
            <a href="#/user/${encodeURIComponent(s.author.id)}" class="btn" style="background:rgba(255,255,255,0.14);border-color:rgba(255,255,255,0.28);color:#fff;">
              作者：${esc(s.author.displayName)}
            </a>
          </div>
        `;
        document.querySelectorAll('#hero-dots .hero-dot').forEach((d, i) => {
          d.classList.toggle('active', i === state.heroIndex);
        });
      };

      document.querySelectorAll('#hero-dots .hero-dot').forEach((dot) => {
        dot.addEventListener('click', () => switchSlide(Number(dot.dataset.slide)));
      });

      const timer = setInterval(() => switchSlide(state.heroIndex + 1), 6500);
      state.activeCleanup = () => clearInterval(timer);
    }
  }

  // --- View 2: Project Detail & TurboWarp Stage ---
  async function renderProjectDetail(projectId) {
    setActiveNav('');
    let project;
    try {
      project = await API.getProject(projectId);
    } catch (err) {
      appRoot.innerHTML = `
        <div class="empty-state">
          <h3 style="margin:0 0 8px;color:var(--text);">未找到该作品</h3>
          <p style="margin:0 0 16px;">${esc(err.message)}</p>
          <a href="#/" class="btn btn-primary">返回发现页</a>
        </div>
      `;
      return;
    }

    const [commentsData, relatedData] = await Promise.all([
      API.getComments(projectId),
      API.getProjects({ sort: 'hot' })
    ]);
    const related = (relatedData.projects || []).filter((p) => p.id !== project.id).slice(0, 4);

    // Stage aspect ratio class
    const ratio = project.width / Math.max(1, project.height);
    let viewportClass = 'ratio-wide';
    if (ratio < 0.85) viewportClass = 'ratio-portrait';
    else if (ratio < 1.45) viewportClass = 'ratio-tablet';

    // Determine iframe src
    let iframeSrc = '';
    const isSb3Player = project.playMode === 'sb3';
    if (isSb3Player) {
      const qs = new URLSearchParams({
        title: project.title,
        width: String(project.width),
        height: String(project.height),
        fps: String(project.fps),
        interp: project.interpolation ? '1' : '0',
        hq: project.hq ? '1' : '0',
        autoplay: '1',
        username: API.currentUser ? API.currentUser.displayName : 'OneHubPlayer'
      });
      if (API.mode === 'server' && project.sb3Url) {
        qs.set('src', project.sb3Url);
      }
      iframeSrc = `./player/index.html?${qs.toString()}`;
    } else {
      iframeSrc = project.playUrl;
    }

    const isSelfAuthor = API.currentUser && API.currentUser.id === project.author.id;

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
                <span class="spec-pill">${project.width}×${project.height}</span>
                <span class="spec-pill">${project.fps}FPS</span>
                ${project.interpolation ? '<span class="spec-pill">补帧</span>' : ''}
                ${project.hq ? '<span class="spec-pill">高清画笔</span>' : ''}
                <span class="spec-pill">无克隆限制</span>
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
                    <span>发布于 ${timeAgo(project.createdAt)}</span>
                  </div>
                </div>
              </div>

              <div class="action-bar">
                <button type="button" class="action-btn ${project.liked ? 'liked' : ''}" id="btn-like">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="${project.liked ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
                  <span>点赞</span>
                  <strong id="like-count">${project.likesCount}</strong>
                </button>

                <button type="button" class="action-btn ${project.favorited ? 'favorited' : ''}" id="btn-fav">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="${project.favorited ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
                  <span>收藏</span>
                  <strong id="fav-count">${project.favoritesCount}</strong>
                </button>

                <button type="button" class="action-btn" id="btn-share">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
                  <span>转发</span>
                  <strong id="share-count">${project.sharesCount}</strong>
                </button>

                <div class="action-spacer"></div>

                ${project.hasSb3 ? `
                  <button type="button" class="btn btn-sm" id="btn-download-sb3">下载 .sb3</button>
                ` : ''}
                <a href="./editor/?projectId=${encodeURIComponent(project.id)}" class="btn btn-sm btn-primary" id="btn-remix">在编辑器中改编 / 查看代码</a>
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
                <div style="font-size:12.5px;color:var(--text-muted);">
                  粉丝 <strong id="author-followers-count" style="color:var(--text);">${project.author.followersCount}</strong>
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

    // Static IndexedDB -> Player postMessage bridge
    const onMessage = async (ev) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      if (ev.data.type === 'ONEHUB_PLAYER_READY' && isSb3Player && API.mode === 'static' && !sentSb3ToPlayer) {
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
      if (document.fullscreenElement) {
        document.exitFullscreen && document.exitFullscreen();
      } else if (viewport.requestFullscreen) {
        viewport.requestFullscreen();
      } else if (iframe.requestFullscreen) {
        iframe.requestFullscreen();
      }
    });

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

    // Favorite
    const favBtn = document.getElementById('btn-fav');
    favBtn.addEventListener('click', async () => {
      if (!requireAuth('登录后即可收藏作品到个人收藏夹')) return;
      try {
        const res = await API.toggleFavorite(project.id);
        favBtn.classList.toggle('favorited', res.favorited);
        favBtn.querySelector('svg').setAttribute('fill', res.favorited ? 'currentColor' : 'none');
        document.getElementById('fav-count').textContent = res.favoritesCount;
        favBtn.classList.remove('pop');
        void favBtn.offsetWidth;
        favBtn.classList.add('pop');
        toast(res.favorited ? '已加入收藏夹' : '已取消收藏', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    // Share / Repost
    document.getElementById('btn-share').addEventListener('click', () => {
      const shareUrl = `${window.location.href.split('#')[0]}#/project/${encodeURIComponent(project.id)}`;
      const shareText = `我在 OneHub 发现了一个 TurboWarp 作品《${project.title}》，点击在线体验：${shareUrl}`;
      openModal(`
        <div class="modal-box" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>转发与分享作品</h3>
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
                <input type="text" id="share-url-input" readonly value="${esc(shareUrl)}">
                <button type="button" class="btn btn-sm" id="btn-copy-link">复制链接</button>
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
      document.getElementById('btn-copy-text').addEventListener('click', async () => {
        if (await copyText(shareText)) toast('分享文案已复制', 'success');
      });
      document.getElementById('btn-confirm-repost').addEventListener('click', async () => {
        const note = document.getElementById('repost-note').value;
        try {
          const res = await API.shareProject(project.id, note);
          document.getElementById('share-count').textContent = res.sharesCount;
          await copyText(res.shareUrl || shareUrl);
          closeModal();
          toast(API.currentUser ? '已转发到个人动态并复制链接' : '已记录分享并复制链接', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    });

    // Download .sb3
    const dlBtn = document.getElementById('btn-download-sb3');
    if (dlBtn) {
      dlBtn.addEventListener('click', async () => {
        try {
          if (API.mode === 'server' && project.sb3Url) {
            const a = document.createElement('a');
            a.href = project.sb3Url;
            a.download = project.sb3Name || `${project.title}.sb3`;
            a.click();
            return;
          }
          const blob = await API.getSb3Blob(project);
          if (!blob) throw new Error('未找到 .sb3 文件');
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

    // Remix button now links directly to self-hosted ./editor/?projectId=<id>

    // Delete project
    const delBtn = document.getElementById('btn-delete-project');
    if (delBtn) {
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`确定永久删除作品《${project.title}》吗？此操作不可撤销。`)) return;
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
                <button type="button" class="comment-act-btn ${c.liked ? 'liked' : ''}" data-c-like="${esc(c.id)}">
                  赞 <span>${c.likesCount}</span>
                </button>
                <button type="button" class="comment-act-btn" data-c-reply="${esc(c.id)}" data-c-root="${esc(isReply ? c.parentId : c.id)}" data-c-user="${esc(c.author.id)}" data-c-uname="${esc(c.author.displayName)}">
                  回复
                </button>
                ${c.canDelete ? `<button type="button" class="comment-act-btn" data-c-del="${esc(c.id)}" style="color:var(--danger);">删除</button>` : ''}
              </div>
              <div class="reply-slot" id="reply-slot-${esc(c.id)}"></div>
            </div>
          </div>
          ${!isReply && c.replies && c.replies.length ? `
            <div class="comment-replies">
              ${c.replies.map((r) => renderCommentItem(r, true)).join('')}
            </div>
          ` : ''}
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
              await API.addComment(project.id, {
                content: inp.value,
                parentId: btn.dataset.cRoot,
                replyToUserId: btn.dataset.cUser
              });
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

  // --- View 3: Publish Studio (Unlimited-size .sb3 Upload + OneHub IDE Direct Publish) ---
  async function renderPublishStudio(fromIde = false) {
    setActiveNav('');
    let selectedFile = null;
    let coverDataUrl = './assets/covers/default.svg';
    let ideDraft = null;

    try {
      ideDraft = await API.getIdeDraft();
    } catch (_) {
      ideDraft = null;
    }
    const useDraft = Boolean(ideDraft && ideDraft.blob && (fromIde || (Date.now() - (ideDraft.savedAt || 0) < 30 * 60 * 1000)));
    const draftMeta = useDraft ? (ideDraft.meta || {}) : null;

    appRoot.innerHTML = `
      <div class="studio-wrap">
        <div class="studio-head">
          <h1>发布作品到 OneHub</h1>
          <p>支持从 <strong>OneHub IDE</strong> 一键直通发布，或上传任意大小的 <code>.sb3</code> 工程文件，发布后立即在详情页 60FPS 在线运行。</p>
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
            <h3 style="margin:0 0 8px;">请先登录创作者账号</h3>
            <p style="margin:0 0 18px;color:var(--text-muted);">${useDraft ? '你的 OneHub IDE 作品已安全暂存在本地，登录后将自动填充表单并一键发布！' : '登录后即可上传不限大小的 .sb3 作品并发布到社区。'}</p>
            <button type="button" class="btn btn-primary" id="btn-studio-login">立即登录 / 注册</button>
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
              <p>支持 OneHub IDE / Scratch 3.0 工程文件（自动读取舞台配置）</p>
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
                <input type="text" name="tags" placeholder="例如：3D 跑酷 60FPS 物理引擎">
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
                      <button type="button" class="btn btn-sm" id="btn-gen-cover">自动生成几何封面</button>
                    </div>
                    <span style="font-size:12px;color:var(--text-muted);">支持 PNG / JPG / WebP，或一键生成现代渐变卡片封面</span>
                  </div>
                </div>
              </div>

              <div class="form-field full">
                <label>作品简介与操作说明</label>
                <textarea name="description" rows="4" maxlength="4000" placeholder="介绍作品玩法、按键操作、创作灵感或更新日志..."></textarea>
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
      loginBtn.addEventListener('click', () => openAuthModal('login', '登录后即可发布作品', () => renderPublishStudio(fromIde)));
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
      if (!titleInput.value.trim()) {
        titleInput.value = file.name.replace(/\.sb3$/i, '').slice(0, 60);
      }
    }

    // Auto-populate form when arriving from OneHub IDE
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

    // Resolution presets
    document.querySelectorAll('[data-res]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [w, h] = btn.dataset.res.split('x');
        document.getElementById('pub-width').value = w;
        document.getElementById('pub-height').value = h;
      });
    });

    // Cover upload & auto generator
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
        ['#1e3a8a', '#2563eb', '#06b6d4'],
        ['#312e81', '#4f46e5', '#38bdf8'],
        ['#064e3b', '#0f766e', '#2dd4bf'],
        ['#111827', '#1e293b', '#f97316']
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

      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      ctx.beginPath(); ctx.arc(660, 95, 160, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(130, 390, 180, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(60, 120, 120, 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(cat, 78, 143);

      ctx.font = 'bold 46px sans-serif';
      ctx.fillText(title.slice(0, 18), 60, 232);
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.font = '20px sans-serif';
      ctx.fillText('OneHub · TurboWarp 60FPS', 60, 278);

      coverDataUrl = canvas.toDataURL('image/png');
      document.getElementById('pub-cover-preview').src = coverDataUrl;
      toast('已生成封面图', 'success');
    });

    // Submit publish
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

        const tags = String(fd.get('tags') || '')
          .split(/[\s,，]+/)
          .map((t) => t.trim())
          .filter(Boolean)
          .slice(0, 6);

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
          hq: fd.get('hq') === 'on'
        });

        if (useDraft) {
          await API.clearIdeDraft();
        }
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

  // --- View 4: Create Center (Self-Hosted OneHub IDE Templates) ---
  function renderCreateCenter() {
    setActiveNav('create');
    appRoot.innerHTML = `
      <section class="create-hero">
        <div>
          <h1>OneHub IDE 创作中心</h1>
          <p>全新自托管 Gandi 风格可视化编程 IDE：默认中文界面、60FPS 补帧、高清画笔、无限克隆体与无围栏限制，创作完成后点击顶栏「发布到社区」即可一键上线。</p>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;">
          <a href="./editor/" class="btn btn-lg" style="background:#fff;color:#4338ca;border-color:#fff;">
            立即打开 OneHub IDE
          </a>
          <a href="#/publish" class="btn btn-lg" style="background:rgba(255,255,255,0.16);color:#fff;border-color:rgba(255,255,255,0.35);">
            上传已有 .sb3
          </a>
        </div>
      </section>

      <section class="mmo-node-bar" id="mmo-node-status-card"></section>

      <h2 style="margin:0 0 14px;font-size:18px;">快速舞台模板（站内 OneHub IDE 直启）</h2>
      <section class="preset-grid">
        <div class="preset-card">
          <h3>宽屏桌面 / 3D 游戏 (800×450)</h3>
          <p>默认推荐分辨率，适合操作系统模拟、横版动作、3D FPS 与宽屏交互演示，默认开启 60FPS 与补帧。</p>
          <a href="./editor/?size=800x450" class="btn btn-primary btn-sm">以此模板启动 IDE</a>
        </div>
        <div class="preset-card">
          <h3>平板 4:3 大屏 (720×540)</h3>
          <p>黄金 4:3 平板触控比例，适合桌面应用、策略卡牌与大视野交互界面开发。</p>
          <a href="./editor/?size=720x540" class="btn btn-primary btn-sm">以此模板启动 IDE</a>
        </div>
        <div class="preset-card">
          <h3>全面屏竖屏应用 (360×780)</h3>
          <p>专为移动端触控交互、竖屏系统 UI 与手机小游戏设计的比例。</p>
          <a href="./editor/?size=360x780" class="btn btn-primary btn-sm">以此模板启动 IDE</a>
        </div>
        <div class="preset-card">
          <h3>经典 Scratch 比例 (480×360)</h3>
          <p>100% 兼容全部传统 Scratch 作品与小游戏，支持高清画笔与无限制克隆数。</p>
          <a href="./editor/?size=480x360" class="btn btn-primary btn-sm">以此模板启动 IDE</a>
        </div>
      </section>

      <section class="detail-section">
        <h2>一键创作与发布闭环</h2>
        <div class="preset-grid" style="margin-bottom:0;">
          <div>
            <strong>1. 在 OneHub IDE 自由创作</strong>
            <p style="margin:6px 0 0;color:var(--text-muted);font-size:13px;">站内自托管运行，支持暗黑/浅色双主题切换与 4 种舞台分辨率即时切换，告别外跳。</p>
          </div>
          <div>
            <strong>2. 点击顶栏「发布到社区」直通</strong>
            <p style="margin:6px 0 0;color:var(--text-muted);font-size:13px;">编辑器自动打包 <code>.sb3</code> 与舞台截图传入发布页，支持不限大小分片上传与本地 IndexedDB 无限存储。</p>
          </div>
          <div>
            <strong>3. 社区运行与二次改编</strong>
            <p style="margin:6px 0 0;color:var(--text-muted);font-size:13px;">所有作品均支持 60FPS 在线游玩，并可在详情页点击「在编辑器中改编」直接载入 OneHub IDE。</p>
          </div>
        </div>
      </section>
    `;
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
      appRoot.innerHTML = `<div class="empty-state"><h3>未找到该用户</h3><p>${esc(err.message)}</p><a href="#/" class="btn btn-primary">返回首页</a></div>`;
      return;
    }

    const u = data.user;
    const isSelf = API.currentUser && API.currentUser.id === u.id;

    function renderTabBody(tab) {
      if (tab === 'projects') {
        return data.projects.length
          ? `<div class="projects-grid">${data.projects.map(renderProjectCard).join('')}</div>`
          : `<div class="empty-state">还没有发布任何作品${isSelf ? '，<a href="#/publish" style="color:var(--primary);font-weight:600;">去发布第一个作品</a>' : ''}。</div>`;
      }
      if (tab === 'favorites') {
        return data.favorites.length
          ? `<div class="projects-grid">${data.favorites.map(renderProjectCard).join('')}</div>`
          : `<div class="empty-state">收藏夹还是空的。</div>`;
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
          : `<div class="empty-state">还没有转发动态。</div>`;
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
                  <div style="font-size:12px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(person.bio || '@' + person.username)}</div>
                </div>
              </a>
            `).join('')}
          </div>`
        : `<div class="empty-state">${tab === 'followers' ? '还没有粉丝。' : '还没有关注任何人。'}</div>`;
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
              </div>
              <div style="font-size:13px;color:var(--text-muted);">@${esc(u.username)} · ${esc(u.bio || 'OneHub 创作者')}</div>
            </div>
          </div>
          <div>
            ${isSelf
              ? `<button type="button" class="btn" id="btn-profile-edit">编辑资料</button>`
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

    document.querySelectorAll('#profile-tabs .tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextTab = btn.dataset.ptab;
        document.querySelectorAll('#profile-tabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        document.getElementById('profile-tab-content').innerHTML = renderTabBody(nextTab);
      });
    });

    const editBtn = document.getElementById('btn-profile-edit');
    if (editBtn) editBtn.addEventListener('click', openProfileEditModal);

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
    document.querySelectorAll('.nav-link').forEach((a) => {
      a.classList.toggle('active', a.dataset.nav === key);
    });
  }

  async function renderRoute() {
    if (state.activeCleanup) {
      try { state.activeCleanup(); } catch (_) {}
      state.activeCleanup = null;
    }

    const hash = (window.location.hash || '#/').replace(/^#/, '');
    const parts = hash.split('/').filter(Boolean);

    try {
      if (parts.length === 0) {
        await renderHome();
      } else if (parts[0] === 'project' && parts[1]) {
        await renderProjectDetail(decodeURIComponent(parts[1]));
      } else if (parts[0] === 'publish-from-ide') {
        await renderPublishStudio(true);
      } else if (parts[0] === 'publish') {
        await renderPublishStudio(false);
      } else if (parts[0] === 'create') {
        renderCreateCenter();
      } else if (parts[0] === 'user' && parts[1]) {
        await renderUserProfile(decodeURIComponent(parts[1]));
      } else {
        await renderHome();
      }
    } catch (err) {
      console.error('[OneHub Route Error]', err);
      appRoot.innerHTML = `<div class="empty-state"><h3>页面加载出错</h3><p>${esc(err.message)}</p><a href="#/" class="btn btn-primary">返回首页</a></div>`;
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  // --- Bootstrap ---
  async function boot() {
    initTheme();

    searchForm.addEventListener('submit', (e) => {
      e.preventDefault();
      state.q = searchInput.value.trim();
      if (window.location.hash && window.location.hash !== '#/') {
        window.location.hash = '#/';
      } else {
        renderHome();
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
    });

    await API.init();
    renderModeBadge();
    renderNavUser();
    refreshMmoStatusBadge();
    if (API.mode === 'server') {
      setInterval(refreshMmoStatusBadge, 15000);
    }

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
