/* Conduit — toasts, modals, command palette, and the Copilot experience. */

let __toastSeq = 0;

function showToast(message, type, duration) {
  if (!elements.toastHost) return;
  const kind = type || 'info';
  const iconName = kind === 'success' ? 'check' : (kind === 'error' ? 'alert-triangle' : (kind === 'warning' ? 'alert-triangle' : 'info'));
  const toast = document.createElement('div');
  toast.className = 'toast ' + kind;
  toast.innerHTML = '<span class="toast-icon">' + iconSvg(iconName, 11) + '</span><span>' + esc(message) + '</span>';
  elements.toastHost.appendChild(toast);
  if (elements.liveRegion) elements.liveRegion.textContent = message;
  while (elements.toastHost.children.length > 4) elements.toastHost.removeChild(elements.toastHost.firstElementChild);
  __toastSeq += 1;
  const timer = setTimeout(function () {
    toast.classList.add('is-out');
    setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 220);
  }, duration || 2600);
  toast.addEventListener('click', function () {
    clearTimeout(timer);
    toast.classList.add('is-out');
    setTimeout(function () { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 200);
  });
}

function closeModal() {
  if (!elements.modalRoot || elements.modalRoot.hidden) return;
  const handler = appState.modalCloseHandler;
  appState.modalCloseHandler = null;
  elements.modalRoot.hidden = true;
  elements.modalRoot.innerHTML = '';
  elements.modalRoot.onclick = null;
  document.body.classList.remove('modal-open');
  appState.modalOpen = false;
  if (appState.copilot && appState.copilot.timer) {
    clearTimeout(appState.copilot.timer);
    appState.copilot.timer = null;
  }
  appState.copilot.busy = false;
  if (handler) handler();
  if (appState.lastFocused && document.contains(appState.lastFocused)) {
    try { appState.lastFocused.focus({ preventScroll: true }); } catch (err) { /* noop */ }
  }
  appState.lastFocused = null;
}

function openModalRaw(innerHtml, options) {
  const opts = options || {};
  if (!elements.modalRoot) return;
  if (!elements.modalRoot.hidden) closeModal();
  appState.lastFocused = document.activeElement;
  appState.modalOpen = true;
  appState.modalCloseHandler = opts.onClose || null;
  elements.modalRoot.hidden = false;
  elements.modalRoot.innerHTML = '<div class="modal ' + (opts.size || '') + ' ' + (opts.className || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.label || 'Dialog') + '">' + innerHtml + '</div>';
  document.body.classList.add('modal-open');
  hydrateIcons(elements.modalRoot);
  elements.modalRoot.onclick = function (event) {
    if (event.target === elements.modalRoot && opts.backdropClose !== false) closeModal();
  };
  $$('[data-close-modal]', elements.modalRoot).forEach(function (btn) {
    btn.addEventListener('click', closeModal);
  });
  if (opts.onMount) opts.onMount(elements.modalRoot.querySelector('.modal'), elements.modalRoot);
  if (opts.autoFocus) {
    const focusTarget = elements.modalRoot.querySelector(opts.autoFocus);
    if (focusTarget) setTimeout(function () { focusTarget.focus(); }, 30);
  }
}

function openStandardModal(config) {
  const eyebrow = config.eyebrow ? '<div class="eyebrow">' + esc(config.eyebrow) + '</div>' : '';
  const subtitle = config.subtitle ? '<p>' + esc(config.subtitle) + '</p>' : '';
  const html = '<div class="modal-head"><div class="modal-head-copy">' + eyebrow + '<h2>' + esc(config.title) + '</h2>' + subtitle + '</div>' +
      '<button class="icon-btn modal-close" data-close-modal aria-label="Close dialog">' + iconSvg('x', 15) + '</button></div>' +
    '<div class="modal-body">' + config.body + '</div>' +
    (config.footer ? '<div class="modal-footer">' + config.footer + '</div>' : '');
  openModalRaw(html, config);
}

