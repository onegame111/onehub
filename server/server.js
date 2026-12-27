#!/usr/bin/env node
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { URL } = require('url');

const PORT = Number(process.env.PORT) || 3456;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = process.env.ONEHUB_DATA_DIR
  ? path.resolve(process.env.ONEHUB_DATA_DIR)
  : path.join(ROOT_DIR, 'data');
const UPLOADS_DIR = process.env.ONEHUB_UPLOADS_DIR
  ? path.resolve(process.env.ONEHUB_UPLOADS_DIR)
  : path.join(ROOT_DIR, 'uploads');
const TMP_UPLOADS_DIR = path.join(UPLOADS_DIR, '.tmp');
const COVERS_DIR = path.join(UPLOADS_DIR, 'covers');
const DB_PATH = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });
fs.mkdirSync(TMP_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(COVERS_DIR, { recursive: true });

// --- Password & Crypto helpers ---
function hashPassword(password, salt) {
  return crypto.createHash('sha256').update(`${salt}:${password}`).digest('hex');
}

function verifyPassword(password, salt, expectedHash) {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHash || '', 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function makeId(prefix) {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
}

function sanitizeText(str, maxLen) {
  if (typeof str !== 'string') return '';
  return str.trim().slice(0, maxLen);
}

function nowIso() {
  return new Date().toISOString();
}

// --- Seed Data ---
function createSeedData() {
  const salt1 = crypto.randomBytes(16).toString('hex');
  const salt2 = crypto.randomBytes(16).toString('hex');
  const createdBase = Date.now() - 86400000 * 6;

  const users = [
    {
      id: 'u_yanghai',
      username: 'yanghai_one',
      displayName: '杨海one',
      bio: 'OneOS 架构师与 TurboWarp 独立创作者，专注桌面级系统交互与 3D 实时渲染。',
      avatar: './assets/avatars/yanghai.svg',
      badge: '创始开发者',
      salt: salt1,
      passwordHash: hashPassword('onehub123456', salt1),
      createdAt: new Date(createdBase).toISOString()
    },
    {
      id: 'u_oneos',
      username: 'oneos_official',
      displayName: 'OneOS官方',
      bio: 'OneOS 跨端操作系统官方发布号，同步维护 PC、平板与手机全端发行版。',
      avatar: './assets/avatars/oneos.svg',
      badge: '官方认证',
      salt: salt2,
      passwordHash: hashPassword('oneos123456', salt2),
      createdAt: new Date(createdBase + 3600000).toISOString()
    }
  ];

  const projects = [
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
      featured: true,
      views: 12840,
      sharesCount: 418,
      createdAt: new Date(createdBase + 86400000 * 1).toISOString(),
      updatedAt: new Date(createdBase + 86400000 * 4).toISOString()
    },
    {
      id: 'p_fps3d',
      title: '绝境先锋 3D',
      summary: 'TurboWarp 60FPS 实时 3D 第一人称战术射击游戏，含多武器切换、战况播报与联机同步协议。',
      description:
        '基于 TurboWarp 编译引擎构建的第一人称 3D 射击演示作品，开启 60FPS、补帧与高清渲染，包含实时视野瞄准、武器后坐力反馈、伤害与击杀战况播报。\n\n操作提示：WASD 移动，鼠标瞄准与开火，数字键切换武器，支持全屏沉浸游玩。',
      category: '3D游戏',
      tags: ['3D', 'FPS', '射击', '60FPS'],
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
      featured: true,
      views: 9630,
      sharesCount: 312,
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
      featured: true,
      views: 7420,
      sharesCount: 196,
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
      featured: false,
      views: 6890,
      sharesCount: 175,
      createdAt: new Date(createdBase + 86400000 * 4).toISOString(),
      updatedAt: new Date(createdBase + 86400000 * 5).toISOString()
    }
  ];

  const comments = [
    {
      id: 'c_seed_1',
      projectId: 'p_oneos_pc',
      authorId: 'u_oneos',
      parentId: null,
      replyToUserId: null,
      content: 'OneOS 1.1 PC 版已在 OneHub 首发上线，欢迎大家体验多窗口调度和 OneAI，也可以点击右上角发布你自己的 .sb3 作品！',
      likes: ['u_yanghai'],
      createdAt: new Date(createdBase + 86400000 * 4 + 120000).toISOString()
    },
    {
      id: 'c_seed_2',
      projectId: 'p_oneos_pc',
      authorId: 'u_yanghai',
      parentId: 'c_seed_1',
      replyToUserId: 'u_oneos',
      content: '感谢支持！后续版本还会继续优化内存占用和内置应用生态，有任何建议欢迎直接在这里留言。',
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
  ];

  return {
    version: 1,
    users,
    sessions: {},
    projects,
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
    comments,
    uploads: {}
  };
}

// --- Atomic DB Load & Save ---
let db = null;

function loadDb() {
  if (fs.existsSync(DB_PATH)) {
    try {
      const raw = fs.readFileSync(DB_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.projects)) {
        parsed.sessions = parsed.sessions || {};
        parsed.likes = parsed.likes || {};
        parsed.favorites = parsed.favorites || {};
        parsed.follows = parsed.follows || {};
        parsed.reposts = parsed.reposts || [];
        parsed.comments = parsed.comments || [];
        parsed.uploads = parsed.uploads || {};
        return parsed;
      }
    } catch (err) {
      console.error('[DB] Failed to parse db.json, recreating seed:', err.message);
    }
  }
  const seed = createSeedData();
  saveDbSync(seed);
  return seed;
}

function saveDbSync(state) {
  const tmpPath = `${DB_PATH}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

function persistDb() {
  saveDbSync(db);
}

db = loadDb();

// Active chunked upload sessions (also persisted in uploads/.tmp/<id>/meta.json)
const activeUploads = new Map();

// --- HTTP Helpers ---
function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Auth-Token',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(Object.assign(new Error('请求体超出限制'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (_) {
        reject(Object.assign(new Error('无效的 JSON 格式'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function getAuthToken(req) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) return auth.slice(7).trim();
  const alt = req.headers['x-auth-token'];
  return typeof alt === 'string' ? alt.trim() : '';
}

function getCurrentUser(req) {
  const token = getAuthToken(req);
  if (!token) return null;
  const session = db.sessions[token];
  if (!session) return null;
  return db.users.find((u) => u.id === session.userId) || null;
}

function publicUser(u, viewer) {
  if (!u) return null;
  const userProjects = db.projects.filter((p) => p.authorId === u.id);
  const totalLikes = userProjects.reduce((sum, p) => sum + ((db.likes[p.id] || []).length), 0);
  const totalViews = userProjects.reduce((sum, p) => sum + (p.views || 0), 0);
  const followers = db.follows[u.id] || [];
  let followingCount = 0;
  for (const list of Object.values(db.follows)) {
    if (Array.isArray(list) && list.includes(u.id)) followingCount++;
  }
  let favoritesCount = 0;
  for (const list of Object.values(db.favorites)) {
    if (Array.isArray(list) && list.includes(u.id)) favoritesCount++;
  }
  const repostsCount = db.reposts.filter((r) => r.userId === u.id).length;

  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    bio: u.bio || '',
    avatar: u.avatar || './assets/avatars/default.svg',
    badge: u.badge || '',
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
}

function formatProject(p, viewer) {
  const author = db.users.find((u) => u.id === p.authorId);
  const likesArr = db.likes[p.id] || [];
  const favsArr = db.favorites[p.id] || [];
  const commentsCount = db.comments.filter((c) => c.projectId === p.id).length;
  const authorFollowers = author ? (db.follows[author.id] || []) : [];

  return {
    id: p.id,
    title: p.title,
    summary: p.summary || '',
    description: p.description || '',
    category: p.category || '其他',
    tags: Array.isArray(p.tags) ? p.tags : [],
    authorId: p.authorId,
    author: author
      ? {
          id: author.id,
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
    sb3Url: p.sb3File ? `/api/projects/${encodeURIComponent(p.id)}/sb3` : null,
    sb3Name: p.sb3Name || `${p.id}.sb3`,
    sb3Size: Number(p.sb3Size) || 0,
    width: Number(p.width) || 480,
    height: Number(p.height) || 360,
    fps: Number(p.fps) || 60,
    interpolation: p.interpolation !== false,
    hq: p.hq !== false,
    maxClones: p.maxClones || 'Infinity',
    featured: !!p.featured,
    views: Number(p.views) || 0,
    likesCount: likesArr.length,
    favoritesCount: favsArr.length,
    sharesCount: Number(p.sharesCount) || 0,
    commentsCount,
    liked: viewer ? likesArr.includes(viewer.id) : false,
    favorited: viewer ? favsArr.includes(viewer.id) : false,
    canDelete: viewer ? viewer.id === p.authorId : false,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt || p.createdAt
  };
}

function formatComment(c, viewer, projectOwnerId) {
  const author = db.users.find((u) => u.id === c.authorId);
  const replyTo = c.replyToUserId ? db.users.find((u) => u.id === c.replyToUserId) : null;
  const likesArr = Array.isArray(c.likes) ? c.likes : [];
  return {
    id: c.id,
    projectId: c.projectId,
    parentId: c.parentId || null,
    authorId: c.authorId,
    author: author
      ? {
          id: author.id,
          username: author.username,
          displayName: author.displayName,
          avatar: author.avatar || './assets/avatars/default.svg',
          badge: author.badge || ''
        }
      : {
          id: c.authorId,
          username: 'user',
          displayName: '已注销用户',
          avatar: './assets/avatars/default.svg',
          badge: ''
        },
    replyToUser: replyTo
      ? { id: replyTo.id, displayName: replyTo.displayName, username: replyTo.username }
      : null,
    content: c.content,
    likesCount: likesArr.length,
    liked: viewer ? likesArr.includes(viewer.id) : false,
    canDelete: viewer ? (viewer.id === c.authorId || viewer.id === projectOwnerId) : false,
    createdAt: c.createdAt
  };
}

// --- Static File Serving ---
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.hex': 'application/octet-stream',
  '.sb3': 'application/octet-stream',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8'
};

function serveFileWithRange(req, res, filePath, extraHeaders = {}) {
  let stat;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
  } catch (_) {
    return false;
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const total = stat.size;
  const range = req.headers.range;

  const baseHeaders = {
    'Content-Type': contentType,
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*',
    ...extraHeaders
  };

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return true;
    }
    const start = match[1] ? parseInt(match[1], 10) : 0;
    const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
      res.writeHead(416, { 'Content-Range': `bytes */${total}` });
      res.end();
      return true;
    }
    res.writeHead(206, {
      ...baseHeaders,
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': end - start + 1
    });
    if (req.method === 'HEAD') {
      res.end();
      return true;
    }
    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', () => res.destroy());
    stream.pipe(res);
    return true;
  }

  res.writeHead(200, {
    ...baseHeaders,
    'Content-Length': total
  });
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
  return true;
}

function safeJoin(baseDir, reqPathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(reqPathname);
  } catch (_) {
    return null;
  }
  const normalized = path.normalize(decoded).replace(/^(\.\.[/\\])+/, '');
  const resolved = path.resolve(baseDir, '.' + path.sep + normalized);
  if (!resolved.startsWith(baseDir + path.sep) && resolved !== baseDir) {
    return null;
  }
  return resolved;
}

// --- Chunked Streaming Upload Helpers ---
function getUploadMetaPath(uploadId) {
  return path.join(TMP_UPLOADS_DIR, uploadId, 'meta.json');
}

function loadUploadMeta(uploadId) {
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(uploadId)) return null;
  if (activeUploads.has(uploadId)) return activeUploads.get(uploadId);
  const metaPath = getUploadMetaPath(uploadId);
  if (!fs.existsSync(metaPath)) return null;
  try {
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    activeUploads.set(uploadId, meta);
    return meta;
  } catch (_) {
    return null;
  }
}

function saveUploadMeta(meta) {
  activeUploads.set(meta.uploadId, meta);
  fs.writeFileSync(getUploadMetaPath(meta.uploadId), JSON.stringify(meta), 'utf8');
}

function streamMergeChunks(meta, destPath) {
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(destPath);
    const md5 = crypto.createHash('md5');
    const sha256 = crypto.createHash('sha256');
    let totalBytes = 0;
    let firstTwo = null;

    out.on('error', reject);
    out.on('finish', () => {
      resolve({
        totalBytes,
        md5: md5.digest('hex'),
        sha256: sha256.digest('hex'),
        isZip: Boolean(firstTwo && firstTwo.length >= 2 && firstTwo[0] === 0x50 && firstTwo[1] === 0x4b)
      });
    });

    const dir = path.join(TMP_UPLOADS_DIR, meta.uploadId);
    let idx = 0;

    function pipeNext() {
      if (idx >= meta.totalChunks) {
        out.end();
        return;
      }
      const chunkFile = path.join(dir, `chunk_${String(idx).padStart(7, '0')}`);
      if (!fs.existsSync(chunkFile)) {
        out.destroy();
        return reject(new Error(`缺少分片 #${idx}`));
      }
      const reader = fs.createReadStream(chunkFile, { highWaterMark: 256 * 1024 });
      reader.on('data', (buf) => {
        if (!firstTwo) {
          firstTwo = Buffer.from(buf.subarray(0, 2));
        } else if (firstTwo.length < 2 && buf.length > 0) {
          firstTwo = Buffer.concat([firstTwo, buf.subarray(0, 2 - firstTwo.length)]);
        }
        totalBytes += buf.length;
        md5.update(buf);
        sha256.update(buf);
        if (!out.write(buf)) {
          reader.pause();
          out.once('drain', () => reader.resume());
        }
      });
      reader.on('error', (err) => {
        out.destroy();
        reject(err);
      });
      reader.on('end', () => {
        idx++;
        pipeNext();
      });
    }

    pipeNext();
  });
}

