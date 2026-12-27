/* OneHub IDE — Real-Time Autosave Engine, Stage Keep-Alive Guard, Local .sb3 Loader & SW Registration */
(function () {
  'use strict';

  const AUTOSAVE_DB = 'OneHub_IDE_Autosave';
  const AUTOSAVE_STORE = 'snapshots';
  const MAX_HISTORY = 5;
  const DEBOUNCE_MS = 1500;
  const PATROL_MS = 12000;
  const LOCAL_DB = 'OneHub_SB3_DB';
  const LOCAL_STORE = 'sb3_files';

  // Register Service Worker for fast IDE chunk caching
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('../sw.js', { scope: '../' }).catch(() => {});
  }

  function showIdeToast(msg, type = 'info', duration = 3000) {
    let host = document.getElementById('onehub-ide-toast-container');
    if (!host) {
      host = document.createElement('div');
      host.id = 'onehub-ide-toast-container';
      host.style.cssText = 'position:fixed;right:18px;bottom:18px;z-index:9999;display:flex;flex-direction:column;gap:8px;';
      document.body.appendChild(host);
    }
    const el = document.createElement('div');
    el.className = 'onehub-ide-toast' + (type === 'error' ? ' is-error' : type === 'success' ? ' is-success' : '');
    el.style.cssText =
      'padding:10px 16px;border-radius:10px;color:#fff;font-size:13px;font-weight:600;' +
      'background:' + (type === 'error' ? '#b91c1c' : type === 'success' ? '#047857' : '#1e293b') + ';' +
      'box-shadow:0 10px 28px rgba(0,0,0,0.35);transition:opacity 0.2s;';
    el.textContent = msg;
    host.appendChild(el);
    if (duration > 0) {
      setTimeout(() => {
        el.style.opacity = '0';
        setTimeout(() => el.remove(), 220);
      }, duration);
    }
  }

  function fmtTime(ts) {
    const d = new Date(ts || Date.now());
    return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
  }

  function fmtSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }

  // --- IndexedDB Helpers ---
  function openAutosaveDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(AUTOSAVE_DB, 1);
      req.onupgradeneeded = () => {
        const idb = req.result;
        if (!idb.objectStoreNames.contains(AUTOSAVE_STORE)) {
          idb.createObjectStore(AUTOSAVE_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function putSnapshot(record) {
    const idb = await openAutosaveDb();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(AUTOSAVE_STORE, 'readwrite');
      tx.objectStore(AUTOSAVE_STORE).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getSnapshot(id) {
    const idb = await openAutosaveDb();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(AUTOSAVE_STORE, 'readonly');
      const req = tx.objectStore(AUTOSAVE_STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function getAllSnapshots() {
    const idb = await openAutosaveDb();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(AUTOSAVE_STORE, 'readonly');
      const req = tx.objectStore(AUTOSAVE_STORE).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteSnapshot(id) {
    const idb = await openAutosaveDb();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(AUTOSAVE_STORE, 'readwrite');
      tx.objectStore(AUTOSAVE_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function clearAllAutosaves() {
    const idb = await openAutosaveDb();
    return new Promise((resolve, reject) => {
      const tx = idb.transaction(AUTOSAVE_STORE, 'readwrite');
      tx.objectStore(AUTOSAVE_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getLocalOpenBlob() {
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(LOCAL_DB, 1);
        req.onupgradeneeded = () => {
          const idb = req.result;
          if (!idb.objectStoreNames.contains(LOCAL_STORE)) {
            idb.createObjectStore(LOCAL_STORE, { keyPath: 'id' });
          }
        };
        req.onsuccess = () => {
          const idb = req.result;
          const tx = idb.transaction(LOCAL_STORE, 'readonly');
          const g = tx.objectStore(LOCAL_STORE).get('onehub_local_open');
          g.onsuccess = () => resolve(g.result || null);
          g.onerror = () => resolve(null);
        };
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  // --- Stage Keep-Alive & Anti-Disappear Guard ---
  function enforceStageVisibility(forceRedraw = false) {
    try {
      const stageTargetWrap = document.querySelector('[class*="gui_stage-and-target-wrapper_"]');
      const stageWrap = document.querySelector('[class*="stage-wrapper_stage-wrapper_"]');
      const stageEl = document.querySelector('[class*="stage_stage_"]');
      const canvas = stageEl ? stageEl.querySelector('canvas') : null;

      if (stageTargetWrap) {
        if (getComputedStyle(stageTargetWrap).display === 'none') {
          stageTargetWrap.style.display = 'flex';
        }
        stageTargetWrap.style.visibility = 'visible';
        stageTargetWrap.style.flexShrink = '0';
      }
      if (stageWrap) {
        if (getComputedStyle(stageWrap).display === 'none') {
          stageWrap.style.display = 'block';
        }
        stageWrap.style.visibility = 'visible';
        stageWrap.style.flexShrink = '0';
      }
      if (stageEl) {
        if (getComputedStyle(stageEl).display === 'none') {
          stageEl.style.display = 'block';
        }
        stageEl.style.visibility = 'visible';
      }
      if (canvas) {
        canvas.style.display = 'block';
        canvas.style.visibility = 'visible';
        const rect = canvas.getBoundingClientRect();
        const stageHiddenOffscreen = rect.width < 40 || rect.height < 40 || rect.right > window.innerWidth + 30;
        if (stageHiddenOffscreen || forceRedraw) {
          window.dispatchEvent(new Event('resize'));
          if (window.vm && window.vm.renderer && typeof window.vm.renderer.draw === 'function') {
            window.vm.renderer.draw();
          }
        }
      }
    } catch (_) {}
  }

  function resetIdeLayout() {
    try {
      document.body.classList.remove('sa-stage-hidden');
      const hiddenEls = document.querySelectorAll('[class*="gui_stage-and-target-wrapper_"], [class*="stage-wrapper_stage-wrapper_"], [class*="stage_stage_"]');
      hiddenEls.forEach((el) => {
        el.style.removeProperty('display');
        el.style.removeProperty('width');
        el.style.removeProperty('height');
        el.style.visibility = 'visible';
      });
      // Click large/normal stage button if available to ensure stage is visible
      const stageBtns = document.querySelectorAll('[class*="stage-header_stage-button_"]');
      if (stageBtns.length >= 2) {
        // Trigger resize and renderer redraw
        window.dispatchEvent(new Event('resize'));
      }
      if (window.vm && window.vm.renderer) {
        if (typeof window.vm.renderer.resize === 'function') {
          const w = (window.vm.runtime && window.vm.runtime.stageWidth) || 800;
          const h = (window.vm.runtime && window.vm.runtime.stageHeight) || 450;
          window.vm.renderer.resize(w, h);
        }
        if (typeof window.vm.renderer.draw === 'function') window.vm.renderer.draw();
      }
      enforceStageVisibility(true);
      showIdeToast('已重置舞台与工作区布局', 'success', 2200);
    } catch (err) {
      showIdeToast('重置布局完成', 'info', 2000);
    }
  }

  // --- Autosave State & UI Injection ---
  let dirty = false;
  let saving = false;
  let debounceTimer = null;
  let lastHistoryAt = 0;
  let suppressChangesUntil = 0;
  let statusTextEl = null;
  let statusDotEl = null;
  let dropdownEl = null;

  function setStatus(state, text) {
    if (statusTextEl) statusTextEl.textContent = text;
    if (statusDotEl) {
      statusDotEl.className = 'onehub-as-dot is-' + state;
    }
  }

  function getCurrentProjectTitle() {
    const titleInp = document.querySelector('input[class*="project-title-input_"]');
    return (titleInp && titleInp.value && titleInp.value.trim()) || 'OneHub 未命名作品';
  }

  function setCurrentProjectTitle(title) {
    const titleInp = document.querySelector('input[class*="project-title-input_"]');
    if (titleInp && title) {
      try {
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        setter.call(titleInp, title);
        titleInp.dispatchEvent(new Event('input', { bubbles: true }));
      } catch (_) {}
    }
  }

  async function performAutosave(forceHistory = false) {
    const vm = window.vm;
    if (!vm || typeof vm.saveProjectSb3 !== 'function' || saving) return;
    saving = true;
    setStatus('saving', '正在保存...');
    try {
      const blob = await vm.saveProjectSb3();
      const now = Date.now();
      const title = getCurrentProjectTitle();
      const width = (vm.runtime && vm.runtime.stageWidth) || 800;
      const height = (vm.runtime && vm.runtime.stageHeight) || 450;
      const fps = (vm.runtime && vm.runtime.frameLoop && vm.runtime.frameLoop.framerate) || 60;
      let blocksCount = 0;
      if (vm.runtime && Array.isArray(vm.runtime.targets)) {
        for (const t of vm.runtime.targets) {
          if (t && t.blocks && t.blocks._blocks) blocksCount += Object.keys(t.blocks._blocks).length;
        }
      }
      const baseRecord = { blob, title, width, height, fps, blocksCount, savedAt: now, size: blob.size };
      await putSnapshot(Object.assign({ id: 'latest' }, baseRecord));

      if (forceHistory || now - lastHistoryAt >= 30000) {
        lastHistoryAt = now;
        await putSnapshot(Object.assign({ id: 'hist_' + now }, baseRecord));
        const all = await getAllSnapshots();
        const hists = all.filter((x) => x.id && x.id.startsWith('hist_')).sort((a, b) => b.savedAt - a.savedAt);
        for (let i = MAX_HISTORY; i < hists.length; i++) {
          await deleteSnapshot(hists[i].id);
        }
      }
      dirty = false;
      setStatus('saved', '已自动保存 ' + fmtTime(now));
    } catch (err) {
      console.warn('[OneHub Autosave]', err);
      setStatus('error', '自动保存重试中');
    } finally {
      saving = false;
    }
  }

  function scheduleAutosave() {
    if (Date.now() < suppressChangesUntil) return;
    dirty = true;
    setStatus('pending', '待自动保存...');
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (dirty) performAutosave(false);
    }, DEBOUNCE_MS);
  }

  async function loadBlobIntoVm(blob, meta, toastMsg) {
    const vm = window.vm;
    if (!vm || !blob) return false;
    suppressChangesUntil = Date.now() + 3000;
    const buf = await blob.arrayBuffer();
    if (meta && meta.width && meta.height && typeof vm.setStageSize === 'function') {
      try { vm.setStageSize(meta.width, meta.height); } catch (_) {}
    }
    await vm.loadProject(buf);
    if (meta && meta.title) setCurrentProjectTitle(meta.title);
    enforceStageVisibility(true);
    if (toastMsg) showIdeToast(toastMsg, 'success', 3200);
    return true;
  }

  async function renderHistoryMenu() {
    if (!dropdownEl) return;
    const all = await getAllSnapshots().catch(() => []);
    const hists = all.filter((x) => x.id && x.id.startsWith('hist_')).sort((a, b) => b.savedAt - a.savedAt);
    dropdownEl.innerHTML = `
      <div class="onehub-as-menu-head">自动防丢存档（IndexedDB 本地安全存储）</div>
      <button type="button" class="onehub-as-item" id="onehub-as-now">💾 立即保存当前快照</button>
      <div class="onehub-as-sep"></div>
      <div class="onehub-as-subhead">最近历史自动存档（最多保留 5 个）</div>
      ${hists.length ? hists.map((h) => `
        <button type="button" class="onehub-as-item" data-restore-id="${h.id}">
          <span>⏱ ${fmtTime(h.savedAt)} · ${String(h.title || '未命名').slice(0, 14)}</span>
          <small>${fmtSize(h.size)}</small>
        </button>
      `).join('') : '<div class="onehub-as-empty">修改积木后 1.5 秒自动生成快照</div>'}
      <div class="onehub-as-sep"></div>
      <button type="button" class="onehub-as-item is-danger" id="onehub-as-clear-new">🗑 清空自动存档并新建空白作品</button>
    `;

    const nowBtn = document.getElementById('onehub-as-now');
    if (nowBtn) {
      nowBtn.onclick = async () => {
        dropdownEl.classList.remove('open');
        await performAutosave(true);
        showIdeToast('已手动保存最新工作区快照', 'success', 2200);
      };
    }

    dropdownEl.querySelectorAll('[data-restore-id]').forEach((btn) => {
      btn.onclick = async () => {
        dropdownEl.classList.remove('open');
        const snap = await getSnapshot(btn.dataset.restoreId);
        if (snap && snap.blob) {
          try {
            await loadBlobIntoVm(snap.blob, snap, `已恢复 ${fmtTime(snap.savedAt)} 的自动存档`);
          } catch (err) {
            showIdeToast('恢复存档失败：' + err.message, 'error');
          }
        }
      };
    });

    const clearBtn = document.getElementById('onehub-as-clear-new');
    if (clearBtn) {
      clearBtn.onclick = async () => {
        dropdownEl.classList.remove('open');
        await clearAllAutosaves();
        window.location.href = './?new=1';
      };
    }
  }

  function injectMenuBarControls() {
    if (document.getElementById('onehub-autosave-wrap')) return true;
    const accountGroup = document.querySelector('[class*="menu-bar_account-info-group_"]');
    if (!accountGroup) return false;

    const wrap = document.createElement('div');
    wrap.id = 'onehub-autosave-wrap';
    wrap.className = 'onehub-as-wrap';
    wrap.innerHTML = `
      <button type="button" class="onehub-as-btn" id="onehub-as-toggle" title="实时自动保存状态与历史存档恢复">
        <span class="onehub-as-dot is-saved" id="onehub-as-dot"></span>
        <span id="onehub-as-text">自动保存就绪</span>
      </button>
      <div class="onehub-as-dropdown" id="onehub-as-dropdown"></div>
      <button type="button" class="onehub-layout-reset-btn" id="onehub-reset-layout-btn" title="舞台异常或被遮挡时一键重置布局">重置布局</button>
    `;

    accountGroup.insertBefore(wrap, accountGroup.firstChild);
    statusTextEl = document.getElementById('onehub-as-text');
    statusDotEl = document.getElementById('onehub-as-dot');
    dropdownEl = document.getElementById('onehub-as-dropdown');

    const toggleBtn = document.getElementById('onehub-as-toggle');
    toggleBtn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const willOpen = !dropdownEl.classList.contains('open');
      if (willOpen) await renderHistoryMenu();
      dropdownEl.classList.toggle('open', willOpen);
    });
    document.addEventListener('click', (e) => {
      if (dropdownEl && !wrap.contains(e.target)) dropdownEl.classList.remove('open');
    });

    document.getElementById('onehub-reset-layout-btn').addEventListener('click', resetIdeLayout);
    return true;
  }

  // --- Boot Guard once window.vm is ready ---
  function startIdeGuard(vm) {
    if (window.__ONEHUB_IDE_GUARD_ACTIVE__) return;
    window.__ONEHUB_IDE_GUARD_ACTIVE__ = true;

    // 1. Inject top-bar controls
    const uiTimer = setInterval(() => {
      if (injectMenuBarControls()) clearInterval(uiTimer);
    }, 300);
    setTimeout(() => clearInterval(uiTimer), 15000);

    // 2. Bind VM PROJECT_CHANGED listener (1.5s debounce + 12s patrol)
    if (vm.runtime && typeof vm.runtime.on === 'function') {
      vm.runtime.on('PROJECT_CHANGED', scheduleAutosave);
      vm.runtime.on('TARGETS_UPDATE', () => {
        enforceStageVisibility(false);
      });
    }

    setInterval(() => {
      if (dirty && !saving) performAutosave(false);
    }, PATROL_MS);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && dirty && !saving) {
        performAutosave(false);
      } else if (document.visibilityState === 'visible') {
        enforceStageVisibility(true);
      }
    });

    // 3. Stage ResizeObserver + Tab switch keep-alive
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => enforceStageVisibility(false));
      ro.observe(document.body);
    }
    window.addEventListener('resize', () => enforceStageVisibility(false));
    document.addEventListener('click', (e) => {
      if (e.target && e.target.closest && e.target.closest('[role="tab"]')) {
        setTimeout(() => enforceStageVisibility(true), 80);
      }
    });
    setTimeout(() => enforceStageVisibility(true), 600);
    setTimeout(() => enforceStageVisibility(true), 1800);

    // 4. Verify VM extension manager & harden OneHub extension security rules
    try {
      const resolveExt = (file) => {
        const p = window.location.pathname;
        const base = /\/editor$/i.test(p) ? (window.location.origin + p + '/') : window.location.href;
        return new URL('../extensions/' + file, base).href;
      };
      const isOneHubExt = (u) =>
        typeof u === 'string' &&
        (/\/extensions\/onehub-(mmo2|community)\.js(\?.*)?$/i.test(u) || u === 'onehubmmo' || u === 'onehubuser');
      if (vm && vm.extensionManager && vm.extensionManager.securityManager) {
        const sm = vm.extensionManager.securityManager;
        const origGetSandbox = typeof sm.getSandboxMode === 'function' ? sm.getSandboxMode.bind(sm) : null;
        sm.getSandboxMode = (url) => {
          if (isOneHubExt(url)) return Promise.resolve('unsandboxed');
          return origGetSandbox ? origGetSandbox(url) : Promise.resolve('iframe');
        };
        const origCanLoad = typeof sm.canLoadExtensionFromProject === 'function' ? sm.canLoadExtensionFromProject.bind(sm) : null;
        sm.canLoadExtensionFromProject = (url) => {
          if (isOneHubExt(url)) return Promise.resolve(true);
          return origCanLoad ? origCanLoad(url) : Promise.resolve(false);
        };
        const origRewrite = typeof sm.rewriteExtensionURL === 'function' ? sm.rewriteExtensionURL.bind(sm) : null;
        sm.rewriteExtensionURL = (url) => {
          if (typeof url === 'string') {
            if (/\/extensions\/onehub-mmo2\.js(\?.*)?$/i.test(url) || url === 'onehubmmo') {
              return Promise.resolve(resolveExt('onehub-mmo2.js'));
            }
            if (/\/extensions\/onehub-community\.js(\?.*)?$/i.test(url) || url === 'onehubuser') {
              return Promise.resolve(resolveExt('onehub-community.js'));
            }
          }
          return origRewrite ? origRewrite(url) : Promise.resolve(url);
        };
      }
    } catch (_) {}

    // 5. Auto-recover latest autosave OR load localOpen .sb3 (after default project finishes booting!)
    const qs = new URLSearchParams(window.location.search);
    const hasProjectId = Boolean(qs.get('projectId'));
    const hasProjectUrl = Boolean(qs.get('project_url'));
    const isLocalOpen = qs.get('localOpen') === '1';
    const isForceNew = qs.get('new') === '1';

    const waitForInitialTargets = () => new Promise((resolve) => {
      const start = Date.now();
      const check = () => {
        if (vm && vm.runtime && Array.isArray(vm.runtime.targets) && vm.runtime.targets.length > 0) {
          resolve(true);
          return;
        }
        if (Date.now() - start > 4500) {
          resolve(false);
          return;
        }
        setTimeout(check, 150);
      };
      check();
    });

    (async () => {
      await waitForInitialTargets();
      await new Promise((r) => setTimeout(r, 350));
      try {
        if (isLocalOpen) {
          const rec = await getLocalOpenBlob();
          if (rec && rec.blob) {
            await loadBlobIntoVm(rec.blob, rec.meta || {}, `已打开本地工程：${(rec.meta && rec.meta.name) || '本地作品.sb3'}`);
          }
          return;
        }
        if (isForceNew) {
          setStatus('saved', '空白工程 · 自动保存已开启');
          return;
        }
        if (!hasProjectId && !hasProjectUrl) {
          const latest = await getSnapshot('latest');
          if (latest && latest.blob && latest.blob.size > 100) {
            await loadBlobIntoVm(latest.blob, latest, `已自动恢复上次工作区（保存于 ${fmtTime(latest.savedAt)}）`);
            setStatus('saved', '已恢复 ' + fmtTime(latest.savedAt));
          }
        }
      } catch (err) {
        console.warn('[OneHub Autosave Recovery]', err);
      }
    })();
  }

  const vmPoll = setInterval(() => {
    if (window.vm && window.vm.runtime) {
      clearInterval(vmPoll);
      startIdeGuard(window.vm);
    }
  }, 150);
  setTimeout(() => clearInterval(vmPoll), 30000);
})();