function confirmDialog(config) {
  return new Promise(function (resolve) {
    let settled = false;
    function finish(value) {
      if (settled) return;
      settled = true;
      resolve(value);
      closeModal();
    }
    const html = '<div class="modal-head"><div class="modal-head-copy"><div class="eyebrow">' + esc(config.eyebrow || 'Confirm') + '</div><h2>' + esc(config.title) + '</h2><p>' + esc(config.message) + '</p></div>' +
      '<button class="icon-btn modal-close" data-close-modal aria-label="Close dialog">' + iconSvg('x', 15) + '</button></div>' +
      '<div class="modal-footer"><span class="footer-note">' + iconSvg('info', 12) + ' This change can be undone.</span><div class="footer-actions">' +
      '<button class="btn btn-ghost btn-sm" data-confirm="cancel">Cancel</button><button class="btn btn-primary btn-sm" data-confirm="yes" style="' + (config.danger ? 'background:var(--red);border-color:var(--red);color:#1d0806' : '') + '">' + esc(config.confirmLabel || 'Confirm') + '</button></div></div>';
    openModalRaw(html, {
      size: 'narrow',
      label: config.title,
      onClose: function () { if (!settled) { settled = true; resolve(false); } },
      onMount: function (modal) {
        $$('[data-confirm]', modal).forEach(function (btn) {
          btn.addEventListener('click', function () {
            const yes = btn.getAttribute('data-confirm') === 'yes';
            if (yes) {
              settled = true;
              resolve(true);
              closeModal();
            } else {
              finish(false);
            }
          });
        });
        const target = modal.querySelector(config.danger ? '[data-confirm="cancel"]' : '[data-confirm="yes"]');
        if (target) setTimeout(function () { target.focus(); }, 40);
      }
    });
  });
}

function commandCatalog() {
  const selected = getSelectedNode();
  const items = [
    { group: 'Run', label: 'Run workflow', desc: 'Execute every step in the local sandbox', icon: 'play', shortcut: '⌘↵', action: runWorkflow },
    { group: 'Run', label: 'Test selected step', desc: selected ? 'Run “' + selected.name + '” in isolation' : 'Select a step first', icon: 'flask', action: function () { if (selected) testNode(selected.id); else showToast('Select a step to test', 'warning'); } },
    { group: 'Run', label: 'Open execution trace', desc: 'Inspect the latest run in the console', icon: 'terminal', shortcut: '⌘J', action: openConsole },
    { group: 'Build', label: 'Generate with Copilot', desc: 'Describe a workflow in plain English', icon: 'sparkles', action: openCopilot },
    { group: 'Build', label: 'Add AI prompt', desc: 'Reason over incoming data with an LLM', icon: 'sparkles', action: function () { addNode('llm'); } },
    { group: 'Build', label: 'Add webhook trigger', desc: 'Start on an inbound HTTP request', icon: 'bolt', action: function () { addNode('webhook'); } },
    { group: 'Build', label: 'Add condition', desc: 'Branch on a rule', icon: 'branch', action: function () { addNode('condition'); } },
    { group: 'Build', label: 'Add human approval', desc: 'Pause for a human decision', icon: 'user-check', action: function () { addNode('approval'); } },
    { group: 'Build', label: 'Browse templates', desc: 'Start from a proven blueprint', icon: 'layout-grid', action: function () { showSideView('templates'); } },
    { group: 'Canvas', label: 'Fit canvas to workflow', desc: 'Frame every step in view', icon: 'maximize', shortcut: 'F', action: function () { if (appState.view !== 'builder') setView('builder'); fitView(true); } },
    { group: 'Canvas', label: 'Tidy canvas layout', desc: 'Arrange steps into clean columns', icon: 'layout', action: function () { if (appState.view !== 'builder') setView('builder'); autoLayout(); } },
    { group: 'Canvas', label: 'Toggle theme', desc: 'Switch between dark and light canvas', icon: appState.theme === 'dark' ? 'sun' : 'moon', action: toggleTheme },
    { group: 'Canvas', label: 'Export workflow JSON', desc: 'Download a portable copy of this workflow', icon: 'download', action: exportWorkflow },
    { group: 'Canvas', label: 'Import workflow JSON', desc: 'Load a workflow file from disk', icon: 'upload', action: importWorkflow },
    { group: 'History', label: 'Save a version', desc: 'Snapshot the current workflow', icon: 'history', shortcut: '⌘S', action: function () { saveVersion('Manual save', 'manual'); } },
    { group: 'History', label: 'Version history', desc: 'Restore an earlier snapshot', icon: 'history', action: openVersionHistory },
    { group: 'History', label: 'Undo', desc: 'Revert the last change', icon: 'arrow-left', shortcut: '⌘Z', action: undo },
    { group: 'History', label: 'Redo', desc: 'Reapply the last undone change', icon: 'arrow-right', shortcut: '⇧⌘Z', action: redo },
    { group: 'Workspace', label: 'Run history', desc: 'See every recent execution', icon: 'activity', action: function () { showSideView('runs'); } },
    { group: 'Workspace', label: 'Insights', desc: 'Success rate, throughput, and step timings', icon: 'bar-chart', action: function () { showSideView('insights'); } },
    { group: 'Workspace', label: 'Keyboard shortcuts', desc: 'See every command in one place', icon: 'help', shortcut: '?', action: openHelp },
    { group: 'Workspace', label: 'Publish workflow', desc: 'Promote this draft to an environment', icon: 'arrow-up-right', action: openPublishModal },
    { group: 'Workspace', label: 'Share workflow', desc: 'Copy a local share link', icon: 'share', action: shareWorkflow }
  ];
  return items;
}

