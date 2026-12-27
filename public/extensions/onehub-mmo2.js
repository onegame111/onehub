(function (globalScope) {
  'use strict';

  const Scratch = globalScope.Scratch;

  const MENU_ICON_SVG =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">' +
    '<defs><linearGradient id="mmoIc" x1="0%" y1="0%" x2="100%" y2="100%">' +
    '<stop offset="0%" stop-color="#4f46e5"/><stop offset="100%" stop-color="#06b6d4"/>' +
    '</linearGradient></defs>' +
    '<rect x="2" y="2" width="60" height="60" rx="16" fill="url(#mmoIc)"/>' +
    '<g stroke="#e0f2fe" stroke-width="2.6" stroke-linecap="round">' +
    '<line x1="32" y1="32" x2="17" y2="19"/><line x1="32" y1="32" x2="48" y2="19"/>' +
    '<line x1="32" y1="32" x2="18" y2="46"/><line x1="32" y1="32" x2="47" y2="46"/></g>' +
    '<circle cx="17" cy="19" r="5" fill="#67e8f9"/><circle cx="48" cy="19" r="5" fill="#ffffff"/>' +
    '<circle cx="18" cy="46" r="4.5" fill="#c7d2fe"/><circle cx="47" cy="46" r="4.5" fill="#67e8f9"/>' +
    '<circle cx="32" cy="32" r="9.5" fill="#ffffff"/><circle cx="32" cy="32" r="4.2" fill="#4f46e5"/>' +
    '</svg>';

  const MENU_ICON_URI = 'data:image/svg+xml;utf8,' + encodeURIComponent(MENU_ICON_SVG);

  function toStr(val, fallback) {
    if (val === undefined || val === null) return fallback !== undefined ? fallback : '';
    return String(val);
  }

  function toNum(val, fallback) {
    const n = Number(val);
    return Number.isFinite(n) ? n : (fallback !== undefined ? fallback : 0);
  }

  function clampMaxPlayers(val) {
    const n = Math.floor(toNum(val, 100));
    if (n < 1) return 1;
    if (n > 200) return 200;
    return n;
  }

  function randomId(prefix) {
    const rand = Math.random().toString(36).slice(2, 8);
    const ts = Date.now().toString(36).slice(-4);
    return `${prefix}_${ts}${rand}`;
  }

  function safeParseJson(str) {
    try {
      return JSON.parse(str);
    } catch (_) {
      return null;
    }
  }

  class OneHubMMO2 {
    constructor() {
      this.isUnsandboxed = Boolean(
        Scratch &&
        Scratch.extensions &&
        Scratch.extensions.unsandboxed &&
        Scratch.vm &&
        Scratch.vm.runtime
      );

      // Connection & transport state
      this.transport = 'none'; // 'none' | 'ws' | 'bc' | 'sim'
      this.connected = false;
      this.statusText = 'disconnected';
      this.lastError = '';
      this.serverUrl = '';
      this.manualDisconnect = false;

      // WebSocket & reconnect state
      this.ws = null;
      this.reconnectAttempts = 0;
      this.reconnectTimer = null;
      this.pingTimer = null;
      this.lastPingSentAt = 0;
      this.latencyMs = 0;

      // BroadcastChannel state
      this.bc = null;
      this.bcPeersSeen = new Map();
      this.bcHeartbeatTimer = null;
      this.joinOrder = Date.now() * 1000 + Math.floor(Math.random() * 1000);

      // Simulated 20-player room state
      this.simTimer = null;
      this.simCount = 20;

      // Player & room state
      this.myId = '';
      this.myName = '玩家';
      this.roomId = '';
      this.roomTag = 'default';
      this.roomMax = 100;
      this.hostId = '';
      this.players = new Map(); // id -> { id, name, x, y, dir, costume, props }
      this.roomData = Object.create(null);

      // 20Hz outgoing state sync throttle & delta buffer
      this.lastSentTransform = { x: null, y: null, dir: null, costume: null };
      this.pendingDelta = null;
      this.lastFlushAt = 0;
      this.flushTimer = null;

      // Events & Hat trigger state
      this.lastEventName = null;
      this.lastEventData = '';
      this.lastEventSender = '';
      this.lastChangedPlayerId = '';
      this._pendingJoinPulse = false;
      this._pendingLeavePulse = false;
      this._pendingEventPulses = new Set();

      // Pending async resolvers
      this._joinResolvers = [];

      // Bind unload cleanup when running in browser window
      if (typeof globalScope.addEventListener === 'function') {
        try {
          globalScope.addEventListener('beforeunload', () => {
            this._sendBcLeave();
          });
        } catch (_) {}
      }
    }

    getInfo() {
      const BlockType = (Scratch && Scratch.BlockType) || {
        COMMAND: 'command',
        REPORTER: 'reporter',
        BOOLEAN: 'Boolean',
        HAT: 'hat',
        EVENT: 'event'
      };
      const ArgumentType = (Scratch && Scratch.ArgumentType) || {
        STRING: 'string',
        NUMBER: 'number'
      };

      const edgeFallback = !this.isUnsandboxed;

      return {
        id: 'onehubmmo',
        name: '联机 2.0 (百人MMO)',
        color1: '#4F46E5',
        color2: '#4338CA',
        color3: '#3730A3',
        menuIconURI: MENU_ICON_URI,
        blockIconURI: MENU_ICON_URI,
        blocks: [
          // --- 连接与房间 ---
          {
            opcode: 'connect',
            blockType: BlockType.COMMAND,
            text: '连接联机服务器 [URL] 昵称 [NAME]',
            arguments: {
              URL: { type: ArgumentType.STRING, defaultValue: 'auto' },
              NAME: { type: ArgumentType.STRING, defaultValue: '玩家' }
            }
          },
          {
            opcode: 'joinRoom',
            blockType: BlockType.COMMAND,
            text: '加入或创建房间 [ROOM] 最大人数 [MAX]',
            arguments: {
              ROOM: { type: ArgumentType.STRING, defaultValue: 'lobby' },
              MAX: { type: ArgumentType.NUMBER, defaultValue: 100 }
            }
          },
          {
            opcode: 'quickMatch',
            blockType: BlockType.COMMAND,
            text: '快速匹配房间 分组 [TAG] 最大人数 [MAX]',
            arguments: {
              TAG: { type: ArgumentType.STRING, defaultValue: 'default' },
              MAX: { type: ArgumentType.NUMBER, defaultValue: 100 }
            }
          },
          {
            opcode: 'leaveRoom',
            blockType: BlockType.COMMAND,
            text: '离开当前房间'
          },
          {
            opcode: 'isConnected',
            blockType: BlockType.BOOLEAN,
            text: '已连接联机服务器?'
          },
          {
            opcode: 'isHost',
            blockType: BlockType.BOOLEAN,
            text: '我是房主?'
          },
          {
            opcode: 'getRoomId',
            blockType: BlockType.REPORTER,
            text: '当前房间号'
          },
          {
            opcode: 'getMyId',
            blockType: BlockType.REPORTER,
            text: '我的玩家ID'
          },
          {
            opcode: 'getOnlineCount',
            blockType: BlockType.REPORTER,
            text: '房间在线人数'
          },
          {
            opcode: 'getLatency',
            blockType: BlockType.REPORTER,
            text: '网络延迟ms'
          },
          {
            opcode: 'getStatus',
            blockType: BlockType.REPORTER,
            text: '联机状态'
          },
          '---',
          // --- 百人高频状态与属性同步 ---
          {
            opcode: 'syncTransform',
            blockType: BlockType.COMMAND,
            text: '同步我的位置 x:[X] y:[Y] 方向:[DIR] 造型:[COSTUME]',
            arguments: {
              X: { type: ArgumentType.NUMBER, defaultValue: 0 },
              Y: { type: ArgumentType.NUMBER, defaultValue: 0 },
              DIR: { type: ArgumentType.NUMBER, defaultValue: 90 },
              COSTUME: { type: ArgumentType.STRING, defaultValue: '1' }
            }
          },
          {
            opcode: 'setMyProp',
            blockType: BlockType.COMMAND,
            text: '设置我的属性 [KEY] 为 [VAL]',
            arguments: {
              KEY: { type: ArgumentType.STRING, defaultValue: 'hp' },
              VAL: { type: ArgumentType.STRING, defaultValue: '100' }
            }
          },
          {
            opcode: 'getPlayerField',
            blockType: BlockType.REPORTER,
            text: '玩家 [PID] 的 [FIELD]',
            arguments: {
              PID: { type: ArgumentType.STRING, defaultValue: '' },
              FIELD: { type: ArgumentType.STRING, menu: 'playerField', defaultValue: 'x' }
            }
          },
          {
            opcode: 'getPlayerProp',
            blockType: BlockType.REPORTER,
            text: '玩家 [PID] 的属性 [KEY]',
            arguments: {
              PID: { type: ArgumentType.STRING, defaultValue: '' },
              KEY: { type: ArgumentType.STRING, defaultValue: 'hp' }
            }
          },
          {
            opcode: 'getPlayerCount',
            blockType: BlockType.REPORTER,
            text: '在线玩家总数'
          },
          {
            opcode: 'getPlayerIdAt',
            blockType: BlockType.REPORTER,
            text: '第 [IDX] 个在线玩家ID',
            arguments: {
              IDX: { type: ArgumentType.NUMBER, defaultValue: 1 }
            }
          },
          {
            opcode: 'getPlayerIdsJson',
            blockType: BlockType.REPORTER,
            text: '在线玩家ID列表JSON'
          },
          '---',
          // --- 房间共享数据 & 实时事件系统 ---
          {
            opcode: 'setRoomData',
            blockType: BlockType.COMMAND,
            text: '设置房间共享数据 [KEY] 为 [VAL]',
            arguments: {
              KEY: { type: ArgumentType.STRING, defaultValue: 'map' },
              VAL: { type: ArgumentType.STRING, defaultValue: 'arena' }
            }
          },
          {
            opcode: 'getRoomData',
            blockType: BlockType.REPORTER,
            text: '获取房间共享数据 [KEY]',
            arguments: {
              KEY: { type: ArgumentType.STRING, defaultValue: 'map' }
            }
          },
          {
            opcode: 'sendEvent',
            blockType: BlockType.COMMAND,
            text: '向 [SCOPE] 发送事件 [EVT] 数据 [DATA] 目标ID [PID]',
            arguments: {
              SCOPE: { type: ArgumentType.STRING, menu: 'eventScope', defaultValue: 'all' },
              EVT: { type: ArgumentType.STRING, defaultValue: 'chat' },
              DATA: { type: ArgumentType.STRING, defaultValue: 'hello' },
              PID: { type: ArgumentType.STRING, defaultValue: '' }
            }
          },
          {
            opcode: 'whenEvent',
            blockType: BlockType.HAT,
            isEdgeActivated: edgeFallback,
            shouldRestartExistingThreads: false,
            text: '当收到联机事件 [EVT]',
            arguments: {
              EVT: { type: ArgumentType.STRING, defaultValue: 'chat' }
            }
          },
          {
            opcode: 'whenPlayerJoin',
            blockType: edgeFallback ? BlockType.HAT : BlockType.EVENT,
            isEdgeActivated: edgeFallback,
            shouldRestartExistingThreads: false,
            text: '当有玩家加入房间'
          },
          {
            opcode: 'whenPlayerLeave',
            blockType: edgeFallback ? BlockType.HAT : BlockType.EVENT,
            isEdgeActivated: edgeFallback,
            shouldRestartExistingThreads: false,
            text: '当有玩家离开房间'
          },
          {
            opcode: 'getLastEventData',
            blockType: BlockType.REPORTER,
            text: '最新事件数据'
          },
          {
            opcode: 'getLastEventSender',
            blockType: BlockType.REPORTER,
            text: '最新事件发送者ID'
          },
          {
            opcode: 'getLastChangedPlayerId',
            blockType: BlockType.REPORTER,
            text: '最新变动玩家ID'
          }
        ],
        menus: {
          playerField: {
            acceptReporters: true,
            items: [
              { text: 'x', value: 'x' },
              { text: 'y', value: 'y' },
              { text: '方向', value: 'dir' },
              { text: '造型', value: 'costume' },
              { text: '昵称', value: 'name' }
            ]
          },
          eventScope: {
            acceptReporters: true,
            items: [
              { text: '所有人', value: 'all' },
              { text: '除自己外', value: 'others' },
              { text: '指定玩家', value: 'target' }
            ]
          }
        }
      };
    }

    // ==================== Internal Helpers ====================

    _defaultPlayerName() {
      try {
        if (Scratch && Scratch.vm && Scratch.vm.runtime && Scratch.vm.runtime.ioDevices && Scratch.vm.runtime.ioDevices.userData) {
          const u = Scratch.vm.runtime.ioDevices.userData.getUsername();
          if (u && String(u).trim()) return String(u).trim().slice(0, 32);
        }
      } catch (_) {}
      return '玩家' + Math.floor(100 + Math.random() * 900);
    }

    _resolveAutoWsUrl() {
      try {
        const loc = globalScope.location;
        if (!loc || !loc.host) return null;
        if (loc.protocol !== 'http:' && loc.protocol !== 'https:') return null;
        // Static GitHub Pages has no WS backend; immediately use BroadcastChannel fallback
        if (/\.github\.io$/i.test(loc.hostname)) return null;
        const proto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${proto}//${loc.host}/mmo`;
      } catch (_) {
        return null;
      }
    }

    _ensureSelfPlayer() {
      if (!this.myId) this.myId = randomId('p');
      let me = this.players.get(this.myId);
      if (!me) {
        me = {
          id: this.myId,
          name: this.myName,
          x: 0,
          y: 0,
          dir: 90,
          costume: '1',
          props: Object.create(null)
        };
        this.players.set(this.myId, me);
      } else {
        me.name = this.myName;
      }
      return me;
    }

    _clearTimers() {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      if (this.pingTimer) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      if (this.flushTimer) {
        clearTimeout(this.flushTimer);
        this.flushTimer = null;
      }
      if (this.bcHeartbeatTimer) {
        clearInterval(this.bcHeartbeatTimer);
        this.bcHeartbeatTimer = null;
      }
      if (this.simTimer) {
        clearInterval(this.simTimer);
        this.simTimer = null;
      }
    }

    _teardownTransport() {
      this._clearTimers();
      this._sendBcLeave();
      if (this.ws) {
        try {
          this.ws.onopen = null;
          this.ws.onmessage = null;
          this.ws.onerror = null;
          this.ws.onclose = null;
          this.ws.close(1000, 'reconnect');
        } catch (_) {}
        this.ws = null;
      }
      if (this.bc) {
        try {
          this.bc.close();
        } catch (_) {}
        this.bc = null;
      }
      this.bcPeersSeen.clear();
      this.pendingDelta = null;
      this.lastSentTransform = { x: null, y: null, dir: null, costume: null };
    }

    _fireHatEvent(evtName, data, senderId) {
      this.lastEventName = toStr(evtName, '');
      this.lastEventData = toStr(data, '');
      this.lastEventSender = toStr(senderId, '');
      if (this.isUnsandboxed) {
        try {
          Scratch.vm.runtime.startHats('onehubmmo_whenEvent');
        } catch (_) {}
      } else {
        this._pendingEventPulses.add(this.lastEventName);
        this._pendingEventPulses.add('*');
      }
    }

    _fireHatJoin(playerId) {
      this.lastChangedPlayerId = toStr(playerId, '');
      if (this.isUnsandboxed) {
        try {
          Scratch.vm.runtime.startHats('onehubmmo_whenPlayerJoin');
        } catch (_) {}
      } else {
        this._pendingJoinPulse = true;
      }
    }

    _fireHatLeave(playerId) {
      this.lastChangedPlayerId = toStr(playerId, '');
      if (this.isUnsandboxed) {
        try {
          Scratch.vm.runtime.startHats('onehubmmo_whenPlayerLeave');
        } catch (_) {}
      } else {
        this._pendingLeavePulse = true;
      }
    }

    _resolveJoinWaiters() {
      while (this._joinResolvers.length > 0) {
        const fn = this._joinResolvers.shift();
        try { fn(); } catch (_) {}
      }
    }

    // ==================== WebSocket Transport ====================

    _connectWebSocket(wsUrl, allowFallback) {
      return new Promise((resolve) => {
        if (typeof globalScope.WebSocket !== 'function') {
          if (allowFallback) {
            this._activateBroadcastChannel('ws-unavailable');
          } else {
            this.connected = false;
            this.statusText = 'error:no-websocket';
            this.lastError = '当前环境不支持 WebSocket';
          }
          resolve();
          return;
        }

        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timeoutId);
          resolve();
        };

        const timeoutId = setTimeout(() => {
          if (!settled) {
            if (allowFallback) {
              this._teardownTransport();
              this._activateBroadcastChannel('ws-timeout');
            } else {
              this.statusText = 'error:timeout';
              this.lastError = '连接服务器超时';
            }
            finish();
          }
        }, 2200);

        let socket;
        try {
          socket = new globalScope.WebSocket(wsUrl);
        } catch (err) {
          this.lastError = err && err.message ? err.message : 'WebSocket 创建失败';
          if (allowFallback) {
            this._activateBroadcastChannel('ws-construct-failed');
          } else {
            this.statusText = 'error:invalid-url';
          }
          finish();
          return;
        }

        this.ws = socket;
        this.transport = 'ws';
        this.statusText = 'ws:connecting';

        socket.onopen = () => {
          if (this.ws !== socket) return;
          this.reconnectAttempts = 0;
          this.lastError = '';
          this._wsSend({ t: 'hello', name: this.myName });
        };

        socket.onmessage = (ev) => {
          if (this.ws !== socket) return;
          const msg = safeParseJson(ev.data);
          if (!msg || typeof msg !== 'object') return;
          if (msg.t === 'welcome') {
            this.myId = toStr(msg.id, this.myId || randomId('p'));
            this.myName = toStr(msg.name, this.myName);
            this.connected = true;
            this.statusText = 'ws:connected';
            this._startWsHeartbeat();
            // Auto re-join room after reconnect
            if (this.roomId) {
              this._wsSend({ t: 'join', room: this.roomId, max: this.roomMax });
            }
            finish();
            return;
          }
          this._handleServerMessage(msg);
        };

        socket.onerror = () => {
          if (this.ws !== socket) return;
          this.lastError = 'WebSocket 通信异常';
          if (!settled && allowFallback) {
            this._teardownTransport();
            this._activateBroadcastChannel('ws-error');
            finish();
          }
        };

        socket.onclose = () => {
          if (this.ws !== socket) return;
          const wasConnected = this.connected;
          this.connected = false;
          this.ws = null;
          if (this.pingTimer) {
            clearInterval(this.pingTimer);
            this.pingTimer = null;
          }
          if (!settled) {
            if (allowFallback) {
              this._activateBroadcastChannel('ws-closed');
            } else {
              this.statusText = 'disconnected';
            }
            finish();
            return;
          }
          if (!this.manualDisconnect && wasConnected && this.serverUrl) {
            this._scheduleWsReconnect();
          } else {
            this.statusText = 'disconnected';
          }
        };
      });
    }

    _startWsHeartbeat() {
      if (this.pingTimer) clearInterval(this.pingTimer);
      const sendPing = () => {
        if (!this.ws || this.ws.readyState !== 1) return;
        this.lastPingSentAt = Date.now();
        this._wsSend({ t: 'ping', ts: this.lastPingSentAt });
      };
      sendPing();
      this.pingTimer = setInterval(sendPing, 5000);
    }

    _scheduleWsReconnect() {
      if (this.reconnectTimer || this.manualDisconnect) return;
      this.reconnectAttempts++;
      const delay = Math.min(15000, 1000 * Math.pow(2, Math.min(4, this.reconnectAttempts - 1)));
      this.statusText = `reconnecting:${this.reconnectAttempts}`;
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        if (this.manualDisconnect || !this.serverUrl) return;
        this._connectWebSocket(this.serverUrl, false);
      }, delay);
    }

    _wsSend(obj) {
      if (!this.ws || this.ws.readyState !== 1) return false;
      try {
        this.ws.send(JSON.stringify(obj));
        return true;
      } catch (_) {
        return false;
      }
    }

    _handleServerMessage(msg) {
      switch (msg.t) {
        case 'pong': {
          const ts = toNum(msg.ts, this.lastPingSentAt);
          if (ts > 0) this.latencyMs = Math.max(0, Date.now() - ts);
          break;
        }
        case 'joined': {
          this.roomId = toStr(msg.room, '');
          this.hostId = toStr(msg.hostId, '');
          this.roomMax = clampMaxPlayers(msg.max || this.roomMax);
          this.players.clear();
          if (Array.isArray(msg.players)) {
            for (const p of msg.players) {
              if (!p || !p.id) continue;
              this.players.set(String(p.id), {
                id: String(p.id),
                name: toStr(p.name, '玩家'),
                x: toNum(p.x, 0),
                y: toNum(p.y, 0),
                dir: toNum(p.dir, 90),
                costume: toStr(p.costume, '1'),
                props: Object.assign(Object.create(null), p.props || {})
              });
            }
          }
          this.roomData = Object.assign(Object.create(null), msg.roomData || {});
          this.lastSentTransform = { x: null, y: null, dir: null, costume: null };
          this._resolveJoinWaiters();
          break;
        }
        case 'left': {
          this.roomId = '';
          this.hostId = '';
          this.players.clear();
          this.roomData = Object.create(null);
          break;
        }
        case 'join': {
          const p = msg.player;
          if (msg.hostId) this.hostId = toStr(msg.hostId, this.hostId);
          if (p && p.id) {
            const pid = String(p.id);
            this.players.set(pid, {
              id: pid,
              name: toStr(p.name, '玩家'),
              x: toNum(p.x, 0),
              y: toNum(p.y, 0),
              dir: toNum(p.dir, 90),
              costume: toStr(p.costume, '1'),
              props: Object.assign(Object.create(null), p.props || {})
            });
            this._fireHatJoin(pid);
          }
          break;
        }
        case 'leave': {
          const pid = toStr(msg.id, '');
          if (msg.hostId !== undefined) this.hostId = toStr(msg.hostId, '');
          if (pid) {
            this.players.delete(pid);
            this._fireHatLeave(pid);
          }
          break;
        }
        case 'delta': {
          const d = msg.d;
          if (d && typeof d === 'object') {
            for (const pid of Object.keys(d)) {
              const patch = d[pid];
              if (!patch || typeof patch !== 'object') continue;
              let p = this.players.get(pid);
              if (!p) {
                p = { id: pid, name: toStr(patch.name, '玩家'), x: 0, y: 0, dir: 90, costume: '1', props: Object.create(null) };
                this.players.set(pid, p);
              }
              if (patch.name !== undefined) p.name = toStr(patch.name, p.name);
              if (patch.x !== undefined) p.x = toNum(patch.x, p.x);
              if (patch.y !== undefined) p.y = toNum(patch.y, p.y);
              if (patch.dir !== undefined) p.dir = toNum(patch.dir, p.dir);
              if (patch.costume !== undefined) p.costume = toStr(patch.costume, p.costume);
              if (patch.props && typeof patch.props === 'object') {
                for (const k of Object.keys(patch.props)) {
                  p.props[k] = patch.props[k];
                }
              }
            }
          }
          break;
        }
        case 'room_data': {
          const k = toStr(msg.k, '');
          if (k) this.roomData[k] = msg.v;
          break;
        }
        case 'event': {
          this._fireHatEvent(msg.evt, msg.data, msg.from);
          break;
        }
        case 'error': {
          this.lastError = toStr(msg.msg, '联机错误');
          this._resolveJoinWaiters();
          break;
        }
        default:
          break;
      }
    }

    // ==================== BroadcastChannel Fallback Transport ====================

    _activateBroadcastChannel(reason) {
      this.transport = 'bc';
      if (!this.myId) this.myId = randomId('p');
      this.connected = true;
      this.latencyMs = 1;
      this.statusText = 'bc:connected';
      this.lastError = reason ? `已自动切换同源多标签页联机 (${reason})` : '';

      if (typeof globalScope.BroadcastChannel === 'function') {
        try {
          this.bc = new globalScope.BroadcastChannel('onehub_mmo2_v1');
          this.bc.onmessage = (ev) => this._handleBcMessage(ev.data);
        } catch (_) {
          this.bc = null;
        }
      }

      if (this.bcHeartbeatTimer) clearInterval(this.bcHeartbeatTimer);
      this.bcHeartbeatTimer = setInterval(() => this._bcTick(), 3000);
    }

    _bcPost(payload) {
      if (!this.bc) return;
      try {
        this.bc.postMessage(payload);
      } catch (_) {}
    }

    _sendBcLeave() {
      if (this.transport === 'bc' && this.roomId && this.myId) {
        this._bcPost({ t: 'bc_leave', room: this.roomId, id: this.myId });
      }
    }

    _recomputeBcHost() {
      let bestId = this.myId;
      let bestOrder = this.joinOrder;
      for (const [pid, meta] of this.bcPeersSeen.entries()) {
        if (this.players.has(pid) && meta.joinOrder < bestOrder) {
          bestOrder = meta.joinOrder;
          bestId = pid;
        }
      }
      this.hostId = this.roomId ? bestId : '';
    }

    _bcTick() {
      if (this.transport !== 'bc' || !this.roomId) return;
      const now = Date.now();
      this._bcPost({
        t: 'bc_ping',
        room: this.roomId,
        id: this.myId,
        ts: now,
        joinOrder: this.joinOrder
      });
      // Prune stale tabs (>12s silent)
      for (const [pid, meta] of this.bcPeersSeen.entries()) {
        if (now - meta.lastSeen > 12000) {
          this.bcPeersSeen.delete(pid);
          if (this.players.delete(pid)) {
            this._recomputeBcHost();
            this._fireHatLeave(pid);
          }
        }
      }
    }

    _handleBcMessage(msg) {
      if (!msg || typeof msg !== 'object' || msg.id === this.myId) return;
      if (this.transport !== 'bc' || !this.roomId || msg.room !== this.roomId) return;

      const now = Date.now();
      if (msg.id) {
        const prev = this.bcPeersSeen.get(msg.id) || { joinOrder: Number.MAX_SAFE_INTEGER, lastSeen: now };
        prev.lastSeen = now;
        if (typeof msg.joinOrder === 'number') prev.joinOrder = msg.joinOrder;
        this.bcPeersSeen.set(msg.id, prev);
      }

      switch (msg.t) {
        case 'bc_join': {
          if (msg.player && msg.player.id) {
            const pid = String(msg.player.id);
            const existed = this.players.has(pid);
            this.players.set(pid, {
              id: pid,
              name: toStr(msg.player.name, '玩家'),
              x: toNum(msg.player.x, 0),
              y: toNum(msg.player.y, 0),
              dir: toNum(msg.player.dir, 90),
              costume: toStr(msg.player.costume, '1'),
              props: Object.assign(Object.create(null), msg.player.props || {})
            });
            this._recomputeBcHost();
            // Reply with our own presence & roomData so the newcomer syncs immediately
            const me = this._ensureSelfPlayer();
            this._bcPost({
              t: 'bc_presence',
              room: this.roomId,
              to: pid,
              id: this.myId,
              joinOrder: this.joinOrder,
              player: me,
              roomData: this.hostId === this.myId ? this.roomData : null
            });
            if (!existed) this._fireHatJoin(pid);
          }
          break;
        }
        case 'bc_presence': {
          if (msg.to && msg.to !== this.myId) return;
          if (msg.player && msg.player.id) {
            const pid = String(msg.player.id);
            this.players.set(pid, {
              id: pid,
              name: toStr(msg.player.name, '玩家'),
              x: toNum(msg.player.x, 0),
              y: toNum(msg.player.y, 0),
              dir: toNum(msg.player.dir, 90),
              costume: toStr(msg.player.costume, '1'),
              props: Object.assign(Object.create(null), msg.player.props || {})
            });
          }
          if (msg.roomData && typeof msg.roomData === 'object') {
            for (const k of Object.keys(msg.roomData)) {
              if (this.roomData[k] === undefined) this.roomData[k] = msg.roomData[k];
            }
          }
          this._recomputeBcHost();
          break;
        }
        case 'bc_leave': {
          const pid = toStr(msg.id, '');
          this.bcPeersSeen.delete(pid);
          if (pid && this.players.delete(pid)) {
            this._recomputeBcHost();
            this._fireHatLeave(pid);
          }
          break;
        }
        case 'bc_state': {
          const pid = toStr(msg.id, '');
          const patch = msg.patch;
          if (!pid || !patch) return;
          let p = this.players.get(pid);
          if (!p) {
            p = { id: pid, name: toStr(patch.name, '玩家'), x: 0, y: 0, dir: 90, costume: '1', props: Object.create(null) };
            this.players.set(pid, p);
          }
          if (patch.name !== undefined) p.name = toStr(patch.name, p.name);
          if (patch.x !== undefined) p.x = toNum(patch.x, p.x);
          if (patch.y !== undefined) p.y = toNum(patch.y, p.y);
          if (patch.dir !== undefined) p.dir = toNum(patch.dir, p.dir);
          if (patch.costume !== undefined) p.costume = toStr(patch.costume, p.costume);
          if (patch.props && typeof patch.props === 'object') {
            for (const k of Object.keys(patch.props)) p.props[k] = patch.props[k];
          }
          break;
        }
        case 'bc_room_data': {
          if (msg.k) this.roomData[String(msg.k)] = msg.v;
          break;
        }
        case 'bc_event': {
          if (msg.scope === 'target' && msg.to !== this.myId) return;
          this._fireHatEvent(msg.evt, msg.data, msg.id);
          break;
        }
        case 'bc_ping': {
          this._bcPost({ t: 'bc_pong', room: this.roomId, id: this.myId, to: msg.id, ts: msg.ts });
          break;
        }
        case 'bc_pong': {
          if (msg.to === this.myId && typeof msg.ts === 'number') {
            this.latencyMs = Math.max(1, Date.now() - msg.ts);
          }
          break;
        }
        default:
          break;
      }
    }

    // ==================== 20-Player Simulated Room Transport ====================

    _activateSimMode(botCount) {
      this.transport = 'sim';
      if (!this.myId) this.myId = randomId('p');
      this.simCount = Math.max(1, Math.min(199, Math.floor(toNum(botCount, 20))));
      this.connected = true;
      this.latencyMs = 8;
      this.statusText = `sim:${this.simCount}bots`;
      this.lastError = '';
    }

    _populateSimBots(maxPlayers) {
      if (this.simTimer) clearInterval(this.simTimer);
      const targetBots = Math.min(this.simCount, Math.max(0, maxPlayers - 1));
      const botMeta = [];
      for (let i = 1; i <= targetBots; i++) {
        const pid = `bot_${String(i).padStart(2, '0')}`;
        const angle = (i / Math.max(1, targetBots)) * Math.PI * 2;
        const radius = 60 + (i % 5) * 26;
        const bot = {
          id: pid,
          name: `模拟玩家${i}`,
          x: Math.round(Math.cos(angle) * radius),
          y: Math.round(Math.sin(angle) * (radius * 0.65)),
          dir: Math.round((angle * 180) / Math.PI),
          costume: String((i % 4) + 1),
          props: Object.assign(Object.create(null), {
            hp: 100,
            team: i % 2 === 0 ? 'blue' : 'red',
            score: i * 10
          })
        };
        this.players.set(pid, bot);
        botMeta.push({ pid, angle, radius, speed: 0.04 + (i % 4) * 0.015 });
      }

      this.simTimer = setInterval(() => {
        if (this.transport !== 'sim' || !this.roomId) return;
        for (const m of botMeta) {
          const p = this.players.get(m.pid);
          if (!p) continue;
          m.angle += m.speed;
          p.x = Math.round(Math.cos(m.angle) * m.radius);
          p.y = Math.round(Math.sin(m.angle) * (m.radius * 0.65));
          p.dir = Math.round(((m.angle * 180) / Math.PI) % 360);
        }
        this.latencyMs = 6 + Math.floor(Math.random() * 6);
      }, 50); // 20Hz simulation
    }

    // ==================== 20Hz Outgoing Sync Queue ====================

    _queueDelta(patch) {
      if (!this.pendingDelta) this.pendingDelta = {};
      if (patch.x !== undefined) this.pendingDelta.x = patch.x;
      if (patch.y !== undefined) this.pendingDelta.y = patch.y;
      if (patch.dir !== undefined) this.pendingDelta.dir = patch.dir;
      if (patch.costume !== undefined) this.pendingDelta.costume = patch.costume;
      if (patch.props) {
        this.pendingDelta.props = Object.assign(this.pendingDelta.props || {}, patch.props);
      }

      const now = Date.now();
      const elapsed = now - this.lastFlushAt;
      if (elapsed >= 50) {
        this._flushDelta();
      } else if (!this.flushTimer) {
        this.flushTimer = setTimeout(() => {
          this.flushTimer = null;
          this._flushDelta();
        }, 50 - elapsed);
      }
    }

    _flushDelta() {
      if (!this.pendingDelta || !this.connected || !this.roomId) {
        this.pendingDelta = null;
        return;
      }
      const delta = this.pendingDelta;
      this.pendingDelta = null;
      this.lastFlushAt = Date.now();

      if (this.transport === 'ws') {
        this._wsSend(Object.assign({ t: 'state' }, delta));
      } else if (this.transport === 'bc') {
        this._bcPost({ t: 'bc_state', room: this.roomId, id: this.myId, joinOrder: this.joinOrder, patch: delta });
      }
    }

    // ==================== Scratch Block Methods ====================

    async connect(args) {
      const rawUrl = toStr(args && args.URL, 'auto').trim();
      const rawName = toStr(args && args.NAME, '').trim();
      this.myName = rawName ? rawName.slice(0, 32) : this._defaultPlayerName();
      this.manualDisconnect = false;
      this._teardownTransport();

      // Built-in 20-player simulated room mode
      const simMatch = /^(?:sim|demo|mock)(?::\/\/)?(\d+)?$/i.exec(rawUrl);
      if (simMatch) {
        this.serverUrl = '';
        this._activateSimMode(simMatch[1] ? Number(simMatch[1]) : 20);
        return;
      }

      if (!rawUrl || rawUrl.toLowerCase() === 'auto') {
        const autoUrl = this._resolveAutoWsUrl();
        if (!autoUrl) {
          this.serverUrl = '';
          this._activateBroadcastChannel('static-host');
          return;
        }
        this.serverUrl = autoUrl;
        await this._connectWebSocket(autoUrl, true);
        return;
      }

      if (/^wss?:\/\//i.test(rawUrl)) {
        this.serverUrl = rawUrl;
        await this._connectWebSocket(rawUrl, false);
        return;
      }

      // Unknown scheme -> safe fallback to BroadcastChannel without throwing
      this.serverUrl = '';
      this._activateBroadcastChannel('fallback');
    }

    async joinRoom(args) {
      const room = toStr(args && args.ROOM, 'lobby').trim().slice(0, 64) || 'lobby';
      const max = clampMaxPlayers(args && args.MAX);
      if (!this.connected) {
        await this.connect({ URL: 'auto', NAME: this.myName });
      }
      this.roomMax = max;

      if (this.transport === 'ws') {
        return new Promise((resolve) => {
          const timer = setTimeout(resolve, 2500);
          this._joinResolvers.push(() => {
            clearTimeout(timer);
            resolve();
          });
          this._wsSend({ t: 'join', room, max });
        });
      }

      // BroadcastChannel or Sim mode
      if (this.roomId && this.roomId !== room) {
        this._sendBcLeave();
      }
      this.roomId = room;
      this.players.clear();
      this.bcPeersSeen.clear();
      this.roomData = Object.create(null);
      this.joinOrder = Date.now() * 1000 + Math.floor(Math.random() * 1000);
      const me = this._ensureSelfPlayer();
      this.hostId = this.myId;

      if (this.transport === 'bc') {
        this._bcPost({ t: 'bc_join', room, id: this.myId, joinOrder: this.joinOrder, player: me });
      } else if (this.transport === 'sim') {
        this._populateSimBots(max);
      }
    }

    async quickMatch(args) {
      const tag = toStr(args && args.TAG, 'default').trim().slice(0, 32) || 'default';
      const max = clampMaxPlayers(args && args.MAX);
      if (!this.connected) {
        await this.connect({ URL: 'auto', NAME: this.myName });
      }
      this.roomTag = tag;
      this.roomMax = max;

      if (this.transport === 'ws') {
        return new Promise((resolve) => {
          const timer = setTimeout(resolve, 2500);
          this._joinResolvers.push(() => {
            clearTimeout(timer);
            resolve();
          });
          this._wsSend({ t: 'match', tag, max });
        });
      }

      // In static BC / Sim mode, match directly into a deterministic room for that tag
      await this.joinRoom({ ROOM: `match_${tag}_1`, MAX: max });
    }

    leaveRoom() {
      if (!this.roomId) return;
      if (this.transport === 'ws') {
        this._wsSend({ t: 'leave' });
      } else if (this.transport === 'bc') {
        this._sendBcLeave();
      } else if (this.transport === 'sim' && this.simTimer) {
        clearInterval(this.simTimer);
        this.simTimer = null;
      }
      this.roomId = '';
      this.hostId = '';
      this.players.clear();
      this.bcPeersSeen.clear();
      this.roomData = Object.create(null);
      this.pendingDelta = null;
    }

    isConnected() {
      return Boolean(this.connected);
    }

    isHost() {
      return Boolean(this.connected && this.roomId && this.myId && this.hostId === this.myId);
    }

    getRoomId() {
      return this.roomId || '';
    }

    getMyId() {
      return this.myId || '';
    }

    getOnlineCount() {
      return this.roomId ? this.players.size : 0;
    }

    getLatency() {
      return this.connected ? Math.round(this.latencyMs) : -1;
    }

    getStatus() {
      return this.lastError ? `${this.statusText} (${this.lastError})` : this.statusText;
    }

    syncTransform(args) {
      if (!this.connected || !this.roomId) return;
      const x = Math.round(toNum(args && args.X, 0) * 100) / 100;
      const y = Math.round(toNum(args && args.Y, 0) * 100) / 100;
      const dir = Math.round(toNum(args && args.DIR, 90) * 100) / 100;
      const costume = toStr(args && args.COSTUME, '1').slice(0, 64);

      const me = this._ensureSelfPlayer();
      me.x = x;
      me.y = y;
      me.dir = dir;
      me.costume = costume;

      const patch = {};
      let changed = false;
      if (this.lastSentTransform.x !== x) { patch.x = x; this.lastSentTransform.x = x; changed = true; }
      if (this.lastSentTransform.y !== y) { patch.y = y; this.lastSentTransform.y = y; changed = true; }
      if (this.lastSentTransform.dir !== dir) { patch.dir = dir; this.lastSentTransform.dir = dir; changed = true; }
      if (this.lastSentTransform.costume !== costume) { patch.costume = costume; this.lastSentTransform.costume = costume; changed = true; }

      if (changed) {
        this._queueDelta(patch);
      }
    }

    setMyProp(args) {
      if (!this.connected || !this.roomId) return;
      const key = toStr(args && args.KEY, '').trim().slice(0, 64);
      if (!key) return;
      const val = toStr(args && args.VAL, '').slice(0, 512);
      const me = this._ensureSelfPlayer();
      if (me.props[key] === val) return;
      me.props[key] = val;
      this._queueDelta({ props: { [key]: val } });
    }

    getPlayerField(args) {
      const pid = toStr(args && args.PID, '').trim();
      const field = toStr(args && args.FIELD, 'x').trim();
      const p = this.players.get(pid);
      if (!p) return '';
      switch (field) {
        case 'x': return p.x;
        case 'y': return p.y;
        case 'dir':
        case '方向': return p.dir;
        case 'costume':
        case '造型': return p.costume;
        case 'name':
        case '昵称': return p.name;
        default: return '';
      }
    }

    getPlayerProp(args) {
      const pid = toStr(args && args.PID, '').trim();
      const key = toStr(args && args.KEY, '').trim();
      const p = this.players.get(pid);
      if (!p || !p.props || !key) return '';
      const v = p.props[key];
      return v === undefined || v === null ? '' : v;
    }

    getPlayerCount() {
      return this.roomId ? this.players.size : 0;
    }

    getPlayerIdAt(args) {
      if (!this.roomId) return '';
      const idx = Math.floor(toNum(args && args.IDX, 1));
      if (idx < 1 || idx > this.players.size) return '';
      let i = 1;
      for (const pid of this.players.keys()) {
        if (i === idx) return pid;
        i++;
      }
      return '';
    }

    getPlayerIdsJson() {
      return JSON.stringify(Array.from(this.players.keys()));
    }

    setRoomData(args) {
      if (!this.connected || !this.roomId) return;
      const key = toStr(args && args.KEY, '').trim().slice(0, 64);
      if (!key) return;
      const val = toStr(args && args.VAL, '').slice(0, 2048);
      this.roomData[key] = val;

      if (this.transport === 'ws') {
        this._wsSend({ t: 'room_set', k: key, v: val });
      } else if (this.transport === 'bc') {
        this._bcPost({ t: 'bc_room_data', room: this.roomId, id: this.myId, k: key, v: val });
      }
    }

    getRoomData(args) {
      const key = toStr(args && args.KEY, '').trim();
      if (!key) return '';
      const v = this.roomData[key];
      return v === undefined || v === null ? '' : v;
    }

    sendEvent(args) {
      if (!this.connected || !this.roomId) return;
      const rawScope = toStr(args && args.SCOPE, 'all').trim();
      const scope =
        rawScope === '除自己外' || rawScope === 'others'
          ? 'others'
          : (rawScope === '指定玩家' || rawScope === 'target' ? 'target' : 'all');
      const evt = toStr(args && args.EVT, '').trim().slice(0, 64);
      if (!evt) return;
      const data = toStr(args && args.DATA, '').slice(0, 4096);
      const to = toStr(args && args.PID, '').trim();

      if (this.transport === 'ws') {
        this._wsSend({ t: 'event', scope, evt, data, to });
      } else if (this.transport === 'bc') {
        this._bcPost({ t: 'bc_event', room: this.roomId, id: this.myId, scope, evt, data, to });
        if (scope === 'all' || (scope === 'target' && to === this.myId)) {
          this._fireHatEvent(evt, data, this.myId);
        }
      } else if (this.transport === 'sim') {
        if (scope === 'all' || (scope === 'target' && to === this.myId)) {
          this._fireHatEvent(evt, data, this.myId);
        }
      }
    }

    whenEvent(args) {
      const target = toStr(args && args.EVT, '').trim();
      if (this.isUnsandboxed) {
        if (this.lastEventName === null) return false;
        return target === '' || target === '*' || target === this.lastEventName;
      }
      if (target === '' || target === '*') {
        if (this._pendingEventPulses.has('*')) {
          this._pendingEventPulses.delete('*');
          return true;
        }
        return false;
      }
      if (this._pendingEventPulses.has(target)) {
        this._pendingEventPulses.delete(target);
        return true;
      }
      return false;
    }

    whenPlayerJoin() {
      if (this.isUnsandboxed) return true;
      if (this._pendingJoinPulse) {
        this._pendingJoinPulse = false;
        return true;
      }
      return false;
    }

    whenPlayerLeave() {
      if (this.isUnsandboxed) return true;
      if (this._pendingLeavePulse) {
        this._pendingLeavePulse = false;
        return true;
      }
      return false;
    }

    getLastEventData() {
      return this.lastEventData;
    }

    getLastEventSender() {
      return this.lastEventSender;
    }

    getLastChangedPlayerId() {
      return this.lastChangedPlayerId;
    }
  }

  if (Scratch && Scratch.extensions && typeof Scratch.extensions.register === 'function') {
    Scratch.extensions.register(new OneHubMMO2());
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = OneHubMMO2;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window));
