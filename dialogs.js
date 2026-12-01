/* Conduit — versions, publishing, help, and workflow transfer. */

function saveVersion(label, kind, silent) {
  const latest = appState.versions[0];
  const version = {
    id: uid('ver'),
    number: latest ? latest.number + 1 : 1,
    label: label || 'Manual save',
    kind: kind || 'manual',
    createdAt: new Date().toISOString(),
    workflow: serializeWorkflow()
  };
  appState.versions.unshift(version);
  appState.versions = appState.versions.slice(0, 20);
  if (elements.versionChip) elements.versionChip.textContent = 'v' + version.number;
  scheduleSave();
  if (!silent) showToast('Version v' + version.number + ' saved', 'success', 2200);
  return version;
}

function versionKindLabel(kind) {
  const labels = { initial: 'Initial', manual: 'Manual', copilot: 'Copilot', publish: 'Published', restore: 'Restored', duplicate: 'Duplicate', import: 'Imported' };
  return labels[kind] || 'Snapshot';
}

function openVersionHistory() {
  const current = serializeWorkflow();
  const rows = '<div class="version-list">' +
      '<div class="version-row is-current"><span class="version-icon">' + iconSvg('workflow', 13) + '</span><div class="version-copy"><strong>Current draft <span class="lib-new">editing</span></strong><span>' + current.nodes.length + ' steps · ' + current.edges.length + ' connections · editing now</span></div><div class="version-actions"><button class="btn btn-ghost btn-sm" data-action="save-version-now">Save</button></div></div>' +
      appState.versions.map(function (v) {
        return '<div class="version-row"><span class="version-icon">' + iconSvg(v.kind === 'copilot' ? 'sparkles' : (v.kind === 'publish' ? 'arrow-up-right' : 'history'), 13) + '</span>' +
          '<div class="version-copy"><strong>v' + v.number + ' · ' + esc(v.label) + ' <span class="lib-new">' + esc(versionKindLabel(v.kind)) + '</span></strong><span>' + esc(formatClock(v.createdAt)) + ' · ' + relativeTime(v.createdAt) + ' · ' + (v.workflow.nodes ? v.workflow.nodes.length : 0) + ' steps</span></div>' +
          '<div class="version-actions"><button class="btn btn-ghost btn-sm" data-restore-version="' + esc(v.id) + '">Restore</button></div></div>';
      }).join('') +
    '</div>';
  const empty = appState.versions.length ? '' : '<div class="no-results" style="padding:20px 0"><strong>No snapshots yet</strong>Save a version to start a history.</div>';
  openStandardModal({
    eyebrow: 'Workspace history',
    title: 'Version history',
    subtitle: 'Snapshots are stored in this browser and never leave your machine.',
    size: 'wide',
    body: rows + empty,
    footer: '<span class="footer-note">' + iconSvg('lock', 12) + ' Local only · up to 20 snapshots</span><div class="footer-actions"><button class="btn btn-ghost btn-sm" data-close-modal>Close</button><button class="btn btn-primary btn-sm" data-action="save-version-now">' + iconSvg('plus', 12) + ' Save version</button></div>',
    onMount: function (modal) {
      modal.addEventListener('click', function (event) {
        const restore = event.target.closest('[data-restore-version]');
        if (restore) restoreVersion(restore.getAttribute('data-restore-version'));
      });
    }
  });
}

async function restoreVersion(id) {
  if (isRunLocked('restoring a version')) return;
  const version = appState.versions.find(function (v) { return v.id === id; });
  if (!version) return;
  const confirmed = await confirmDialog({
    eyebrow: 'Restore snapshot',
    title: 'Restore v' + version.number + '?',
    message: 'The canvas will be replaced with “' + version.label + '”. Your current draft is captured in undo, so you can go back.',
    confirmLabel: 'Restore version'
  });
  if (!confirmed) { openVersionHistory(); return; }
  recordUndo();
  applyWorkflowData(deepClone(version.workflow), { fit: true });
  revealCanvas();
  appState.selectedNodeId = null;
  appState.selectedEdgeId = null;
  appState.inspectorTab = 'configure';
  renderInspector();
  saveVersion('Restored v' + version.number, 'restore', true);
  showToast('Restored v' + version.number + ' · ' + version.label, 'success', 2400);
}

