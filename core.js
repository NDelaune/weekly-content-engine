/* Conduit — state, persistence, and shared utilities. */

const STORAGE_KEY = 'conduit.studio.v2';
const NODE_W = 244;
const NODE_H = 102;

const $ = function (selector, root) { return (root || document).querySelector(selector); };
const $$ = function (selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); };
const elements = {};

const appState = {
  workflow: null,
  selectedNodeId: null,
  selectedEdgeId: null,
  inspectorTab: 'configure',
  view: 'builder',
  sideCollapsed: false,
  nodeQuery: '',
  theme: 'dark',
  zoom: 1,
  pan: { x: 0, y: 0 },
  undoStack: [],
  redoStack: [],
  versions: [],
  runHistory: [],
  metrics: { totalRuns: 1284, successRate: 99.2 },
  run: { id: null, status: 'idle', logs: [], startedAt: null, duration: null, progress: 0, planIds: [], output: null },
  selectedRunId: null,
  runToken: 0,
  connection: null,
  drag: null,
  panning: null,
  editSnapshot: null,
  editUndoPushed: false,
  titleSnapshot: null,
  titleUndoPushed: false,
  menuContext: null,
  lastFocused: null,
  copilot: { pending: null, busy: false, timer: null },
  command: { items: [], index: 0, query: '' },
  saveTimer: null,
  viewAnim: null,
  initialized: false,
  storageAvailable: true,
  consoleTab: 'trace',
  viewingRunId: null,
  consoleOpen: false
};

function clamp(value, min, max) { return Math.min(max, Math.max(min, value)); }

function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDuration(seconds) {
  if (seconds == null || isNaN(Number(seconds))) return '';
  const s = Number(seconds);
  if (s < 1) return Math.round(s * 1000) + 'ms';
  return s.toFixed(1) + 's';
}

function formatNumber(value) { return new Intl.NumberFormat('en-US').format(value); }