function filteredCommands() {
  const query = (appState.command.query || '').trim().toLowerCase();
  if (!query) return appState.command.items;
  return appState.command.items.filter(function (item) {
    return (item.label + ' ' + item.desc + ' ' + item.group).toLowerCase().indexOf(query) >= 0;
  });
}

function renderCommandList() {
  const list = document.getElementById('commandList');
  if (!list) return;
  const items = filteredCommands();
  appState.command.filtered = items;
  if (!items.length) {
    list.innerHTML = '<div class="command-empty">No commands match “' + esc(appState.command.query) + '”.</div>';
    return;
  }
  appState.command.index = clamp(appState.command.index, 0, items.length - 1);
  let html = '';
  let lastGroup = '';
  items.forEach(function (item, index) {
    if (item.group !== lastGroup) {
      html += '<div class="command-category">' + esc(item.group) + '</div>';
      lastGroup = item.group;
    }
    html += '<button class="command-item ' + (index === appState.command.index ? 'is-active' : '') + '" data-command-index="' + index + '">' +
      '<span class="command-icon">' + iconSvg(item.icon, 14) + '</span>' +
      '<span class="command-copy"><span class="command-name">' + esc(item.label) + '</span><span class="command-desc">' + esc(item.desc) + '</span></span>' +
      (item.shortcut ? '<span class="command-shortcut">' + esc(item.shortcut) + '</span>' : '') +
    '</button>';
  });
  list.innerHTML = html;
  const active = list.querySelector('.command-item.is-active');
  if (active) active.scrollIntoView({ block: 'nearest' });
}

function executeCommand(index) {
  const items = appState.command.filtered || filteredCommands();
  const item = items[index];
  if (!item) return;
  closeModal();
  setTimeout(function () {
    try { item.action(); } catch (err) { showToast('That command could not run', 'error'); }
  }, 20);
}

function openCommandPalette() {
  appState.command.items = commandCatalog();
  appState.command.index = 0;
  appState.command.query = '';
  const html = '<div class="command-search">' + iconSvg('search', 16) + '<input id="commandInput" type="text" placeholder="Search actions, steps, and workflows…" autocomplete="off" spellcheck="false" aria-label="Search commands" /><kbd>esc</kbd><button class="icon-btn command-close" data-close-modal aria-label="Close menu">' + iconSvg('x', 14) + '</button></div>' +
    '<div class="command-list" id="commandList"></div>' +
    '<div class="command-foot"><span class="foot-hint"><kbd>↑</kbd><kbd>↓</kbd> navigate</span><span class="foot-hint"><kbd>↵</kbd> select</span><span class="spacer"></span><span class="foot-hint">' + appState.command.items.length + ' commands</span></div>';
  openModalRaw(html, {
    size: 'command-modal',
    className: 'command-modal',
    label: 'Command palette',
    autoFocus: window.innerWidth > 820 ? '#commandInput' : null,
    onMount: function (modal) {
      if (window.innerWidth <= 820) {
        modal.setAttribute('tabindex', '-1');
        setTimeout(function () { modal.focus({ preventScroll: true }); }, 30);
      }
      const input = modal.querySelector('#commandInput');
      renderCommandList();
      input.addEventListener('input', function () {
        appState.command.query = input.value;
        appState.command.index = 0;
        renderCommandList();
      });
      input.addEventListener('keydown', function (event) {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          appState.command.index = Math.min((appState.command.index || 0) + 1, (appState.command.filtered || []).length - 1);
          renderCommandList();
        } else if (event.key === 'ArrowUp') {
          event.preventDefault();
          appState.command.index = Math.max((appState.command.index || 0) - 1, 0);
          renderCommandList();
        } else if (event.key === 'Enter') {
          event.preventDefault();
          executeCommand(appState.command.index);
        }
      });
      const list = modal.querySelector('#commandList');
      list.addEventListener('click', function (event) {
        const btn = event.target.closest('[data-command-index]');
        if (!btn) return;
        executeCommand(Number(btn.getAttribute('data-command-index')));
      });
      list.addEventListener('pointermove', function (event) {
        const btn = event.target.closest('[data-command-index]');
        if (!btn) return;
        const index = Number(btn.getAttribute('data-command-index'));
        if (index === appState.command.index) return;
        appState.command.index = index;
        renderCommandList();
      });
    }
  });
}