function publishChecksHtml(validation) {
  const checks = [
    { ok: validation.triggers.length > 0, label: validation.triggers.length ? 'Trigger is configured and enabled' : 'No enabled trigger' },
    { ok: validation.errors.length === 0, label: validation.errors.length ? 'Resolve canvas errors before publishing' : 'Workflow has no blocking errors' },
    { ok: validation.warnings.length === 0, label: validation.warnings.length ? validation.warnings.length + ' warning' + (validation.warnings.length > 1 ? 's' : '') + ' to review' : 'Every step is reachable and connected' },
    { ok: true, label: appState.workflow.nodes.length + ' steps · ' + appState.workflow.edges.length + ' connections' }
  ];
  return checks.map(function (check) {
    return '<div class="publish-check ' + (check.ok ? '' : 'is-warning') + '">' + iconSvg(check.ok ? 'check' : 'alert-triangle', 11) + '<span>' + esc(check.label) + '</span></div>';
  }).join('');
}

function openPublishModal() {
  const validation = validateWorkflow();
  const currentEnv = appState.workflow.environment || 'Sandbox';
  const html = '<div class="publish-summary"><div class="publish-summary-top"><span class="publish-summary-icon">' + iconSvg('workflow', 15) + '</span><div class="publish-summary-copy"><strong>' + esc(appState.workflow.name) + '</strong><span>Draft v' + (appState.versions.length ? appState.versions[0].number : 1) + ' · ' + esc(currentEnv) + ' → target</span></div></div>' +
      '<div class="publish-checks">' + publishChecksHtml(validation) + '</div></div>' +
    '<div class="field" style="margin-top:14px"><label class="field-label">Target environment</label><div class="env-options">' +
      [['Sandbox', 'Local test'], ['Staging', 'Pre-production'], ['Production', 'Release preview']].map(function (env) {
        const selected = env[0] === currentEnv;
        return '<label class="env-option"><input type="radio" name="publishEnv" value="' + env[0] + '"' + (selected ? ' checked' : '') + ' /><span><i class="env-dot"></i>' + env[0] + '</span></label>';
      }).join('') +
    '</div></div>' +
    '<div class="field" style="margin-top:13px"><label class="field-label" for="publishNotes">Release notes <span style="color:var(--text-4);font-weight:400">optional</span></label><textarea id="publishNotes" rows="3" placeholder="What changed in this version?" style="resize:vertical"></textarea></div>' +
    (validation.errors.length ? '<p class="field-hint" style="color:var(--red);margin-top:9px">' + esc(validation.errors[0].message) + '</p>' : '');
  openStandardModal({
    eyebrow: 'Ship it',
    title: 'Publish workflow',
    subtitle: 'Choose where this draft should go.',
    body: html,
    footer: '<span class="footer-note">' + iconSvg('lock', 12) + ' Local preview · deployment is simulated</span><div class="footer-actions"><button class="btn btn-ghost btn-sm" data-close-modal>Cancel</button><button class="btn btn-primary btn-sm" id="publishConfirm"' + (validation.errors.length ? ' disabled' : '') + '>' + iconSvg('arrow-up-right', 12) + ' <span>Publish to ' + currentEnv + '</span></button></div>',
    onMount: function (modal) {
      const confirm = modal.querySelector('#publishConfirm');
      modal.addEventListener('change', function (event) {
        if (event.target.name !== 'publishEnv') return;
        if (confirm) confirm.querySelector('span').textContent = 'Publish to ' + event.target.value;
      });
      if (confirm) confirm.addEventListener('click', function () {
        const chosen = modal.querySelector('input[name="publishEnv"]:checked');
        const notes = modal.querySelector('#publishNotes');
        publishWorkflow(chosen ? chosen.value : 'Sandbox', confirm, notes ? notes.value.trim() : '');
      });
    }
  });
}