function relativeTime(value) {
  const then = new Date(value).getTime();
  if (isNaN(then)) return 'just now';
  const diff = Math.max(0, Date.now() - then);
  if (diff < 45000) return 'just now';
  const mins = Math.round(diff / 60000);
  if (mins < 60) return mins + 'm ago';
  const hours = Math.round(mins / 60);
  if (hours < 24) return hours + 'h ago';
  const days = Math.round(hours / 24);
  if (days === 1) return 'yesterday';
  if (days < 7) return days + 'd ago';
  return new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatClock(value) {
  const date = value ? new Date(value) : new Date();
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function cacheElements() {
  const ids = ['app', 'workflowName', 'docMenuBtn', 'workspaceBtn', 'mobileMenuBtn', 'sidePanelBtn', 'metaStatusDot', 'saveStatus', 'envChip',
    'commandBtn', 'historyBtn', 'themeBtn', 'shareBtn', 'publishBtn', 'runBtn', 'runBtnLabel',
    'sidePanel', 'panelEyebrow', 'panelTitle', 'panelCollapseBtn', 'sideContent',
    'canvas', 'canvasBg', 'world', 'edges', 'edgeGroup', 'ghostEdge', 'nodeLayer', 'canvasEmpty',
    'canvasNodeCount', 'canvasEdgeCount', 'zoomOutBtn', 'zoomInBtn', 'zoomReadout', 'fitBtn', 'autoLayoutBtn',
    'minimapWrap', 'minimap', 'minimapZoom', 'consoleDock', 'consoleHead', 'consoleSummary', 'consoleDuration',
    'consoleChevron', 'runOrb', 'runProgress', 'traceCount', 'clearRunBtn', 'consoleContent',
    'inspector', 'toastHost', 'contextMenu', 'modalRoot', 'liveRegion', 'statusNodeSummary', 'versionChip', 'helpBtn', 'brandHome'];
  ids.forEach(function (id) { elements[id] = document.getElementById(id); });
}

function loadWorkspace() {
  let saved = null;
  let raw = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch (err) {
    appState.storageAvailable = false;
  }
  if (raw) {
    try {
      saved = JSON.parse(raw);
    } catch (err) {
      try { localStorage.removeItem(STORAGE_KEY); } catch (removeErr) { appState.storageAvailable = false; }
      saved = null;
    }
  }

  let workflow = createDefaultWorkflow();
  if (saved && saved.workflow) {
    try {
      const normalized = normalizeWorkflow(saved.workflow);
      if (Array.isArray(saved.workflow.nodes)) workflow = normalized;
    } catch (err) { workflow = createDefaultWorkflow(); }
  }
  appState.workflow = workflow;
  appState.theme = saved && saved.theme === 'light' ? 'light' : 'dark';
  if (saved && saved.metrics && typeof saved.metrics.totalRuns === 'number') {
    appState.metrics = {
      totalRuns: saved.metrics.totalRuns,
      successRate: typeof saved.metrics.successRate === 'number' ? saved.metrics.successRate : 99.2
    };
  }

  appState.runHistory = [];
  if (saved && Array.isArray(saved.runHistory) && saved.runHistory.length) {
    appState.runHistory = saved.runHistory.filter(function (r) { return r && r.id && Array.isArray(r.logs); }).slice(0, 20);
  }
  if (!appState.runHistory.length) appState.runHistory = seedRunHistory();

  appState.versions = [];
  if (saved && Array.isArray(saved.versions)) {
    appState.versions = saved.versions.slice(0, 25).map(function (v, index) {
      try {
        return {
          id: v.id || uid('ver'),
          number: v.number || (index + 1),
          label: v.label || 'Snapshot',
          kind: !v.kind || v.kind === 'auto' ? 'initial' : v.kind,
          createdAt: v.createdAt || new Date().toISOString(),
          workflow: normalizeWorkflow(v.workflow)
        };
      } catch (err) { return null; }
    }).filter(Boolean);
  }
  if (!appState.versions.length) {
    appState.versions.push({
      id: uid('ver'), number: 1, label: 'Initial draft', kind: 'initial',
      createdAt: new Date().toISOString(), workflow: serializeWorkflow(appState.workflow)
    });
  }

  appState.selectedRunId = appState.runHistory[0] ? appState.runHistory[0].id : null;
  appState.viewingRunId = appState.selectedRunId;
}

function serializeWorkflow(wf) {
  const source = wf || appState.workflow;
  return {
    name: source.name,
    description: source.description,
    environment: source.environment || 'Sandbox',
    publishedAt: source.publishedAt || null,
    nodes: source.nodes.map(function (n) {
      return {
        id: n.id, type: n.type, name: n.name, x: n.x, y: n.y,
        config: deepClone(n.config || {}), enabled: n.enabled !== false
      };
    }),
    edges: source.edges.map(function (e) {
      return { id: e.id, from: e.from, fromPort: e.fromPort, to: e.to, toPort: e.toPort };
    })
  };
}

function snapshot() { return JSON.stringify(serializeWorkflow(appState.workflow)); }

function persistWorkspace() {
  if (!appState.storageAvailable) {
    setSaveUi('Local save unavailable', false);
    return false;
  }
  try {
    const payload = {
      version: 2,
      savedAt: new Date().toISOString(),
      theme: appState.theme,
      metrics: appState.metrics,
      workflow: serializeWorkflow(appState.workflow),
      versions: appState.versions.map(function (v) {
        return { id: v.id, number: v.number, label: v.label, kind: v.kind, createdAt: v.createdAt, workflow: v.workflow };
      }),
      runHistory: appState.runHistory.slice(0, 16).map(function (r) {
        return { id: r.id, status: r.status, duration: r.duration, progress: r.progress, startedAt: r.startedAt, workflow: r.workflow, trigger: r.trigger, environment: r.environment, logs: r.logs, output: r.output || null };
      })
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    setSaveUi('Saved just now', false);
    return true;
  } catch (err) {
    appState.storageAvailable = false;
    setSaveUi('Local save unavailable', false);
    if (elements.metaStatusDot) elements.metaStatusDot.classList.add('is-error');
    if (typeof renderStatus === 'function') renderStatus();
    return false;
  }
}

function setSaveUi(text, saving) {
  if (elements.saveStatus) elements.saveStatus.textContent = text;
  if (elements.metaStatusDot) {
    elements.metaStatusDot.classList.toggle('is-saving', Boolean(saving));
    if (!saving) elements.metaStatusDot.classList.remove('is-error');
  }
}

function scheduleSave() {
  if (!appState.initialized) return;
  if (!appState.storageAvailable) { setSaveUi('Local save unavailable', false); return; }
  setSaveUi('Saving…', true);
  if (appState.saveTimer) clearTimeout(appState.saveTimer);
  appState.saveTimer = setTimeout(function () {
    appState.saveTimer = null;
    persistWorkspace();
  }, 650);
}

function setTheme(theme, shouldSave) {
  appState.theme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', appState.theme);
  const button = elements.themeBtn;
  if (button) {
    const iconSpan = button.querySelector('[data-icon]');
    if (iconSpan) {
      iconSpan.setAttribute('data-icon', appState.theme === 'dark' ? 'moon' : 'sun');
      hydrateIcons(button);
    }
    button.setAttribute('title', appState.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
  }
  if (shouldSave) scheduleSave();
}

function toggleTheme() {
  setTheme(appState.theme === 'dark' ? 'light' : 'dark', true);
  showToast(appState.theme === 'dark' ? 'Dark canvas enabled' : 'Light canvas enabled', 'info', 1700);
}

function getNode(id) { return appState.workflow.nodes.find(function (n) { return n.id === id; }) || null; }
function getEdge(id) { return appState.workflow.edges.find(function (e) { return e.id === id; }) || null; }
function getSelectedNode() { return getNode(appState.selectedNodeId); }

function getInputPorts(typeKey) {
  const type = NODE_TYPES[typeKey];
  if (!type || type.inputs === 0) return [];
  if (type.inputLabels) return type.inputLabels.map(function (label, index) { return { id: ['a', 'b'][index] || 'in' + index, label: label }; });
  return [{ id: 'in', label: '' }];
}

function portOffset(count, index) {
  if (count <= 1) return 46;
  if (count === 2) return index === 0 ? 36 : 70;
  const total = 24 * (count - 1);
  return 46 - total / 2 + index * 24;
}

function portCenter(node, side, portId) {
  if (!node) return { x: 0, y: 0 };
  if (side === 'out') {
    const outputs = typeOutputs(node.type);
    const index = Math.max(0, outputs.findIndex(function (p) { return p.id === portId; }));
    return { x: node.x + NODE_W, y: node.y + portOffset(outputs.length, index) };
  }
  const inputs = getInputPorts(node.type);
  const index = Math.max(0, inputs.findIndex(function (p) { return p.id === portId; }));
  return { x: node.x, y: node.y + portOffset(inputs.length, index) };
}

function bezierPath(a, b) {
  const dx = Math.max(54, Math.abs(b.x - a.x) * 0.46);
  return 'M ' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + ' C ' + (a.x + dx).toFixed(1) + ' ' + a.y.toFixed(1) + ', ' + (b.x - dx).toFixed(1) + ' ' + b.y.toFixed(1) + ', ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1);
}

function nodeStatusLabel(node) {
  if (node.enabled === false) return 'Disabled';
  if (node.status === 'running') return 'Running';
  if (node.status === 'success') return 'Complete';
  if (node.status === 'error') return 'Needs attention';
  if (node.status === 'skipped') return 'Skipped';
  return 'Ready';
}

function nodeFootMeta(node) {
  const type = NODE_TYPES[node.type];
  if (node.status === 'success' && node.duration != null) return formatDuration(node.duration);
  if (node.status === 'running') return 'executing';
  if (node.status === 'skipped') return 'not taken';
  if (node.status === 'error') return 'review';
  if (typeOutputs(node.type).length > 1) return typeOutputs(node.type).length + ' routes';
  if (type && type.category === 'AI') return 'AI step';
  return type ? type.category : '';
}

function nodeMarkup(node) {
  const type = NODE_TYPES[node.type];
  if (!type) return '';
  const outputs = typeOutputs(node.type);
  const inputs = getInputPorts(node.type);
  const selected = appState.selectedNodeId === node.id;
  const status = node.enabled === false ? 'disabled' : (node.status || 'idle');
  const classes = ['node', 'is-' + status];
  if (selected) classes.push('is-selected');
  if (node.status === 'running') classes.push('is-running');
  if (node.status === 'success') classes.push('is-success');
  if (node.status === 'error') classes.push('is-error');
  if (node.status === 'skipped') classes.push('is-skipped');
  if (node.enabled === false) classes.push('is-disabled');

  const outputHtml = outputs.map(function (port, index) {
    const y = portOffset(outputs.length, index);
    const colorClass = port.id === 'false' || port.id === 'rejected' ? 'false' : (port.id === 'true' || port.id === 'approved' ? 'true' : '');
    return '<div class="port out" data-port="' + esc(port.id) + '" data-port-side="out" style="top:' + (y - 7) + 'px" title="' + esc(port.label || 'Output') + '">' +
      '<span class="port-label ' + colorClass + '">' + esc(port.label || 'out') + '</span></div>';
  }).join('');

  const inputHtml = inputs.map(function (port, index) {
    const y = portOffset(inputs.length, index);
    return '<div class="port in" data-port="' + esc(port.id) + '" data-port-side="in" style="top:' + (y - 7) + 'px" title="' + esc(port.label ? 'Input ' + port.label : 'Input') + '">' +
      (port.label ? '<span class="port-label in-label">' + esc(port.label) + '</span>' : '') + '</div>';
  }).join('');

  const tab = node.status === 'running' ? ' aria-current="step"' : '';
  return '<div class="' + classes.join(' ') + '" data-node-id="' + esc(node.id) + '" style="left:' + node.x + 'px;top:' + node.y + 'px;--nc:' + type.color + '" role="group" tabindex="0" aria-label="' + esc(type.label + ': ' + node.name) + '"' + tab + '>' +
    '<div class="node-main">' +
      '<div class="node-head">' +
        '<span class="node-icon">' + iconSvg(type.icon, 17) + '</span>' +
        '<div class="node-heading">' +
          '<div class="node-kind">' + esc(type.label) + '</div>' +
          '<div class="node-title" title="' + esc(node.name) + '">' + esc(node.name) + '</div>' +
        '</div>' +
        '<button class="node-menu" data-node-menu="' + esc(node.id) + '" aria-label="Node options">' + iconSvg('more-horizontal', 14) + '</button>' +
      '</div>' +
      '<div class="node-subtitle" title="' + esc(nodeSummary(node)) + '">' + esc(nodeSummary(node)) + '</div>' +
    '</div>' +
    '<div class="node-foot is-' + status + '">' +
      '<span class="foot-status"><span class="foot-dot"></span>' + esc(nodeStatusLabel(node)) + '</span>' +
      '<span class="foot-spacer"></span>' +
      '<span class="foot-duration">' + esc(nodeFootMeta(node)) + '</span>' +
    '</div>' +
    inputHtml + outputHtml +
  '</div>';
}

function renderNodes() {
  if (!elements.nodeLayer) return;
  elements.nodeLayer.innerHTML = appState.workflow.nodes.map(nodeMarkup).join('');
  if (elements.canvasEmpty) elements.canvasEmpty.hidden = appState.workflow.nodes.length > 0;
}

function edgeStateClass(edge) {
  const from = getNode(edge.from);
  const to = getNode(edge.to);
  const classes = ['edge-group'];
  if (appState.selectedEdgeId === edge.id) classes.push('is-selected');
  if (!from || !to) return classes.join(' ');
  if (from.status === 'running' || to.status === 'running') classes.push('is-active');
  else if (from.status === 'skipped' || to.status === 'skipped') classes.push('is-skipped');
  else if (from.status === 'success' && to.status === 'success') classes.push('is-success');
  return classes.join(' ');
}

function renderEdges() {
  if (!elements.edgeGroup) return;
  elements.edgeGroup.innerHTML = appState.workflow.edges.map(function (edge) {
    const from = getNode(edge.from);
    const to = getNode(edge.to);
    if (!from || !to) return '';
    const a = portCenter(from, 'out', edge.fromPort);
    const b = portCenter(to, 'in', edge.toPort);
    const d = bezierPath(a, b);
    return '<g class="' + edgeStateClass(edge) + '" data-edge-id="' + esc(edge.id) + '">' +
      '<path class="edge-hit" d="' + d + '"></path>' +
      '<path class="edge-path" d="' + d + '"></path>' +
    '</g>';
  }).join('');
}

function renderCanvas() {
  renderNodes();
  renderEdges();
  refreshCanvasMeta();
  updateMinimap();
}

function refreshCanvasMeta() {
  const count = appState.workflow.nodes.length;
  const edges = appState.workflow.edges.length;
  if (elements.canvasNodeCount) elements.canvasNodeCount.textContent = count + (count === 1 ? ' node' : ' nodes');
  if (elements.canvasEdgeCount) elements.canvasEdgeCount.textContent = edges + (edges === 1 ? ' connection' : ' connections');
  if (elements.statusNodeSummary) elements.statusNodeSummary.textContent = count + (count === 1 ? ' node' : ' nodes') + ' · ' + edges + ' ' + (edges === 1 ? 'edge' : 'edges');
  if (elements.versionChip) elements.versionChip.textContent = 'v' + (appState.versions.length ? appState.versions[0].number : 1);
  if (elements.canvasEmpty) elements.canvasEmpty.hidden = count > 0;
  document.body.classList.toggle('is-running', appState.run.status === 'running');
}

function syncTopbar() {
  if (!elements.workflowName) return;
  if (document.activeElement !== elements.workflowName) elements.workflowName.value = appState.workflow.name;
  document.title = appState.workflow.name + ' · Conduit';
  if (elements.envChip) {
    const environment = appState.workflow.environment || 'Sandbox';
    elements.envChip.innerHTML = '<span class="env-dot"></span>' + esc(environment);
    elements.envChip.classList.toggle('is-live', environment === 'Production');
    elements.envChip.setAttribute('title', environment === 'Production' ? 'Production environment · simulated' : (environment === 'Staging' ? 'Staging environment · simulated' : 'Local sandbox environment'));
  }
}

function applyTransform() {
  if (!elements.world) return;
  const z = appState.zoom;
  const p = appState.pan;
  elements.world.style.transform = 'translate(' + p.x.toFixed(2) + 'px, ' + p.y.toFixed(2) + 'px) scale(' + z.toFixed(4) + ')';
  if (elements.canvasBg) {
    const dot = 24 * z;
    const major = 120 * z;
    elements.canvasBg.style.backgroundSize = dot + 'px ' + dot + 'px, ' + major + 'px ' + major + 'px, ' + major + 'px ' + major + 'px';
    elements.canvasBg.style.backgroundPosition = p.x + 'px ' + p.y + 'px, ' + p.x + 'px ' + p.y + 'px, ' + p.x + 'px ' + p.y + 'px';
  }
  if (elements.zoomReadout) elements.zoomReadout.textContent = Math.round(z * 100) + '%';
  if (elements.minimapZoom) elements.minimapZoom.textContent = Math.round(z * 100) + '%';
  updateMinimap();
}

function screenToWorld(clientX, clientY) {
  const rect = elements.canvas.getBoundingClientRect();
  return {
    x: (clientX - rect.left - appState.pan.x) / appState.zoom,
    y: (clientY - rect.top - appState.pan.y) / appState.zoom
  };
}

function zoomAt(clientX, clientY, factor) {
  const rect = elements.canvas.getBoundingClientRect();
  const sx = clientX - rect.left;
  const sy = clientY - rect.top;
  const worldX = (sx - appState.pan.x) / appState.zoom;
  const worldY = (sy - appState.pan.y) / appState.zoom;
  const next = clamp(appState.zoom * factor, 0.28, 2.2);
  appState.pan.x = sx - worldX * next;
  appState.pan.y = sy - worldY * next;
  appState.zoom = next;
  applyTransform();
}

function zoomBy(factor) {
  const rect = elements.canvas.getBoundingClientRect();
  zoomAt(rect.left + rect.width / 2, rect.top + rect.height / 2, factor);
}

function resetZoom() {
  animateViewTo(appState.pan.x, appState.pan.y, 1, 220);
}

function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }

function animateViewTo(targetX, targetY, targetZoom, duration) {
  if (appState.viewAnim) cancelAnimationFrame(appState.viewAnim);
  const startX = appState.pan.x;
  const startY = appState.pan.y;
  const startZoom = appState.zoom;
  const start = performance.now();
  const ms = duration || 280;
  function frame(now) {
    const t = clamp((now - start) / ms, 0, 1);
    const e = easeOutCubic(t);
    appState.pan.x = startX + (targetX - startX) * e;
    appState.pan.y = startY + (targetY - startY) * e;
    appState.zoom = startZoom + (targetZoom - startZoom) * e;
    applyTransform();
    if (t < 1) appState.viewAnim = requestAnimationFrame(frame);
    else appState.viewAnim = null;
  }
  appState.viewAnim = requestAnimationFrame(frame);
}

function contentBounds(includeViewport) {
  const nodes = appState.workflow.nodes;
  if (!nodes.length) return { x: 0, y: 0, width: 900, height: 540 };
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  nodes.forEach(function (n) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + NODE_W);
    maxY = Math.max(maxY, n.y + NODE_H);
  });
  if (includeViewport) {
    const vx = -appState.pan.x / appState.zoom;
    const vy = -appState.pan.y / appState.zoom;
    minX = Math.min(minX, vx);
    minY = Math.min(minY, vy);
    maxX = Math.max(maxX, vx + elements.canvas.clientWidth / appState.zoom);
    maxY = Math.max(maxY, vy + elements.canvas.clientHeight / appState.zoom);
  }
  return { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}

function fitView(animate) {
  if (!elements.canvas || !appState.workflow.nodes.length) {
    appState.zoom = 1;
    appState.pan = { x: 0, y: 0 };
    applyTransform();
    return;
  }
  const b = contentBounds(false);
  const width = elements.canvas.clientWidth;
  const height = elements.canvas.clientHeight;
  const padX = Math.min(64, Math.max(16, width * 0.03));
  const padTop = 70;
  const padBottom = appState.consoleOpen ? 230 : 120;
  const scale = clamp(Math.min((width - padX * 2) / b.width, (height - padTop - padBottom) / b.height), 0.32, 1.05);
  const targetZoom = Math.round(scale * 1000) / 1000;
  const targetX = (width - b.width * targetZoom) / 2 - b.x * targetZoom;
  const targetY = padTop + (height - padTop - padBottom - b.height * targetZoom) / 2 - b.y * targetZoom;
  if (animate === false) {
    appState.zoom = targetZoom;
    appState.pan = { x: targetX, y: targetY };
    applyTransform();
  } else {
    animateViewTo(targetX, targetY, targetZoom, 330);
  }
}

function updateMinimap() {
  const svg = elements.minimap;
  if (!svg) return;
  const nodes = appState.workflow.nodes;
  if (!nodes.length) {
    svg.setAttribute('viewBox', '0 0 800 500');
    svg.innerHTML = '';
    return;
  }
  const b = contentBounds(false);
  const pad = 50;
  const vx = b.x - pad;
  const vy = b.y - pad;
  const vw = Math.max(1, b.width + pad * 2);
  const vh = Math.max(1, b.height + pad * 2);
  svg.setAttribute('viewBox', vx.toFixed(1) + ' ' + vy.toFixed(1) + ' ' + vw.toFixed(1) + ' ' + vh.toFixed(1));
  let markup = '';
  appState.workflow.edges.forEach(function (edge) {
    const from = getNode(edge.from);
    const to = getNode(edge.to);
    if (!from || !to) return;
    const a = portCenter(from, 'out', edge.fromPort);
    const c = portCenter(to, 'in', edge.toPort);
    markup += '<path class="minimap-edge" d="M ' + a.x + ' ' + a.y + ' C ' + (a.x + 35) + ' ' + a.y + ', ' + (c.x - 35) + ' ' + c.y + ', ' + c.x + ' ' + c.y + '"></path>';
  });
  nodes.forEach(function (n) {
    const type = NODE_TYPES[n.type];
    const color = type ? type.color : '#9aa4b5';
    markup += '<rect class="minimap-node" x="' + n.x + '" y="' + n.y + '" width="' + NODE_W + '" height="' + NODE_H + '" rx="10" fill="' + color + '" fill-opacity=".2" stroke="' + color + '" stroke-opacity=".55"></rect>';
    markup += '<rect x="' + (n.x + 14) + '" y="' + (n.y + 18) + '" width="18" height="10" rx="3" fill="' + color + '" fill-opacity=".8"></rect>';
  });
  const wx = -appState.pan.x / appState.zoom;
  const wy = -appState.pan.y / appState.zoom;
  const ww = elements.canvas.clientWidth / appState.zoom;
  const wh = elements.canvas.clientHeight / appState.zoom;
  markup += '<rect class="minimap-viewport" x="' + wx + '" y="' + wy + '" width="' + ww + '" height="' + wh + '" rx="8"></rect>';
  svg.innerHTML = markup;
}

function refreshAfterMutation(options) {
  const opts = options || {};
  if (appState.selectedNodeId && !getNode(appState.selectedNodeId)) appState.selectedNodeId = null;
  if (appState.selectedEdgeId && !getEdge(appState.selectedEdgeId)) appState.selectedEdgeId = null;
  renderCanvas();
  if (typeof renderInspector === 'function') renderInspector();
  if (typeof renderStatus === 'function') renderStatus();
  syncTopbar();
  if (opts.fit) fitView(true);
  scheduleSave();
}

function recordUndo(snapshotValue) {
  appState.undoStack.push(snapshotValue || snapshot());
  if (appState.undoStack.length > 80) appState.undoStack.shift();
  appState.redoStack.length = 0;
  if (typeof updateUndoAvailability === 'function') updateUndoAvailability();
}

function applyWorkflowData(workflow, options) {
  const opts = options || {};
  appState.runToken += 1;
  appState.workflow = normalizeWorkflow(workflow);
  appState.selectedNodeId = null;
  appState.selectedEdgeId = null;
  appState.inspectorTab = 'configure';
  appState.viewingRunId = null;
  appState.selectedRunId = null;
  appState.run = { id: null, status: 'idle', logs: [], startedAt: null, duration: null, progress: 0, planIds: [], output: null };
  if (typeof setRunUi === 'function') setRunUi();
  renderCanvas();
  if (typeof renderSidePanel === 'function') renderSidePanel();
  if (typeof renderInspector === 'function') renderInspector();
  if (typeof renderConsole === 'function') renderConsole();
  if (typeof renderStatus === 'function') renderStatus();
  syncTopbar();
  if (opts.fit) requestAnimationFrame(function () { fitView(true); });
  scheduleSave();
}

function undo() {
  if (isRunLocked('undoing changes')) return;
  if (!appState.undoStack.length) {
    showToast('Nothing to undo', 'info', 1400);
    return;
  }
  appState.redoStack.push(snapshot());
  const value = appState.undoStack.pop();
  try {
    appState.workflow = normalizeWorkflow(JSON.parse(value));
    appState.selectedNodeId = null;
    appState.selectedEdgeId = null;
    appState.runToken += 1;
    appState.viewingRunId = null;
    appState.selectedRunId = null;
    appState.run = { id: null, status: 'idle', logs: [], startedAt: null, duration: null, progress: 0, planIds: [], output: null };
    if (typeof setRunUi === 'function') setRunUi();
    renderCanvas();
    renderSidePanel();
    renderInspector();
    renderConsole();
    renderStatus();
    syncTopbar();
    scheduleSave();
    showToast('Undid last change', 'info', 1400);
  } catch (err) {
    showToast('Could not restore that change', 'error');
  }
  if (typeof updateUndoAvailability === 'function') updateUndoAvailability();
}

function redo() {
  if (isRunLocked('redoing changes')) return;
  if (!appState.redoStack.length) {
    showToast('Nothing to redo', 'info', 1400);
    return;
  }
  appState.undoStack.push(snapshot());
  const value = appState.redoStack.pop();
  try {
    appState.workflow = normalizeWorkflow(JSON.parse(value));
    appState.selectedNodeId = null;
    appState.selectedEdgeId = null;
    appState.runToken += 1;
    appState.viewingRunId = null;
    appState.selectedRunId = null;
    appState.run = { id: null, status: 'idle', logs: [], startedAt: null, duration: null, progress: 0, planIds: [], output: null };
    if (typeof setRunUi === 'function') setRunUi();
    renderCanvas();
    renderSidePanel();
    renderInspector();
    renderConsole();
    renderStatus();
    syncTopbar();
    scheduleSave();
    showToast('Redid change', 'info', 1400);
  } catch (err) {
    showToast('Could not redo that change', 'error');
  }
  if (typeof updateUndoAvailability === 'function') updateUndoAvailability();
}

function uniqueNodeName(typeKey) {
  const type = NODE_TYPES[typeKey];
  const base = type ? type.label : 'Step';
  let name = base;
  let counter = 2;
  while (appState.workflow.nodes.some(function (n) { return n.name === name; })) {
    name = base + ' ' + counter;
    counter += 1;
  }
  return name;
}

function isRunLocked(action) {
  if (appState.run.status !== 'running') return false;
  showToast('Stop the active run before ' + action, 'warning', 2200);
  return true;
}

function addNode(typeKey, position) {
  const type = NODE_TYPES[typeKey];
  if (!type) return null;
  if (isRunLocked('adding a step')) return null;
  if (appState.view !== 'builder' && typeof setView === 'function') setView('builder');
  let x;
  let y;
  if (position) {
    x = Math.round(position.x - NODE_W / 2);
    y = Math.round(position.y - 50);
  } else {
    const rect = elements.canvas.getBoundingClientRect();
    const world = screenToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const cascade = (appState.workflow.nodes.length % 4) * 18;
    x = Math.round(world.x - NODE_W / 2 + cascade);
    y = Math.round(world.y - 50 + cascade);
  }
  recordUndo();
  const node = makeNode(typeKey, uniqueNodeName(typeKey), x, y, null, uid('node'));
  appState.workflow.nodes.push(node);
  appState.selectedNodeId = node.id;
  appState.selectedEdgeId = null;
  appState.inspectorTab = 'configure';
  if (window.innerWidth <= 820 && typeof closeSideOverlay === 'function') closeSideOverlay();
  refreshAfterMutation();
  showToast(type.label + ' added to canvas', 'success', 1800);
  return node;
}

function deleteNode(id, silent) {
  const node = getNode(id);
  if (!node) return;
  if (isRunLocked('deleting a step')) return;
  recordUndo();
  appState.workflow.nodes = appState.workflow.nodes.filter(function (n) { return n.id !== id; });
  appState.workflow.edges = appState.workflow.edges.filter(function (e) { return e.from !== id && e.to !== id; });
  if (appState.selectedNodeId === id) appState.selectedNodeId = null;
  if (appState.selectedEdgeId && !getEdge(appState.selectedEdgeId)) appState.selectedEdgeId = null;
  refreshAfterMutation();
  if (!silent) showToast('“' + node.name + '” deleted', 'info', 1800);
}

function deleteEdge(id, silent) {
  const edge = getEdge(id);
  if (!edge) return;
  if (isRunLocked('removing a connection')) return;
  recordUndo();
  appState.workflow.edges = appState.workflow.edges.filter(function (e) { return e.id !== id; });
  if (appState.selectedEdgeId === id) appState.selectedEdgeId = null;
  refreshAfterMutation();
  if (!silent) showToast('Connection removed', 'info', 1600);
}

function duplicateNode(id) {
  const node = getNode(id);
  if (!node) return;
  if (isRunLocked('duplicating a step')) return;
  recordUndo();
  const copy = makeNode(node.type, node.name + ' copy', node.x + 28, node.y + 28, deepClone(node.config), uid('node'));
  copy.enabled = node.enabled !== false;
  appState.workflow.nodes.push(copy);
  appState.selectedNodeId = copy.id;
  appState.selectedEdgeId = null;
  refreshAfterMutation();
  showToast('Step duplicated', 'success', 1600);
}

function wouldCreateCycle(fromId, toId) {
  if (fromId === toId) return true;
  const seen = {};
  const stack = [toId];
  while (stack.length) {
    const current = stack.pop();
    if (current === fromId) return true;
    if (seen[current]) continue;
    seen[current] = true;
    appState.workflow.edges.forEach(function (edge) {
      if (edge.from === current) stack.push(edge.to);
    });
  }
  return false;
}

function connectNodes(fromId, fromPort, toId, toPort) {
  if (isRunLocked('changing connections')) return { ok: false, error: 'Stop the run first.' };
  const from = getNode(fromId);
  const to = getNode(toId);
  if (!from || !to) return { ok: false, error: 'That step no longer exists.' };
  if (fromId === toId) return { ok: false, error: 'A step cannot connect to itself.' };
  const validOutput = typeOutputs(from.type).some(function (p) { return p.id === fromPort; });
  const validInput = getInputPorts(to.type).some(function (p) { return p.id === toPort; });
  if (!validOutput || !validInput) return { ok: false, error: 'Those ports cannot be connected.' };
  if (wouldCreateCycle(fromId, toId)) return { ok: false, error: 'That connection would create a loop.' };

  const duplicate = appState.workflow.edges.find(function (e) { return e.from === fromId && e.fromPort === fromPort && e.to === toId && e.toPort === toPort; });
  if (duplicate) return { ok: true, edge: duplicate, unchanged: true };

  recordUndo();
  appState.workflow.edges = appState.workflow.edges.filter(function (e) {
    return !(e.from === fromId && e.fromPort === fromPort) && !(e.to === toId && e.toPort === toPort);
  });
  const edge = { id: uid('edge'), from: fromId, fromPort: fromPort, to: toId, toPort: toPort };
  appState.workflow.edges.push(edge);
  appState.selectedEdgeId = edge.id;
  appState.selectedNodeId = null;
  refreshAfterMutation();
  return { ok: true, edge: edge };
}

function autoLayout() {
  const nodes = appState.workflow.nodes;
  if (!nodes.length) return;
  recordUndo();
  const depth = {};
  nodes.forEach(function (n) { depth[n.id] = null; });
  nodes.forEach(function (n) {
    const type = NODE_TYPES[n.type];
    if (type && type.category === 'Trigger') depth[n.id] = 0;
  });
  for (let pass = 0; pass < nodes.length + 1; pass += 1) {
    appState.workflow.edges.forEach(function (e) {
      if (depth[e.from] != null) {
        const next = depth[e.from] + 1;
        if (depth[e.to] == null || next > depth[e.to]) depth[e.to] = next;
      }
    });
  }
  nodes.forEach(function (n) { if (depth[n.id] == null) depth[n.id] = 0; });
  const groups = {};
  nodes.forEach(function (n, index) {
    const d = depth[n.id] || 0;
    if (!groups[d]) groups[d] = [];
    groups[d].push({ node: n, index: index });
  });
  Object.keys(groups).forEach(function (key) {
    const group = groups[key].sort(function (a, b) { return a.node.y - b.node.y || a.index - b.index; });
    const spacing = 168;
    const start = 250 - ((group.length - 1) * spacing) / 2;
    group.forEach(function (item, i) {
      item.node.x = 40 + Number(key) * 275;
      item.node.y = Math.round(start + i * spacing);
    });
  });
  renderCanvas();
  renderInspector();
  fitView(true);
  scheduleSave();
  showToast('Canvas tidied into columns', 'success', 1900);
}

function updateNodeVisual(node) {
  const el = elements.nodeLayer.querySelector('[data-node-id="' + node.id + '"]');
  if (!el) return;
  const title = el.querySelector('.node-title');
  const subtitle = el.querySelector('.node-subtitle');
  if (title) {
    title.textContent = node.name;
    title.setAttribute('title', node.name);
  }
  if (subtitle) {
    subtitle.textContent = nodeSummary(node);
    subtitle.setAttribute('title', nodeSummary(node));
  }
}

function setSelectedNode(id) {
  appState.selectedNodeId = id;
  appState.selectedEdgeId = null;
  appState.inspectorTab = 'configure';
  renderNodes();
  renderEdges();
  renderInspector();
}

function setSelectedEdge(id) {
  appState.selectedEdgeId = id;
  appState.selectedNodeId = null;
  renderNodes();
  renderEdges();
  renderInspector();
}

function clearSelection() {
  const had = appState.selectedNodeId || appState.selectedEdgeId;
  appState.selectedNodeId = null;
  appState.selectedEdgeId = null;
  if (had) {
    renderNodes();
    renderEdges();
    renderInspector();
  }
}