// --- API Router ---
async function handleApi(req, res, parsedUrl) {
  const pathname = parsedUrl.pathname;
  const method = req.method.toUpperCase();

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Auth-Token',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS'
    });
    res.end();
    return;
  }

  // Health
  if (method === 'GET' && pathname === '/api/health') {
    const mmoSummary = getMmoStats();
    return sendJson(res, 200, {
      ok: true,
      mode: 'server',
      name: 'OneHub',
      version: '2.0.0',
      uptime: Math.floor(process.uptime()),
      projectsCount: db.projects.length,
      usersCount: db.users.length,
      unlimitedUpload: true,
      maxUploadBytes: null,
      mmo: {
        engine: mmoSummary.engine,
        onlinePlayers: mmoSummary.onlinePlayers,
        activeRooms: mmoSummary.activeRooms,
        tickHz: mmoSummary.tickHz
      }
    });
  }

  // OneMMO 2.0 Live Node Stats
  if (method === 'GET' && pathname === '/api/mmo/stats') {
    return sendJson(res, 200, getMmoStats());
  }

  // Auth: Register
  if (method === 'POST' && pathname === '/api/auth/register') {
    const body = await readJsonBody(req);
    const username = sanitizeText(body.username, 32).toLowerCase();
    const displayName = sanitizeText(body.displayName || body.username, 32);
    const password = String(body.password || '');
    const bio = sanitizeText(body.bio || '', 200);

    if (!/^[a-z0-9_.-]{3,32}$/.test(username)) {
      return sendJson(res, 400, { error: '用户名需为 3~32 位字母、数字或下划线' });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { error: '密码长度至少 6 位' });
    }
    if (db.users.some((u) => u.username.toLowerCase() === username)) {
      return sendJson(res, 409, { error: '该用户名已被注册' });
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const user = {
      id: makeId('u'),
      username,
      displayName: displayName || username,
      bio: bio || 'OneHub TurboWarp 创作者',
      avatar: './assets/avatars/default.svg',
      badge: '创作者',
      salt,
      passwordHash: hashPassword(password, salt),
      createdAt: nowIso()
    };
    db.users.push(user);
    const token = crypto.randomBytes(32).toString('hex');
    db.sessions[token] = { userId: user.id, createdAt: nowIso() };
    persistDb();

    return sendJson(res, 200, {
      token,
      user: publicUser(user, user)
    });
  }

  // Auth: Login
  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJsonBody(req);
    const username = sanitizeText(body.username, 64).toLowerCase();
    const password = String(body.password || '');
    const user = db.users.find(
      (u) => u.username.toLowerCase() === username || u.displayName.toLowerCase() === username
    );
    if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
      return sendJson(res, 401, { error: '用户名或密码错误' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    db.sessions[token] = { userId: user.id, createdAt: nowIso() };
    persistDb();
    return sendJson(res, 200, {
      token,
      user: publicUser(user, user)
    });
  }

  // Auth: Logout
  if (method === 'POST' && pathname === '/api/auth/logout') {
    const token = getAuthToken(req);
    if (token && db.sessions[token]) {
      delete db.sessions[token];
      persistDb();
    }
    return sendJson(res, 200, { ok: true });
  }

  // Auth: Me
  if (method === 'GET' && pathname === '/api/auth/me') {
    const user = getCurrentUser(req);
    if (!user) return sendJson(res, 200, { user: null });
    return sendJson(res, 200, { user: publicUser(user, user) });
  }

  // Auth: Update Profile
  if (method === 'PUT' && pathname === '/api/auth/profile') {
    const user = getCurrentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录' });
    const body = await readJsonBody(req, 4 * 1024 * 1024);
    if (typeof body.displayName === 'string' && body.displayName.trim()) {
      user.displayName = sanitizeText(body.displayName, 32);
    }
    if (typeof body.bio === 'string') {
      user.bio = sanitizeText(body.bio, 240);
    }
    if (typeof body.avatar === 'string' && body.avatar.trim()) {
      const av = body.avatar.trim();
      if (av.startsWith('data:image/') && av.length < 3 * 1024 * 1024) {
        const m = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,(.+)$/i.exec(av);
        if (m) {
          const ext = m[1] === 'svg+xml' ? 'svg' : (m[1] === 'jpeg' ? 'jpg' : m[1]);
          const fname = `avatar_${user.id}_${Date.now()}.${ext}`;
          fs.writeFileSync(path.join(COVERS_DIR, fname), Buffer.from(m[2], 'base64'));
          user.avatar = `/uploads/covers/${fname}`;
        }
      } else if (/^(\.\/|\/uploads\/|https?:\/\/)/.test(av)) {
        user.avatar = av.slice(0, 500);
      }
    }
    persistDb();
    return sendJson(res, 200, { user: publicUser(user, user) });
  }

  // Upload: Init chunked upload (NO SIZE LIMIT!)
  if (method === 'POST' && pathname === '/api/upload/init') {
    const user = getCurrentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录后再上传作品' });
    const body = await readJsonBody(req);
    const filename = sanitizeText(body.filename || 'project.sb3', 200);
    const totalSize = Number(body.totalSize) || 0;
    const totalChunks = Math.max(1, parseInt(body.totalChunks, 10) || 1);
    const chunkSize = Math.max(64 * 1024, parseInt(body.chunkSize, 10) || 2 * 1024 * 1024);

    const uploadId = makeId('upl');
    const dir = path.join(TMP_UPLOADS_DIR, uploadId);
    fs.mkdirSync(dir, { recursive: true });

    const meta = {
      uploadId,
      userId: user.id,
      filename,
      totalSize,
      totalChunks,
      chunkSize,
      received: {},
      createdAt: nowIso()
    };
    saveUploadMeta(meta);

    return sendJson(res, 200, {
      uploadId,
      chunkSize,
      totalChunks,
      unlimited: true
    });
  }

  // Upload: Stream single chunk directly to disk (constant low RAM)
  if (method === 'POST' && pathname === '/api/upload/chunk') {
    const user = getCurrentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录' });

    const uploadId = parsedUrl.searchParams.get('uploadId') || '';
    const index = parseInt(parsedUrl.searchParams.get('index'), 10);
    const meta = loadUploadMeta(uploadId);
    if (!meta || meta.userId !== user.id) {
      return sendJson(res, 404, { error: '上传任务不存在或无权访问' });
    }
    if (Number.isNaN(index) || index < 0 || index >= meta.totalChunks) {
      return sendJson(res, 400, { error: '无效的分片编号' });
    }

    const chunkPath = path.join(TMP_UPLOADS_DIR, uploadId, `chunk_${String(index).padStart(7, '0')}`);
    const ws = fs.createWriteStream(chunkPath);
    let chunkBytes = 0;

    await new Promise((resolve, reject) => {
      req.on('data', (buf) => {
        chunkBytes += buf.length;
      });
      req.pipe(ws);
      ws.on('finish', resolve);
      ws.on('error', reject);
      req.on('error', reject);
    });

    meta.received[String(index)] = chunkBytes;
    saveUploadMeta(meta);

    const receivedChunks = Object.keys(meta.received).length;
    const receivedBytes = Object.values(meta.received).reduce((a, b) => a + b, 0);
    const progress = Math.min(100, Math.round((receivedChunks / meta.totalChunks) * 100));

    return sendJson(res, 200, {
      ok: true,
      uploadId,
      index,
      chunkBytes,
      receivedChunks,
      totalChunks: meta.totalChunks,
      receivedBytes,
      progress
    });
  }

  // Upload: Complete & stream-merge chunks + validate ZIP magic "PK"
  if (method === 'POST' && pathname === '/api/upload/complete') {
    const user = getCurrentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录' });

    const body = await readJsonBody(req);
    const uploadId = sanitizeText(body.uploadId || '', 64);
    const meta = loadUploadMeta(uploadId);
    if (!meta || meta.userId !== user.id) {
      return sendJson(res, 404, { error: '上传任务不存在' });
    }

    const fileId = makeId('sb3');
    const finalName = `${fileId}.sb3`;
    const finalPath = path.join(UPLOADS_DIR, finalName);

    let merged;
    try {
      merged = await streamMergeChunks(meta, finalPath);
    } catch (err) {
      try { fs.unlinkSync(finalPath); } catch (_) {}
      return sendJson(res, 400, { error: `分片合并失败: ${err.message}` });
    } finally {
      activeUploads.delete(uploadId);
      try { fs.rmSync(path.join(TMP_UPLOADS_DIR, uploadId), { recursive: true, force: true }); } catch (_) {}
    }

    if (!merged.isZip) {
      try { fs.unlinkSync(finalPath); } catch (_) {}
      return sendJson(res, 400, { error: '文件格式无效：.sb3 文件必须是有效的 ZIP 压缩包（缺少 PK 魔数）' });
    }

    db.uploads[fileId] = {
      fileId,
      userId: user.id,
      fileName: finalName,
      originalName: meta.filename,
      size: merged.totalBytes,
      md5: merged.md5,
      sha256: merged.sha256,
      createdAt: nowIso()
    };
    persistDb();

    return sendJson(res, 200, {
      ok: true,
      fileId,
      originalName: meta.filename,
      size: merged.totalBytes,
      md5: merged.md5,
      sha256: merged.sha256
    });
  }

  // Upload cover image (base64 data URL)
  if (method === 'POST' && pathname === '/api/upload/cover') {
    const user = getCurrentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录' });
    const body = await readJsonBody(req, 8 * 1024 * 1024);
    const dataUrl = String(body.dataUrl || '');
    const m = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,(.+)$/i.exec(dataUrl);
    if (!m) return sendJson(res, 400, { error: '仅支持 PNG / JPG / WebP / SVG 封面图' });
    const ext = m[1] === 'svg+xml' ? 'svg' : (m[1] === 'jpeg' ? 'jpg' : m[1]);
    const fname = `${makeId('cov')}.${ext}`;
    fs.writeFileSync(path.join(COVERS_DIR, fname), Buffer.from(m[2], 'base64'));
    return sendJson(res, 200, { ok: true, url: `/uploads/covers/${fname}` });
  }

  // Projects: List
  if (method === 'GET' && pathname === '/api/projects') {
    const viewer = getCurrentUser(req);
    const q = (parsedUrl.searchParams.get('q') || '').trim().toLowerCase();
    const category = (parsedUrl.searchParams.get('category') || '').trim();
    const sort = (parsedUrl.searchParams.get('sort') || 'hot').trim();
    const authorId = (parsedUrl.searchParams.get('authorId') || '').trim();

    let list = db.projects.map((p) => formatProject(p, viewer));

    if (category && category !== '全部') {
      list = list.filter((p) => p.category === category);
    }
    if (authorId) {
      list = list.filter((p) => p.authorId === authorId);
    }
    if (q) {
      list = list.filter((p) => {
        const hay = [
          p.title,
          p.summary,
          p.description,
          p.category,
          p.author.displayName,
          p.author.username,
          ...(p.tags || [])
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      });
    }

    if (sort === 'new') {
      list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    } else if (sort === 'favorites') {
      list.sort((a, b) => b.favoritesCount - a.favoritesCount || b.likesCount - a.likesCount);
    } else if (sort === 'views') {
      list.sort((a, b) => b.views - a.views);
    } else {
      // hot score
      list.sort((a, b) => {
        const scoreA = a.likesCount * 20 + a.favoritesCount * 30 + a.sharesCount * 15 + a.views * 0.25 + (a.featured ? 500 : 0);
        const scoreB = b.likesCount * 20 + b.favoritesCount * 30 + b.sharesCount * 15 + b.views * 0.25 + (b.featured ? 500 : 0);
        return scoreB - scoreA;
      });
    }

    return sendJson(res, 200, {
      projects: list,
      total: list.length
    });
  }

  // Projects: Create
  if (method === 'POST' && pathname === '/api/projects') {
    const user = getCurrentUser(req);
    if (!user) return sendJson(res, 401, { error: '请先登录后发布作品' });
    const body = await readJsonBody(req, 8 * 1024 * 1024);

    const title = sanitizeText(body.title, 80);
    if (!title) return sendJson(res, 400, { error: '请填写作品标题' });

    const summary = sanitizeText(body.summary || body.description || '', 180);
    const description = sanitizeText(body.description || summary || '', 4000);
    const category = sanitizeText(body.category || '其他', 30) || '其他';
    const tags = Array.isArray(body.tags)
      ? body.tags.map((t) => sanitizeText(String(t), 24)).filter(Boolean).slice(0, 6)
      : [];

    const width = Math.max(240, Math.min(3840, Number(body.width) || 800));
    const height = Math.max(180, Math.min(2160, Number(body.height) || 450));
    const fps = Math.max(15, Math.min(240, Number(body.fps) || 60));
    const interpolation = body.interpolation !== false;
    const hq = body.hq !== false;

    const projectId = makeId('p');
    let sb3File = null;
    let sb3Name = sanitizeText(body.sb3Name || `${title}.sb3`, 160);
    let sb3Size = Number(body.sb3Size) || 0;
    let playMode = 'sb3';
    let playUrl = null;

    if (body.uploadFileId) {
      const rec = db.uploads[body.uploadFileId];
      if (!rec || rec.userId !== user.id) {
        return sendJson(res, 400, { error: '上传的 .sb3 文件不存在或已失效' });
      }
      const srcPath = path.join(UPLOADS_DIR, rec.fileName);
      const dstName = `${projectId}.sb3`;
      const dstPath = path.join(UPLOADS_DIR, dstName);
      if (!fs.existsSync(srcPath)) {
        return sendJson(res, 400, { error: '磁盘上的 .sb3 文件缺失' });
      }
      fs.renameSync(srcPath, dstPath);
      delete db.uploads[body.uploadFileId];
      sb3File = dstName;
      sb3Name = rec.originalName || sb3Name;
      sb3Size = rec.size;
      playMode = 'sb3';
    } else if (typeof body.playUrl === 'string' && /^(\.\/|https?:\/\/)/.test(body.playUrl.trim())) {
      playMode = 'embed';
      playUrl = body.playUrl.trim().slice(0, 500);
    } else {
      return sendJson(res, 400, { error: '请先上传一个 .sb3 工程文件' });
    }

    let cover = './assets/covers/default.svg';
    if (typeof body.cover === 'string' && body.cover.trim()) {
      const c = body.cover.trim();
      if (c.startsWith('data:image/')) {
        const m = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,(.+)$/i.exec(c);
        if (m) {
          const ext = m[1] === 'svg+xml' ? 'svg' : (m[1] === 'jpeg' ? 'jpg' : m[1]);
          const fname = `cover_${projectId}.${ext}`;
          fs.writeFileSync(path.join(COVERS_DIR, fname), Buffer.from(m[2], 'base64'));
          cover = `/uploads/covers/${fname}`;
        }
      } else if (/^(\.\/|\/uploads\/|https?:\/\/)/.test(c)) {
        cover = c.slice(0, 500);
      }
    }

    const project = {
      id: projectId,
      title,
      summary,
      description,
      category,
      tags,
      authorId: user.id,
      cover,
      playMode,
      playUrl,
      sb3File,
      sb3Name,
      sb3Size,
      width,
      height,
      fps,
      interpolation,
      hq,
      maxClones: 'Infinity',
      featured: false,
      views: 0,
      sharesCount: 0,
      createdAt: nowIso(),
      updatedAt: nowIso()
    };

    db.projects.unshift(project);
    persistDb();
    return sendJson(res, 200, { project: formatProject(project, user) });
  }

  // Project specific routes: /api/projects/:id/...
  const projectMatch = /^\/api\/projects\/([^/]+)(?:\/([^/]+))?$/.exec(pathname);
  if (projectMatch) {
    const projectId = decodeURIComponent(projectMatch[1]);
    const sub = projectMatch[2] || '';
    const project = db.projects.find((p) => p.id === projectId);
    if (!project) return sendJson(res, 404, { error: '作品不存在' });

    // GET /api/projects/:id
    if (method === 'GET' && !sub) {
      const viewer = getCurrentUser(req);
      if (parsedUrl.searchParams.get('noview') !== '1') {
        project.views = (Number(project.views) || 0) + 1;
        persistDb();
      }
      return sendJson(res, 200, { project: formatProject(project, viewer) });
    }

    // DELETE /api/projects/:id
    if (method === 'DELETE' && !sub) {
      const user = getCurrentUser(req);
      if (!user) return sendJson(res, 401, { error: '请先登录' });
      if (project.authorId !== user.id) {
        return sendJson(res, 403, { error: '只有作者可以删除自己的作品' });
      }
      db.projects = db.projects.filter((p) => p.id !== projectId);
      delete db.likes[projectId];
      delete db.favorites[projectId];
      db.comments = db.comments.filter((c) => c.projectId !== projectId);
      db.reposts = db.reposts.filter((r) => r.projectId !== projectId);
      if (project.sb3File) {
        try { fs.unlinkSync(path.join(UPLOADS_DIR, project.sb3File)); } catch (_) {}
      }
      persistDb();
      return sendJson(res, 200, { ok: true, id: projectId });
    }

    // GET /api/projects/:id/sb3 (Range streaming download/play)
    if ((method === 'GET' || method === 'HEAD') && sub === 'sb3') {
      if (!project.sb3File) {
        return sendJson(res, 404, { error: '该作品未托管独立 .sb3 源文件' });
      }
      const filePath = path.join(UPLOADS_DIR, project.sb3File);
      const safeDownloadName = encodeURIComponent(project.sb3Name || `${project.id}.sb3`);
      const ok = serveFileWithRange(req, res, filePath, {
        'Content-Disposition': `inline; filename*=UTF-8''${safeDownloadName}`,
        'Cache-Control': 'public, max-age=3600'
      });
      if (!ok) return sendJson(res, 404, { error: '磁盘上的 .sb3 文件不存在' });
      return;
    }

    // POST /api/projects/:id/like
    if (method === 'POST' && sub === 'like') {
      const user = getCurrentUser(req);
      if (!user) return sendJson(res, 401, { error: '请先登录后点赞' });
      const list = db.likes[projectId] || [];
      const idx = list.indexOf(user.id);
      let liked;
      if (idx >= 0) {
        list.splice(idx, 1);
        liked = false;
      } else {
        list.push(user.id);
        liked = true;
      }
      db.likes[projectId] = list;
      persistDb();
      return sendJson(res, 200, { liked, likesCount: list.length });
    }

    // POST /api/projects/:id/favorite
    if (method === 'POST' && sub === 'favorite') {
      const user = getCurrentUser(req);
      if (!user) return sendJson(res, 401, { error: '请先登录后收藏' });
      const list = db.favorites[projectId] || [];
      const idx = list.indexOf(user.id);
      let favorited;
      if (idx >= 0) {
        list.splice(idx, 1);
        favorited = false;
      } else {
        list.push(user.id);
        favorited = true;
      }
      db.favorites[projectId] = list;
      persistDb();
      return sendJson(res, 200, { favorited, favoritesCount: list.length });
    }

    // POST /api/projects/:id/share
    if (method === 'POST' && sub === 'share') {
      const user = getCurrentUser(req);
      const body = await readJsonBody(req);
      const note = sanitizeText(body.note || '', 280);
      project.sharesCount = (Number(project.sharesCount) || 0) + 1;
      let repost = null;
      if (user) {
        repost = {
          id: makeId('rp'),
          userId: user.id,
          projectId,
          note: note || `转发了作品《${project.title}》`,
          createdAt: nowIso()
        };
        db.reposts.unshift(repost);
      }
      persistDb();
      const shareHash = `#/project/${encodeURIComponent(projectId)}`;
      const origin = req.headers.origin || `http://${req.headers.host || 'localhost:' + PORT}`;
      const shareUrl = `${origin}/${shareHash}`;
      const shareText = `我在 OneHub 发现了一个很棒的 TurboWarp 作品《${project.title}》，点击在线体验：${shareUrl}`;
      return sendJson(res, 200, {
        ok: true,
        sharesCount: project.sharesCount,
        shareUrl,
        shareText,
        repost
      });
    }

    // GET /api/projects/:id/comments
    if (method === 'GET' && sub === 'comments') {
      const viewer = getCurrentUser(req);
      const raw = db.comments
        .filter((c) => c.projectId === projectId)
        .map((c) => formatComment(c, viewer, project.authorId));
      const roots = raw
        .filter((c) => !c.parentId)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      const repliesByParent = {};
      for (const c of raw) {
        if (c.parentId) {
          repliesByParent[c.parentId] = repliesByParent[c.parentId] || [];
          repliesByParent[c.parentId].push(c);
        }
      }
      for (const root of roots) {
        const list = repliesByParent[root.id] || [];
        list.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        root.replies = list;
      }
      return sendJson(res, 200, { comments: roots, total: raw.length });
    }

    // POST /api/projects/:id/comments
    if (method === 'POST' && sub === 'comments') {
      const user = getCurrentUser(req);
      if (!user) return sendJson(res, 401, { error: '请先登录后发表评论' });
      const body = await readJsonBody(req);
      const content = sanitizeText(body.content || '', 1000);
      if (!content) return sendJson(res, 400, { error: '评论内容不能为空' });

      let parentId = body.parentId ? sanitizeText(body.parentId, 64) : null;
      let replyToUserId = body.replyToUserId ? sanitizeText(body.replyToUserId, 64) : null;

      if (parentId) {
        const parent = db.comments.find((c) => c.id === parentId && c.projectId === projectId);
        if (!parent) {
          return sendJson(res, 404, { error: '要回复的评论不存在' });
        }
        // Flatten nested replies under root comment
        if (parent.parentId) parentId = parent.parentId;
        if (!replyToUserId) replyToUserId = parent.authorId;
      }

      const comment = {
        id: makeId('c'),
        projectId,
        authorId: user.id,
        parentId,
        replyToUserId,
        content,
        likes: [],
        createdAt: nowIso()
      };
      db.comments.push(comment);
      persistDb();
      return sendJson(res, 200, { comment: formatComment(comment, user, project.authorId) });
    }
  }

  // Comment like / delete: /api/comments/:id(/like)?
  const commentMatch = /^\/api\/comments\/([^/]+)(?:\/([^/]+))?$/.exec(pathname);
  if (commentMatch) {
    const commentId = decodeURIComponent(commentMatch[1]);
    const sub = commentMatch[2] || '';
    const comment = db.comments.find((c) => c.id === commentId);
    if (!comment) return sendJson(res, 404, { error: '评论不存在' });

    if (method === 'POST' && sub === 'like') {
      const user = getCurrentUser(req);
      if (!user) return sendJson(res, 401, { error: '请先登录' });
      comment.likes = Array.isArray(comment.likes) ? comment.likes : [];
      const idx = comment.likes.indexOf(user.id);
      let liked;
      if (idx >= 0) {
        comment.likes.splice(idx, 1);
        liked = false;
      } else {
        comment.likes.push(user.id);
        liked = true;
      }
      persistDb();
      return sendJson(res, 200, { liked, likesCount: comment.likes.length });
    }

    if (method === 'DELETE' && !sub) {
      const user = getCurrentUser(req);
      if (!user) return sendJson(res, 401, { error: '请先登录' });
      const project = db.projects.find((p) => p.id === comment.projectId);
      if (comment.authorId !== user.id && (!project || project.authorId !== user.id)) {
        return sendJson(res, 403, { error: '无权删除该评论' });
      }
      db.comments = db.comments.filter((c) => c.id !== commentId && c.parentId !== commentId);
      persistDb();
      return sendJson(res, 200, { ok: true, id: commentId });
    }
  }

  // Users routes: /api/users/:id(/follow)?
  const userMatch = /^\/api\/users\/([^/]+)(?:\/([^/]+))?$/.exec(pathname);
  if (userMatch) {
    const targetId = decodeURIComponent(userMatch[1]);
    const sub = userMatch[2] || '';
    const target = db.users.find((u) => u.id === targetId || u.username === targetId);
    if (!target) return sendJson(res, 404, { error: '用户不存在' });

    // POST /api/users/:id/follow
    if (method === 'POST' && sub === 'follow') {
      const user = getCurrentUser(req);
      if (!user) return sendJson(res, 401, { error: '请先登录后关注作者' });
      if (user.id === target.id) {
        return sendJson(res, 400, { error: '不能关注自己' });
      }
      const list = db.follows[target.id] || [];
      const idx = list.indexOf(user.id);
      let following;
      if (idx >= 0) {
        list.splice(idx, 1);
        following = false;
      } else {
        list.push(user.id);
        following = true;
      }
      db.follows[target.id] = list;
      persistDb();
      return sendJson(res, 200, {
        following,
        followersCount: list.length
      });
    }

    // GET /api/users/:id
    if (method === 'GET' && !sub) {
      const viewer = getCurrentUser(req);
      const profile = publicUser(target, viewer);
      const projects = db.projects
        .filter((p) => p.authorId === target.id)
        .map((p) => formatProject(p, viewer));

      const favorites = db.projects
        .filter((p) => (db.favorites[p.id] || []).includes(target.id))
        .map((p) => formatProject(p, viewer));

      const reposts = db.reposts
        .filter((r) => r.userId === target.id)
        .map((r) => {
          const p = db.projects.find((item) => item.id === r.projectId);
          return p
            ? { id: r.id, note: r.note, createdAt: r.createdAt, project: formatProject(p, viewer) }
            : null;
        })
        .filter(Boolean);

      const followerIds = db.follows[target.id] || [];
      const followers = followerIds
        .map((uid) => db.users.find((u) => u.id === uid))
        .filter(Boolean)
        .map((u) => publicUser(u, viewer));

      const following = [];
      for (const [uid, list] of Object.entries(db.follows)) {
        if (Array.isArray(list) && list.includes(target.id)) {
          const u = db.users.find((item) => item.id === uid);
          if (u) following.push(publicUser(u, viewer));
        }
      }

      return sendJson(res, 200, {
        user: profile,
        projects,
        favorites,
        reposts,
        followers,
        following
      });
    }
  }

  return sendJson(res, 404, { error: 'API 路径不存在' });
}

// --- Main HTTP Server ---
const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedUrl.pathname;

    if (pathname.startsWith('/api/')) {
      await handleApi(req, res, parsedUrl);
      return;
    }

    // Uploaded cover/avatar images
    if (pathname.startsWith('/uploads/covers/')) {
      const rel = pathname.slice('/uploads/covers/'.length);
      const filePath = safeJoin(COVERS_DIR, rel);
      if (filePath && serveFileWithRange(req, res, filePath, { 'Cache-Control': 'public, max-age=86400' })) {
        return;
      }
      res.writeHead(404);
      res.end('Not Found');
      return;
    }

    // Static assets in public/
    let relPath = pathname === '/' ? '/index.html' : pathname;
    let filePath = safeJoin(PUBLIC_DIR, relPath);
    if (filePath && fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
      if (!pathname.endsWith('/')) {
        res.writeHead(301, { Location: `${pathname}/${parsedUrl.search}` });
        res.end();
        return;
      }
      filePath = path.join(filePath, 'index.html');
    }
    if (filePath && serveFileWithRange(req, res, filePath)) {
      return;
    }

    // Fallback to index.html for client-side routes
    const indexPath = path.join(PUBLIC_DIR, 'index.html');
    if (fs.existsSync(indexPath)) {
      serveFileWithRange(req, res, indexPath);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 Not Found');
  } catch (err) {
    console.error('[Server Error]', err);
    if (!res.headersSent) {
      sendJson(res, err.statusCode || 500, { error: err.message || '服务器内部错误' });
    } else {
      res.end();
    }
  }
});

