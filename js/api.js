/* OneHub Dual-Mode API Adapter v2: Full-Stack Node Server + Static GitHub Pages (IndexedDB + localStorage) */
(function (global) {
  'use strict';

  const TOKEN_KEY = 'onehub_auth_token_v1';
  const USER_SYNC_KEY = 'onehub_current_user_v1';
  const PROJECT_SYNC_KEY = 'onehub_active_project_v1';
  const STATIC_DB_KEY = 'onehub_static_db_v1';
  const IDB_NAME = 'OneHub_SB3_DB';
  const IDB_STORE = 'sb3_files';
  const CHUNK_SIZE = 2 * 1024 * 1024; // 2MB per chunk in server mode

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function calcAgeAndZodiac(birthday) {
    if (!birthday || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return { age: null, zodiac: '' };
    const [y, m, d] = birthday.split('-').map(Number);
    if (m < 1 || m > 12 || d < 1 || d > 31) return { age: null, zodiac: '' };
    const now = new Date();
    let age = now.getFullYear() - y;
    const cm = now.getMonth() + 1;
    const cd = now.getDate();
    if (cm < m || (cm === m && cd < d)) age--;
    if (age < 0 || age > 150) age = null;
    const signs = [
      ['摩羯座', 1, 19], ['水瓶座', 2, 18], ['双鱼座', 3, 20],
      ['白羊座', 4, 19], ['金牛座', 5, 20], ['双子座', 6, 21],
      ['巨蟹座', 7, 22], ['狮子座', 8, 22], ['处女座', 9, 22],
      ['天秤座', 10, 23], ['天蝎座', 11, 22], ['射手座', 12, 21],
      ['摩羯座', 12, 31]
    ];
    let zodiac = '摩羯座';
    for (let i = 0; i < signs.length; i++) {
      if (m === signs[i][1]) {
        zodiac = d <= signs[i][2] ? signs[i][0] : signs[(i + 1) % signs.length][0];
        break;
      }
    }
    return { age, zodiac };
  }

  function maskPhone(phone) {
    if (!phone || phone.length < 7) return '';
    return phone.slice(0, 3) + '****' + phone.slice(-4);
  }

  // --- IndexedDB for Unlimited-Size .sb3 Blobs ---
  function openIdb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const idb = req.result;
        if (!idb.objectStoreNames.contains(IDB_STORE)) {
          idb.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbPutBlob(id, blob, meta) {
    const idb = await openIdb();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ id, blob, meta, savedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbGetBlob(id) {
    const idb = await openIdb();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbDeleteBlob(id) {
    const idb = await openIdb();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // --- Static Mode Seed & Migration ---
  function createStaticSeed() {
    const createdBase = Date.now() - 86400000 * 6;
    return {
      version: 2,
      nextUid: 100003,
      users: [
        {
          id: 'u_yanghai',
          uid: '100001',
          phone: '13800100001',
          username: 'yanghai_one',
          displayName: '杨海one',
          gender: '男',
          birthday: '2004-06-18',
          bio: 'OneOS 架构师与 OneHub 独立创作者，专注桌面级系统交互与 3D 实时渲染。',
          avatar: './assets/avatars/yanghai.svg',
          badge: '创始开发者',
          coins: 128,
          lastCheckinDate: '',
          password: 'onehub123456',
          createdAt: new Date(createdBase).toISOString()
        },
        {
          id: 'u_oneos',
          uid: '100002',
          phone: '13800100002',
          username: 'oneos_official',
          displayName: 'OneOS官方',
          gender: '保密',
          birthday: '2024-01-01',
          bio: 'OneOS 跨端操作系统官方发布号，同步维护 PC、平板与手机全端发行版。',
          avatar: './assets/avatars/oneos.svg',
          badge: '官方认证',
          coins: 999,
          lastCheckinDate: '',
          password: 'oneos123456',
          createdAt: new Date(createdBase + 3600000).toISOString()
        }
      ],
      projects: [
        {
          id: 'p_oneos_pc',
          title: 'OneOS 1.1 电脑版',
          summary: '800×450 桌面级多窗口操作系统，内置原生 OneAI、应用商店、文件管理与音频后台播放。',
          description:
            'OneOS 1.1 PC 桌面版完整复刻现代桌面操作系统交互体验：支持多窗口自由拖拽与置顶调度、开始菜单与应用商店、原生 OneAI 对话助手、自定义壁纸与 Fluent 过渡动效。\n\n操作提示：点击屏幕解锁后可自由打开任务栏应用，支持键盘快捷输入与窗口缩放。',
          category: '操作系统',
          tags: ['OneOS', '桌面系统', '60FPS', '多窗口'],
          authorId: 'u_yanghai',
          cover: './assets/covers/oneos-pc.svg',
          playMode: 'embed',
          playUrl: 'https://onegame111.github.io/oneos/pc/',
          sb3File: null,
          sb3Name: 'OneOS_1.1_PC.sb3',
          sb3Size: 2637389,
          width: 800,
          height: 450,
          fps: 60,
          interpolation: true,
          hq: true,
          maxClones: 'Infinity',
          allowRemix: false,
          version: 'v1.1',
          changelog: [
            { version: 'v1.1', note: '新增多窗口置顶调度、原生 OneAI 与音频后台播放引擎。', createdAt: new Date(createdBase + 86400000 * 4).toISOString() }
          ],
          featured: true,
          views: 12840,
          sharesCount: 418,
          coinsCount: 64,
          createdAt: new Date(createdBase + 86400000 * 1).toISOString(),
          updatedAt: new Date(createdBase + 86400000 * 4).toISOString()
        },
        {
          id: 'p_fps3d',
          title: '绝境先锋 3D',
          summary: 'TurboWarp 60FPS 实时 3D 第一人称战术射击游戏，含多武器切换、战况播报与联机同步协议。',
          description:
            '基于 TurboWarp 编译引擎构建的第一人称 3D 射击演示作品，开启 60FPS、补帧与高清渲染，包含实时视野瞄准、武器后坐力反馈、伤害与击杀战况播报。\n\n操作提示：WASD 移动，鼠标瞄准与开火，数字键切换武器，支持全屏沉浸游玩。本作已开启开源改编！',
          category: '3D游戏',
          tags: ['3D', 'FPS', '射击', '60FPS', '开源'],
          authorId: 'u_yanghai',
          cover: './assets/covers/fps3d.svg',
          playMode: 'embed',
          playUrl: './demos/fps3d/index.html',
          sb3File: null,
          sb3Name: 'AAA_FPS_3D.sb3',
          sb3Size: 54439,
          width: 800,
          height: 450,
          fps: 60,
          interpolation: true,
          hq: true,
          maxClones: 'Infinity',
          allowRemix: true,
          version: 'v2.0',
          changelog: [
            { version: 'v2.0', note: '开放开源改编权限，优化 3D 渲染与 60FPS 补帧手感。', createdAt: new Date(createdBase + 86400000 * 5).toISOString() }
          ],
          featured: true,
          views: 9630,
          sharesCount: 312,
          coinsCount: 48,
          createdAt: new Date(createdBase + 86400000 * 2).toISOString(),
          updatedAt: new Date(createdBase + 86400000 * 5).toISOString()
        },
        {
          id: 'p_oneos_tablet',
          title: 'OneOS 1.1 平板版',
          summary: '720×540 触控平板发行版，4:3 黄金视野搭配悬浮 Dock 与多任务切换手势。',
          description:
            '针对平板大屏比例（720×540）深度重构的 OneOS 1.1 发行版，优化触控热区、悬浮底栏与应用卡片排布，同时保留完整系统内核与原生 OneAI 能力。',
          category: '操作系统',
          tags: ['OneOS', '平板版', '4:3', '触控交互'],
          authorId: 'u_oneos',
          cover: './assets/covers/oneos-tablet.svg',
          playMode: 'embed',
          playUrl: 'https://onegame111.github.io/oneos/tablet/',
          sb3File: null,
          sb3Name: 'OneOS_1.1_Tablet.sb3',
          sb3Size: 2637414,
          width: 720,
          height: 540,
          fps: 60,
          interpolation: true,
          hq: true,
          maxClones: 'Infinity',
          allowRemix: false,
          version: 'v1.1',
          changelog: [],
          featured: true,
          views: 7420,
          sharesCount: 196,
          coinsCount: 32,
          createdAt: new Date(createdBase + 86400000 * 3).toISOString(),
          updatedAt: new Date(createdBase + 86400000 * 5).toISOString()
        },
        {
          id: 'p_oneos_phone',
          title: 'OneOS 1.1 手机版',
          summary: '360×780 全面屏竖屏移动系统，独立控制中心、锁屏动效与单手手势导航。',
          description:
            '专为竖屏移动设备打造的 OneOS 1.1 手机版（360×780），完整重构下拉控制中心、锁屏时间过渡动画、底部手势条与移动应用视口，手机浏览器直开即用。',
          category: '操作系统',
          tags: ['OneOS', '手机版', '竖屏', '移动端'],
          authorId: 'u_oneos',
          cover: './assets/covers/oneos-phone.svg',
          playMode: 'embed',
          playUrl: 'https://onegame111.github.io/oneos/phone/',
          sb3File: null,
          sb3Name: 'OneOS_1.1_Phone.sb3',
          sb3Size: 2637431,
          width: 360,
          height: 780,
          fps: 60,
          interpolation: true,
          hq: true,
          maxClones: 'Infinity',
          allowRemix: false,
          version: 'v1.1',
          changelog: [],
          featured: false,
          views: 6890,
          sharesCount: 175,
          coinsCount: 25,
          createdAt: new Date(createdBase + 86400000 * 4).toISOString(),
          updatedAt: new Date(createdBase + 86400000 * 5).toISOString()
        }
      ],
      likes: {
        p_oneos_pc: ['u_oneos', 'u_yanghai'],
        p_fps3d: ['u_oneos'],
        p_oneos_tablet: ['u_yanghai'],
        p_oneos_phone: ['u_yanghai']
      },
      favorites: {
        p_oneos_pc: ['u_oneos'],
        p_fps3d: ['u_oneos']
      },
      follows: {
        u_yanghai: ['u_oneos'],
        u_oneos: ['u_yanghai']
      },
      reposts: [
        {
          id: 'rp_seed_1',
          userId: 'u_oneos',
          projectId: 'p_fps3d',
          note: '推荐体验这款 TurboWarp 3D FPS 演示，全屏 60FPS 很顺手。',
          createdAt: new Date(createdBase + 86400000 * 5 + 180000).toISOString()
        }
      ],
      comments: [
        {
          id: 'c_seed_1',
          projectId: 'p_oneos_pc',
          authorId: 'u_oneos',
          parentId: null,
          replyToUserId: null,
          content: 'OneOS 1.1 PC 版已在 OneHub 首发上线，欢迎体验多窗口调度和 OneAI，也可以直接上传你自己的 .sb3 作品！',
          likes: ['u_yanghai'],
          createdAt: new Date(createdBase + 86400000 * 4 + 120000).toISOString()
        },
        {
          id: 'c_seed_2',
          projectId: 'p_oneos_pc',
          authorId: 'u_yanghai',
          parentId: 'c_seed_1',
          replyToUserId: 'u_oneos',
          content: '感谢支持！后续版本会继续优化内置应用生态，欢迎留言交流。',
          likes: ['u_oneos'],
          createdAt: new Date(createdBase + 86400000 * 4 + 360000).toISOString()
        },
        {
          id: 'c_seed_3',
          projectId: 'p_fps3d',
          authorId: 'u_oneos',
          parentId: null,
          replyToUserId: null,
          content: '建议点击全屏按钮体验 60FPS 补帧下的 3D 射击手感，WASD + 鼠标操作非常流畅。',
          likes: ['u_yanghai'],
          createdAt: new Date(createdBase + 86400000 * 5 + 60000).toISOString()
        }
      ],
      sessions: {},
      projectCoins: {},
      leaderboards: {
        p_fps3d: {
          '战术击杀榜': [
            { uid: '100001', displayName: '杨海one', avatar: './assets/avatars/yanghai.svg', score: 9850, updatedAt: new Date(createdBase + 86400000 * 5).toISOString() },
            { uid: '100002', displayName: 'OneOS官方', avatar: './assets/avatars/oneos.svg', score: 7420, updatedAt: new Date(createdBase + 86400000 * 5 + 3600000).toISOString() }
          ]
        }
      },
      achievements: {
        p_fps3d: {
          definitions: {
            first_blood: { id: 'first_blood', title: '初次出击', unlockedByCount: 2, createdAt: new Date(createdBase + 86400000 * 2).toISOString() },
            sharpshooter: { id: 'sharpshooter', title: '神枪手 · 60FPS连杀', unlockedByCount: 1, createdAt: new Date(createdBase + 86400000 * 3).toISOString() }
          },
          userUnlocks: {
            '100001': {
              first_blood: { id: 'first_blood', title: '初次出击', unlockedAt: new Date(createdBase + 86400000 * 3).toISOString() },
              sharpshooter: { id: 'sharpshooter', title: '神枪手 · 60FPS连杀', unlockedAt: new Date(createdBase + 86400000 * 4).toISOString() }
            },
            '100002': {
              first_blood: { id: 'first_blood', title: '初次出击', unlockedAt: new Date(createdBase + 86400000 * 4).toISOString() }
            }
          }
        },
        p_oneos_pc: {
          definitions: {
            boot_oneos: { id: 'boot_oneos', title: 'OneOS 探索者', unlockedByCount: 2, createdAt: new Date(createdBase + 86400000 * 2).toISOString() }
          },
          userUnlocks: {
            '100001': { boot_oneos: { id: 'boot_oneos', title: 'OneOS 探索者', unlockedAt: new Date(createdBase + 86400000 * 2).toISOString() } },
            '100002': { boot_oneos: { id: 'boot_oneos', title: 'OneOS 探索者', unlockedAt: new Date(createdBase + 86400000 * 3).toISOString() } }
          }
        }
      }
    };
  }

  function migrateStaticDb(sdb) {
    sdb.sessions = sdb.sessions || {};
    sdb.likes = sdb.likes || {};
    sdb.favorites = sdb.favorites || {};
    sdb.follows = sdb.follows || {};
    sdb.reposts = sdb.reposts || [];
    sdb.comments = sdb.comments || [];
    sdb.projectCoins = sdb.projectCoins || {};
    sdb.leaderboards = sdb.leaderboards || createStaticSeed().leaderboards;
    sdb.achievements = sdb.achievements || createStaticSeed().achievements;

    let maxUid = Number(sdb.nextUid) || 100001;
    for (const u of sdb.users) {
      if (u.uid && /^\d{6,}$/.test(String(u.uid))) maxUid = Math.max(maxUid, Number(u.uid) + 1);
    }
    for (const u of sdb.users) {
      if (!u.uid) u.uid = String(maxUid++);
      if (!u.gender) u.gender = '保密';
      if (typeof u.birthday !== 'string') u.birthday = '';
      if (typeof u.coins !== 'number') u.coins = 10;
      if (typeof u.lastCheckinDate !== 'string') u.lastCheckinDate = '';
    }
    sdb.nextUid = Math.max(maxUid, 100003);
    for (const p of sdb.projects) {
      if (typeof p.allowRemix !== 'boolean') p.allowRemix = p.id === 'p_fps3d';
      if (typeof p.coinsCount !== 'number') p.coinsCount = 0;
      if (!p.version) p.version = 'v1.0';
      if (!Array.isArray(p.changelog)) p.changelog = [];
    }
    sdb.version = 2;
    return sdb;
  }

  function loadStaticDb() {
    try {
      const raw = localStorage.getItem(STATIC_DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.projects)) {
          return migrateStaticDb(parsed);
        }
      }
    } catch (_) {}
    const seed = createStaticSeed();
    saveStaticDb(seed);
    return seed;
  }

  function saveStaticDb(state) {
    localStorage.setItem(STATIC_DB_KEY, JSON.stringify(state));
  }

  function makeLocalId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  // Static mode SMS code store
  const staticSmsCodes = new Map();

  // --- Unified Client ---
  const OneHubAPI = {
    mode: 'detecting', // 'server' | 'static'
    currentUser: null,
    token: localStorage.getItem(TOKEN_KEY) || '',

    syncUserContext(user) {
      this.currentUser = user || null;
      try {
        if (this.currentUser) {
          localStorage.setItem(USER_SYNC_KEY, JSON.stringify({
            id: this.currentUser.id,
            uid: this.currentUser.uid,
            username: this.currentUser.username,
            displayName: this.currentUser.displayName,
            gender: this.currentUser.gender || '保密',
            birthday: this.currentUser.birthday || '',
            age: this.currentUser.age,
            zodiac: this.currentUser.zodiac || '',
            bio: this.currentUser.bio || '',
            avatar: this.currentUser.avatar || './assets/avatars/default.svg',
            coins: Number(this.currentUser.coins) || 0
          }));
        } else {
          localStorage.removeItem(USER_SYNC_KEY);
        }
      } catch (_) {}
    },

    syncProjectContext(project) {
      try {
        if (project) {
          localStorage.setItem(PROJECT_SYNC_KEY, JSON.stringify({
            id: project.id,
            title: project.title,
            authorName: project.author ? project.author.displayName : '创作者',
            authorUid: project.authorUid || (project.author && project.author.uid) || '100001',
            likesCount: Number(project.likesCount) || 0,
            favoritesCount: Number(project.favoritesCount) || 0,
            views: Number(project.views) || 0
          }));
        } else {
          localStorage.removeItem(PROJECT_SYNC_KEY);
        }
      } catch (_) {}
    },

    async init() {
      let serverOk = false;
      if (window.location.protocol !== 'file:') {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 1200);
        try {
          const resp = await fetch('/api/health', { signal: ctrl.signal, cache: 'no-store' });
          if (resp.ok) {
            const data = await resp.json();
            if (data && data.ok && data.mode === 'server') serverOk = true;
          }
        } catch (_) {
          serverOk = false;
        } finally {
          clearTimeout(timer);
        }
      }

      this.mode = serverOk ? 'server' : 'static';
      await this.refreshMe();
      return { mode: this.mode, user: this.currentUser };
    },

    async getMmoStats() {
      if (this.mode !== 'server') {
        return {
          ok: true,
          mode: 'static',
          engine: 'OneMMO 2.0',
          protocol: 'BroadcastChannel 同源多标签页联机',
          tickHz: 20,
          maxRoomPlayers: 200,
          onlinePlayers: 0,
          activeRooms: 0,
          rooms: []
        };
      }
      try {
        const data = await this._req('/api/mmo/stats');
        return Object.assign({ mode: 'server' }, data);
      } catch (_) {
        return { ok: false, mode: 'server', engine: 'OneMMO 2.0', tickHz: 20, onlinePlayers: 0, activeRooms: 0, rooms: [] };
      }
    },

    setToken(tok) {
      this.token = tok || '';
      if (this.token) localStorage.setItem(TOKEN_KEY, this.token);
      else localStorage.removeItem(TOKEN_KEY);
    },

    async _req(url, opts = {}) {
      const headers = Object.assign({}, opts.headers || {});
      if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
      if (opts.json !== undefined) headers['Content-Type'] = 'application/json';
      const resp = await fetch(url, {
        method: opts.method || 'GET',
        headers,
        body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.body
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.error || `请求失败 (HTTP ${resp.status})`);
      }
      return data;
    },

    // --- Static formatting helpers ---
    _staticCurrentUser(sdb) {
      if (!this.token) return null;
      const uid = sdb.sessions && sdb.sessions[this.token];
      if (!uid) return null;
      return sdb.users.find((u) => u.id === uid) || null;
    },

    _staticPublicUser(sdb, u, viewer) {
      if (!u) return null;
      const userProjects = sdb.projects.filter((p) => p.authorId === u.id);
      const totalLikes = userProjects.reduce((sum, p) => sum + ((sdb.likes[p.id] || []).length), 0);
      const totalViews = userProjects.reduce((sum, p) => sum + (p.views || 0), 0);
      const followers = sdb.follows[u.id] || [];
      let followingCount = 0;
      for (const list of Object.values(sdb.follows)) {
        if (Array.isArray(list) && list.includes(u.id)) followingCount++;
      }
      let favoritesCount = 0;
      for (const list of Object.values(sdb.favorites)) {
        if (Array.isArray(list) && list.includes(u.id)) favoritesCount++;
      }
      const repostsCount = sdb.reposts.filter((r) => r.userId === u.id).length;
      const { age, zodiac } = calcAgeAndZodiac(u.birthday || '');
      const isSelf = viewer && viewer.id === u.id;
      return {
        id: u.id,
        uid: String(u.uid || ''),
        phone: isSelf ? (u.phone || '') : maskPhone(u.phone || ''),
        username: u.username,
        displayName: u.displayName,
        gender: u.gender || '保密',
        birthday: u.birthday || '',
        age,
        zodiac,
        bio: u.bio || '',
        avatar: u.avatar || './assets/avatars/default.svg',
        badge: u.badge || '',
        coins: typeof u.coins === 'number' ? u.coins : 10,
        checkedInToday: u.lastCheckinDate === todayStr(),
        createdAt: u.createdAt,
        stats: {
          projectsCount: userProjects.length,
          totalLikes,
          totalViews,
          followersCount: followers.length,
          followingCount,
          favoritesCount,
          repostsCount
        },
        isFollowing: viewer ? followers.includes(viewer.id) : false
      };
    },

    _staticFormatProject(sdb, p, viewer) {
      const author = sdb.users.find((u) => u.id === p.authorId);
      const likesArr = sdb.likes[p.id] || [];
      const favsArr = sdb.favorites[p.id] || [];
      const commentsCount = sdb.comments.filter((c) => c.projectId === p.id).length;
      const authorFollowers = author ? (sdb.follows[author.id] || []) : [];
      const authorUid = author ? String(author.uid || '') : '';
      const allowRemix = p.allowRemix === true;
      const isAuthor = Boolean(viewer && (viewer.id === p.authorId || (authorUid && String(viewer.uid) === authorUid)));
      const coinMap = (sdb.projectCoins && sdb.projectCoins[p.id]) || {};
      const myCoinsOnProject = viewer ? Number(coinMap[viewer.id] || 0) : 0;

      return {
        id: p.id,
        title: p.title,
        summary: p.summary || '',
        description: p.description || '',
        category: p.category || '其他',
        tags: Array.isArray(p.tags) ? p.tags : [],
        authorId: p.authorId,
        authorUid,
        author: author
          ? {
              id: author.id,
              uid: authorUid,
              username: author.username,
              displayName: author.displayName,
              avatar: author.avatar || './assets/avatars/default.svg',
              badge: author.badge || '',
              bio: author.bio || '',
              followersCount: authorFollowers.length,
              isFollowing: viewer ? authorFollowers.includes(viewer.id) : false
            }
          : {
              id: 'unknown',
              uid: '',
              username: 'creator',
              displayName: '创作者',
              avatar: './assets/avatars/default.svg',
              badge: '',
              bio: '',
              followersCount: 0,
              isFollowing: false
            },
        cover: p.cover || './assets/covers/default.svg',
        playMode: p.playMode || (p.sb3File ? 'sb3' : 'embed'),
        playUrl: p.playUrl || null,
        hasSb3: !!p.sb3File,
        sb3Id: p.sb3File || null,
        sb3Url: null,
        playToken: null,
        sb3Name: p.sb3Name || `${p.id}.sb3`,
        sb3Size: Number(p.sb3Size) || 0,
        width: Number(p.width) || 480,
        height: Number(p.height) || 360,
        fps: Number(p.fps) || 60,
        interpolation: p.interpolation !== false,
        hq: p.hq !== false,
        maxClones: p.maxClones || 'Infinity',
        allowRemix,
        canRemix: Boolean(allowRemix || isAuthor),
        canEdit: isAuthor,
        version: p.version || 'v1.0',
        changelog: Array.isArray(p.changelog) ? p.changelog : [],
        featured: !!p.featured,
        views: Number(p.views) || 0,
        likesCount: likesArr.length,
        favoritesCount: favsArr.length,
        sharesCount: Number(p.sharesCount) || 0,
        coinsCount: Number(p.coinsCount) || 0,
        myCoinsOnProject,
        commentsCount,
        liked: viewer ? likesArr.includes(viewer.id) : false,
        favorited: viewer ? favsArr.includes(viewer.id) : false,
        canDelete: isAuthor,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt || p.createdAt
      };
    },

    // --- Auth ---
    async refreshMe() {
      if (this.mode === 'server') {
        if (!this.token) {
          this.syncUserContext(null);
          return null;
        }
        try {
          const data = await this._req('/api/auth/me');
          this.syncUserContext(data.user || null);
          if (!this.currentUser) this.setToken('');
        } catch (_) {
          this.syncUserContext(null);
        }
        return this.currentUser;
      }
      const sdb = loadStaticDb();
      const u = this._staticCurrentUser(sdb);
      this.syncUserContext(u ? this._staticPublicUser(sdb, u, u) : null);
      return this.currentUser;
    },

    async sendSmsCode(phone) {
      const clean = String(phone || '').trim().replace(/\s+/g, '');
      if (!/^1[3-9]\d{9}$/.test(clean)) throw new Error('请输入正确的 11 位中国大陆手机号');
      if (this.mode === 'server') {
        return await this._req('/api/auth/send-code', { method: 'POST', json: { phone: clean } });
      }
      const code = String(100000 + Math.floor(Math.random() * 900000));
      staticSmsCodes.set(clean, { code, expiresAt: Date.now() + 5 * 60 * 1000 });
      return {
        ok: true,
        mode: 'simulated',
        phone: clean,
        simulatedCode: code,
        cooldown: 60,
        expiresIn: 300,
        message: '静态模式下已生成站内模拟短信验证码'
      };
    },

    async verifySmsCode({ phone, code, displayName }) {
      const clean = String(phone || '').trim().replace(/\s+/g, '');
      const cleanCode = String(code || '').trim().replace(/\s+/g, '');
      if (this.mode === 'server') {
        const data = await this._req('/api/auth/verify-code', {
          method: 'POST',
          json: { phone: clean, code: cleanCode, displayName }
        });
        this.setToken(data.token);
        this.syncUserContext(data.user);
        return data;
      }
      const rec = staticSmsCodes.get(clean);
      if (!rec) throw new Error('请先点击「获取验证码」');
      if (Date.now() > rec.expiresAt) {
        staticSmsCodes.delete(clean);
        throw new Error('验证码已过期，请重新获取');
      }
      if (rec.code !== cleanCode) throw new Error('验证码错误，请核对后重试');
      staticSmsCodes.delete(clean);

      const sdb = loadStaticDb();
      let isNewUser = false;
      let user = sdb.users.find((u) => u.phone === clean);
      if (!user) {
        isNewUser = true;
        const uid = String(sdb.nextUid++);
        user = {
          id: makeLocalId('u'),
          uid,
          phone: clean,
          username: `one_${uid}`,
          displayName: String(displayName || '').trim().slice(0, 32) || `One创作者_${uid.slice(-4)}`,
          gender: '保密',
          birthday: '',
          bio: 'OneHub 创作者',
          avatar: './assets/avatars/default.svg',
          badge: '创作者',
          coins: 10,
          lastCheckinDate: '',
          password: '',
          createdAt: new Date().toISOString()
        };
        sdb.users.push(user);
      }
      const tok = makeLocalId('tok');
      sdb.sessions[tok] = user.id;
      saveStaticDb(sdb);
      this.setToken(tok);
      const pub = this._staticPublicUser(sdb, user, user);
      this.syncUserContext(pub);
      return { token: tok, user: pub, isNewUser };
    },

    async checkin() {
      if (this.mode === 'server') {
        const data = await this._req('/api/auth/checkin', { method: 'POST' });
        if (data.user) this.syncUserContext(data.user);
        return data;
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录后签到');
      const today = todayStr();
      if (user.lastCheckinDate === today) {
        return { ok: true, alreadyCheckedIn: true, reward: 0, coins: user.coins || 0, user: this._staticPublicUser(sdb, user, user) };
      }
      user.coins = (Number(user.coins) || 0) + 5;
      user.lastCheckinDate = today;
      saveStaticDb(sdb);
      const pub = this._staticPublicUser(sdb, user, user);
      this.syncUserContext(pub);
      return { ok: true, alreadyCheckedIn: false, reward: 5, coins: user.coins, user: pub };
    },

    async register({ username, displayName, password, bio }) {
      if (this.mode === 'server') {
        const data = await this._req('/api/auth/register', {
          method: 'POST',
          json: { username, displayName, password, bio }
        });
        this.setToken(data.token);
        this.syncUserContext(data.user);
        return data.user;
      }
      const sdb = loadStaticDb();
      const cleanUser = String(username || '').trim().toLowerCase();
      if (!/^[a-z0-9_.-]{3,32}$/.test(cleanUser)) throw new Error('用户名需为 3~32 位字母、数字或下划线');
      if (String(password || '').length < 6) throw new Error('密码长度至少 6 位');
      if (sdb.users.some((u) => u.username.toLowerCase() === cleanUser)) throw new Error('该用户名已被注册');
      const uid = String(sdb.nextUid++);
      const user = {
        id: makeLocalId('u'),
        uid,
        phone: '',
        username: cleanUser,
        displayName: String(displayName || cleanUser).trim().slice(0, 32),
        gender: '保密',
        birthday: '',
        bio: String(bio || 'OneHub 创作者').trim().slice(0, 200),
        avatar: './assets/avatars/default.svg',
        badge: '创作者',
        coins: 10,
        lastCheckinDate: '',
        password: String(password),
        createdAt: new Date().toISOString()
      };
      sdb.users.push(user);
      const tok = makeLocalId('tok');
      sdb.sessions[tok] = user.id;
      saveStaticDb(sdb);
      this.setToken(tok);
      const pub = this._staticPublicUser(sdb, user, user);
      this.syncUserContext(pub);
      return pub;
    },

    async login({ username, password }) {
      if (this.mode === 'server') {
        const data = await this._req('/api/auth/login', {
          method: 'POST',
          json: { username, password }
        });
        this.setToken(data.token);
        this.syncUserContext(data.user);
        return data.user;
      }
      const sdb = loadStaticDb();
      const q = String(username || '').trim().toLowerCase();
      const user = sdb.users.find(
        (u) =>
          u.username.toLowerCase() === q ||
          u.displayName.toLowerCase() === q ||
          String(u.uid) === q ||
          u.phone === q
      );
      if (!user || user.password !== String(password || '')) {
        throw new Error('账号或密码错误');
      }
      const tok = makeLocalId('tok');
      sdb.sessions[tok] = user.id;
      saveStaticDb(sdb);
      this.setToken(tok);
      const pub = this._staticPublicUser(sdb, user, user);
      this.syncUserContext(pub);
      return pub;
    },

    async logout() {
      if (this.mode === 'server' && this.token) {
        try { await this._req('/api/auth/logout', { method: 'POST' }); } catch (_) {}
      } else if (this.token) {
        const sdb = loadStaticDb();
        if (sdb.sessions && sdb.sessions[this.token]) {
          delete sdb.sessions[this.token];
          saveStaticDb(sdb);
        }
      }
      this.setToken('');
      this.syncUserContext(null);
    },

    async updateProfile({ displayName, gender, birthday, bio, avatar }) {
      if (this.mode === 'server') {
        const data = await this._req('/api/auth/profile', {
          method: 'PUT',
          json: { displayName, gender, birthday, bio, avatar }
        });
        this.syncUserContext(data.user);
        return data.user;
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录');
      if (displayName && displayName.trim()) user.displayName = displayName.trim().slice(0, 32);
      if (gender && ['男', '女', '保密'].includes(gender)) user.gender = gender;
      if (typeof birthday === 'string') user.birthday = birthday.trim();
      if (typeof bio === 'string') user.bio = bio.trim().slice(0, 240);
      if (avatar && avatar.trim()) user.avatar = avatar.trim();
      saveStaticDb(sdb);
      const pub = this._staticPublicUser(sdb, user, user);
      this.syncUserContext(pub);
      return pub;
    },

    // --- Unlimited-Size .sb3 Upload & Local Open Bridge ---
    async uploadSb3(file, onProgress) {
      const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      if (head.length < 2 || head[0] !== 0x50 || head[1] !== 0x4b) {
        throw new Error('文件格式无效：请选择合法的 .sb3（ZIP 格式）作品文件');
      }

      if (this.mode === 'server') {
        const totalSize = file.size;
        const totalChunks = Math.max(1, Math.ceil(totalSize / CHUNK_SIZE));
        const init = await this._req('/api/upload/init', {
          method: 'POST',
          json: { filename: file.name, totalSize, totalChunks, chunkSize: CHUNK_SIZE }
        });
        const uploadId = init.uploadId;
        let uploadedBytes = 0;

        for (let idx = 0; idx < totalChunks; idx++) {
          const start = idx * CHUNK_SIZE;
          const end = Math.min(totalSize, start + CHUNK_SIZE);
          const slice = file.slice(start, end);
          await this._req(
            `/api/upload/chunk?uploadId=${encodeURIComponent(uploadId)}&index=${idx}`,
            { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: slice }
          );
          uploadedBytes += slice.size;
          if (onProgress) {
            onProgress({
              percent: Math.min(98, Math.round((uploadedBytes / Math.max(1, totalSize)) * 98)),
              uploadedBytes,
              totalBytes: totalSize,
              chunkIndex: idx + 1,
              totalChunks,
              stage: `分片流式上传中 (${idx + 1}/${totalChunks})`
            });
          }
        }

        if (onProgress) {
          onProgress({ percent: 99, uploadedBytes: totalSize, totalBytes: totalSize, stage: '服务器端流式合并与校验中...' });
        }
        const done = await this._req('/api/upload/complete', { method: 'POST', json: { uploadId } });
        if (onProgress) {
          onProgress({ percent: 100, uploadedBytes: totalSize, totalBytes: totalSize, stage: '上传完成' });
        }
        return { fileId: done.fileId, originalName: done.originalName, size: done.size };
      }

      const fileId = makeLocalId('idb_sb3');
      if (onProgress) {
        onProgress({ percent: 35, uploadedBytes: Math.round(file.size * 0.35), totalBytes: file.size, stage: '正在写入浏览器 IndexedDB 无限存储...' });
      }
      await idbPutBlob(fileId, file, { name: file.name, size: file.size });
      if (onProgress) {
        onProgress({ percent: 100, uploadedBytes: file.size, totalBytes: file.size, stage: '已写入本地 IndexedDB' });
      }
      return { fileId, originalName: file.name, size: file.size };
    },

    async saveLocalOpenSb3(file, meta = {}) {
      await idbPutBlob('onehub_local_open', file, Object.assign({ name: file.name, size: file.size }, meta));
    },

    async getSb3Blob(project, { forDownload = false } = {}) {
      if (this.mode === 'server') {
        if (!project.sb3Url) return null;
        const headers = {};
        if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
        const url = forDownload
          ? `${project.sb3Url}?download=1`
          : (project.playToken ? `${project.sb3Url}?mode=play&playToken=${encodeURIComponent(project.playToken)}` : project.sb3Url);
        const resp = await fetch(url, { headers });
        if (!resp.ok) {
          const err = await resp.json().catch(() => ({}));
          throw new Error(err.error || '下载 .sb3 失败');
        }
        return await resp.blob();
      }
      if (!project.sb3Id) return null;
      const rec = await idbGetBlob(project.sb3Id);
      return rec ? rec.blob : null;
    },

    // --- OneHub IDE Draft Bridge ---
    async getIdeDraft() {
      try {
        const rec = await idbGetBlob('onehub_ide_draft');
        if (rec && rec.blob) return { blob: rec.blob, meta: rec.meta || {}, savedAt: rec.savedAt || Date.now() };
      } catch (_) {}
      return null;
    },

    async clearIdeDraft() {
      try {
        await idbDeleteBlob('onehub_ide_draft');
        localStorage.removeItem('onehub_ide_draft_meta');
      } catch (_) {}
    },

    // --- Projects ---
    async getProjects({ q = '', category = '全部', sort = 'hot', authorId = '' } = {}) {
      if (this.mode === 'server') {
        const params = new URLSearchParams();
        if (q) params.set('q', q);
        if (category && category !== '全部') params.set('category', category);
        if (sort) params.set('sort', sort);
        if (authorId) params.set('authorId', authorId);
        return await this._req(`/api/projects?${params.toString()}`);
      }
      const sdb = loadStaticDb();
      const viewer = this._staticCurrentUser(sdb);
      let list = sdb.projects.map((p) => this._staticFormatProject(sdb, p, viewer));
      if (category && category !== '全部') list = list.filter((p) => p.category === category);
      if (authorId) list = list.filter((p) => p.authorId === authorId);
      if (q) {
        const kw = q.trim().toLowerCase();
        list = list.filter((p) =>
          [p.title, p.summary, p.description, p.category, p.author.displayName, p.authorUid, ...(p.tags || [])]
            .join(' ')
            .toLowerCase()
            .includes(kw)
        );
      }
      if (sort === 'new') list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      else if (sort === 'favorites') list.sort((a, b) => b.favoritesCount - a.favoritesCount);
      else if (sort === 'views') list.sort((a, b) => b.views - a.views);
      else {
        list.sort((a, b) => {
          const sa = a.likesCount * 20 + a.favoritesCount * 30 + a.sharesCount * 15 + a.coinsCount * 25 + a.views * 0.25 + (a.featured ? 500 : 0);
          const sb = b.likesCount * 20 + b.favoritesCount * 30 + b.sharesCount * 15 + b.coinsCount * 25 + b.views * 0.25 + (b.featured ? 500 : 0);
          return sb - sa;
        });
      }
      return { projects: list, total: list.length };
    },

    async getProject(id, { noview = false } = {}) {
      if (this.mode === 'server') {
        const qs = noview ? '?noview=1' : '';
        const data = await this._req(`/api/projects/${encodeURIComponent(id)}${qs}`);
        return data.project;
      }
      const sdb = loadStaticDb();
      const viewer = this._staticCurrentUser(sdb);
      const p = sdb.projects.find((item) => item.id === id);
      if (!p) throw new Error('作品不存在');
      if (!noview) {
        p.views = (Number(p.views) || 0) + 1;
        saveStaticDb(sdb);
      }
      return this._staticFormatProject(sdb, p, viewer);
    },

    async createProject(payload) {
      if (this.mode === 'server') {
        const data = await this._req('/api/projects', { method: 'POST', json: payload });
        return data.project;
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录后发布作品');
      const ver = String(payload.version || 'v1.0').trim().slice(0, 24) || 'v1.0';
      const project = {
        id: makeLocalId('p'),
        title: String(payload.title || '').trim().slice(0, 80),
        summary: String(payload.summary || payload.description || '').trim().slice(0, 180),
        description: String(payload.description || '').trim().slice(0, 4000),
        category: payload.category || '其他',
        tags: Array.isArray(payload.tags) ? payload.tags.slice(0, 6) : [],
        authorId: user.id,
        cover: payload.cover || './assets/covers/default.svg',
        playMode: payload.uploadFileId ? 'sb3' : 'embed',
        playUrl: payload.playUrl || null,
        sb3File: payload.uploadFileId || null,
        sb3Name: payload.sb3Name || `${payload.title}.sb3`,
        sb3Size: Number(payload.sb3Size) || 0,
        width: Number(payload.width) || 800,
        height: Number(payload.height) || 450,
        fps: Number(payload.fps) || 60,
        interpolation: payload.interpolation !== false,
        hq: payload.hq !== false,
        maxClones: 'Infinity',
        allowRemix: payload.allowRemix === true,
        version: ver,
        changelog: [{ version: ver, note: String(payload.versionNote || '首发版本上线').slice(0, 400), createdAt: new Date().toISOString() }],
        featured: false,
        views: 0,
        sharesCount: 0,
        coinsCount: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      sdb.projects.unshift(project);
      saveStaticDb(sdb);
      return this._staticFormatProject(sdb, project, user);
    },

    async updateProject(id, payload) {
      if (this.mode === 'server') {
        const data = await this._req(`/api/projects/${encodeURIComponent(id)}`, { method: 'PUT', json: payload });
        return data.project;
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录');
      const p = sdb.projects.find((item) => item.id === id);
      if (!p) throw new Error('作品不存在');
      if (p.authorId !== user.id) throw new Error('只有作者可以修改作品');
      if (typeof payload.title === 'string' && payload.title.trim()) p.title = payload.title.trim().slice(0, 80);
      if (typeof payload.description === 'string') {
        p.description = payload.description.trim().slice(0, 4000);
        p.summary = p.description.slice(0, 140);
      }
      if (typeof payload.category === 'string' && payload.category.trim()) p.category = payload.category;
      if (Array.isArray(payload.tags)) p.tags = payload.tags.slice(0, 6);
      if (typeof payload.allowRemix === 'boolean') p.allowRemix = payload.allowRemix;
      if (payload.cover) p.cover = payload.cover;
      if (payload.uploadFileId) {
        p.sb3File = payload.uploadFileId;
        p.sb3Name = payload.sb3Name || p.sb3Name;
        p.sb3Size = Number(payload.sb3Size) || p.sb3Size;
        p.playMode = 'sb3';
      }
      if (payload.version || payload.versionNote || payload.uploadFileId) {
        const ver = String(payload.version || `v${(p.changelog || []).length + 1}.0`).trim();
        p.version = ver;
        p.changelog = Array.isArray(p.changelog) ? p.changelog : [];
        p.changelog.unshift({ version: ver, note: String(payload.versionNote || '更新了作品版本').trim(), createdAt: new Date().toISOString() });
      }
      p.updatedAt = new Date().toISOString();
      saveStaticDb(sdb);
      return this._staticFormatProject(sdb, p, user);
    },

    async deleteProject(id) {
      if (this.mode === 'server') {
        return await this._req(`/api/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录');
      const p = sdb.projects.find((item) => item.id === id);
      if (!p) throw new Error('作品不存在');
      if (p.authorId !== user.id) throw new Error('只有作者可以删除作品');
      sdb.projects = sdb.projects.filter((item) => item.id !== id);
      delete sdb.likes[id];
      delete sdb.favorites[id];
      sdb.comments = sdb.comments.filter((c) => c.projectId !== id);
      sdb.reposts = sdb.reposts.filter((r) => r.projectId !== id);
      saveStaticDb(sdb);
      if (p.sb3File) {
        try { await idbDeleteBlob(p.sb3File); } catch (_) {}
      }
      return { ok: true, id };
    },

    // --- Social, Coins, Leaderboard & Achievements ---
    async tipCoin(projectId, amount = 1) {
      if (this.mode === 'server') {
        const res = await this._req(`/api/projects/${encodeURIComponent(projectId)}/coin`, {
          method: 'POST',
          json: { amount }
        });
        if (this.currentUser && typeof res.userCoins === 'number') {
          this.currentUser.coins = res.userCoins;
          this.syncUserContext(this.currentUser);
        }
        return res;
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录后投 One 币');
      const p = sdb.projects.find((x) => x.id === projectId);
      if (!p) throw new Error('作品不存在');
      if (p.authorId === user.id) throw new Error('不能给自己的作品投币哦');
      const n = Math.max(1, Math.min(2, Number(amount) || 1));
      sdb.projectCoins[projectId] = sdb.projectCoins[projectId] || {};
      const already = Number(sdb.projectCoins[projectId][user.id] || 0);
      if (already + n > 2) throw new Error(`每个作品最多投 2 枚 One 币（你已投 ${already} 枚）`);
      if ((Number(user.coins) || 0) < n) throw new Error('One 币余额不足，请先每日签到领取！');
      user.coins -= n;
      const author = sdb.users.find((u) => u.id === p.authorId);
      if (author) author.coins = (Number(author.coins) || 0) + n;
      sdb.projectCoins[projectId][user.id] = already + n;
      p.coinsCount = (Number(p.coinsCount) || 0) + n;
      saveStaticDb(sdb);
      this.syncUserContext(this._staticPublicUser(sdb, user, user));
      return { ok: true, amount: n, coinsCount: p.coinsCount, myCoinsOnProject: already + n, userCoins: user.coins };
    },

    async getLeaderboard(projectId, board = '') {
      if (this.mode === 'server') {
        const qs = board ? `?board=${encodeURIComponent(board)}` : '';
        return await this._req(`/api/projects/${encodeURIComponent(projectId)}/leaderboard${qs}`);
      }
      const sdb = loadStaticDb();
      const localExt = (() => {
        try { return JSON.parse(localStorage.getItem('onehub_leaderboard_v1:' + projectId) || '{}'); } catch (_) { return {}; }
      })();
      const combined = Object.assign({}, (sdb.leaderboards && sdb.leaderboards[projectId]) || {}, localExt);
      const boards = Object.keys(combined);
      const targetBoard = board || boards[0] || '默认榜';
      const entries = Array.isArray(combined[targetBoard]) ? combined[targetBoard] : [];
      return { ok: true, projectId, board: targetBoard, boards: boards.length ? boards : [targetBoard], entries };
    },

    async getAchievements(projectId) {
      if (this.mode === 'server') {
        return await this._req(`/api/projects/${encodeURIComponent(projectId)}/achievements`);
      }
      const sdb = loadStaticDb();
      const store = (sdb.achievements && sdb.achievements[projectId]) || { definitions: {}, userUnlocks: {} };
      const uid = this.currentUser ? String(this.currentUser.uid) : (localStorage.getItem('onehub_guest_uid_v1') || 'guest');
      const localUnlocks = (() => {
        try { return JSON.parse(localStorage.getItem(`onehub_achievements_v1:${projectId}:${uid}`) || '{}'); } catch (_) { return {}; }
      })();
      const mergedDefs = Object.assign({}, store.definitions || {});
      for (const [id, item] of Object.entries(localUnlocks)) {
        if (!mergedDefs[id]) mergedDefs[id] = { id, title: item.title || id, unlockedByCount: 1 };
      }
      const myMap = Object.assign({}, (store.userUnlocks && store.userUnlocks[uid]) || {}, localUnlocks);
      const definitions = Object.values(mergedDefs).map((d) => ({
        ...d,
        unlocked: Boolean(myMap[d.id]),
        unlockedAt: myMap[d.id] ? myMap[d.id].unlockedAt : null
      }));
      return { ok: true, projectId, definitions, myUnlocks: Object.values(myMap) };
    },

    async toggleLike(projectId) {
      if (this.mode === 'server') {
        return await this._req(`/api/projects/${encodeURIComponent(projectId)}/like`, { method: 'POST' });
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录后点赞');
      const list = sdb.likes[projectId] || [];
      const idx = list.indexOf(user.id);
      let liked;
      if (idx >= 0) { list.splice(idx, 1); liked = false; }
      else { list.push(user.id); liked = true; }
      sdb.likes[projectId] = list;
      saveStaticDb(sdb);
      return { liked, likesCount: list.length };
    },

    async toggleFavorite(projectId) {
      if (this.mode === 'server') {
        return await this._req(`/api/projects/${encodeURIComponent(projectId)}/favorite`, { method: 'POST' });
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录后收藏');
      const list = sdb.favorites[projectId] || [];
      const idx = list.indexOf(user.id);
      let favorited;
      if (idx >= 0) { list.splice(idx, 1); favorited = false; }
      else { list.push(user.id); favorited = true; }
      sdb.favorites[projectId] = list;
      saveStaticDb(sdb);
      return { favorited, favoritesCount: list.length };
    },

    async shareProject(projectId, note = '') {
      if (this.mode === 'server') {
        return await this._req(`/api/projects/${encodeURIComponent(projectId)}/share`, {
          method: 'POST',
          json: { note }
        });
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      const p = sdb.projects.find((item) => item.id === projectId);
      if (!p) throw new Error('作品不存在');
      p.sharesCount = (Number(p.sharesCount) || 0) + 1;
      let repost = null;
      if (user) {
        repost = {
          id: makeLocalId('rp'),
          userId: user.id,
          projectId,
          note: note.trim() || `转发了作品《${p.title}》`,
          createdAt: new Date().toISOString()
        };
        sdb.reposts.unshift(repost);
      }
      saveStaticDb(sdb);
      const base = window.location.href.split('#')[0];
      const shareUrl = `${base}#/project/${encodeURIComponent(projectId)}`;
      const shareText = `我在 OneHub 发现了一个超赞的作品《${p.title}》，点击在线体验：${shareUrl}`;
      return { ok: true, sharesCount: p.sharesCount, shareUrl, shareText, repost };
    },

    async toggleFollow(userId) {
      if (this.mode === 'server') {
        return await this._req(`/api/users/${encodeURIComponent(userId)}/follow`, { method: 'POST' });
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录后关注作者');
      if (user.id === userId) throw new Error('不能关注自己');
      const list = sdb.follows[userId] || [];
      const idx = list.indexOf(user.id);
      let following;
      if (idx >= 0) { list.splice(idx, 1); following = false; }
      else { list.push(user.id); following = true; }
      sdb.follows[userId] = list;
      saveStaticDb(sdb);
      return { following, followersCount: list.length };
    },

    // --- Comments ---
    async getComments(projectId) {
      if (this.mode === 'server') {
        return await this._req(`/api/projects/${encodeURIComponent(projectId)}/comments`);
      }
      const sdb = loadStaticDb();
      const viewer = this._staticCurrentUser(sdb);
      const proj = sdb.projects.find((p) => p.id === projectId);
      const ownerId = proj ? proj.authorId : '';
      const fmt = (c) => {
        const author = sdb.users.find((u) => u.id === c.authorId);
        const replyTo = c.replyToUserId ? sdb.users.find((u) => u.id === c.replyToUserId) : null;
        const likes = Array.isArray(c.likes) ? c.likes : [];
        return {
          id: c.id,
          projectId: c.projectId,
          parentId: c.parentId || null,
          authorId: c.authorId,
          author: author
            ? { id: author.id, uid: author.uid, username: author.username, displayName: author.displayName, avatar: author.avatar, badge: author.badge || '' }
            : { id: c.authorId, uid: '', username: 'user', displayName: '创作者', avatar: './assets/avatars/default.svg', badge: '' },
          replyToUser: replyTo ? { id: replyTo.id, displayName: replyTo.displayName, username: replyTo.username } : null,
          content: c.content,
          likesCount: likes.length,
          liked: viewer ? likes.includes(viewer.id) : false,
          canDelete: viewer ? (viewer.id === c.authorId || viewer.id === ownerId) : false,
          createdAt: c.createdAt
        };
      };
      const all = sdb.comments.filter((c) => c.projectId === projectId).map(fmt);
      const roots = all.filter((c) => !c.parentId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const map = {};
      for (const c of all) {
        if (c.parentId) {
          map[c.parentId] = map[c.parentId] || [];
          map[c.parentId].push(c);
        }
      }
      for (const r of roots) {
        r.replies = (map[r.id] || []).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
      }
      return { comments: roots, total: all.length };
    },

    async addComment(projectId, { content, parentId = null, replyToUserId = null }) {
      if (this.mode === 'server') {
        const data = await this._req(`/api/projects/${encodeURIComponent(projectId)}/comments`, {
          method: 'POST',
          json: { content, parentId, replyToUserId }
        });
        return data.comment;
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录后发表评论');
      const txt = String(content || '').trim().slice(0, 1000);
      if (!txt) throw new Error('评论内容不能为空');
      let rootParent = parentId;
      let targetUser = replyToUserId;
      if (rootParent) {
        const p = sdb.comments.find((c) => c.id === rootParent);
        if (p) {
          if (p.parentId) rootParent = p.parentId;
          if (!targetUser) targetUser = p.authorId;
        }
      }
      const c = {
        id: makeLocalId('c'),
        projectId,
        authorId: user.id,
        parentId: rootParent || null,
        replyToUserId: targetUser || null,
        content: txt,
        likes: [],
        createdAt: new Date().toISOString()
      };
      sdb.comments.push(c);
      saveStaticDb(sdb);
      return c;
    },

    async toggleCommentLike(commentId) {
      if (this.mode === 'server') {
        return await this._req(`/api/comments/${encodeURIComponent(commentId)}/like`, { method: 'POST' });
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录');
      const c = sdb.comments.find((item) => item.id === commentId);
      if (!c) throw new Error('评论不存在');
      c.likes = Array.isArray(c.likes) ? c.likes : [];
      const idx = c.likes.indexOf(user.id);
      let liked;
      if (idx >= 0) { c.likes.splice(idx, 1); liked = false; }
      else { c.likes.push(user.id); liked = true; }
      saveStaticDb(sdb);
      return { liked, likesCount: c.likes.length };
    },

    async deleteComment(commentId) {
      if (this.mode === 'server') {
        return await this._req(`/api/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });
      }
      const sdb = loadStaticDb();
      const user = this._staticCurrentUser(sdb);
      if (!user) throw new Error('请先登录');
      sdb.comments = sdb.comments.filter((c) => c.id !== commentId && c.parentId !== commentId);
      saveStaticDb(sdb);
      return { ok: true };
    },

    // --- User Profile ---
    async getUserProfile(userId) {
      if (this.mode === 'server') {
        return await this._req(`/api/users/${encodeURIComponent(userId)}`);
      }
      const sdb = loadStaticDb();
      const viewer = this._staticCurrentUser(sdb);
      const target = sdb.users.find((u) => u.id === userId || u.username === userId || String(u.uid) === userId);
      if (!target) throw new Error('用户不存在');
      const user = this._staticPublicUser(sdb, target, viewer);
      const projects = sdb.projects.filter((p) => p.authorId === target.id).map((p) => this._staticFormatProject(sdb, p, viewer));
      const favorites = sdb.projects.filter((p) => (sdb.favorites[p.id] || []).includes(target.id)).map((p) => this._staticFormatProject(sdb, p, viewer));
      const reposts = sdb.reposts
        .filter((r) => r.userId === target.id)
        .map((r) => {
          const p = sdb.projects.find((item) => item.id === r.projectId);
          return p ? { id: r.id, note: r.note, createdAt: r.createdAt, project: this._staticFormatProject(sdb, p, viewer) } : null;
        })
        .filter(Boolean);
      const followers = (sdb.follows[target.id] || [])
        .map((uid) => sdb.users.find((u) => u.id === uid))
        .filter(Boolean)
        .map((u) => this._staticPublicUser(sdb, u, viewer));
      const following = [];
      for (const [uid, list] of Object.entries(sdb.follows)) {
        if (Array.isArray(list) && list.includes(target.id)) {
          const u = sdb.users.find((item) => item.id === uid);
          if (u) following.push(this._staticPublicUser(sdb, u, viewer));
        }
      }
      return { user, projects, favorites, reposts, followers, following };
    }
  };

  global.OneHubAPI = OneHubAPI;
})(window);
