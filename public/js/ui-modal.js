/* OneHub Unified Native Modal & Toast System (Zero browser native alert/confirm/prompt) */
(function (global) {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getModalRoot() {
    let root = document.getElementById('modal-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'modal-root';
      document.body.appendChild(root);
    }
    return root;
  }

  function getToastRoot() {
    let root = document.getElementById('toast-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'toast-root';
      root.className = 'toast-root';
      document.body.appendChild(root);
    }
    return root;
  }

  let activeCloseCb = null;

  const OneToast = {
    show(msg, type = 'info', duration = 3000) {
      const root = getToastRoot();
      const el = document.createElement('div');
      el.className = `toast ${type}`;
      const iconMap = {
        success: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6"><polyline points="20 6 9 17 4 12"/></svg>',
        error: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
        info: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
      };
      el.innerHTML = `<span class="toast-ico">${iconMap[type] || iconMap.info}</span><span>${esc(msg)}</span>`;
      root.appendChild(el);
      if (duration > 0) {
        setTimeout(() => {
          el.classList.add('toast-leave');
          setTimeout(() => el.remove(), 240);
        }, duration);
      }
      return el;
    },
    success(msg, duration = 2800) {
      return this.show(msg, 'success', duration);
    },
    error(msg, duration = 3600) {
      return this.show(msg, 'error', duration);
    },
    info(msg, duration = 2800) {
      return this.show(msg, 'info', duration);
    },
    achievement(title) {
      const root = getToastRoot();
      const el = document.createElement('div');
      el.className = 'toast achievement';
      el.innerHTML = `
        <span class="toast-ach-star">★</span>
        <div>
          <div style="font-size:11px;opacity:0.85;font-weight:700;">成就解锁</div>
          <div style="font-size:14px;font-weight:700;">${esc(title)}</div>
        </div>
      `;
      root.appendChild(el);
      setTimeout(() => {
        el.classList.add('toast-leave');
        setTimeout(() => el.remove(), 240);
      }, 3800);
      return el;
    }
  };

  const OneModal = {
    close() {
      const root = getModalRoot();
      const cb = activeCloseCb;
      activeCloseCb = null;
      const bd = root.querySelector('.modal-backdrop');
      if (bd) {
        bd.classList.add('is-closing');
        setTimeout(() => {
          if (root.contains(bd)) root.innerHTML = '';
        }, 160);
      } else {
        root.innerHTML = '';
      }
      if (typeof cb === 'function') cb();
    },

    open(html, { closeOnBackdrop = true, onClose = null } = {}) {
      const root = getModalRoot();
      activeCloseCb = null;
      root.innerHTML = `<div class="modal-backdrop one-modal-enter" id="modal-backdrop">${html}</div>`;
      const bd = document.getElementById('modal-backdrop');
      activeCloseCb = onClose;
      if (closeOnBackdrop) {
        bd.addEventListener('click', (e) => {
          if (e.target === bd) this.close();
        });
      }
      root.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', () => this.close());
      });
      return bd;
    },

    askConfirm({
      title = '确认操作',
      message = '',
      confirmText = '确定',
      cancelText = '取消',
      danger = false
    } = {}) {
      return new Promise((resolve) => {
        let settled = false;
        const done = (val) => {
          if (settled) return;
          settled = true;
          resolve(val);
        };
        this.open(
          `
          <div class="modal-box" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(title)}</h3>
              <button class="icon-btn" data-close-modal type="button" aria-label="关闭">✕</button>
            </div>
            <div class="modal-body">
              <p class="one-modal-msg">${esc(message)}</p>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn" id="one-confirm-cancel">${esc(cancelText)}</button>
              <button type="button" class="btn ${danger ? 'btn-danger-solid' : 'btn-primary'}" id="one-confirm-ok">${esc(confirmText)}</button>
            </div>
          </div>
          `,
          { onClose: () => done(false) }
        );
        const okBtn = document.getElementById('one-confirm-ok');
        const cancelBtn = document.getElementById('one-confirm-cancel');
        if (okBtn) {
          okBtn.addEventListener('click', () => {
            done(true);
            this.close();
          });
          okBtn.focus();
        }
        if (cancelBtn) {
          cancelBtn.addEventListener('click', () => {
            done(false);
            this.close();
          });
        }
      });
    },

    info({ title = '提示', message = '', html = '', confirmText = '知道了' } = {}) {
      return new Promise((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          resolve();
        };
        this.open(
          `
          <div class="modal-box" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(title)}</h3>
              <button class="icon-btn" data-close-modal type="button" aria-label="关闭">✕</button>
            </div>
            <div class="modal-body">
              ${html || `<p class="one-modal-msg">${esc(message)}</p>`}
            </div>
            <div class="modal-foot">
              <button type="button" class="btn btn-primary" id="one-info-ok">${esc(confirmText)}</button>
            </div>
          </div>
          `,
          { onClose: done }
        );
        const okBtn = document.getElementById('one-info-ok');
        if (okBtn) {
          okBtn.addEventListener('click', () => {
            done();
            this.close();
          });
          okBtn.focus();
        }
      });
    },

    askInput({
      title = '请输入',
      message = '',
      placeholder = '',
      defaultValue = '',
      confirmText = '确认',
      cancelText = '取消',
      multiline = false
    } = {}) {
      return new Promise((resolve) => {
        let settled = false;
        const done = (val) => {
          if (settled) return;
          settled = true;
          resolve(val);
        };
        this.open(
          `
          <div class="modal-box" role="dialog" aria-modal="true">
            <div class="modal-head">
              <h3>${esc(title)}</h3>
              <button class="icon-btn" data-close-modal type="button" aria-label="关闭">✕</button>
            </div>
            <form id="one-prompt-form">
              <div class="modal-body">
                ${message ? `<p class="one-modal-msg">${esc(message)}</p>` : ''}
                <div class="form-field">
                  ${
                    multiline
                      ? `<textarea id="one-prompt-input" rows="3" placeholder="${esc(placeholder)}">${esc(defaultValue)}</textarea>`
                      : `<input type="text" id="one-prompt-input" value="${esc(defaultValue)}" placeholder="${esc(placeholder)}">`
                  }
                </div>
              </div>
              <div class="modal-foot">
                <button type="button" class="btn" id="one-prompt-cancel">${esc(cancelText)}</button>
                <button type="submit" class="btn btn-primary">${esc(confirmText)}</button>
              </div>
            </form>
          </div>
          `,
          { onClose: () => done(null) }
        );
        const inp = document.getElementById('one-prompt-input');
        if (inp) inp.focus();
        const cancelBtn = document.getElementById('one-prompt-cancel');
        if (cancelBtn) {
          cancelBtn.addEventListener('click', () => {
            done(null);
            this.close();
          });
        }
        const form = document.getElementById('one-prompt-form');
        if (form) {
          form.addEventListener('submit', (e) => {
            e.preventDefault();
            done(inp ? inp.value : '');
            this.close();
          });
        }
      });
    },

    showSmsBanner({ phone, code, onFill }) {
      const existing = document.getElementById('one-sms-banner');
      if (existing) existing.remove();

      const el = document.createElement('div');
      el.id = 'one-sms-banner';
      el.className = 'one-sms-banner';
      const masked = phone ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : '';
      el.innerHTML = `
        <div class="one-sms-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
          </svg>
        </div>
        <div class="one-sms-content">
          <div class="one-sms-head">
            <strong>【OneHub 模拟短信】</strong>
            <span>发往 ${esc(masked)} · 5分钟内有效</span>
          </div>
          <div class="one-sms-body">
            您的登录验证码是：<code class="one-sms-code">${esc(code)}</code>
          </div>
        </div>
        <div class="one-sms-actions">
          <button type="button" class="btn btn-primary btn-sm" id="one-sms-fill-btn">一键填入</button>
          <button type="button" class="icon-btn" id="one-sms-close-btn" aria-label="关闭" style="width:30px;height:30px;">✕</button>
        </div>
      `;
      document.body.appendChild(el);
      requestAnimationFrame(() => el.classList.add('is-visible'));

      const close = () => {
        el.classList.remove('is-visible');
        setTimeout(() => el.remove(), 220);
      };
      document.getElementById('one-sms-fill-btn').addEventListener('click', () => {
        if (typeof onFill === 'function') onFill(code);
        OneToast.success('验证码已自动填入');
        close();
      });
      document.getElementById('one-sms-close-btn').addEventListener('click', close);
      setTimeout(() => {
        if (document.body.contains(el)) close();
      }, 30000);
    }
  };

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && document.getElementById('modal-backdrop')) {
      OneModal.close();
    }
  });

  global.OneModal = OneModal;
  global.OneToast = OneToast;
})(window);
