// ==UserScript==
// @name         APIMart Playground 快捷键粘贴上传图片 & 跨模型暂存恢复
// @namespace    https://apimart.ai/
// @version      1.6.2
// @description  在 APIMart Playground（图像 / 视频 / 对话）中支持 Ctrl+V / Cmd+V 直接粘贴上传/悬停替换图片、跨模型捕获/释放提示词与参考图、悬浮按钮拖拽贴边隐藏、生成点数自动换算人民币，以及生成完成桌面通知
// @author       SF-NX
// @homepageURL  https://github.com/SF-NX/apimart-playground-helper
// @supportURL   https://github.com/SF-NX/apimart-playground-helper/issues
// @downloadURL  https://raw.githubusercontent.com/SF-NX/apimart-playground-helper/main/apimart-playground-paste-image.user.js
// @updateURL    https://raw.githubusercontent.com/SF-NX/apimart-playground-helper/main/apimart-playground-paste-image.user.js
// @match        https://apimart.ai/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const STYLE_ID = 'apimart-helper-styles';
  const TOAST_ID = 'apimart-paste-upload-toast';
  const BAR_ID = 'apimart-snapshot-toolbar';
  const POS_STORAGE_KEY = 'apimart_helper_toolbar_pos_v1';
  const RATE_STORAGE_KEY = 'apimart_helper_rmb_per_credit_v1';
  const NOTIFY_STORAGE_KEY = 'apimart_helper_notify_enabled_v1';
  const DEFAULT_RMB_PER_CREDIT = 0.6689; // 支付宝 100 Credits ≈ ¥66.89
  const EDGE_SNAP_THRESHOLD = 48;

  let rmbPerCredit = DEFAULT_RMB_PER_CREDIT;
  let notifyEnabled = true;
  let activeGenWatchId = 0;
  let activeGenTimer = null;
  let activeGenFinish = null;

  /**
   * 跨模型暂存快照（存于内存，切换模型不会丢失）
   * @type {{ prompt: string, systemPrompt: string, images: Array<{ kind: 'file', file: File } | { kind: 'url', url: string }> } | null}
   */
  let snapshot = null;
  let isRestoring = false;
  let captureFlashTimer = null;
  let suppressClickUntil = 0;
  let lastMouseX = null;
  let lastMouseY = null;

  // 悬浮栏位置状态
  let barState = {
    dock: 'right', // 'right' | 'left' | 'none'
    top: null, // px from top
    left: null, // px from left (when dock === 'none')
  };

  const ICONS = {
    grip:
      '<svg width="10" height="14" viewBox="0 0 10 14" fill="currentColor" opacity="0.45"><circle cx="2.5" cy="2.5" r="1.2"/><circle cx="7.5" cy="2.5" r="1.2"/><circle cx="2.5" cy="7" r="1.2"/><circle cx="7.5" cy="7" r="1.2"/><circle cx="2.5" cy="11.5" r="1.2"/><circle cx="7.5" cy="11.5" r="1.2"/></svg>',
    capture:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>',
    release:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>',
    check:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    close:
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    alert:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>',
    spinner:
      '<svg class="amh-spin" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>',
    bellOn:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    bellOff:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13.73 21a2 2 0 0 1-3.46 0"/><path d="M18.63 13A17.89 17.89 0 0 1 18 8"/><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14"/><path d="M18 8a6 6 0 0 0-9.33-5"/><line x1="1" y1="1" x2="23" y2="23"/></svg>',
  };

  function isPlaygroundPage() {
    return /\/playground(\/|$)/i.test(window.location.pathname);
  }

  function loadBarState() {
    try {
      const raw = localStorage.getItem(POS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          barState = {
            dock: ['left', 'right', 'none'].includes(parsed.dock)
              ? parsed.dock
              : 'right',
            top: typeof parsed.top === 'number' ? parsed.top : null,
            left: typeof parsed.left === 'number' ? parsed.left : null,
          };
        }
      }
    } catch (_) {
      // ignore storage errors
    }
  }

  function saveBarState() {
    try {
      localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(barState));
    } catch (_) {
      // ignore storage errors
    }
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      @keyframes amh-spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      .amh-spin {
        animation: amh-spin 0.8s linear infinite;
      }

      /* 悬浮胶囊工具栏（支持浅/深色自动适配、拖拽与贴边自动隐藏） */
      #${BAR_ID} {
        --amh-bg: rgba(255, 255, 255, 0.86);
        --amh-border: rgba(15, 23, 42, 0.11);
        --amh-shadow: 0 8px 28px rgba(15, 23, 42, 0.12), 0 1px 2px rgba(15, 23, 42, 0.06);
        --amh-text: #18181b;
        --amh-muted: rgba(24, 24, 27, 0.38);
        --amh-hover: rgba(24, 24, 27, 0.06);
        --amh-divider: rgba(24, 24, 27, 0.10);
        --amh-accent: #2563eb;
        --amh-accent-hover: #1d4ed8;
        --amh-accent-shadow: 0 2px 10px rgba(37, 99, 235, 0.28);
        --amh-badge-bg: rgba(255, 255, 255, 0.22);
        --amh-edge-bar: rgba(24, 24, 27, 0.25);

        position: fixed;
        z-index: 99999;
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 5px 6px;
        border-radius: 9999px;
        background: var(--amh-bg);
        border: 1px solid var(--amh-border);
        box-shadow: var(--amh-shadow);
        backdrop-filter: blur(14px) saturate(160%);
        -webkit-backdrop-filter: blur(14px) saturate(160%);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
        user-select: none;
        touch-action: none;
        transition: transform 0.26s cubic-bezier(0.22, 1, 0.36, 1),
                    border-radius 0.22s ease,
                    box-shadow 0.2s ease,
                    opacity 0.2s ease;
      }

      html.dark #${BAR_ID},
      [data-theme="dark"] #${BAR_ID} {
        --amh-bg: rgba(24, 24, 27, 0.84);
        --amh-border: rgba(255, 255, 255, 0.12);
        --amh-shadow: 0 10px 32px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.06);
        --amh-text: #f4f4f5;
        --amh-muted: rgba(244, 244, 245, 0.34);
        --amh-hover: rgba(255, 255, 255, 0.09);
        --amh-divider: rgba(255, 255, 255, 0.12);
        --amh-accent: #3b82f6;
        --amh-accent-hover: #2563eb;
        --amh-accent-shadow: 0 2px 12px rgba(59, 130, 246, 0.35);
        --amh-badge-bg: rgba(255, 255, 255, 0.20);
        --amh-edge-bar: rgba(244, 244, 245, 0.32);
      }

      #${BAR_ID}.is-dragging {
        transition: none !important;
        cursor: grabbing !important;
        box-shadow: 0 16px 40px rgba(0, 0, 0, 0.25);
      }

      /* 贴右边自动隐藏 */
      #${BAR_ID}.is-docked-right {
        right: 0 !important;
        left: auto !important;
        border-radius: 9999px 0 0 9999px;
        border-right: none;
        transform: translateX(calc(100% - 18px));
        opacity: 0.78;
      }

      #${BAR_ID}.is-docked-right:hover,
      #${BAR_ID}.is-docked-right.is-expanded {
        border-radius: 9999px;
        border-right: 1px solid var(--amh-border);
        transform: translateX(-10px);
        opacity: 1;
      }

      /* 贴左边自动隐藏 */
      #${BAR_ID}.is-docked-left {
        left: 0 !important;
        right: auto !important;
        border-radius: 0 9999px 9999px 0;
        border-left: none;
        transform: translateX(calc(-100% + 18px));
        opacity: 0.78;
      }

      #${BAR_ID}.is-docked-left:hover,
      #${BAR_ID}.is-docked-left.is-expanded {
        border-radius: 9999px;
        border-left: 1px solid var(--amh-border);
        transform: translateX(10px);
        opacity: 1;
      }

      /* 贴边露出的微弱指示条（有暂存时亮蓝色提示） */
      #${BAR_ID} .amh-edge-indicator {
        display: none;
        width: 4px;
        height: 18px;
        border-radius: 9999px;
        background: var(--amh-edge-bar);
        flex-shrink: 0;
        transition: background 0.2s ease, opacity 0.2s ease;
      }

      #${BAR_ID}.has-snapshot .amh-edge-indicator {
        background: var(--amh-accent);
        box-shadow: 0 0 8px var(--amh-accent);
      }

      #${BAR_ID}.is-docked-right .amh-edge-indicator-left {
        display: block;
        margin-left: 2px;
        margin-right: 2px;
      }

      #${BAR_ID}.is-docked-left .amh-edge-indicator-right {
        display: block;
        margin-left: 2px;
        margin-right: 2px;
      }

      #${BAR_ID}.is-docked-right:hover .amh-edge-indicator,
      #${BAR_ID}.is-docked-right.is-expanded .amh-edge-indicator,
      #${BAR_ID}.is-docked-left:hover .amh-edge-indicator,
      #${BAR_ID}.is-docked-left.is-expanded .amh-edge-indicator {
        display: none;
      }

      #${BAR_ID} .amh-grip {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 16px;
        height: 28px;
        color: var(--amh-text);
        cursor: grab;
        flex-shrink: 0;
      }

      #${BAR_ID} .amh-grip:active {
        cursor: grabbing;
      }

      #${BAR_ID} .amh-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 32px;
        padding: 0 12px;
        border: none;
        border-radius: 9999px;
        background: transparent;
        color: var(--amh-text);
        font-size: 12.5px;
        font-weight: 500;
        letter-spacing: 0.01em;
        line-height: 1;
        cursor: pointer;
        white-space: nowrap;
        transition: background 0.16s ease, color 0.16s ease, transform 0.12s ease, box-shadow 0.16s ease, opacity 0.16s ease;
      }

      #${BAR_ID} .amh-btn:hover:not(:disabled) {
        background: var(--amh-hover);
      }

      #${BAR_ID} .amh-btn:active:not(:disabled) {
        transform: scale(0.96);
      }

      #${BAR_ID} .amh-btn-capture.is-flashed {
        color: #10b981;
      }

      #${BAR_ID} .amh-divider {
        width: 1px;
        height: 16px;
        background: var(--amh-divider);
        margin: 0 2px;
        flex-shrink: 0;
      }

      #${BAR_ID} .amh-btn-release:disabled {
        color: var(--amh-muted);
        cursor: not-allowed;
      }

      #${BAR_ID} .amh-btn-release.is-ready {
        background: var(--amh-accent);
        color: #ffffff;
        box-shadow: var(--amh-accent-shadow);
      }

      #${BAR_ID} .amh-btn-release.is-ready:hover:not(:disabled) {
        background: var(--amh-accent-hover);
      }

      #${BAR_ID} .amh-badge {
        display: inline-flex;
        align-items: center;
        padding: 2px 7px;
        border-radius: 9999px;
        background: var(--amh-badge-bg);
        font-size: 11px;
        font-weight: 600;
        line-height: 1.2;
      }

      #${BAR_ID} .amh-btn-clear {
        width: 28px;
        height: 28px;
        padding: 0;
        color: var(--amh-muted);
      }

      #${BAR_ID} .amh-btn-clear:hover {
        color: #ef4444;
        background: rgba(239, 68, 68, 0.10) !important;
      }

      #${BAR_ID} .amh-btn-notify {
        width: 30px;
        height: 30px;
        padding: 0;
        color: var(--amh-muted);
      }

      #${BAR_ID} .amh-btn-notify.is-on {
        color: #10b981;
      }

      /* 底部居中毛玻璃 Toast，不与任何位置的悬浮栏冲突 */
      #${TOAST_ID} {
        position: fixed;
        left: 50%;
        bottom: 24px;
        z-index: 100000;
        display: flex;
        align-items: center;
        gap: 8px;
        max-width: 380px;
        padding: 9px 15px;
        border-radius: 9999px;
        font-size: 12.5px;
        font-weight: 500;
        line-height: 1.4;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
        color: #f4f4f5;
        background: rgba(24, 24, 27, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.12);
        box-shadow: 0 10px 28px rgba(0, 0, 0, 0.28);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        pointer-events: none;
        opacity: 0;
        transform: translate(-50%, 10px) scale(0.97);
        transition: opacity 0.2s ease, transform 0.2s ease;
      }

      #${TOAST_ID}.is-visible {
        opacity: 1;
        transform: translate(-50%, 0) scale(1);
      }

      #${TOAST_ID} .amh-toast-icon {
        display: inline-flex;
        flex-shrink: 0;
        color: #34d399;
      }

      #${TOAST_ID}.is-error .amh-toast-icon {
        color: #f87171;
      }
    `;
    document.head.appendChild(style);
  }

  function showToast(message, isError = false) {
    injectStyles();
    let toast = document.getElementById(TOAST_ID);
    if (!toast) {
      toast = document.createElement('div');
      toast.id = TOAST_ID;
      toast.innerHTML =
        '<span class="amh-toast-icon"></span><span class="amh-toast-text"></span>';
      document.body.appendChild(toast);
    }

    const iconEl = toast.querySelector('.amh-toast-icon');
    const textEl = toast.querySelector('.amh-toast-text');
    iconEl.innerHTML = isError ? ICONS.alert : ICONS.check;
    textEl.textContent = message;

    toast.classList.toggle('is-error', isError);
    toast.classList.add('is-visible');

    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 2600);
  }

  // ==================== DOM & React 辅助函数 ====================

  function isImageFileInput(input) {
    if (!input || input.tagName !== 'INPUT' || input.type !== 'file') {
      return false;
    }
    if (input.disabled) return false;

    const accept = (input.getAttribute('accept') || '').toLowerCase();
    if (!accept) return true;
    return (
      accept.includes('image') ||
      accept.includes('*/*') ||
      accept.trim() === '*' ||
      /\.(png|jpe?g|webp|gif|bmp|avif)\b/i.test(accept)
    );
  }

  function isRowSlotEmpty(input) {
    const group = input.closest('[role="group"]');
    if (!group) return true;

    const buttons = Array.from(group.querySelectorAll('button'));
    const hasDeleteBtn = buttons.some((b) =>
      /^(删除|移除|remove|delete)$/i.test((b.textContent || '').trim())
    );
    if (hasDeleteBtn) return false;

    const textInput = group.querySelector('input[data-slot="input"]');
    if (textInput) {
      return !textInput.disabled && !textInput.value.trim();
    }
    return !group.querySelector('img[src]');
  }

  function isComposerEnabled(input) {
    const container =
      input.closest('form, [role="group"], aside, main') || input.parentElement;
    if (!container) return true;
    const addFileBtn = container.querySelector(
      'button[aria-label="添加文件"], button[aria-label="Add file"]'
    );
    if (addFileBtn && addFileBtn.disabled) {
      return false;
    }
    return true;
  }

  function getAllImageFileInputs() {
    return Array.from(document.querySelectorAll('input[type="file"]'))
      .filter(isImageFileInput)
      .filter(isComposerEnabled);
  }

  function getImageSlotStats() {
    const all = getAllImageFileInputs();
    const empty = all.filter(isRowSlotEmpty);
    const filledCount = all.length - empty.length;
    return { all, empty, filledCount, totalCount: all.length };
  }

  function findHoveredImageInput() {
    if (lastMouseX === null || lastMouseY === null) return null;
    const els = document.elementsFromPoint(lastMouseX, lastMouseY);
    for (const el of els) {
      const group = el.closest?.('[role="group"]');
      if (!group) continue;
      // 跳过外层包裹整个表单的父级 group，只匹配具体的单个参考图行
      if (group.querySelector('[role="group"]')) continue;
      const fileInput = group.querySelector('input[type="file"]');
      if (isImageFileInput(fileInput) && isComposerEnabled(fileInput)) {
        return fileInput;
      }
    }
    return null;
  }

  function findTargetImageInput(eventTarget, requireEmpty = false) {
    if (eventTarget instanceof Element) {
      const activeGroup = eventTarget.closest('[role="group"]');
      if (activeGroup && !activeGroup.querySelector('[role="group"]')) {
        const groupInput = activeGroup.querySelector('input[type="file"]');
        if (isImageFileInput(groupInput) && isRowSlotEmpty(groupInput)) {
          return groupInput;
        }
      }
    }

    const { all, empty } = getImageSlotStats();
    if (all.length === 0) return null;
    if (empty.length > 0) return empty[0];
    return requireEmpty ? null : all[all.length - 1];
  }

  function findPromptTextarea() {
    return (
      document.querySelector(
        'aside textarea[data-slot="textarea"]:not([id$="-system-instruction"])'
      ) ||
      document.querySelector(
        'textarea[data-slot="textarea"]:not([id$="-system-instruction"])'
      ) ||
      document.querySelector('aside textarea:not([id$="-system-instruction"])')
    );
  }

  function findSystemPromptTextarea() {
    return document.querySelector('textarea[id$="-system-instruction"]');
  }

  function getReactProps(el) {
    if (!el) return null;
    const key = Object.keys(el).find((k) => k.startsWith('__reactProps$'));
    return key ? el[key] : null;
  }

  function setNativeValue(el, value, triggerBlur = false) {
    const proto =
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;

    if (typeof el.focus === 'function') {
      el.focus({ preventScroll: true });
    }

    if (el._valueTracker && typeof el._valueTracker.setValue === 'function') {
      el._valueTracker.setValue('');
    }

    if (setter) {
      setter.call(el, value);
    } else {
      el.value = value;
    }

    try {
      el.dispatchEvent(
        new InputEvent('input', {
          bubbles: true,
          composed: true,
          data: value,
          inputType: 'insertText',
        })
      );
    } catch (_) {
      el.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }));

    if (triggerBlur) {
      if (typeof el.blur === 'function') el.blur();
      el.dispatchEvent(new FocusEvent('blur', { bubbles: false }));
      el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    }
  }

  function assignFilesToInput(input, files) {
    const dt = new DataTransfer();
    for (const file of files) {
      dt.items.add(file);
    }

    if (input._valueTracker && typeof input._valueTracker.setValue === 'function') {
      input._valueTracker.setValue('');
    }

    const nativeSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'files'
    )?.set;

    if (nativeSetter) {
      nativeSetter.call(input, dt.files);
    } else {
      input.files = dt.files;
    }

    input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    input.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  function triggerReactOnChangeFallback(el) {
    const props = getReactProps(el);
    if (props && typeof props.onChange === 'function') {
      try {
        props.onChange({
          target: el,
          currentTarget: el,
          type: 'change',
          bubbles: true,
          preventDefault() {},
          stopPropagation() {},
          persist() {},
        });
        return true;
      } catch (err) {
        console.warn('[APIMart Helper] React onChange fallback 失败:', err);
      }
    }
    return false;
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * 等待上一张图片生效（已填充槽位数或总槽位数增加）并出现下一个空闲槽位。
   * 兼容 React 复用尾部空槽位 DOM 节点或创建新 DOM 节点两种渲染方式。
   */
  async function waitForNextEmptySlot(
    prevFilledCount,
    prevTotalCount,
    timeoutMs = 5000
  ) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const { empty, filledCount, totalCount } = getImageSlotStats();
      if (
        (filledCount > prevFilledCount || totalCount > prevTotalCount) &&
        empty.length > 0
      ) {
        // 等一帧让 React 完成 onChange 后的 input.value 重置
        await sleep(60);
        const latest = getImageSlotStats();
        if (latest.empty.length > 0) {
          return latest.empty[0];
        }
      }
      await sleep(50);
    }
    return null;
  }

  // ==================== 1. 快捷键粘贴上传图片 ====================

  function extractPastedImages(clipboardData) {
    if (!clipboardData) return [];

    const files = [];
    if (clipboardData.items && clipboardData.items.length > 0) {
      for (const item of Array.from(clipboardData.items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) files.push(file);
        }
      }
    } else if (clipboardData.files && clipboardData.files.length > 0) {
      for (const file of Array.from(clipboardData.files)) {
        if (file.type.startsWith('image/')) {
          files.push(file);
        }
      }
    }

    return files.map((file, idx) => normalizePastedFile(file, idx));
  }

  function normalizePastedFile(file, index) {
    const extMap = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/bmp': 'bmp',
      'image/avif': 'avif',
    };
    const ext = extMap[file.type] || 'png';
    const hasCustomName =
      file.name && !/^image\.(png|jpe?g|webp|gif)$/i.test(file.name);
    if (hasCustomName) return file;

    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const ts =
      `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
      `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const suffix = index > 0 ? `-${index + 1}` : '';
    const filename = `paste-${ts}${suffix}.${ext}`;

    return new File([file], filename, {
      type: file.type || 'image/png',
      lastModified: Date.now(),
    });
  }

  async function handlePaste(event) {
    if (!isPlaygroundPage()) return;

    const images = extractPastedImages(event.clipboardData);
    if (images.length === 0) return;

    // 优先检测鼠标当前悬停的参考图输入框：若该槽位已有图片，则直接替换它而不是新增
    const hoveredInput = findHoveredImageInput();
    const isReplacingHovered = Boolean(
      hoveredInput && !isRowSlotEmpty(hoveredInput)
    );
    const firstTarget = hoveredInput || findTargetImageInput(event.target, false);
    if (!firstTarget) {
      showToast('当前模型/页面未找到可用的图片上传框', true);
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    try {
      const isRowBased = Boolean(firstTarget.closest('[role="group"]'));

      if (isReplacingHovered) {
        assignFilesToInput(firstTarget, [images[0]]);
        showToast(`已替换当前槽位图片：${images[0].name}`);
        return;
      }

      if (!isRowBased && firstTarget.multiple) {
        assignFilesToInput(firstTarget, images);
        showToast(
          images.length === 1
            ? `已粘贴上传：${images[0].name}`
            : `已粘贴上传 ${images.length} 张图片`
        );
        return;
      }

      if (images.length === 1) {
        assignFilesToInput(firstTarget, images);
        showToast(`已粘贴上传：${images[0].name}`);
        return;
      }

      let uploaded = 0;
      for (let i = 0; i < images.length; i++) {
        const before = getImageSlotStats();
        const target = i === 0 ? firstTarget : before.empty[0];
        if (!target) break;

        assignFilesToInput(target, [images[i]]);
        uploaded++;

        if (i < images.length - 1) {
          const nextSlot = await waitForNextEmptySlot(
            before.filledCount,
            before.totalCount
          );
          if (!nextSlot) break;
        }
      }

      showToast(
        uploaded === images.length
          ? `已依次粘贴上传 ${uploaded} 张图片`
          : `已上传 ${uploaded}/${images.length} 张图片（槽位已满）`
      );
    } catch (err) {
      console.error('[APIMart Paste Upload]', err);
      showToast('粘贴上传失败，请查看控制台日志', true);
    }
  }

  // ==================== 2. 捕获 / 释放（跨模型防清空） ====================

  async function captureCurrentImages() {
    const captured = [];
    const seenGroups = new Set();
    const imageInputs = getAllImageFileInputs();

    for (const fileInput of imageInputs) {
      const group = fileInput.closest('[role="group"]');
      if (group) {
        if (seenGroups.has(group)) continue;
        seenGroups.add(group);
      }

      const textInput = group?.querySelector('input[data-slot="input"]');
      const previewImg = group?.querySelector('img[src]');

      if (fileInput.files && fileInput.files.length > 0) {
        for (const f of Array.from(fileInput.files)) {
          try {
            const buf = await f.arrayBuffer();
            captured.push({
              kind: 'file',
              file: new File([buf], f.name, {
                type: f.type || 'image/png',
                lastModified: f.lastModified || Date.now(),
              }),
            });
          } catch (err) {
            console.warn('[APIMart Snapshot] 读取 fileInput 失败:', err);
          }
        }
        continue;
      }

      if (
        previewImg &&
        (previewImg.src.startsWith('blob:') || previewImg.src.startsWith('data:'))
      ) {
        try {
          const resp = await fetch(previewImg.src);
          const blob = await resp.blob();
          const rawName = (textInput?.value || '').trim();
          const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
          const filename = rawName || `captured-${captured.length + 1}.${ext}`;
          captured.push({
            kind: 'file',
            file: new File([blob], filename, {
              type: blob.type || 'image/png',
              lastModified: Date.now(),
            }),
          });
          continue;
        } catch (err) {
          console.warn('[APIMart Snapshot] 读取预览图失败:', err);
        }
      }

      const rawTextVal = (textInput?.value || '').trim();
      if (/^https?:\/\//i.test(rawTextVal)) {
        captured.push({ kind: 'url', url: rawTextVal });
        continue;
      }

      if (previewImg && /^https?:\/\//i.test(previewImg.src)) {
        captured.push({ kind: 'url', url: previewImg.src });
      }
    }

    console.log(
      '[APIMart Helper] 捕获完成:',
      captured.map((c) => (c.kind === 'file' ? `file:${c.file.name}` : `url:${c.url}`))
    );
    return captured;
  }

  function flashCaptureSuccess() {
    const bar = document.getElementById(BAR_ID);
    const btn = bar?.querySelector('[data-role="capture"]');
    if (!btn) return;

    btn.classList.add('is-flashed');
    btn.innerHTML = `${ICONS.check}<span>已捕获</span>`;
    clearTimeout(captureFlashTimer);
    captureFlashTimer = setTimeout(() => {
      btn.classList.remove('is-flashed');
      btn.innerHTML = `${ICONS.capture}<span>捕获</span>`;
    }, 1200);
  }

  async function handleCapture() {
    if (Date.now() < suppressClickUntil) return;

    const promptEl = findPromptTextarea();
    const sysEl = findSystemPromptTextarea();
    const prompt = promptEl ? promptEl.value : '';
    const systemPrompt = sysEl ? sysEl.value : '';
    const images = await captureCurrentImages();

    if (!prompt.trim() && !systemPrompt.trim() && images.length === 0) {
      showToast('当前没有可捕获的提示词或图片', true);
      return;
    }

    snapshot = { prompt, systemPrompt, images };
    updateToolbarUI();
    flashCaptureSuccess();

    const parts = [];
    if (prompt.trim()) parts.push('提示词');
    if (systemPrompt.trim()) parts.push('系统提示词');
    if (images.length > 0) parts.push(`${images.length} 张图片`);
    showToast(`已捕获：${parts.join(' + ')}`);
  }

  async function handleRelease() {
    if (Date.now() < suppressClickUntil) return;

    if (!snapshot) {
      showToast('尚未捕获内容，请先点击「捕获」', true);
      return;
    }
    if (isRestoring) return;
    isRestoring = true;
    updateToolbarUI();

    try {
      let promptRestored = false;
      let imagesRestored = 0;

      if (snapshot.prompt) {
        const promptEl = findPromptTextarea();
        if (promptEl) {
          setNativeValue(promptEl, snapshot.prompt);
          promptRestored = true;
        }
      }
      if (snapshot.systemPrompt) {
        const sysEl = findSystemPromptTextarea();
        if (sysEl) {
          setNativeValue(sysEl, snapshot.systemPrompt);
        }
      }

      const totalImages = snapshot.images.length;
      if (totalImages > 0) {
        const firstTarget = findTargetImageInput(null, true);
        if (firstTarget) {
          const isRowBased = Boolean(firstTarget.closest('[role="group"]'));
          const allFiles = snapshot.images.every((item) => item.kind === 'file');

          // 仅非行槽位的多文件上传框（如对话模式）才一次性批量写入
          if (!isRowBased && firstTarget.multiple && allFiles) {
            assignFilesToInput(
              firstTarget,
              snapshot.images.map((item) => item.file)
            );
            imagesRestored = totalImages;
          } else {
            for (let i = 0; i < totalImages; i++) {
              const item = snapshot.images[i];
              const before = getImageSlotStats();
              const target = i === 0 ? firstTarget : before.empty[0];
              if (!target) break;

              let activeEl = target;
              if (item.kind === 'file') {
                assignFilesToInput(target, [item.file]);
              } else if (item.kind === 'url') {
                const group = target.closest('[role="group"]');
                const textInput = group?.querySelector('input[data-slot="input"]');
                if (textInput && !textInput.disabled) {
                  activeEl = textInput;
                  setNativeValue(textInput, item.url, true);
                }
              }

              // 检查 React 是否已响应；若 260ms 内未产生变化，则通过 __reactProps$ 兜底触发 onChange
              await sleep(260);
              let mid = getImageSlotStats();
              if (
                mid.filledCount <= before.filledCount &&
                mid.totalCount <= before.totalCount
              ) {
                console.log(
                  `[APIMart Helper] 第 ${i + 1} 张未检测到槽位更新，尝试 React onChange 兜底`
                );
                triggerReactOnChangeFallback(activeEl);
              }

              imagesRestored++;

              // 等待 React 渲染并挂载下一个空闲参考图槽位
              if (i < totalImages - 1) {
                const nextSlot = await waitForNextEmptySlot(
                  before.filledCount,
                  before.totalCount
                );
                if (!nextSlot) {
                  console.warn(
                    `[APIMart Helper] 第 ${i + 1} 张后未出现新空槽位`,
                    getImageSlotStats()
                  );
                  break;
                }
              }
            }
          }
        }
      }

      const parts = [];
      if (promptRestored) parts.push('提示词');
      if (totalImages > 0) {
        parts.push(
          imagesRestored === totalImages
            ? `${imagesRestored} 张图片`
            : `${imagesRestored}/${totalImages} 张图片（槽位不足）`
        );
      }

      if (parts.length === 0) {
        showToast('当前页面未找到可填充的输入框或图片槽位', true);
      } else {
        showToast(`已释放填充：${parts.join(' + ')}`);
      }
    } catch (err) {
      console.error('[APIMart Snapshot Restore]', err);
      showToast('释放填充失败，请查看控制台日志', true);
    } finally {
      isRestoring = false;
      updateToolbarUI();
    }
  }

  function handleClearSnapshot() {
    if (Date.now() < suppressClickUntil) return;
    snapshot = null;
    updateToolbarUI();
    showToast('已清空暂存内容');
  }

  // ==================== 3. 悬浮胶囊工具栏（可拖拽 + 贴边隐藏） ====================

  function clampTop(topPx, barHeight) {
    const minTop = 12;
    const maxTop = Math.max(minTop, window.innerHeight - barHeight - 12);
    return Math.min(Math.max(topPx, minTop), maxTop);
  }

  function applyBarPosition(bar) {
    const rect = bar.getBoundingClientRect();
    const barHeight = rect.height || 44;
    const barWidth = rect.width || 190;

    const targetTop =
      barState.top === null
        ? window.innerHeight - barHeight - 28
        : clampTop(barState.top, barHeight);

    bar.style.top = `${targetTop}px`;
    bar.style.bottom = 'auto';

    bar.classList.remove('is-docked-left', 'is-docked-right');

    if (barState.dock === 'right') {
      bar.style.left = 'auto';
      bar.style.right = '0px';
      bar.classList.add('is-docked-right');
    } else if (barState.dock === 'left') {
      bar.style.right = 'auto';
      bar.style.left = '0px';
      bar.classList.add('is-docked-left');
    } else {
      const maxLeft = Math.max(8, window.innerWidth - barWidth - 8);
      const clampedLeft = Math.min(Math.max(barState.left ?? maxLeft, 8), maxLeft);
      bar.style.right = 'auto';
      bar.style.left = `${clampedLeft}px`;
    }
  }

  function bindDragEvents(bar) {
    let dragging = false;
    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;
    let hasMoved = false;

    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      dragging = true;
      hasMoved = false;
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;

      const rect = bar.getBoundingClientRect();
      origLeft = rect.left;
      origTop = rect.top;
    });

    window.addEventListener('pointermove', (e) => {
      if (!dragging || e.pointerId !== pointerId) return;

      const dx = e.clientX - startX;
      const dy = e.clientY - startY;

      if (!hasMoved && Math.hypot(dx, dy) < 5) return;

      if (!hasMoved) {
        hasMoved = true;
        bar.classList.remove('is-docked-left', 'is-docked-right');
        bar.classList.add('is-dragging');
        bar.style.right = 'auto';
        bar.style.bottom = 'auto';
        bar.style.transform = 'none';
      }

      const rect = bar.getBoundingClientRect();
      const maxLeft = Math.max(0, window.innerWidth - rect.width);
      const maxTop = Math.max(8, window.innerHeight - rect.height - 8);

      const nextLeft = Math.min(Math.max(origLeft + dx, 0), maxLeft);
      const nextTop = Math.min(Math.max(origTop + dy, 8), maxTop);

      bar.style.left = `${nextLeft}px`;
      bar.style.top = `${nextTop}px`;
    });

    const finishDrag = (e) => {
      if (!dragging || (e && e.pointerId !== pointerId)) return;
      dragging = false;
      pointerId = null;

      if (!hasMoved) return;

      suppressClickUntil = Date.now() + 180;
      bar.classList.remove('is-dragging');
      bar.style.transform = '';

      const rect = bar.getBoundingClientRect();
      const distLeft = rect.left;
      const distRight = window.innerWidth - rect.right;

      barState.top = clampTop(rect.top, rect.height);

      if (distLeft <= EDGE_SNAP_THRESHOLD) {
        barState.dock = 'left';
        barState.left = 0;
      } else if (distRight <= EDGE_SNAP_THRESHOLD) {
        barState.dock = 'right';
        barState.left = null;
      } else {
        barState.dock = 'none';
        barState.left = rect.left;
      }

      saveBarState();
      applyBarPosition(bar);
    };

    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    window.addEventListener('resize', () => {
      if (bar.style.display !== 'none') {
        applyBarPosition(bar);
      }
    });
  }

  function ensureToolbar() {
    injectStyles();
    let bar = document.getElementById(BAR_ID);
    if (!bar) {
      loadBarState();

      bar = document.createElement('div');
      bar.id = BAR_ID;

      // 贴右边隐藏时左侧露出的指示条
      const leftEdgeIndicator = document.createElement('span');
      leftEdgeIndicator.className = 'amh-edge-indicator amh-edge-indicator-left';

      const grip = document.createElement('span');
      grip.className = 'amh-grip';
      grip.title = '按住拖动（拖到屏幕左右边缘可自动贴边隐藏）';
      grip.innerHTML = ICONS.grip;

      const captureBtn = document.createElement('button');
      captureBtn.type = 'button';
      captureBtn.className = 'amh-btn amh-btn-capture';
      captureBtn.dataset.role = 'capture';
      captureBtn.title = '捕获当前提示词与已上传的所有参考图片';
      captureBtn.innerHTML = `${ICONS.capture}<span>捕获</span>`;
      captureBtn.addEventListener('click', handleCapture);

      const divider = document.createElement('span');
      divider.className = 'amh-divider';

      const releaseBtn = document.createElement('button');
      releaseBtn.type = 'button';
      releaseBtn.className = 'amh-btn amh-btn-release';
      releaseBtn.dataset.role = 'release';
      releaseBtn.title = '将已捕获的提示词与图片填充到当前模型（可多次释放）';
      releaseBtn.addEventListener('click', handleRelease);

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'amh-btn amh-btn-clear';
      clearBtn.dataset.role = 'clear';
      clearBtn.title = '清空暂存';
      clearBtn.innerHTML = ICONS.close;
      clearBtn.addEventListener('click', handleClearSnapshot);

      const divider2 = document.createElement('span');
      divider2.className = 'amh-divider';

      const notifyBtn = document.createElement('button');
      notifyBtn.type = 'button';
      notifyBtn.className = 'amh-btn amh-btn-notify';
      notifyBtn.dataset.role = 'notify';
      notifyBtn.addEventListener('click', handleToggleNotify);

      // 贴左边隐藏时右侧露出的指示条
      const rightEdgeIndicator = document.createElement('span');
      rightEdgeIndicator.className = 'amh-edge-indicator amh-edge-indicator-right';

      bar.appendChild(leftEdgeIndicator);
      bar.appendChild(grip);
      bar.appendChild(captureBtn);
      bar.appendChild(divider);
      bar.appendChild(releaseBtn);
      bar.appendChild(clearBtn);
      bar.appendChild(divider2);
      bar.appendChild(notifyBtn);
      bar.appendChild(rightEdgeIndicator);
      document.body.appendChild(bar);

      bindDragEvents(bar);
      requestAnimationFrame(() => applyBarPosition(bar));
    }

    bar.style.display = isPlaygroundPage() ? 'flex' : 'none';
    if (bar.style.display !== 'none') {
      applyBarPosition(bar);
    }
    updateToolbarUI();
  }

  function updateToolbarUI() {
    const bar = document.getElementById(BAR_ID);
    if (!bar) return;

    const releaseBtn = bar.querySelector('[data-role="release"]');
    const clearBtn = bar.querySelector('[data-role="clear"]');
    const notifyBtn = bar.querySelector('[data-role="notify"]');
    if (!releaseBtn || !clearBtn) return;

    if (notifyBtn) {
      const granted =
        'Notification' in window && Notification.permission === 'granted';
      const denied =
        'Notification' in window && Notification.permission === 'denied';
      notifyBtn.classList.toggle('is-on', notifyEnabled && !denied);
      notifyBtn.innerHTML = notifyEnabled && !denied ? ICONS.bellOn : ICONS.bellOff;
      notifyBtn.title = denied
        ? '浏览器已拒绝通知权限，请在地址栏左侧允许通知'
        : notifyEnabled
          ? granted
            ? '生成完成桌面通知：已开启（点击关闭）'
            : '生成完成桌面通知：已开启（首次运行或点击将请求通知权限）'
          : '生成完成桌面通知：已关闭（点击开启）';
    }

    bar.classList.toggle('has-snapshot', Boolean(snapshot));
    bar.classList.toggle('is-expanded', isRestoring);

    if (!snapshot) {
      releaseBtn.disabled = true;
      releaseBtn.classList.remove('is-ready');
      releaseBtn.innerHTML = `${ICONS.release}<span>释放</span>`;
      clearBtn.style.display = 'none';
      return;
    }

    const summary = [];
    if (snapshot.prompt.trim()) summary.push('文');
    if (snapshot.images.length > 0) summary.push(`${snapshot.images.length}图`);

    releaseBtn.disabled = isRestoring;
    releaseBtn.classList.add('is-ready');
    releaseBtn.innerHTML = isRestoring
      ? `${ICONS.spinner}<span>填充中</span>`
      : `${ICONS.release}<span>释放</span><span class="amh-badge">${summary.join(' · ')}</span>`;
    clearBtn.style.display = 'inline-flex';
  }

  function loadRmbRate() {
    try {
      const raw = localStorage.getItem(RATE_STORAGE_KEY);
      const val = parseFloat(raw);
      if (Number.isFinite(val) && val > 0.05 && val < 20) {
        rmbPerCredit = val;
      }
    } catch (_) {
      // ignore storage errors
    }
  }

  function saveRmbRate(rate) {
    if (!Number.isFinite(rate) || rate <= 0.05 || rate >= 20) return;
    rmbPerCredit = rate;
    try {
      localStorage.setItem(RATE_STORAGE_KEY, String(rate));
    } catch (_) {
      // ignore storage errors
    }
  }

  function formatRmbFromCredits(credits) {
    const rmb = credits * rmbPerCredit;
    if (!Number.isFinite(rmb) || rmb <= 0) return '¥0.00';
    if (rmb < 0.01) {
      return `¥${rmb.toFixed(4).replace(/0+$/, '').replace(/\.$/, '')}`;
    }
    return `¥${rmb.toFixed(2)}`;
  }

  // 在充值页被动读取支付宝实时汇率（如 $10.00 ≈ ¥66.89 到账 100 Credits），自动校准换算率
  function calibrateRateFromBillingPage() {
    if (isPlaygroundPage()) return;
    const text = document.body?.innerText || '';
    if (!text.includes('支付宝') || !text.includes('Credits')) return;

    const match = text.match(
      /支付宝[\s\S]{0,120}?≈\s*¥\s*(\d+(?:\.\d+)?)[\s\S]{0,80}?到账\s*(\d+(?:\.\d+)?)\s*Credits/i
    );
    if (match) {
      const rmb = parseFloat(match[1]);
      const credits = parseFloat(match[2]);
      if (rmb > 0 && credits > 0) {
        saveRmbRate(rmb / credits);
      }
    }
  }

  // ==================== 4. 生成点数自动换算人民币 ====================

  const CREDIT_INLINE_RE = /(\d+(?:\.\d+)?)\s*Credits?\b/gi;
  const CREDIT_LEAD_RE = /^(\s*)Credits?\b/i;
  const TRAILING_NUM_RE = /(\d+(?:\.\d+)?)(\s*)$/;
  const PURE_NUM_RE = /^(\s*)(\d+(?:\.\d+)?)(\s*)$/;

  let creditsObserver = null;
  let creditsScanScheduled = false;

  function shouldSkipCreditsNode(node) {
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    if (!el) return true;
    if (el.closest(`#${BAR_ID}, #${TOAST_ID}`)) return true;
    const tag = el.tagName;
    if (
      tag === 'SCRIPT' ||
      tag === 'STYLE' ||
      tag === 'NOSCRIPT' ||
      tag === 'TEXTAREA' ||
      tag === 'INPUT'
    ) {
      return true;
    }
    if (el.isContentEditable) return true;
    return false;
  }

  function setCreditTooltip(parent, origText) {
    if (!parent) return;
    if (!parent.title || parent.dataset.amhCreditTitle === '1') {
      parent.title = `原点数：${origText}（1 Credit ≈ ¥${rmbPerCredit.toFixed(4)}）`;
      parent.dataset.amhCreditTitle = '1';
    }
  }

  function convertTrackedValueNode(textNode) {
    const val = textNode.nodeValue;
    if (!val || val.includes('¥')) return false;
    const m = val.match(TRAILING_NUM_RE);
    if (!m) return false;
    const num = parseFloat(m[1]);
    if (!Number.isFinite(num)) return false;

    textNode.nodeValue = val.replace(
      TRAILING_NUM_RE,
      `${formatRmbFromCredits(num)}$2`
    );
    setCreditTooltip(textNode.parentElement, `${m[1]} Credits`);
    return true;
  }

  function convertCreditTextNode(textNode) {
    if (!textNode || textNode.nodeType !== Node.TEXT_NODE) return;
    if (shouldSkipCreditsNode(textNode)) return;

    const val = textNode.nodeValue;
    if (!val) return;

    // 情况 0：已标记的动态点数节点（React 切换分辨率/参数时仅更新数值节点，不再重写静态 "Credits" 节点）
    if (
      textNode._amhIsCreditValue ||
      textNode.nextSibling?._amhWasCreditsLabel ||
      textNode.parentElement?.nextSibling?._amhWasCreditsLabel
    ) {
      if (convertTrackedValueNode(textNode)) return;
    }

    if (!/credit/i.test(val)) return;

    // 情况 1：数字与 Credits 在同一个 Text 节点（如 "0.12 Credits" / "≈ 0.12 Credits"）
    CREDIT_INLINE_RE.lastIndex = 0;
    if (CREDIT_INLINE_RE.test(val)) {
      const origText = val;
      CREDIT_INLINE_RE.lastIndex = 0;
      const nextVal = val.replace(CREDIT_INLINE_RE, (_, numStr) => {
        const num = parseFloat(numStr);
        return Number.isFinite(num) ? formatRmbFromCredits(num) : _;
      });
      if (nextVal !== val) {
        textNode.nodeValue = nextVal;
        setCreditTooltip(textNode.parentElement, origText.trim());
      }
      return;
    }

    // 情况 2：React 将数值与 " Credits" 拆成了相邻节点（如 [Text("0.12"), Text(" Credits")]）
    if (CREDIT_LEAD_RE.test(val)) {
      const prev = textNode.previousSibling;
      if (!prev) return;

      if (prev.nodeType === Node.TEXT_NODE && prev.nodeValue) {
        const m = prev.nodeValue.match(TRAILING_NUM_RE);
        if (m) {
          const num = parseFloat(m[1]);
          if (Number.isFinite(num)) {
            const origNum = m[1];
            prev._amhIsCreditValue = true;
            textNode._amhWasCreditsLabel = true;
            prev.nodeValue = prev.nodeValue.replace(
              TRAILING_NUM_RE,
              `${formatRmbFromCredits(num)}$2`
            );
            textNode.nodeValue = val.replace(CREDIT_LEAD_RE, '');
            setCreditTooltip(textNode.parentElement, `${origNum} Credits`);
          }
        }
      } else if (
        prev.nodeType === Node.ELEMENT_NODE &&
        prev.childNodes.length === 1 &&
        prev.firstChild?.nodeType === Node.TEXT_NODE
      ) {
        const prevText = prev.firstChild.nodeValue || '';
        const m = prevText.match(PURE_NUM_RE);
        if (m) {
          const num = parseFloat(m[2]);
          if (Number.isFinite(num)) {
            prev.firstChild._amhIsCreditValue = true;
            textNode._amhWasCreditsLabel = true;
            prev.firstChild.nodeValue = `${m[1]}${formatRmbFromCredits(num)}${m[3]}`;
            textNode.nodeValue = val.replace(CREDIT_LEAD_RE, '');
            setCreditTooltip(textNode.parentElement, `${m[2]} Credits`);
          }
        }
      }
    }
  }

  function scanAndConvertCredits(root = document.body) {
    if (!root) return;
    if (!isPlaygroundPage()) {
      calibrateRateFromBillingPage();
      return;
    }

    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      convertCreditTextNode(node);
      node = walker.nextNode();
    }
  }

  function scheduleCreditsScan() {
    if (creditsScanScheduled) return;
    creditsScanScheduled = true;
    requestAnimationFrame(() => {
      creditsScanScheduled = false;
      scanAndConvertCredits(document.body);
    });
  }

  function startCreditsObserver() {
    if (creditsObserver || !document.body) return;
    creditsObserver = new MutationObserver((mutations) => {
      if (!isPlaygroundPage()) {
        scheduleCreditsScan();
        return;
      }
      for (const m of mutations) {
        if (m.type === 'characterData') {
          convertCreditTextNode(m.target);
        } else if (m.type === 'childList') {
          for (const added of m.addedNodes) {
            if (added.nodeType === Node.TEXT_NODE) {
              convertCreditTextNode(added);
            } else if (added.nodeType === Node.ELEMENT_NODE) {
              scanAndConvertCredits(added);
            }
          }
        }
      }
    });
    creditsObserver.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    scanAndConvertCredits(document.body);
  }

  // ==================== 5. 图片生成完成桌面通知 ====================

  function loadNotifySetting() {
    try {
      const raw = localStorage.getItem(NOTIFY_STORAGE_KEY);
      if (raw !== null) {
        notifyEnabled = raw === '1';
      }
    } catch (_) {
      // ignore storage errors
    }
  }

  function saveNotifySetting() {
    try {
      localStorage.setItem(NOTIFY_STORAGE_KEY, notifyEnabled ? '1' : '0');
    } catch (_) {
      // ignore storage errors
    }
  }

  async function ensureNotificationPermission(silent = false) {
    if (!('Notification' in window)) {
      if (!silent) showToast('当前浏览器不支持桌面通知', true);
      return false;
    }
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') {
      if (!silent) showToast('通知权限已被拒绝，请在浏览器地址栏左侧开启', true);
      return false;
    }
    try {
      const perm = await Notification.requestPermission();
      updateToolbarUI();
      if (perm === 'granted') return true;
      if (!silent) showToast('未授予桌面通知权限', true);
      return false;
    } catch (_) {
      return false;
    }
  }

  async function handleToggleNotify() {
    if (Date.now() < suppressClickUntil) return;

    notifyEnabled = !notifyEnabled;
    saveNotifySetting();
    updateToolbarUI();

    if (notifyEnabled) {
      const ok = await ensureNotificationPermission(false);
      if (ok) {
        showToast('已开启生成完成桌面通知');
      }
    } else {
      stopGenerationWatch();
      showToast('已关闭生成完成桌面通知');
    }
  }

  function isRunButton(target) {
    const btn = target?.closest?.('button');
    if (!btn || btn.closest(`#${BAR_ID}, #${TOAST_ID}`)) return false;
    const text = (btn.textContent || '').trim();
    return /^(运行|生成|开始生成|run|generate)/i.test(text);
  }

  function getCurrentModelName() {
    const aside = document.querySelector('aside');
    const firstBtn = aside?.querySelector('button');
    if (firstBtn) {
      const firstLine = (firstBtn.innerText || '')
        .split('\n')
        .map((s) => s.trim())
        .find(Boolean);
      if (firstLine && firstLine.length <= 48) return firstLine;
    }
    return 'APIMart Playground';
  }

  function getResultAreaMediaUrls() {
    const urls = new Set();
    const mainMedia = document.querySelectorAll(
      'main img[src], main video[src], main video source[src], main audio[src]'
    );
    const candidates =
      mainMedia.length > 0
        ? Array.from(mainMedia)
        : Array.from(
            document.querySelectorAll('img[src], video[src], audio[src]')
          ).filter(
            (el) =>
              !el.closest(`aside, nav, #${BAR_ID}, #${TOAST_ID}, [role="group"]`)
          );

    for (const el of candidates) {
      const src = el.getAttribute('src') || el.src || '';
      if (!src) continue;
      if (
        el.tagName === 'IMG' &&
        el.complete &&
        el.naturalWidth > 0 &&
        el.naturalWidth < 64 &&
        el.naturalHeight < 64
      ) {
        continue;
      }
      urls.add(src);
    }
    return urls;
  }

  function isGenerationLoading(runBtn) {
    // 1. 检查运行按钮本身（若 React 重建了按钮，则兜底查找 aside 里的加载按钮）
    const activeBtn =
      runBtn && document.contains(runBtn)
        ? runBtn
        : document.querySelector('aside button[disabled], aside button .animate-spin')?.closest('button');

    if (activeBtn) {
      const text = (activeBtn.textContent || '').trim();
      if (
        activeBtn.disabled ||
        /(生成中|运行中|排队中|处理中|提交中|取消|generating|running|queued|loading|cancel)/i.test(
          text
        ) ||
        Boolean(activeBtn.querySelector('.animate-spin'))
      ) {
        return true;
      }
    }

    // 2. 检查右侧结果区是否仍在生成/排队中（部分模型提交后按钮会立刻恢复可点，但右侧仍在转圈）
    const main = document.querySelector('main');
    if (main) {
      if (main.querySelector('.animate-spin, [role="progressbar"]')) {
        return true;
      }
      const mainText = (main.innerText || '').slice(0, 600);
      if (/(生成中|排队中|处理中|渲染中|generating|queued|processing)/i.test(mainText)) {
        return true;
      }
    }

    return false;
  }

  function sendDesktopNotification(title, body, iconUrl) {
    if (!notifyEnabled) return;
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') {
      if (!document.hidden) {
        showToast('桌面通知未授权，请点击悬浮栏铃铛或地址栏左侧开启通知权限', true);
      }
      return;
    }
    try {
      const opts = {
        body,
        // 每次使用唯一 tag，避免 Windows 通知中心静默折叠覆盖新通知
        tag: `apimart-gen-${Date.now()}`,
        renotify: true,
      };
      if (iconUrl && /^(https?:|blob:|data:image\/)/i.test(iconUrl)) {
        opts.icon = iconUrl;
      }
      const n = new Notification(title, opts);
      n.onclick = () => {
        window.focus();
        n.close();
      };
    } catch (err) {
      console.warn('[APIMart Helper] 发送桌面通知失败:', err);
    }
  }

  function stopGenerationWatch() {
    activeGenWatchId++;
    activeGenFinish = null;
    if (activeGenTimer) {
      clearInterval(activeGenTimer);
      activeGenTimer = null;
    }
  }

  const ERROR_TEXT_RE =
    /(生成失败|任务失败|请求失败|调用失败|执行失败|余额不足|积分不足|点数不足|权限不足|参数错误|网络错误|请求超时|超时|敏感|违规|审核未通过|超出限制|频率限制|失败|错误|failed|error|insufficient|rate limit|timeout|rejected|nsfw|safety)/i;

  function collectErrorMessages() {
    const msgs = [];
    const seen = new Set();
    const selectors = [
      '[role="alert"]',
      '[data-sonner-toast]',
      '[data-slot="alert"]',
      '[data-type="error"]',
      'main .text-destructive',
      'main [class*="text-red"]',
      'main [class*="border-destructive"]',
    ].join(', ');

    const nodes = document.querySelectorAll(selectors);
    for (const el of nodes) {
      if (el.closest(`#${BAR_ID}, #${TOAST_ID}`)) continue;
      // 跳过隐藏节点
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;

      const text = (el.innerText || el.textContent || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text || seen.has(text)) continue;

      const isExplicitError =
        el.getAttribute('data-type') === 'error' ||
        /destructive|red-/i.test(el.className || '');

      if (isExplicitError || ERROR_TEXT_RE.test(text)) {
        seen.add(text);
        msgs.push(text);
      }
    }
    return msgs;
  }

  function findNewErrorMessage(baselineErrors) {
    const current = collectErrorMessages();
    for (const msg of current) {
      if (!baselineErrors.has(msg)) {
        return msg.length > 90 ? `${msg.slice(0, 90)}…` : msg;
      }
    }
    return null;
  }

  function startGenerationWatch(runBtn) {
    if (!notifyEnabled) return;
    // 在点击“运行”的用户手势内顺便申请通知权限
    ensureNotificationPermission(true);

    stopGenerationWatch();
    const watchId = activeGenWatchId;
    const startedAt = Date.now();
    const baselineUrls = getResultAreaMediaUrls();
    const baselineErrors = new Set(collectErrorMessages());
    const modelName = getCurrentModelName();
    let sawLoading = false;
    let idleTicksAfterLoading = 0;

    const finishWithNotify = (status, detailText, newUrl) => {
      if (watchId !== activeGenWatchId) return;
      stopGenerationWatch();
      const elapsedSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));

      let title;
      let body;
      if (status === 'success') {
        title = `图片生成完成 · ${modelName}`;
        body = `耗时 ${elapsedSec} 秒，点击返回页面查看结果`;
      } else if (status === 'error') {
        title = `⚠️ 生成失败 · ${modelName}`;
        body = detailText
          ? `耗时 ${elapsedSec} 秒 · ${detailText}`
          : `耗时 ${elapsedSec} 秒，请返回页面查看失败原因`;
      } else {
        title = `⚠️ 生成未返回结果 · ${modelName}`;
        body = `耗时 ${elapsedSec} 秒，可能已失败或被取消，点击查看详情`;
      }

      sendDesktopNotification(title, body, newUrl || '');
      if (!document.hidden) {
        if (status === 'success') {
          showToast(`生成完成（耗时 ${elapsedSec}s）`);
        } else {
          showToast(
            detailText ? `生成失败：${detailText}` : `生成失败或未返回结果（${elapsedSec}s）`,
            true
          );
        }
      }
    };

    activeGenFinish = finishWithNotify;

    activeGenTimer = setInterval(() => {
      if (watchId !== activeGenWatchId) {
        clearInterval(activeGenTimer);
        return;
      }
      // 超时 10 分钟或离开 Playground 自动停止监听
      if (!isPlaygroundPage() || Date.now() - startedAt > 10 * 60 * 1000) {
        stopGenerationWatch();
        return;
      }

      const loading = isGenerationLoading(runBtn);
      if (loading) {
        sawLoading = true;
        idleTicksAfterLoading = 0;
      }

      const currentUrls = getResultAreaMediaUrls();
      let newlyGeneratedUrl = null;
      for (const u of currentUrls) {
        if (!baselineUrls.has(u)) {
          newlyGeneratedUrl = u;
          break;
        }
      }

      if (newlyGeneratedUrl && (!loading || Date.now() - startedAt >= 1500)) {
        finishWithNotify('success', '', newlyGeneratedUrl);
        return;
      }

      // 检测到新的错误弹窗 / 告警条 / 结果区报错，立即通知失败
      const newErr = findNewErrorMessage(baselineErrors);
      if (newErr && !loading) {
        finishWithNotify('error', newErr, '');
        return;
      }

      // 若从加载态恢复空闲，额外等待 2 次轮询确认图片或错误提示挂载后再通知
      if (sawLoading && !loading) {
        idleTicksAfterLoading++;
        if (idleTicksAfterLoading >= 3) {
          const finalErr = findNewErrorMessage(baselineErrors);
          finishWithNotify(finalErr ? 'error' : 'unknown', finalErr || '', '');
        }
      }
    }, 600);
  }

  function extractErrorFromJson(obj) {
    if (!obj || typeof obj !== 'object') return '';
    const candidates = [
      obj.error?.message,
      typeof obj.error === 'string' ? obj.error : '',
      obj.fail_reason,
      obj.failure_reason,
      obj.error_message,
      obj.detail,
      obj.message,
      obj.msg,
      obj.data?.error?.message,
      typeof obj.data?.error === 'string' ? obj.data.error : '',
      obj.data?.fail_reason,
      obj.data?.error_message,
      obj.data?.message,
    ];
    for (const c of candidates) {
      if (typeof c === 'string' && c.trim()) {
        const clean = c.replace(/\s+/g, ' ').trim();
        return clean.length > 90 ? `${clean.slice(0, 90)}…` : clean;
      }
    }
    return '';
  }

  function extractImageUrlFromJson(obj) {
    if (!obj || typeof obj !== 'object') return '';
    const walk = (val, depth = 0) => {
      if (!val || depth > 4) return '';
      if (typeof val === 'string') {
        if (/^https?:\/\/.+\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(val)) {
          return val;
        }
        return '';
      }
      if (Array.isArray(val)) {
        for (const item of val) {
          const found = walk(item, depth + 1);
          if (found) return found;
        }
        return '';
      }
      if (typeof val === 'object') {
        for (const key of ['url', 'image_url', 'images', 'output', 'result', 'data']) {
          if (key in val) {
            const found = walk(val[key], depth + 1);
            if (found) return found;
          }
        }
      }
      return '';
    };
    return walk(obj);
  }

  async function inspectFetchResponse(reqUrl, method, res) {
    if (!activeGenFinish || !notifyEnabled || !isPlaygroundPage()) return;

    const ct = (res.headers?.get('content-type') || '').toLowerCase();
    if (!ct.includes('application/json')) {
      if (!res.ok && method === 'POST') {
        activeGenFinish('error', `请求失败 (HTTP ${res.status})`, '');
      }
      return;
    }

    let json;
    try {
      json = await res.clone().json();
    } catch (_) {
      return;
    }
    if (!activeGenFinish) return;

    // 1. HTTP 错误（如 400 / 402 余额不足 / 429 限流 / 500 服务端错误）
    if (!res.ok) {
      const errMsg = extractErrorFromJson(json) || `请求失败 (HTTP ${res.status})`;
      activeGenFinish('error', errMsg, '');
      return;
    }

    const payload = json?.data && typeof json.data === 'object' ? json.data : json;
    const rawStatus = String(
      payload?.status || payload?.state || payload?.task_status || ''
    )
      .trim()
      .toLowerCase();

    // 2. 业务错误包（如 { success: false } / { code: 400 } / { error: ... }）
    if (
      json?.success === false ||
      (typeof json?.code === 'number' && json.code >= 400) ||
      (json?.error && !rawStatus)
    ) {
      const errMsg = extractErrorFromJson(json) || '接口返回错误';
      activeGenFinish('error', errMsg, '');
      return;
    }

    // 3. 异步任务状态终态（completed / succeeded / failed / error / cancelled）
    if (['failed', 'error', 'cancelled', 'canceled', 'timeout'].includes(rawStatus)) {
      const errMsg = extractErrorFromJson(payload) || extractErrorFromJson(json) || `任务状态：${rawStatus}`;
      activeGenFinish('error', errMsg, '');
      return;
    }

    if (['completed', 'succeeded', 'finished'].includes(rawStatus)) {
      const imgUrl = extractImageUrlFromJson(payload) || extractImageUrlFromJson(json);
      // 延迟 350ms 等待页面把图片挂载出来，若仍无新图再直接用接口 URL 通知
      setTimeout(() => {
        if (activeGenFinish) {
          activeGenFinish('success', '', imgUrl);
        }
      }, 350);
    }
  }

  function installFetchMonitor() {
    if (window.__amhFetchPatched || typeof window.fetch !== 'function') return;
    window.__amhFetchPatched = true;

    const origFetch = window.fetch;
    window.fetch = function (...args) {
      const p = origFetch.apply(this, args);

      if (activeGenFinish && isPlaygroundPage() && notifyEnabled) {
        const reqUrl =
          typeof args[0] === 'string'
            ? args[0]
            : args[0]?.url || '';
        const method = (
          args[1]?.method ||
          (typeof args[0] === 'object' ? args[0]?.method : '') ||
          'GET'
        ).toUpperCase();

        if (
          reqUrl &&
          !/\.(js|css|png|jpe?g|webp|svg|woff2?|ico)(\?|$)/i.test(reqUrl) &&
          !reqUrl.includes('/_next/')
        ) {
          p.then((res) => {
            inspectFetchResponse(reqUrl, method, res);
          }).catch((err) => {
            if (activeGenFinish && method === 'POST') {
              activeGenFinish(
                'error',
                `网络请求异常：${err?.message || '请检查网络连接'}`,
                ''
              );
            }
          });
        }
      }

      return p;
    };
  }

  function handleDocumentClick(event) {
    if (!isPlaygroundPage() || !notifyEnabled) return;
    if (isRunButton(event.target)) {
      const runBtn = event.target.closest('button');
      if (runBtn && !runBtn.disabled) {
        startGenerationWatch(runBtn);
      }
    }
  }

  function handleDocumentKeydown(event) {
    if (!isPlaygroundPage() || !notifyEnabled) return;
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      const buttons = Array.from(document.querySelectorAll('aside button, main button'));
      const runBtn = buttons.find((b) => !b.disabled && isRunButton(b));
      if (runBtn) {
        startGenerationWatch(runBtn);
      }
    }
  }

  function watchRouteChange() {
    const wrapHistory = (method) => {
      const orig = history[method];
      history[method] = function (...args) {
        const ret = orig.apply(this, args);
        setTimeout(() => {
          ensureToolbar();
          scheduleCreditsScan();
        }, 60);
        return ret;
      };
    };
    wrapHistory('pushState');
    wrapHistory('replaceState');
    window.addEventListener('popstate', () =>
      setTimeout(() => {
        ensureToolbar();
        scheduleCreditsScan();
      }, 60)
    );
  }

  loadRmbRate();
  loadNotifySetting();
  window.addEventListener(
    'mousemove',
    (e) => {
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
    },
    { passive: true }
  );
  document.addEventListener('mouseleave', () => {
    lastMouseX = null;
    lastMouseY = null;
  });
  installFetchMonitor();
  document.addEventListener('click', handleDocumentClick, true);
  document.addEventListener('keydown', handleDocumentKeydown, true);
  window.addEventListener('paste', handlePaste, true);
  watchRouteChange();
  ensureToolbar();
  startCreditsObserver();
})();