function publishWorkflow(environment, button, notes) {
  const validation = validateWorkflow();
  if (validation.errors.length) {
    showToast(validation.errors[0].message, 'error', 3000);
    return;
  }
  if (button) {
    button.disabled = true;
    button.innerHTML = iconSvg('refresh', 12) + ' <span>Publishing…</span>';
  }
  setTimeout(function () {
    appState.workflow.environment = environment;
    appState.workflow.publishedAt = new Date().toISOString();
    if (elements.envChip) {
      elements.envChip.innerHTML = '<span class="env-dot"></span>' + esc(environment);
      elements.envChip.classList.toggle('is-live', environment === 'Production');
    }
    const note = String(notes || '').replace(/\s+/g, ' ').trim();
    saveVersion('Published to ' + environment + (note ? ' · ' + note.slice(0, 70) : ''), 'publish', true);
    closeModal();
    syncTopbar();
    scheduleSave();
    showToast('Published to ' + environment + ' · simulated locally', 'success', 3000);
  }, 900);
}

function openHelp() {
  const shortcuts = [
    ['Run workflow', '⌘ ↵'], ['Command palette', '⌘ K'], ['Save version', '⌘ S'], ['Undo / redo', '⌘ Z / ⇧⌘Z'],
    ['Duplicate step', '⌘ D'], ['Delete selection', '⌫'], ['Fit canvas', 'F'], ['Pan canvas', 'Drag empty canvas'],
    ['Zoom', 'Scroll'], ['Auto layout', '⇧ L'], ['Copilot', '⌘ I'], ['Close anything', 'Esc']
  ];
  const body = '<div class="docs-tip" style="margin:0 0 14px">' + iconSvg('info', 13) + '<span><strong>Local-first studio.</strong> Workflows, versions, and runs live in this browser. Publishing and run execution are simulated in this preview.</span></div>' +
    '<div class="shortcut-grid">' + shortcuts.map(function (s) { return '<div class="shortcut-row"><span>' + s[0] + '</span><kbd>' + s[1] + '</kbd></div>'; }).join('') + '</div>' +
    '<div class="inspect-section" style="margin:16px 0 0"><div class="inspect-section-head"><h3>Three ways to build</h3></div>' +
      '<p class="field-hint" style="margin:0;line-height:1.7">Drag building blocks from the library. Ask Copilot to assemble a draft. Or load a template and make it yours.</p></div>';
  openStandardModal({
    eyebrow: 'Conduit v1.4',
    title: 'Help & shortcuts',
    subtitle: 'Everything you need to move quickly.',
    body: body,
    footer: '<span class="footer-note">' + iconSvg('sparkles', 12) + ' Built for AI agents, automation, and human approvals</span><div class="footer-actions"><button class="btn btn-ghost btn-sm" data-close-modal>Close</button><button class="btn btn-primary btn-sm" data-action="open-copilot">' + iconSvg('sparkles', 12) + ' Ask Copilot</button></div>'
  });
}

function hideContextMenu() {
  if (!elements.contextMenu) return;
  elements.contextMenu.hidden = true;
  elements.contextMenu.innerHTML = '';
}

function showContextMenu(items, x, y, head) {
  if (!elements.contextMenu || !items.length) return;
  elements.contextMenu.innerHTML = (head ? '<div class="menu-head">' + esc(head) + '</div>' : '') +
    items.map(function (item, index) {
      if (item.sep) return '<div class="menu-sep"></div>';
      return '<button class="' + (item.danger ? 'danger' : '') + '" data-menu-index="' + index + '">' + iconSvg(item.icon || 'chevron-right', 12) + '<span>' + esc(item.label) + '</span>' + (item.kbd ? '<span class="menu-kbd">' + esc(item.kbd) + '</span>' : '') + '</button>';
    }).join('');
  elements.contextMenu.hidden = false;
  elements.contextMenu.style.left = Math.max(8, Math.min(x, window.innerWidth - 220)) + 'px';
  elements.contextMenu.style.top = Math.max(8, Math.min(y, window.innerHeight - 250)) + 'px';
  const rect = elements.contextMenu.getBoundingClientRect();
  if (rect.bottom > window.innerHeight - 8) elements.contextMenu.style.top = Math.max(8, y - rect.height) + 'px';
  if (rect.right > window.innerWidth - 8) elements.contextMenu.style.left = Math.max(8, x - rect.width) + 'px';
  elements.contextMenu.onclick = function (event) {
    const btn = event.target.closest('[data-menu-index]');
    if (!btn) return;
    const item = items[Number(btn.getAttribute('data-menu-index'))];
    hideContextMenu();
    if (item && item.action) item.action();
  };
}

