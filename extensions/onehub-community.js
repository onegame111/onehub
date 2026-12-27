(function (globalScope) {
  'use strict';

  const Scratch = globalScope.Scratch;

  const USER_STORAGE_KEY = 'onehub_current_user_v1';
  const PROJECT_STORAGE_KEY = 'onehub_active_project_v1';
  const GUEST_UID_KEY = 'onehub_guest_uid_v1';
  const TOKEN_KEY = 'onehub_auth_token_v1';
  const CLOUD_LOCAL_PREFIX = 'onehub_cloudsave_v1:';
  const LB_LOCAL_PREFIX = 'onehub_leaderboard_v1:';
  const ACH_LOCAL_PREFIX = 'onehub_achievements_v1:';

  const MENU_ICON_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">' +
    '<defs><linearGradient id="oneComIc" x1="0%" y1="0%" x2="100%" y2="100%">' +
    '<stop offset="0%" stop-color="#0ea5e9"/><stop offset="55%" stop-color="#4f46e5"/><stop offset="100%" stop-color="#7c3aed"/>' +
    '</linearGradient></defs>' +
    '<rect x="2" y="2" width="60" height="60" rx="16" fill="url(#oneComIc)"/>' +
    '<circle cx="32" cy="32" r="18" fill="none" stroke="#ffffff" stroke-width="4.2" stroke-opacity="0.92"/>' +
    '<path d="M28 24 L33 20 L33 44" fill="none" stroke="#67e8f9" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<line x1="27" y1="44" x2="39" y2="44" stroke="#67e8f9" stroke-width="4.2" stroke-linecap="round"/>' +
    '<circle cx="48" cy="16" r="4.5" fill="#fde047"/>' +
    '</svg>';

  const MENU_ICON_URI = 'data:image/svg+xml;utf8,' + encodeURIComponent(MENU_ICON_SVG);

  function safeJsonParse(str, fallback) {
    try {
      const v = JSON.parse(str);
      return v == null ? fallback : v;
    } catch (_) {
      return fallback;
    }
  }

  function safeStorageGet(key) {
    try {
      return globalScope.localStorage ? globalScope.localStorage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      if (globalScope.localStorage) globalScope.localStorage.setItem(key, val);
    } catch (_) {}
  }

  function getOrCreateGuestUid() {
    let g = safeStorageGet(GUEST_UID_KEY);
    if (!g || !/^9\d{5}$/.test(g)) {
      g = String(900000 + Math.floor(Math.random() * 99999));
      safeStorageSet(GUEST_UID_KEY, g);
    }
    return g;
  }

  function calcAge(birthday) {
    if (!birthday || !/^\d{4}-\d{2}-\d{2}$/.test(birthday)) return 0;
    const parts = birthday.split('-').map(Number);
    const now = new Date();
    let age = now.getFullYear() - parts[0];
    const m = now.getMonth() + 1;
    const d = now.getDate();
    if (m < parts[1] || (m === parts[1] && d < parts[2])) age--;
    return age >= 0 && age <= 150 ? age : 0;
  }

  function showAchievementBanner(title, achId) {
    try {
      if (typeof document === 'undefined' || !document.body) return;
      let host = document.getElementById('onehub-ach-banner-host');
      if (!host) {
        host = document.createElement('div');
        host.id = 'onehub-ach-banner-host';
        host.style.cssText =
          'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:99999;' +
          'display:flex;flex-direction:column;gap:8px;pointer-events:none;align-items:center;';
        document.body.appendChild(host);
      }
      const card = document.createElement('div');
      card.style.cssText =
        'display:flex;align-items:center;gap:12px;padding:10px 18px;border-radius:999px;' +
        'background:linear-gradient(135deg,rgba(15,23,42,0.96),rgba(49,46,129,0.96));' +
        'border:1.5px solid rgba(56,189,248,0.65);color:#f8fafc;' +
        'box-shadow:0 12px 32px rgba(15,23,42,0.5),0 0 20px rgba(56,189,248,0.28);' +
        'font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC",sans-serif;' +
        'opacity:0;transform:translateY(-14px) scale(0.94);transition:all 0.28s cubic-bezier(0.22,1,0.36,1);';
      card.innerHTML =
        '<div style="width:32px;height:32px;border-radius:50%;background:linear-gradient(135deg,#f59e0b,#fbbf24);' +
        'display:flex;align-items:center;justify-content:center;flex-shrink:0;box-shadow:0 0 12px rgba(251,191,36,0.5);">' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="#0f172a"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg></div>' +
        '<div><div style="font-size:11px;font-weight:700;color:#38bdf8;letter-spacing:0.04em;">成就解锁 · ONEHUB</div>' +
        '<div style="font-size:14px;font-weight:700;color:#ffffff;">' +
        String(title || achId || '新成就').replace(/[<>&"]/g, '') +
        '</div></div>';
      host.appendChild(card);
      requestAnimationFrame(() => {
        card.style.opacity = '1';
        card.style.transform = 'translateY(0) scale(1)';
      });
      setTimeout(() => {
        card.style.opacity = '0';
        card.style.transform = 'translateY(-10px) scale(0.96)';
        setTimeout(() => card.remove(), 320);
      }, 3600);
    } catch (_) {}
  }

  class OneHubCommunityExtension {
    constructor() {
      this.guestUid = getOrCreateGuestUid();
      this.user = null;
      this.project = {
        id: 'local_preview',
        title: 'OneHub 作品',
        authorName: 'OneHub 创作者',
        authorUid: '100001',
        likesCount: 0,
        favoritesCount: 0,
        views: 0
      };
      this.apiAvailable = null; // null = unknown, true = server, false = static
      this.cloudCache = Object.create(null);
      this.leaderboardCache = Object.create(null); // board -> entries[]
      this.achievementsCache = Object.create(null); // achId -> { id, title, unlockedAt }

      this._syncFromEnvironment();
      this._bindListeners();
      this._prefetchServerState();
    }

    _getApiBase() {
      try {
        if (typeof location !== 'undefined' && (location.protocol === 'http:' || location.protocol === 'https:')) {
          return location.origin;
        }
      } catch (_) {}
      return '';
    }

    _getAuthHeaders() {
      const headers = { 'Content-Type': 'application/json' };
      const tok = safeStorageGet(TOKEN_KEY);
      if (tok) headers['Authorization'] = 'Bearer ' + tok;
      return headers;
    }

    _syncFromEnvironment() {
      // 1. Read user from localStorage
      const rawUser = safeStorageGet(USER_STORAGE_KEY);
      const parsedUser = rawUser ? safeJsonParse(rawUser, null) : null;
      if (parsedUser && parsedUser.uid) {
        this.user = parsedUser;
      } else {
        this.user = null;
      }

      // 2. Read project from URL params & localStorage
      const rawProj = safeStorageGet(PROJECT_STORAGE_KEY);
      const parsedProj = rawProj ? safeJsonParse(rawProj, null) : null;
      if (parsedProj && parsedProj.id) {
        this.project = Object.assign({}, this.project, parsedProj);
      }

      try {
        if (typeof location !== 'undefined' && location.search) {
          const params = new URLSearchParams(location.search);
          const pid = params.get('projectId') || params.get('id');
          if (pid) this.project.id = pid;
          if (params.get('title')) this.project.title = params.get('title');
          if (params.get('authorName')) this.project.authorName = params.get('authorName');
          if (params.get('authorUid')) this.project.authorUid = params.get('authorUid');
        }
      } catch (_) {}

      // 3. Load local caches for current (projectId, uid)
      this._loadLocalCaches();
    }

    _getEffectiveUid() {
      return this.user && this.user.uid ? String(this.user.uid) : this.guestUid;
    }

    _getEffectiveName() {
      return this.user && this.user.displayName ? String(this.user.displayName) : ('One访客_' + this.guestUid.slice(-3));
    }

    _loadLocalCaches() {
      const pid = this.project.id || 'local_preview';
      const uid = this._getEffectiveUid();
      const savedCloud = safeJsonParse(safeStorageGet(CLOUD_LOCAL_PREFIX + pid + ':' + uid), {});
      this.cloudCache = Object.assign(Object.create(null), savedCloud || {});

      const savedLb = safeJsonParse(safeStorageGet(LB_LOCAL_PREFIX + pid), {});
      this.leaderboardCache = Object.assign(Object.create(null), savedLb || {});

      const savedAch = safeJsonParse(safeStorageGet(ACH_LOCAL_PREFIX + pid + ':' + uid), {});
      this.achievementsCache = Object.assign(Object.create(null), savedAch || {});
    }

    _persistLocalCloud() {
      const pid = this.project.id || 'local_preview';
      const uid = this._getEffectiveUid();
      safeStorageSet(CLOUD_LOCAL_PREFIX + pid + ':' + uid, JSON.stringify(this.cloudCache));
    }

    _persistLocalLeaderboard() {
      const pid = this.project.id || 'local_preview';
      safeStorageSet(LB_LOCAL_PREFIX + pid, JSON.stringify(this.leaderboardCache));
    }

    _persistLocalAchievements() {
      const pid = this.project.id || 'local_preview';
      const uid = this._getEffectiveUid();
      safeStorageSet(ACH_LOCAL_PREFIX + pid + ':' + uid, JSON.stringify(this.achievementsCache));
    }

    _bindListeners() {
      if (typeof globalScope.addEventListener !== 'function') return;
      try {
        globalScope.addEventListener('storage', (ev) => {
          if (ev.key === USER_STORAGE_KEY || ev.key === PROJECT_STORAGE_KEY) {
            this._syncFromEnvironment();
            this._prefetchServerState();
          }
        });
        globalScope.addEventListener('message', (ev) => {
          const msg = ev && ev.data;
          if (!msg || typeof msg !== 'object') return;
          if (msg.type === 'ONEHUB_CONTEXT_UPDATE') {
            if (msg.user !== undefined) this.user = msg.user;
            if (msg.project && typeof msg.project === 'object') {
              this.project = Object.assign({}, this.project, msg.project);
            }
            this._loadLocalCaches();
            this._prefetchServerState();
          }
        });
      } catch (_) {}
    }

    async _prefetchServerState() {
      const base = this._getApiBase();
      const pid = this.project.id;
      if (!base || !pid || pid === 'local_preview') return;
      const uid = this._getEffectiveUid();
      try {
        const [csResp, lbResp, achResp] = await Promise.all([
          fetch(`${base}/api/projects/${encodeURIComponent(pid)}/cloudsave?uid=${encodeURIComponent(uid)}`, {
            headers: this._getAuthHeaders()
          }).catch(() => null),
          fetch(`${base}/api/projects/${encodeURIComponent(pid)}/leaderboard?uid=${encodeURIComponent(uid)}`, {
            headers: this._getAuthHeaders()
          }).catch(() => null),
          fetch(`${base}/api/projects/${encodeURIComponent(pid)}/achievements?uid=${encodeURIComponent(uid)}`, {
            headers: this._getAuthHeaders()
          }).catch(() => null)
        ]);
        if (csResp && csResp.ok) {
          this.apiAvailable = true;
          const data = await csResp.json().catch(() => null);
          if (data && data.data && typeof data.data === 'object') {
            Object.assign(this.cloudCache, data.data);
            this._persistLocalCloud();
          }
        } else if (csResp && csResp.status === 404) {
          this.apiAvailable = false;
        }
        if (lbResp && lbResp.ok) {
          const data = await lbResp.json().catch(() => null);
          if (data && data.board && Array.isArray(data.entries)) {
            this.leaderboardCache[data.board] = data.entries;
            this._persistLocalLeaderboard();
          }
        }
        if (achResp && achResp.ok) {
          const data = await achResp.json().catch(() => null);
          if (data && Array.isArray(data.myUnlocks)) {
            for (const item of data.myUnlocks) {
              if (item && item.id) this.achievementsCache[item.id] = item;
            }
            this._persistLocalAchievements();
          }
        }
      } catch (_) {}
    }

    _notifyParent(type, payload) {
      try {
        if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
          window.parent.postMessage(Object.assign({ type, projectId: this.project.id }, payload || {}), '*');
        }
      } catch (_) {}
    }

    getInfo() {
      const BlockType = (Scratch && Scratch.BlockType) || {
        COMMAND: 'command',
        REPORTER: 'reporter',
        BOOLEAN: 'Boolean'
      };
      const ArgumentType = (Scratch && Scratch.ArgumentType) || {
        STRING: 'string',
        NUMBER: 'number'
      };

      return {
        id: 'onehubuser',
        name: 'One 社区扩展',
        color1: '#0EA5E9',
        color2: '#0284C7',
        color3: '#0369A1',
        menuIconURI: MENU_ICON_URI,
        blockIconURI: MENU_ICON_URI,
        blocks: [
          // --- 用户与作品信息 ---
          {
            opcode: 'isLoggedIn',
            blockType: BlockType.BOOLEAN,
            text: '当前用户已登录?'
          },
          {
            opcode: 'getUserField',
            blockType: BlockType.REPORTER,
            text: '当前用户的 [FIELD]',
            arguments: {
              FIELD: {
                type: ArgumentType.STRING,
                menu: 'userFields',
                defaultValue: '昵称'
              }
            }
          },
          {
            opcode: 'getProjectField',
            blockType: BlockType.REPORTER,
            text: '当前作品的 [FIELD]',
            arguments: {
              FIELD: {
                type: ArgumentType.STRING,
                menu: 'projectFields',
                defaultValue: '标题'
              }
            }
          },
          '---',
          // --- 玩家独立云存档 ---
          {
            opcode: 'saveCloudData',
            blockType: BlockType.COMMAND,
            text: '保存玩家云存档 键 [KEY] 值 [VAL]',
            arguments: {
              KEY: { type: ArgumentType.STRING, defaultValue: 'level' },
              VAL: { type: ArgumentType.STRING, defaultValue: '1' }
            }
          },
          {
            opcode: 'loadCloudData',
            blockType: BlockType.REPORTER,
            text: '读取玩家云存档 键 [KEY] 默认值 [DEF]',
            arguments: {
              KEY: { type: ArgumentType.STRING, defaultValue: 'level' },
              DEF: { type: ArgumentType.STRING, defaultValue: '0' }
            }
          },
          {
            opcode: 'hasCloudData',
            blockType: BlockType.BOOLEAN,
            text: '存在云存档 [KEY]?',
            arguments: {
              KEY: { type: ArgumentType.STRING, defaultValue: 'level' }
            }
          },
          {
            opcode: 'deleteCloudData',
            blockType: BlockType.COMMAND,
            text: '删除玩家云存档 键 [KEY]',
            arguments: {
              KEY: { type: ArgumentType.STRING, defaultValue: 'level' }
            }
          },
          '---',
          // --- 作品实时排行榜 ---
          {
            opcode: 'submitScore',
            blockType: BlockType.COMMAND,
            text: '提交排行榜分数 [SCORE] 榜单 [BOARD]',
            arguments: {
              SCORE: { type: ArgumentType.NUMBER, defaultValue: 100 },
              BOARD: { type: ArgumentType.STRING, defaultValue: '默认榜' }
            }
          },
          {
            opcode: 'getLeaderboardEntry',
            blockType: BlockType.REPORTER,
            text: '获取榜单 [BOARD] 第 [RANK] 名的 [FIELD]',
            arguments: {
              BOARD: { type: ArgumentType.STRING, defaultValue: '默认榜' },
              RANK: { type: ArgumentType.NUMBER, defaultValue: 1 },
              FIELD: {
                type: ArgumentType.STRING,
                menu: 'leaderboardFields',
                defaultValue: '昵称'
              }
            }
          },
          {
            opcode: 'getMyBestScore',
            blockType: BlockType.REPORTER,
            text: '我在榜单 [BOARD] 的最高分',
            arguments: {
              BOARD: { type: ArgumentType.STRING, defaultValue: '默认榜' }
            }
          },
          '---',
          // --- 作品成就徽章系统 ---
          {
            opcode: 'unlockAchievement',
            blockType: BlockType.COMMAND,
            text: '解锁作品成就 [ACH_ID] 名称 [TITLE]',
            arguments: {
              ACH_ID: { type: ArgumentType.STRING, defaultValue: 'first_win' },
              TITLE: { type: ArgumentType.STRING, defaultValue: '首次通关' }
            }
          },
          {
            opcode: 'hasAchievement',
            blockType: BlockType.BOOLEAN,
            text: '已解锁成就 [ACH_ID]?',
            arguments: {
              ACH_ID: { type: ArgumentType.STRING, defaultValue: 'first_win' }
            }
          }
        ],
        menus: {
          userFields: {
            acceptReporters: true,
            items: ['昵称', '固定UID', '性别', '生日', '年龄', '个性签名', '头像URL', 'One币余额']
          },
          projectFields: {
            acceptReporters: true,
            items: ['作品ID', '标题', '作者昵称', '作者固定UID', '点赞数', '收藏数', '播放量']
          },
          leaderboardFields: {
            acceptReporters: true,
            items: ['昵称', '分数', '固定UID']
          }
        }
      };
    }

    // --- Block Implementations ---
    isLoggedIn() {
      this._syncFromEnvironment();
      return Boolean(this.user && this.user.uid);
    }

    getUserField(args) {
      this._syncFromEnvironment();
      const field = String((args && args.FIELD) || '昵称');
      const u = this.user;
      switch (field) {
        case '昵称':
          return this._getEffectiveName();
        case '固定UID':
          return this._getEffectiveUid();
        case '性别':
          return u && u.gender ? String(u.gender) : '保密';
        case '生日':
          return u && u.birthday ? String(u.birthday) : '';
        case '年龄':
          if (!u) return 0;
          return typeof u.age === 'number' ? u.age : calcAge(u.birthday || '');
        case '个性签名':
          return u && u.bio ? String(u.bio) : '';
        case '头像URL':
          return u && u.avatar ? String(u.avatar) : './assets/avatars/default.svg';
        case 'One币余额':
          return u && typeof u.coins === 'number' ? u.coins : 0;
        default:
          return '';
      }
    }

    getProjectField(args) {
      this._syncFromEnvironment();
      const field = String((args && args.FIELD) || '标题');
      const p = this.project || {};
      switch (field) {
        case '作品ID':
          return String(p.id || 'local_preview');
        case '标题':
          return String(p.title || 'OneHub 作品');
        case '作者昵称':
          return String(p.authorName || 'OneHub 创作者');
        case '作者固定UID':
          return String(p.authorUid || '100001');
        case '点赞数':
          return Number(p.likesCount) || 0;
        case '收藏数':
          return Number(p.favoritesCount) || 0;
        case '播放量':
          return Number(p.views) || 0;
        default:
          return '';
      }
    }

    async saveCloudData(args) {
      this._syncFromEnvironment();
      const key = String((args && args.KEY) || '').trim().slice(0, 64);
      if (!key) return;
      const val = String((args && args.VAL) ?? '').slice(0, 4096);
      this.cloudCache[key] = val;
      this._persistLocalCloud();

      const base = this._getApiBase();
      const pid = this.project.id;
      if (base && pid && pid !== 'local_preview' && this.apiAvailable !== false) {
        try {
          const resp = await fetch(`${base}/api/projects/${encodeURIComponent(pid)}/cloudsave`, {
            method: 'POST',
            headers: this._getAuthHeaders(),
            body: JSON.stringify({ key, value: val, uid: this._getEffectiveUid() })
          });
          if (resp.status === 404) this.apiAvailable = false;
        } catch (_) {}
      }
    }

    loadCloudData(args) {
      const key = String((args && args.KEY) || '').trim().slice(0, 64);
      const def = (args && args.DEF) !== undefined ? String(args.DEF) : '';
      if (!key) return def;
      if (Object.prototype.hasOwnProperty.call(this.cloudCache, key)) {
        return String(this.cloudCache[key]);
      }
      return def;
    }

    hasCloudData(args) {
      const key = String((args && args.KEY) || '').trim().slice(0, 64);
      return Boolean(key && Object.prototype.hasOwnProperty.call(this.cloudCache, key));
    }

    async deleteCloudData(args) {
      const key = String((args && args.KEY) || '').trim().slice(0, 64);
      if (!key) return;
      delete this.cloudCache[key];
      this._persistLocalCloud();

      const base = this._getApiBase();
      const pid = this.project.id;
      if (base && pid && pid !== 'local_preview' && this.apiAvailable !== false) {
        try {
          await fetch(
            `${base}/api/projects/${encodeURIComponent(pid)}/cloudsave?key=${encodeURIComponent(key)}&uid=${encodeURIComponent(this._getEffectiveUid())}`,
            { method: 'DELETE', headers: this._getAuthHeaders() }
          );
        } catch (_) {}
      }
    }

    async submitScore(args) {
      this._syncFromEnvironment();
      const board = String((args && args.BOARD) || '默认榜').trim().slice(0, 40) || '默认榜';
      const score = Number(args && args.SCORE);
      if (!Number.isFinite(score)) return;
      const uid = this._getEffectiveUid();
      const displayName = this._getEffectiveName();
      const avatar = (this.user && this.user.avatar) || './assets/avatars/default.svg';

      const list = Array.isArray(this.leaderboardCache[board]) ? this.leaderboardCache[board] : [];
      const existing = list.find((e) => String(e.uid) === uid);
      if (existing) {
        existing.displayName = displayName;
        if (score > existing.score) {
          existing.score = score;
          existing.updatedAt = new Date().toISOString();
        }
      } else {
        list.push({ uid, displayName, avatar, score, updatedAt: new Date().toISOString() });
      }
      list.sort((a, b) => b.score - a.score);
      this.leaderboardCache[board] = list.slice(0, 50);
      this._persistLocalLeaderboard();

      const base = this._getApiBase();
      const pid = this.project.id;
      if (base && pid && pid !== 'local_preview' && this.apiAvailable !== false) {
        try {
          const resp = await fetch(`${base}/api/projects/${encodeURIComponent(pid)}/leaderboard`, {
            method: 'POST',
            headers: this._getAuthHeaders(),
            body: JSON.stringify({ board, score, uid, displayName, avatar })
          });
          if (resp.ok) {
            const data = await resp.json().catch(() => null);
            if (data && Array.isArray(data.entries)) {
              this.leaderboardCache[board] = data.entries;
              this._persistLocalLeaderboard();
            }
          } else if (resp.status === 404) {
            this.apiAvailable = false;
          }
        } catch (_) {}
      }
      this._notifyParent('ONEHUB_LEADERBOARD_UPDATED', { board, score, uid, displayName });
    }

    getLeaderboardEntry(args) {
      const board = String((args && args.BOARD) || '默认榜').trim().slice(0, 40) || '默认榜';
      const rank = Math.max(1, Math.floor(Number(args && args.RANK) || 1));
      const field = String((args && args.FIELD) || '昵称');
      const list = Array.isArray(this.leaderboardCache[board]) ? this.leaderboardCache[board] : [];
      const entry = list[rank - 1];
      if (!entry) return field === '分数' ? 0 : '';
      if (field === '分数') return Number(entry.score) || 0;
      if (field === '固定UID') return String(entry.uid || '');
      return String(entry.displayName || '');
    }

    getMyBestScore(args) {
      const board = String((args && args.BOARD) || '默认榜').trim().slice(0, 40) || '默认榜';
      const uid = this._getEffectiveUid();
      const list = Array.isArray(this.leaderboardCache[board]) ? this.leaderboardCache[board] : [];
      const found = list.find((e) => String(e.uid) === uid);
      return found ? Number(found.score) || 0 : 0;
    }

    async unlockAchievement(args) {
      this._syncFromEnvironment();
      const achId = String((args && args.ACH_ID) || '').trim().slice(0, 48);
      if (!achId) return;
      const title = String((args && args.TITLE) || achId).trim().slice(0, 64) || achId;
      const uid = this._getEffectiveUid();

      const already = Boolean(this.achievementsCache[achId]);
      if (!already) {
        this.achievementsCache[achId] = {
          id: achId,
          title,
          unlockedAt: new Date().toISOString()
        };
        this._persistLocalAchievements();
        showAchievementBanner(title, achId);
      }

      const base = this._getApiBase();
      const pid = this.project.id;
      if (base && pid && pid !== 'local_preview' && this.apiAvailable !== false) {
        try {
          const resp = await fetch(`${base}/api/projects/${encodeURIComponent(pid)}/achievements`, {
            method: 'POST',
            headers: this._getAuthHeaders(),
            body: JSON.stringify({
              achievementId: achId,
              title,
              uid,
              displayName: this._getEffectiveName()
            })
          });
          if (resp.status === 404) this.apiAvailable = false;
        } catch (_) {}
      }
      this._notifyParent('ONEHUB_ACHIEVEMENT_UNLOCKED', { achievementId: achId, title, uid, newlyUnlocked: !already });
    }

    hasAchievement(args) {
      const achId = String((args && args.ACH_ID) || '').trim().slice(0, 48);
      return Boolean(achId && this.achievementsCache[achId]);
    }
  }

  if (Scratch && Scratch.extensions && typeof Scratch.extensions.register === 'function') {
    Scratch.extensions.register(new OneHubCommunityExtension());
  } else {
    globalScope.OneHubCommunityExtension = OneHubCommunityExtension;
  }
})(typeof self !== 'undefined' ? self : window);