// --- Zero-Dependency RFC 6455 WebSocket + OneMMO 2.0 (100+ Player Engine) ---
const WS_MAGIC_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MMO_DEFAULT_MAX_PLAYERS = 100;
const MMO_HARD_MAX_PLAYERS = 200;
const MMO_TICK_MS = 50; // 20Hz tick batching
const MMO_HEARTBEAT_CHECK_MS = 10000;
const MMO_GHOST_TIMEOUT_MS = 30000;
const WS_MAX_FRAME_BYTES = 256 * 1024;

function encodeWsFrame(opcode, payload) {
  const data = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload || ''), 'utf8');
  const len = data.length;
  let header;
  if (len < 126) {
    header = Buffer.allocUnsafe(2);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = len;
  } else if (len <= 65535) {
    header = Buffer.allocUnsafe(4);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.allocUnsafe(10);
    header[0] = 0x80 | (opcode & 0x0f);
    header[1] = 127;
    header.writeUInt32BE(Math.floor(len / 0x100000000), 2);
    header.writeUInt32BE(len >>> 0, 6);
  }
  return Buffer.concat([header, data]);
}

function encodeWsText(obj) {
  return encodeWsFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8'));
}

class WsClientSocket {
  constructor(socket, onMessage, onClose) {
    this.socket = socket;
    this.onMessage = onMessage;
    this.onClose = onClose;
    this.closed = false;
    this.lastSeen = Date.now();
    this.buffer = Buffer.alloc(0);
    this.fragOpcode = 0;
    this.fragChunks = [];
    this.fragBytes = 0;

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('error', () => this.close(1006));
    socket.on('end', () => this._cleanup());
    socket.on('close', () => this._cleanup());
  }