function openNodeMenu(nodeId, x, y) {
  const node = getNode(nodeId);
  if (!node) return;
  const isOff = node.enabled === false;
  showContextMenu([
    { label: 'Inspect & configure', icon: 'sliders', action: function () { appState.inspectorTab = 'configure'; setSelectedNode(node.id); } },
    { label: 'Test this step', icon: 'flask', action: function () { setSelectedNode(node.id); appState.inspectorTab = 'test'; renderInspector(); testNode(node.id); } },
    { label: 'Open docs', icon: 'book', action: function () { appState.inspectorTab = 'docs'; setSelectedNode(node.id); appState.inspectorTab = 'docs'; renderInspector(); } },
    { sep: true },
    { label: 'Rename step', icon: 'form', action: function () { appState.inspectorTab = 'configure'; setSelectedNode(node.id); setTimeout(function () { const input = elements.inspector.querySelector('[data-node-name]'); if (input) { input.focus(); input.select(); } }, 40); } },
    { label: 'Duplicate', icon: 'copy', kbd: '⌘D', action: function () { duplicateNode(node.id); } },
    { label: isOff ? 'Enable step' : 'Disable step', icon: isOff ? 'check' : 'pause', action: function () {
      if (isRunLocked('changing this step')) return;
      recordUndo();
      node.enabled = isOff;
      refreshAfterMutation();
      showToast('“' + node.name + '” ' + (isOff ? 'enabled' : 'disabled'), 'info', 1700);
    } },
    { sep: true },
    { label: 'Delete step', icon: 'trash', kbd: '⌫', danger: true, action: function () { deleteNode(node.id); } }
  ], x, y, node.name);
}

function openCanvasMenu(x, y) {
  const world = screenToWorld(x, y);
  showContextMenu([
    { label: 'Add webhook trigger', icon: 'bolt', action: function () { addNode('webhook', world); } },
    { label: 'Add AI prompt', icon: 'sparkles', action: function () { addNode('llm', world); } },
    { label: 'Add condition', icon: 'branch', action: function () { addNode('condition', world); } },
    { label: 'Add human approval', icon: 'user-check', action: function () { addNode('approval', world); } },
    { sep: true },
    { label: 'Browse templates', icon: 'layout-grid', action: function () { setView('templates'); } },
    { label: 'Tidy layout', icon: 'layout', action: autoLayout },
    { label: 'Fit to view', icon: 'maximize', action: function () { fitView(true); } }
  ], x, y, 'Canvas');
}

function openDocMenu() {
  const button = elements.docMenuBtn || elements.workflowName;
  const rect = button ? button.getBoundingClientRect() : { left: 180, bottom: 48 };
  showContextMenu([
    { label: 'Rename workflow', icon: 'form', action: renameWorkflow },
    { label: 'Duplicate workflow', icon: 'copy', action: duplicateWorkflow },
    { label: 'New blank workflow', icon: 'plus', action: newBlankWorkflow },
    { sep: true },
    { label: 'Save version', icon: 'history', kbd: '⌘S', action: function () { saveVersion('Manual save', 'manual'); } },
    { label: 'Export JSON', icon: 'download', action: exportWorkflow },
    { label: 'Import JSON', icon: 'upload', action: importWorkflow },
    { sep: true },
    { label: 'Toggle theme', icon: appState.theme === 'dark' ? 'sun' : 'moon', action: toggleTheme }
  ], rect.left, rect.bottom + 6, 'Workflow');
}

function renameWorkflow() {
  if (!elements.workflowName) return;
  elements.workflowName.focus();
  elements.workflowName.select();
}

function duplicateWorkflow() {
  if (isRunLocked('duplicating the workflow')) return;
  recordUndo();
  const data = serializeWorkflow();
  data.name = data.name.replace(/ copy$/, '') + ' copy';
  data.environment = 'Sandbox';
  data.publishedAt = null;
  const map = {};
  data.nodes.forEach(function (node) {
    const newId = uid('node');
    map[node.id] = newId;
    node.id = newId;
    node.x += 24;
    node.y += 24;
  });
  data.edges.forEach(function (edge) {
    edge.id = uid('edge');
    edge.from = map[edge.from];
    edge.to = map[edge.to];
  });
  applyWorkflowData(data, { fit: true });
  revealCanvas();
  saveVersion('Duplicated workflow', 'duplicate', true);
  showToast('Workflow duplicated', 'success', 2000);
}