function copilotShell(bodyHtml) {
  return '<div class="ai-head"><div class="ai-mark">' + iconSvg('sparkles', 16) + '</div>' +
      '<div class="ai-head-copy"><h2>Conduit Copilot</h2><p>Describe a workflow. Get a working draft.</p></div>' +
      '<span class="ai-badge">LOCAL PREVIEW</span>' +
      '<button class="icon-btn modal-close" data-close-modal aria-label="Close Copilot">' + iconSvg('x', 15) + '</button></div>' +
    '<div class="ai-body" id="aiBody">' + bodyHtml + '</div>' +
    '<div class="ai-modal-foot">' + iconSvg('lock', 12) + '<span>Your prompt stays in this browser. Runs and deployment are simulated locally.</span><span>' + iconSvg('bolt', 11) + ' draft in seconds</span></div>';
}

function copilotHomeHtml(prompt) {
  return '<div class="ai-hero"><div class="ai-hero-orb">' + iconSvg('sparkles', 22) + '</div>' +
      '<h3>What should we automate?</h3>' +
      '<p>Describe the outcome — triggers, AI reasoning, branches, approvals — and Copilot will assemble editable steps on the canvas.</p></div>' +
    '<div class="ai-prompt-wrap"><textarea id="aiPrompt" placeholder="e.g. When a Zendesk ticket arrives, classify urgency with AI, ask a human to approve refunds over $100, then reply and log the outcome.">' + esc(prompt || '') + '</textarea>' +
      '<div class="ai-prompt-bar"><span class="ai-prompt-hint"><kbd>⌘</kbd><kbd>↵</kbd> to generate</span><button class="btn btn-primary ai-submit" data-action="submit-copilot">' + iconSvg('sparkles', 12) + ' Generate</button></div></div>' +
    '<div class="ai-suggestions">' +
      ['Triage support tickets with a human approval', 'Qualify inbound leads and alert sales', 'Publish a blog post with an AI editor', 'Process invoices with a review gate'].map(function (text) {
        return '<button class="ai-chip" data-ai-prompt="' + esc(text) + '">' + esc(text) + '</button>';
      }).join('') +
    '</div>' +
    '<div class="ai-plan" style="margin-top:16px;background:transparent"><div class="ai-plan-head" style="border-bottom:0;padding-bottom:0"><strong>Built for real workflows</strong><span>Every draft is editable. Add, remove, and rewire steps on the canvas.</span></div>' +
      '<div class="ai-plan-nodes" style="padding-top:8px"><span class="ai-plan-node">' + iconSvg('bolt', 11) + ' Triggers</span><span class="ai-plan-node">' + iconSvg('sparkles', 11) + ' LLM steps</span><span class="ai-plan-node">' + iconSvg('branch', 11) + ' Branches</span><span class="ai-plan-node">' + iconSvg('user-check', 11) + ' Approvals</span><span class="ai-plan-node">' + iconSvg('globe', 11) + ' HTTP</span></div></div>';
}

function renderCopilotHome(prompt) {
  const modal = elements.modalRoot.querySelector('.modal');
  if (!modal) return;
  const body = modal.querySelector('#aiBody');
  if (body) body.innerHTML = copilotHomeHtml(prompt || '');
  appState.copilot.busy = false;
  const input = modal.querySelector('#aiPrompt');
  if (input) setTimeout(function () { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }, 30);
}

function renderCopilotThinking(prompt) {
  const body = document.getElementById('aiBody');
  if (!body) return;
  body.innerHTML = '<div class="ai-conversation"><div class="ai-user-msg">' + esc(prompt) + '</div>' +
    '<div class="ai-assistant-msg"><div class="ai-assistant-avatar">' + iconSvg('sparkles', 12) + '</div><div class="ai-assistant-copy"><div class="ai-typing"><span></span><span></span><span></span></div><p style="margin:7px 0 0;color:var(--text-4);font-size:8.5px">Choosing triggers, AI steps, and human checkpoints…</p></div></div></div>';
  body.scrollTop = body.scrollHeight;
}