  feed(head) {
    if (head && head.length > 0) this._onData(head);
  }

  _onData(chunk) {
    if (this.closed) return;
    this.lastSeen = Date.now();
    this.buffer = this.buffer.length === 0 ? chunk : Buffer.concat([this.buffer, chunk]);

    while (!this.closed && this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (this.buffer.length < 4) return;
        payloadLen = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (this.buffer.length < 10) return;
        const hi = this.buffer.readUInt32BE(2);
        const lo = this.buffer.readUInt32BE(6);
        payloadLen = hi * 0x100000000 + lo;
        offset = 10;
      }

      if (payloadLen > WS_MAX_FRAME_BYTES) {
        this.close(1009);
        return;
      }

      const maskLen = masked ? 4 : 0;
      const frameEnd = offset + maskLen + payloadLen;
      if (this.buffer.length < frameEnd) return;

      let payload;
      if (masked) {
        const mask = this.buffer.subarray(offset, offset + 4);
        payload = Buffer.allocUnsafe(payloadLen);
        const dataStart = offset + 4;
        for (let i = 0; i < payloadLen; i++) {
          payload[i] = this.buffer[dataStart + i] ^ mask[i & 3];
        }
      } else {
        payload = Buffer.from(this.buffer.subarray(offset, frameEnd));
      }

      this.buffer = frameEnd === this.buffer.length
        ? Buffer.alloc(0)
        : this.buffer.subarray(frameEnd);

      // Control frames (0x8 close, 0x9 ping, 0xA pong)
      if (opcode === 0x8) {
        try {
          if (this.socket.writable) this.socket.write(encodeWsFrame(0x8, payload.subarray(0, 2)));
        } catch (_) {}
        this.close(1000);
        return;
      }
      if (opcode === 0x9) {
        this.sendRaw(encodeWsFrame(0xA, payload));
        continue;
      }
      if (opcode === 0xA) {
        this.lastSeen = Date.now();
        continue;
      }

      // Data frames (0x0 continuation, 0x1 text, 0x2 binary)
      if (opcode === 0x1 || opcode === 0x2) {
        if (fin) {
          this.fragOpcode = 0;
          this.fragChunks = [];
          this.fragBytes = 0;
          if (opcode === 0x1) this.onMessage(payload.toString('utf8'));
        } else {
          this.fragOpcode = opcode;
          this.fragChunks = [payload];
          this.fragBytes = payload.length;
        }
      } else if (opcode === 0x0 && this.fragOpcode) {
        this.fragBytes += payload.length;
        if (this.fragBytes > WS_MAX_FRAME_BYTES) {
          this.close(1009);
          return;
        }
        this.fragChunks.push(payload);
        if (fin) {
          const full = Buffer.concat(this.fragChunks);
          const origOpcode = this.fragOpcode;
          this.fragOpcode = 0;
          this.fragChunks = [];
          this.fragBytes = 0;
          if (origOpcode === 0x1) this.onMessage(full.toString('utf8'));
        }
      }
    }
  }

  sendRaw(frameBuf) {
    if (this.closed || !this.socket.writable) return false;
    if (this.socket.writableLength > 2 * 1024 * 1024) return false;
    try {
      this.socket.write(frameBuf);
      return true;
    } catch (_) {
      this.close(1006);
      return false;
    }
  }

  sendJson(obj) {
    return this.sendRaw(encodeWsText(obj));
  }

  ping() {
    this.sendRaw(encodeWsFrame(0x9, Buffer.alloc(0)));
  }

  close(code = 1000) {
    if (this.closed) return;
    try {
      if (this.socket.writable) {
        const body = Buffer.allocUnsafe(2);
        body.writeUInt16BE(code, 0);
        this.socket.end(encodeWsFrame(0x8, body));
      } else {
        this.socket.destroy();
      }
    } catch (_) {
      try { this.socket.destroy(); } catch (__) {}
    }
    this._cleanup();
  }

  _cleanup() {
    if (this.closed) return;
    this.closed = true;
    this.buffer = Buffer.alloc(0);
    this.fragChunks = [];
    if (this.onClose) this.onClose();
  }
}