async function newBlankWorkflow() {
  if (isRunLocked('starting a new workflow')) return;
  const confirmed = await confirmDialog({
    eyebrow: 'New workflow',
    title: 'Start with a blank canvas?',
    message: 'Your current draft will stay available in undo and version history.',
    confirmLabel: 'Start blank'
  });
  if (!confirmed) return;
  recordUndo();
  applyWorkflowData({ name: 'Untitled workflow', description: '', nodes: [], edges: [] }, { fit: false });
  revealCanvas();
  appState.zoom = 1;
  appState.pan = { x: 0, y: 0 };
  applyTransform();
  saveVersion('Blank canvas', 'manual', true);
  showToast('Blank canvas ready — add a trigger to begin', 'info', 2600);
}

function slugify(value) {
  return String(value || 'workflow').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'workflow';
}

function exportWorkflow() {
  const payload = { app: 'conduit', format: 1, exportedAt: new Date().toISOString(), workflow: serializeWorkflow() };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = slugify(appState.workflow.name) + '.conduit.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
  showToast('Workflow JSON exported', 'success', 2300);
}

function importWorkflow() {
  if (isRunLocked('importing a workflow')) return;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json,.json';
  input.style.display = 'none';
  document.body.appendChild(input);
  input.addEventListener('change', function () {
    const file = input.files && input.files[0];
    if (!file) { input.remove(); return; }
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const parsed = JSON.parse(String(reader.result));
        const workflow = normalizeWorkflow(parsed.workflow || parsed);
        if (!workflow.nodes.length) throw new Error('No workflow nodes found');
        recordUndo();
        applyWorkflowData(workflow, { fit: true });
        revealCanvas();
        saveVersion('Imported workflow', 'import', true);
        showToast('Imported “' + appState.workflow.name + '”', 'success', 2600);
      } catch (err) {
        showToast('Could not import that file — expected Conduit JSON', 'error', 3200);
      }
      input.remove();
    };
    reader.onerror = function () {
      showToast('Could not read that file', 'error', 2600);
      input.remove();
    };
    reader.readAsText(file);
  });
  input.click();
}

async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) { /* fall through */ }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'readonly');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch (err) {
    return false;
  }
}

function encodeSharePayload() {
  return btoa(unescape(encodeURIComponent(JSON.stringify(serializeWorkflow()))));
}

async function shareWorkflow() {
  const link = location.href.split('#')[0] + '#w=' + encodeSharePayload();
  const copied = await copyText(link);
  if (copied) {
    showToast('Share link copied · opening it restores this workflow', 'success', 3200);
    return;
  }
  openStandardModal({
    eyebrow: 'Share',
    title: 'Copy share link',
    subtitle: 'Paste this link into a browser to restore the workflow locally.',
    body: '<textarea class="overview-desc" readonly style="height:140px;font-family:var(--font-mono);font-size:8px;line-height:1.5">' + esc(link) + '</textarea>',
    footer: '<span class="footer-note">' + iconSvg('info', 12) + ' The workflow travels inside the link</span><div class="footer-actions"><button class="btn btn-primary btn-sm" data-close-modal>Done</button></div>',
    onMount: function (modal) {
      const area = modal.querySelector('textarea');
      if (area) setTimeout(function () { area.focus(); area.select(); }, 60);
    }
  });
}

function consumeShareHash() {
  if (!location.hash || location.hash.indexOf('#w=') !== 0) return false;
  try {
    const encoded = location.hash.slice(3);
    const json = decodeURIComponent(escape(atob(encoded)));
    const workflow = normalizeWorkflow(JSON.parse(json));
    if (!workflow.nodes.length) return false;
    applyWorkflowData(workflow, { fit: true });
    saveVersion('Shared workflow', 'import', true);
    showToast('Shared workflow loaded', 'success', 2600);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (err) { /* file URLs may refuse */ }
    return true;
  } catch (err) {
    return false;
  }
}