function renderCopilotPlan(prompt, result) {
  const body = document.getElementById('aiBody');
  if (!body) return;
  const nodes = result.workflow.nodes;
  const aiCount = nodes.filter(function (n) { return NODE_TYPES[n.type].category === 'AI'; }).length;
  const humanCount = nodes.filter(function (n) { return NODE_TYPES[n.type].category === 'Human'; }).length;
  const chips = nodes.map(function (node, index, arr) {
    const type = NODE_TYPES[node.type];
    return '<span class="ai-plan-node" style="--nc:' + type.color + '">' + iconSvg(type.icon, 10) + ' ' + esc(type.label) + '</span>' + (index < arr.length - 1 ? '<span class="ai-plan-arrow">→</span>' : '');
  }).join('');
  body.innerHTML = '<div class="ai-conversation"><div class="ai-user-msg">' + esc(prompt) + '</div>' +
    '<div class="ai-assistant-msg"><div class="ai-assistant-avatar">' + iconSvg('sparkles', 12) + '</div><div class="ai-assistant-copy">' +
      '<p style="margin:0 0 7px">' + esc(result.explanation) + '</p>' +
      '<div class="ai-plan"><div class="ai-plan-head"><strong>' + esc(result.workflow.name) + '</strong><span>' + esc(result.workflow.description) + '</span></div>' +
        '<div class="ai-plan-nodes">' + chips + '</div>' +
        '<div class="ai-plan-foot"><span>' + nodes.length + ' steps · ' + aiCount + ' AI · ' + humanCount + ' human</span><button class="btn btn-primary" data-action="apply-copilot">' + iconSvg('arrow-right', 12) + ' Use this workflow</button></div>' +
      '</div>' +
      '<p style="margin:9px 0 0;color:var(--text-4);font-size:8px;line-height:1.5">Everything is a starting point — rename steps, change models, wire new branches, or add a human gate.</p>' +
      '<button class="inline-link" data-action="retry-copilot" style="margin-top:8px">' + iconSvg('refresh', 10) + ' Try a different description</button>' +
    '</div></div></div>';
  body.scrollTop = body.scrollHeight;
  hydrateIcons(body);
}

function submitCopilotPrompt(provided) {
  const input = document.getElementById('aiPrompt');
  const prompt = (typeof provided === 'string' ? provided : (input ? input.value : '')).trim();
  if (!prompt) {
    showToast('Describe the workflow you want to build', 'warning', 2400);
    if (input) input.focus();
    return;
  }
  if (appState.copilot.busy) return;
  appState.copilot.busy = true;
  appState.copilot.prompt = prompt;
  appState.copilot.pending = null;
  renderCopilotThinking(prompt);
  const token = (appState.copilot.token || 0) + 1;
  appState.copilot.token = token;
  appState.copilot.timer = setTimeout(function () {
    if (token !== appState.copilot.token || !appState.modalOpen) return;
    appState.copilot.busy = false;
    const result = generateWorkflowFromPrompt(prompt);
    appState.copilot.pending = result.workflow;
    renderCopilotPlan(prompt, result);
  }, 1050);
}

function applyCopilotBlueprint() {
  const pending = appState.copilot.pending;
  if (!pending) return;
  if (isRunLocked('applying this draft')) return;
  recordUndo();
  applyWorkflowData(deepClone(pending), { fit: true });
  appState.copilot.pending = null;
  closeModal();
  revealCanvas();
  saveVersion('Copilot generated', 'copilot', true);
  showToast('Copilot draft added to the canvas', 'success', 2800);
}

function openCopilot() {
  appState.copilot.busy = false;
  appState.copilot.pending = null;
  openModalRaw(copilotShell(copilotHomeHtml('')), {
    size: 'wide ai-modal',
    className: 'ai-modal',
    label: 'Conduit Copilot',
    autoFocus: '#aiPrompt',
    onMount: function (modal) {
      const input = modal.querySelector('#aiPrompt');
      if (input) {
        input.addEventListener('keydown', function (event) {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            submitCopilotPrompt();
          }
        });
      }
      modal.addEventListener('click', function (event) {
        const chip = event.target.closest('[data-ai-prompt]');
        if (chip) submitCopilotPrompt(chip.getAttribute('data-ai-prompt'));
      });
    }
  });
}