const mmoClients = new Map(); // playerId -> client
const mmoRooms = new Map();   // roomId -> { id, tag, maxPlayers, hostId, players: Map, roomData, dirty: Map }
let mmoMatchSeq = 0;

function clampMmoMax(val) {
  const n = Math.floor(Number(val) || MMO_DEFAULT_MAX_PLAYERS);
  return Math.max(1, Math.min(MMO_HARD_MAX_PLAYERS, n));
}

function serializeMmoPlayer(client) {
  return {
    id: client.id,
    name: client.name,
    x: client.x,
    y: client.y,
    dir: client.dir,
    costume: client.costume,
    props: client.props
  };
}

function broadcastRoomFrame(room, frameBuf, excludeId = null) {
  for (const peer of room.players.values()) {
    if (excludeId && peer.id === excludeId) continue;
    peer.ws.sendRaw(frameBuf);
  }
}

function removeMmoPlayerFromRoom(client, notifySelf = false) {
  const roomId = client.roomId;
  if (!roomId) return;
  client.roomId = '';
  const room = mmoRooms.get(roomId);
  if (!room) return;

  room.players.delete(client.id);
  room.dirty.delete(client.id);

  if (room.players.size === 0) {
    mmoRooms.delete(roomId);
  } else {
    if (room.hostId === client.id) {
      const nextHost = room.players.values().next().value;
      room.hostId = nextHost ? nextHost.id : '';
    }
    const leaveFrame = encodeWsText({
      t: 'leave',
      id: client.id,
      hostId: room.hostId,
      count: room.players.size
    });
    broadcastRoomFrame(room, leaveFrame);
  }

  if (notifySelf) {
    client.ws.sendJson({ t: 'left', room: roomId });
  }
}

