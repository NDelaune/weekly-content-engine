/* Conduit — application bootstrap. */

function boot() {
  if (appState.booted) return;
  cacheElements();
  loadWorkspace();
  setTheme(appState.theme, false);
  hydrateIcons(document);
  appState.initialized = true;
  appState.booted = true;
  bindEvents();
  renderSidePanel();
  renderCanvas();
  renderInspector();
  renderConsole();
  setRunUi();
  renderStatus();
  syncTopbar();
  updateRail();
  enableShortcutLocalization();
  const shared = consumeShareHash();
  if (!shared) requestAnimationFrame(function () { fitView(false); updateMinimap(); });
  const saved = persistWorkspace();
  if (!saved) setSaveUi('Preview mode · local save unavailable', false);
  document.body.classList.add('is-ready');
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

function localizeShortcuts(root) {
  const selector = 'kbd, .command-shortcut, .menu-kbd';
  const start = root && root.nodeType === 1 ? root : (root && root.parentElement);
  if (!start) return;
  const targets = [];
  const host = start.closest(selector);
  if (host) targets.push(host);
  start.querySelectorAll(selector).forEach(function (el) { targets.push(el); });
  targets.forEach(function (el) {
    const text = el.textContent;
    if (!/[\u2318\u21e7\u232b\u21b5]/.test(text)) return;
    let next = text;
    if (next === '\u2318') next = 'Ctrl';
    else {
      next = next.replace(/\u21e7\u2318/g, 'Shift+Ctrl+').replace(/\u2318\s*/g, 'Ctrl+').replace(/\u21e7\s*/g, 'Shift+').replace(/\u232b/g, 'Backspace').replace(/\u21b5/g, 'Enter');
    }
    if (next !== text) el.textContent = next;
  });
}

function enableShortcutLocalization() {
  const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '');
  if (isMac) return;
  localizeShortcuts(document.body);
  if (typeof MutationObserver !== 'function') return;
  const observer = new MutationObserver(function (mutations) {
    mutations.forEach(function (mutation) {
      mutation.addedNodes.forEach(function (node) {
        if (node.nodeType === 1 || node.nodeType === 3) localizeShortcuts(node);
      });
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