function joinMmoRoom(client, roomId, maxPlayers, tag = 'custom') {
  const cleanRoom = sanitizeText(String(roomId || 'lobby'), 64) || 'lobby';
  const max = clampMmoMax(maxPlayers);

  if (client.roomId === cleanRoom && mmoRooms.has(cleanRoom)) {
    const existing = mmoRooms.get(cleanRoom);
    client.ws.sendJson({
      t: 'joined',
      room: existing.id,
      hostId: existing.hostId,
      max: existing.maxPlayers,
      players: Array.from(existing.players.values()).map(serializeMmoPlayer),
      roomData: existing.roomData
    });
    return;
  }

  if (client.roomId) {
    removeMmoPlayerFromRoom(client, false);
  }

  let room = mmoRooms.get(cleanRoom);
  if (!room) {
    room = {
      id: cleanRoom,
      tag: sanitizeText(String(tag || 'custom'), 32) || 'custom',
      maxPlayers: max,
      hostId: client.id,
      players: new Map(),
      roomData: Object.create(null),
      dirty: new Map()
    };
    mmoRooms.set(cleanRoom, room);
  } else if (room.players.size >= room.maxPlayers) {
    client.ws.sendJson({ t: 'error', code: 'ROOM_FULL', msg: `房间 ${cleanRoom} 已满 (${room.maxPlayers}人)` });
    return;
  }

  client.roomId = room.id;
  client.x = 0;
  client.y = 0;
  client.dir = 90;
  client.costume = '1';
  client.props = Object.create(null);
  room.players.set(client.id, client);
  if (!room.hostId) room.hostId = client.id;

  client.ws.sendJson({
    t: 'joined',
    room: room.id,
    hostId: room.hostId,
    max: room.maxPlayers,
    players: Array.from(room.players.values()).map(serializeMmoPlayer),
    roomData: room.roomData
  });

  const joinFrame = encodeWsText({
    t: 'join',
    player: serializeMmoPlayer(client),
    hostId: room.hostId,
    count: room.players.size
  });
  broadcastRoomFrame(room, joinFrame, client.id);
}

function handleMmoMessage(client, rawText) {
  let msg;
  try {
    msg = JSON.parse(rawText);
  } catch (_) {
    return;
  }
  if (!msg || typeof msg !== 'object') return;

  switch (msg.t) {
    case 'hello': {
      const name = sanitizeText(String(msg.name || ''), 32);
      if (name) client.name = name;
      client.ws.sendJson({
        t: 'welcome',
        id: client.id,
        name: client.name,
        serverTime: Date.now(),
        maxRoomPlayers: MMO_HARD_MAX_PLAYERS
      });
      break;
    }
    case 'ping': {
      client.ws.sendJson({ t: 'pong', ts: Number(msg.ts) || Date.now() });
      break;
    }
    case 'join': {
      joinMmoRoom(client, msg.room, msg.max, 'custom');
      break;
    }
    case 'match': {
      const tag = sanitizeText(String(msg.tag || 'default'), 32) || 'default';
      const max = clampMmoMax(msg.max);
      let targetRoomId = null;
      for (const room of mmoRooms.values()) {
        if (room.tag === tag && room.players.size < room.maxPlayers) {
          targetRoomId = room.id;
          break;
        }
      }
      if (!targetRoomId) {
        mmoMatchSeq++;
        targetRoomId = `${tag}_${mmoMatchSeq}`;
      }
      joinMmoRoom(client, targetRoomId, max, tag);
      break;
    }
    case 'leave': {
      removeMmoPlayerFromRoom(client, true);
      break;
    }
    case 'state': {
      const room = client.roomId ? mmoRooms.get(client.roomId) : null;
      if (!room) return;
      let patch = room.dirty.get(client.id);
      if (!patch) {
        patch = {};
        room.dirty.set(client.id, patch);
      }
      if (typeof msg.x === 'number' && Number.isFinite(msg.x)) {
        client.x = msg.x;
        patch.x = msg.x;
      }
      if (typeof msg.y === 'number' && Number.isFinite(msg.y)) {
        client.y = msg.y;
        patch.y = msg.y;
      }
      if (typeof msg.dir === 'number' && Number.isFinite(msg.dir)) {
        client.dir = msg.dir;
        patch.dir = msg.dir;
      }
      if (msg.costume !== undefined) {
        const c = sanitizeText(String(msg.costume), 64);
        client.costume = c;
        patch.costume = c;
      }
      if (msg.props && typeof msg.props === 'object') {
        const entries = Object.entries(msg.props).slice(0, 32);
        for (const [k, v] of entries) {
          const key = sanitizeText(String(k), 64);
          if (!key) continue;
          const val = typeof v === 'number' || typeof v === 'boolean' ? v : sanitizeText(String(v), 512);
          client.props[key] = val;
          patch.props = patch.props || {};
          patch.props[key] = val;
        }
      }
      break;
    }
    case 'room_set': {
      const room = client.roomId ? mmoRooms.get(client.roomId) : null;
      if (!room) return;
      const key = sanitizeText(String(msg.k || ''), 64);
      if (!key) return;
      const val = typeof msg.v === 'number' || typeof msg.v === 'boolean'
        ? msg.v
        : sanitizeText(String(msg.v ?? ''), 2048);
      room.roomData[key] = val;
      const frame = encodeWsText({ t: 'room_data', k: key, v: val, from: client.id });
      broadcastRoomFrame(room, frame);
      break;
    }
    case 'event': {
      const room = client.roomId ? mmoRooms.get(client.roomId) : null;
      if (!room) return;
      const evt = sanitizeText(String(msg.evt || ''), 64);
      if (!evt) return;
      const data = typeof msg.data === 'number' || typeof msg.data === 'boolean'
        ? String(msg.data)
        : sanitizeText(String(msg.data ?? ''), 4096);
      const scope = msg.scope === 'others' || msg.scope === 'target' ? msg.scope : 'all';
      const frame = encodeWsText({ t: 'event', evt, data, from: client.id });

      if (scope === 'target') {
        const target = room.players.get(String(msg.to || ''));
        if (target) target.ws.sendRaw(frame);
      } else if (scope === 'others') {
        broadcastRoomFrame(room, frame, client.id);
      } else {
        broadcastRoomFrame(room, frame);
      }
      break;
    }
    default:
      break;
  }
}

function getMmoStats() {
  const rooms = [];
  for (const room of mmoRooms.values()) {
    rooms.push({
      id: room.id,
      tag: room.tag,
      players: room.players.size,
      maxPlayers: room.maxPlayers,
      hostId: room.hostId
    });
  }
  return {
    ok: true,
    engine: 'OneMMO 2.0',
    protocol: 'RFC 6455 WebSocket',
    tickHz: Math.round(1000 / MMO_TICK_MS),
    maxRoomPlayers: MMO_HARD_MAX_PLAYERS,
    onlinePlayers: mmoClients.size,
    activeRooms: mmoRooms.size,
    rooms
  };
}

// 20Hz Delta Batch Broadcast Loop
const mmoTickTimer = setInterval(() => {
  for (const room of mmoRooms.values()) {
    if (room.dirty.size === 0) continue;
    const d = Object.create(null);
    for (const [pid, patch] of room.dirty.entries()) {
      d[pid] = patch;
    }
    room.dirty.clear();
    const frame = encodeWsText({ t: 'delta', d });
    broadcastRoomFrame(room, frame);
  }
}, MMO_TICK_MS);
mmoTickTimer.unref();

// Heartbeat & 30s Ghost Connection Cleanup Loop
const mmoSweepTimer = setInterval(() => {
  const now = Date.now();
  for (const client of mmoClients.values()) {
    const idle = now - client.ws.lastSeen;
    if (idle > MMO_GHOST_TIMEOUT_MS) {
      client.ws.close(1001);
    } else if (idle > 12000) {
      client.ws.ping();
    }
  }
}, MMO_HEARTBEAT_CHECK_MS);
mmoSweepTimer.unref();

// RFC 6455 Upgrade Handler on /mmo
server.on('upgrade', (req, socket, head) => {
  try {
    const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (parsedUrl.pathname !== '/mmo' && parsedUrl.pathname !== '/mmo/') {
      socket.write('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const upgrade = String(req.headers.upgrade || '').toLowerCase();
    const key = req.headers['sec-websocket-key'];
    if (upgrade !== 'websocket' || typeof key !== 'string' || !key.trim()) {
      socket.write('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(key.trim() + WS_MAGIC_GUID)
      .digest('base64');

    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
      'Upgrade: websocket\r\n' +
      'Connection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n` +
      '\r\n'
    );

    const playerId = makeId('mmo');
    const client = {
      id: playerId,
      name: `玩家_${playerId.slice(-4)}`,
      roomId: '',
      x: 0,
      y: 0,
      dir: 90,
      costume: '1',
      props: Object.create(null),
      ws: null
    };

    const ws = new WsClientSocket(
      socket,
      (text) => handleMmoMessage(client, text),
      () => {
        removeMmoPlayerFromRoom(client, false);
        mmoClients.delete(playerId);
      }
    );
    client.ws = ws;
    mmoClients.set(playerId, client);
    ws.feed(head);
  } catch (_) {
    try { socket.destroy(); } catch (__) {}
  }
});

// No artificial timeout on huge multi-GB chunk uploads
server.requestTimeout = 0;
server.headersTimeout = 60000;

server.listen(PORT, HOST, () => {
  console.log(`\n  OneHub (One创世) 全栈创作者社区已启动`);
  console.log(`  本地访问: http://localhost:${PORT}`);
  console.log(`  百人联机: ws://localhost:${PORT}/mmo (OneMMO 2.0 · 20Hz RFC 6455 零依赖引擎)`);
  console.log(`  数据目录: ${DATA_DIR}`);
  console.log(`  文件目录: ${UPLOADS_DIR} (分片流式上传，不限制 .sb3 大小)\n`);
});
