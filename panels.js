/* Conduit — workspace panels, inspector, and execution console. */

function updateRail() {
  $$('.rail-btn[data-view]').forEach(function (btn) {
    const active = btn.getAttribute('data-view') === appState.view;
    btn.classList.toggle('is-active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
}

function isSideOverlayOpen() {
  return Boolean(elements.sidePanel && elements.sidePanel.classList.contains('is-overlay-open'));
}

function openSideOverlay() {
  if (!elements.sidePanel || window.innerWidth > 1050) return;
  if (appState.selectedNodeId || appState.selectedEdgeId) clearSelection();
  if (appState.sideCollapsed) togglePanelCollapse(false);
  elements.sidePanel.classList.remove('is-collapsed');
  elements.sidePanel.classList.add('is-overlay-open');
  if (elements.sidePanelBtn) {
    elements.sidePanelBtn.classList.add('is-active');
    elements.sidePanelBtn.setAttribute('title', 'Close workspace panel');
    elements.sidePanelBtn.setAttribute('aria-expanded', 'true');
  }
}

function closeSideOverlay() {
  if (!elements.sidePanel) return;
  elements.sidePanel.classList.remove('is-overlay-open');
  if (elements.sidePanelBtn) {
    elements.sidePanelBtn.classList.remove('is-active');
    elements.sidePanelBtn.setAttribute('title', 'Open workspace panel');
    elements.sidePanelBtn.setAttribute('aria-expanded', 'false');
  }
}

function toggleSideOverlay() {
  if (isSideOverlayOpen()) closeSideOverlay();
  else openSideOverlay();
}

function revealCanvas() {
  appState.view = 'builder';
  updateRail();
  renderSidePanel();
  closeSideOverlay();
}

function showSideView(view) {
  if (!view || view === 'builder') { revealCanvas(); return; }
  appState.view = view;
  if (appState.sideCollapsed) togglePanelCollapse(false);
  updateRail();
  renderSidePanel();
  if (window.innerWidth <= 1050) openSideOverlay();
}

function setView(view) {
  if (!view) return;
  const narrow = window.innerWidth <= 1050;
  if (appState.view === view) {
    if (narrow) toggleSideOverlay();
    else if (appState.sideCollapsed) togglePanelCollapse(false);
    return;
  }
  appState.view = view;
  if (appState.sideCollapsed) togglePanelCollapse(false);
  updateRail();
  renderSidePanel();
  if (narrow) {
    if (view === 'builder') closeSideOverlay();
    else openSideOverlay();
  }
}

function togglePanelCollapse(force) {
  if (window.innerWidth <= 1050 && typeof force !== 'boolean') {
    closeSideOverlay();
    return;
  }
  appState.sideCollapsed = typeof force === 'boolean' ? force : !appState.sideCollapsed;
  const main = document.querySelector('.main');
  if (main) main.classList.toggle('side-collapsed', appState.sideCollapsed);
  document.body.classList.toggle('panel-collapsed', appState.sideCollapsed);
  if (elements.sidePanel) elements.sidePanel.classList.toggle('is-collapsed', appState.sideCollapsed);
  if (elements.panelCollapseBtn) {
    const label = appState.sideCollapsed ? 'Expand panel' : 'Collapse panel';
    elements.panelCollapseBtn.setAttribute('title', label);
    elements.panelCollapseBtn.setAttribute('aria-label', label);
    elements.panelCollapseBtn.style.transform = appState.sideCollapsed ? 'rotate(180deg)' : '';
  }
  if (elements.sidePanelBtn) {
    elements.sidePanelBtn.setAttribute('title', appState.sideCollapsed ? 'Expand workspace panel' : 'Collapse workspace panel');
    elements.sidePanelBtn.setAttribute('aria-expanded', String(!appState.sideCollapsed));
  }
  setTimeout(function () { updateMinimap(); }, 280);
}

function nodeGroupHtml(category, query) {
  const meta = CATEGORY_META[category];
  const keys = NODE_TYPE_KEYS.filter(function (key) {
    const type = NODE_TYPES[key];
    if (type.category !== category) return false;
    if (!query) return true;
    return (type.label + ' ' + type.desc + ' ' + key).toLowerCase().indexOf(query) >= 0;
  });
  if (!keys.length) return '';
  return '<div class="node-group" style="--gc:' + meta.color + '">' +
    '<div class="node-group-head"><span><span class="group-dot"></span>' + meta.label + '</span><span>' + keys.length + '</span></div>' +
    '<div class="node-list">' + keys.map(function (key) {
      const type = NODE_TYPES[key];
      const badge = type.category === 'AI' ? '<span class="lib-new">AI</span>' : (type.category === 'Human' ? '<span class="lib-new">Human</span>' : '');
      return '<button class="node-lib-item" draggable="true" data-node-type="' + key + '" style="--nc:' + type.color + '" title="Drag to canvas or click to add">' +
        '<span class="lib-icon">' + iconSvg(type.icon, 15) + '</span>' +
        '<span class="lib-copy"><span class="lib-name">' + esc(type.label) + badge + '</span><span class="lib-desc">' + esc(type.desc) + '</span></span>' +
        '<span class="lib-drag">' + iconSvg('plus', 13) + '</span>' +
      '</button>';
    }).join('') + '</div></div>';
}

function builderPanelHtml() {
  const query = (appState.nodeQuery || '').trim().toLowerCase();
  const groups = Object.keys(CATEGORY_META).sort(function (a, b) { return CATEGORY_META[a].order - CATEGORY_META[b].order; })
    .map(function (cat) { return nodeGroupHtml(cat, query); }).filter(Boolean).join('');
  return '<div class="copilot-banner">' +
      '<div class="copilot-banner-top">' + iconSvg('sparkles', 13) + ' Copilot</div>' +
      '<p>Describe what should happen. Conduit assembles the workflow for you.</p>' +
      '<button data-action="open-copilot">Generate a workflow ' + iconSvg('arrow-right', 12) + '</button>' +
    '</div>' +
    '<div class="panel-search"><span class="search-ic">' + iconSvg('search', 14) + '</span>' +
      '<input id="nodeSearch" type="text" value="' + esc(appState.nodeQuery) + '" placeholder="Search 17 building blocks" autocomplete="off" spellcheck="false" /><kbd>⌘K</kbd>' +
    '</div>' +
    '<div id="nodeGroups">' + (groups || '<div class="no-results"><strong>No building blocks found</strong>Try a different search or ask Copilot.</div>') + '</div>' +
    '<div class="panel-note">' + iconSvg('info', 13) + '<span>Drag a block onto the canvas. Connect its ports to build a path, then run it in the local sandbox.</span></div>';
}

function runStatusIcon(status) {
  const map = { success: ['check', 'success'], error: ['alert-triangle', 'error'], running: ['refresh', 'running'], cancelled: ['square', 'cancelled'] };
  const pair = map[status] || ['clock', 'running'];
  return '<span class="run-status-icon ' + pair[1] + '">' + iconSvg(pair[0], pair[0] === 'square' ? 8 : 11) + '</span>';
}

function runRowHtml(run) {
  const statusText = run.status === 'success' ? 'Succeeded' : (run.status === 'error' ? 'Failed' : (run.status === 'cancelled' ? 'Stopped' : 'Running'));
  return '<button class="run-row" data-run-id="' + esc(run.id) + '">' +
    runStatusIcon(run.status) +
    '<span class="run-row-copy">' +
      '<span class="run-row-top"><span>' + esc(run.workflow || run.trigger || 'Workflow run') + '</span><span>' + relativeTime(run.startedAt) + '</span></span>' +
      '<span class="run-row-meta">' + statusText + ' <span class="dot-small"></span> ' + formatDuration(run.duration) + ' <span class="dot-small"></span> ' + esc(run.environment || 'Sandbox') + (String(run.id || '').indexOf('run_seed_') === 0 ? ' <span class="dot-small"></span> sample' : '') + '</span>' +
    '</span>' +
  '</button>';
}

function runsPanelHtml() {
  const total = appState.metrics.totalRuns;
  const success = appState.metrics.successRate;
  return '<div class="mini-stats">' +
      '<div class="mini-stat"><span>Runs · 30d</span><strong>' + formatNumber(total) + '</strong><em>↑ 18.4%</em></div>' +
      '<div class="mini-stat"><span>Success</span><strong>' + success.toFixed(1) + '%</strong><em>healthy</em></div>' +
      '<div class="mini-stat"><span>Median run</span><strong>3.2s</strong><em>fast</em></div>' +
      '<div class="mini-stat"><span>Human waits</span><strong>14.8m</strong><em>autonomous</em></div>' +
    '</div>' +
    '<div class="side-section-title"><span>Recent runs</span><span>' + appState.runHistory.length + ' traces</span></div>' +
    '<div class="run-list">' + appState.runHistory.map(runRowHtml).join('') + '</div>' +
    '<div style="margin-top:12px"><button class="btn btn-ghost btn-sm" data-action="run-now" style="width:100%;justify-content:center">' + iconSvg('play', 12) + ' Run this workflow</button></div>';
}

function insightsPanelHtml() {
  const nodes = appState.workflow.nodes;
  const aiCount = nodes.filter(function (n) { return NODE_TYPES[n.type] && NODE_TYPES[n.type].category === 'AI'; }).length;
  const humanCount = nodes.filter(function (n) { return NODE_TYPES[n.type] && NODE_TYPES[n.type].category === 'Human'; }).length;
  const bars = [31, 47, 39, 58, 43, 66, 52, 74, 61, 82, 70, 91];
  const perf = nodes.slice(0, 4);
  return '<div class="insight-hero">' +
      '<div class="insight-kicker"><span>Success rate</span><span>↑ 2.4 pts</span></div>' +
      '<div class="insight-big"><strong>' + appState.metrics.successRate.toFixed(1) + '%</strong><span>last 30 days</span></div>' +
      '<svg class="sparkline" viewBox="0 0 220 42" preserveAspectRatio="none"><path d="M0 33 C18 31 24 24 38 26 S59 34 72 24 S94 10 108 15 S128 26 143 18 S165 12 180 14 S205 7 220 5" fill="none" stroke="var(--green)" stroke-width="1.8" stroke-linecap="round"/><path d="M0 33 C18 31 24 24 38 26 S59 34 72 24 S94 10 108 15 S128 26 143 18 S165 12 180 14 S205 7 220 5 L220 42 L0 42Z" fill="var(--green)" opacity=".055"/></svg>' +
      '<div class="insight-legend"><span>30 days ago</span><span>15 days</span><span>Today</span></div>' +
    '</div>' +
    '<div class="chart-card"><div class="chart-title"><span>Runs by day</span><span>12d</span></div><div class="bars">' +
      bars.map(function (h, i) { return '<div class="bar-col"><div class="bar-fill" style="height:' + h + '%"></div><span>' + (i % 3 === 0 ? String(i + 1) : '') + '</span></div>'; }).join('') +
    '</div></div>' +
    '<div class="chart-card"><div class="chart-title"><span>Step performance</span><span>avg</span></div>' +
      (perf.length ? perf.map(function (n) {
        const type = NODE_TYPES[n.type];
        const times = { llm: '1.7s', http: '0.8s', approval: '31s', condition: '0.1s', email: '0.9s', classifier: '0.9s', slack: '0.5s', database: '0.5s', webhook: '0.2s' };
        const value = times[n.type] || '0.4s';
        return '<div class="perf-row"><span class="perf-dot" style="background:' + type.color + '"></span><span class="perf-name">' + esc(n.name) + '</span><span class="perf-bar"><span style="width:' + clamp(42 + n.name.length * 2, 42, 96) + '%;background:' + type.color + '"></span></span><span class="perf-time">' + value + '</span></div>';
      }).join('') : '<div class="no-results">No steps yet</div>') +
    '</div>' +
    '<div class="chart-card" style="margin-bottom:3px"><div class="chart-title"><span>Composition</span><span>current</span></div>' +
      '<div class="perf-row"><span class="perf-dot" style="background:var(--violet)"></span><span class="perf-name">AI steps</span><span class="perf-time">' + aiCount + '</span></div>' +
      '<div class="perf-row"><span class="perf-dot" style="background:var(--coral)"></span><span class="perf-name">Human checkpoints</span><span class="perf-time">' + humanCount + '</span></div>' +
      '<div class="perf-row"><span class="perf-dot" style="background:var(--accent)"></span><span class="perf-name">Total steps</span><span class="perf-time">' + nodes.length + '</span></div>' +
    '</div>';
}

function templateMiniSvg(def) {
  const wf = compileWorkflow(def);
  const map = {};
  const minX = Math.min.apply(null, wf.nodes.map(function (n) { return n.x; }));
  const maxX = Math.max.apply(null, wf.nodes.map(function (n) { return n.x + NODE_W; }));
  const minY = Math.min.apply(null, wf.nodes.map(function (n) { return n.y; }));
  const maxY = Math.max.apply(null, wf.nodes.map(function (n) { return n.y + NODE_H; }));
  const scale = Math.min(180 / Math.max(1, maxX - minX), 28 / Math.max(1, maxY - minY), 0.16);
  const offsetX = (220 - (maxX - minX) * scale) / 2;
  const offsetY = (48 - (maxY - minY) * scale) / 2;
  wf.nodes.forEach(function (n) { map[n.id] = { x: offsetX + (n.x - minX) * scale, y: offsetY + (n.y - minY) * scale }; });
  let marks = '';
  wf.edges.forEach(function (e) {
    const a = map[e.from];
    const b = map[e.to];
    if (!a || !b) return;
    marks += '<path d="M' + (a.x + 7) + ' ' + (a.y + 4) + ' L' + (b.x - 1) + ' ' + (b.y + 4) + '" stroke="var(--line-strong)" stroke-width="1" fill="none"></path>';
  });
  wf.nodes.forEach(function (n) {
    const p = map[n.id];
    const type = NODE_TYPES[n.type];
    marks += '<rect x="' + p.x + '" y="' + p.y + '" width="14" height="8" rx="2.5" fill="' + type.color + '" fill-opacity=".3" stroke="' + type.color + '" stroke-opacity=".8"></rect>';
  });
  return '<svg viewBox="0 0 220 48" preserveAspectRatio="xMidYMid meet">' + marks + '</svg>';
}

function templatesPanelHtml() {
  const list = TEMPLATE_DEFS.filter(function (t) { return !t.hidden; });
  return '<div class="side-section-title"><span>Start from a blueprint</span><span>' + list.length + '</span></div>' +
    list.map(function (def) {
      const wf = compileWorkflow(def);
      const ai = wf.nodes.filter(function (n) { return NODE_TYPES[n.type].category === 'AI'; }).length;
      const human = wf.nodes.filter(function (n) { return NODE_TYPES[n.type].category === 'Human'; }).length;
      return '<button class="template-card" data-template="' + def.key + '">' +
        '<div class="template-visual">' + templateMiniSvg(def) + '</div>' +
        '<div class="template-name"><span>' + esc(def.name) + '</span>' + iconSvg('arrow-up-right', 12) + '</div>' +
        '<div class="template-desc">' + esc(def.description) + '</div>' +
        '<div class="template-tags"><span class="template-tag">' + wf.nodes.length + ' steps</span>' + (ai ? '<span class="template-tag">' + ai + ' AI</span>' : '') + (human ? '<span class="template-tag">' + human + ' human</span>' : '') + '</div>' +
      '</button>';
    }).join('') +
    '<div class="panel-note">' + iconSvg('help', 13) + '<span>Loading a blueprint replaces the canvas. Your current draft stays available through undo.</span></div>';
}

function renderSidePanel() {
  if (!elements.sideContent) return;
  const titles = {
    builder: ['Workspace', 'Node library'],
    runs: ['Observability', 'Run history'],
    insights: ['Observability', 'Insights'],
    templates: ['Library', 'Templates']
  };
  const title = titles[appState.view] || titles.builder;
  if (elements.panelEyebrow) elements.panelEyebrow.textContent = title[0];
  if (elements.panelTitle) elements.panelTitle.textContent = title[1];
  if (elements.sidePanel) elements.sidePanel.classList.toggle('is-collapsed', appState.sideCollapsed);
  updateRail();
  let html = '';
  if (appState.view === 'runs') html = runsPanelHtml();
  else if (appState.view === 'insights') html = insightsPanelHtml();
  else if (appState.view === 'templates') html = templatesPanelHtml();
  else html = builderPanelHtml();
  elements.sideContent.innerHTML = html;
}

function fieldMarkup(field, value) {
  const id = 'field-' + field.key;
  const disabled = appState.run.status === 'running' ? ' disabled' : '';
  const hint = field.hint ? '<p class="field-hint">' + esc(field.hint) + '</p>' : '';
  if (field.type === 'select') {
    return '<div class="field"><label class="field-label" for="' + id + '">' + esc(field.label) + '</label>' +
      '<select id="' + id + '" data-field="' + esc(field.key) + '" data-field-type="select"' + disabled + '>' +
      field.options.map(function (opt) { return '<option value="' + esc(opt) + '"' + (String(value) === String(opt) ? ' selected' : '') + '>' + esc(opt) + '</option>'; }).join('') +
      '</select>' + hint + '</div>';
  }
  if (field.type === 'textarea' || field.type === 'code') {
    return '<div class="field"><label class="field-label" for="' + id + '">' + esc(field.label) + '</label>' +
      '<textarea id="' + id + '" rows="4" data-field="' + esc(field.key) + '" data-field-type="' + field.type + '" spellcheck="false" class="' + (field.type === 'code' ? 'code-area' : '') + '"' + disabled + '>' + esc(value) + '</textarea>' + hint + '</div>';
  }
  if (field.type === 'range') {
    return '<div class="field"><label class="field-label" for="' + id + '">' + esc(field.label) + '<span class="range-value" id="range-' + esc(field.key) + '">' + esc(value) + '</span></label>' +
      '<div class="range-wrap"><input id="' + id + '" type="range" min="' + (field.min != null ? field.min : 0) + '" max="' + (field.max != null ? field.max : 1) + '" step="' + (field.step != null ? field.step : 0.1) + '" value="' + esc(value) + '" data-field="' + esc(field.key) + '" data-field-type="range"' + disabled + ' /></div>' + hint + '</div>';
  }
  if (field.type === 'number') {
    return '<div class="field"><label class="field-label" for="' + id + '">' + esc(field.label) + '</label>' +
      '<input id="' + id + '" type="number" value="' + esc(value) + '" min="' + (field.min != null ? field.min : '') + '" max="' + (field.max != null ? field.max : '') + '" data-field="' + esc(field.key) + '" data-field-type="number"' + disabled + ' />' + hint + '</div>';
  }
  if (field.type === 'toggle') {
    return '<div class="field"><div class="toggle-row"><div class="toggle-copy"><strong>' + esc(field.label) + '</strong>' + (field.hint ? '<span>' + esc(field.hint) + '</span>' : '') + '</div>' +
      '<label class="switch"><input type="checkbox" data-field="' + esc(field.key) + '" data-field-type="toggle"' + (value ? ' checked' : '') + disabled + ' /><span></span></label></div></div>';
  }
  return '<div class="field"><label class="field-label" for="' + id + '">' + esc(field.label) + '</label>' +
    '<input id="' + id + '" type="' + (field.type === 'password' ? 'password' : 'text') + '" value="' + esc(value) + '" placeholder="' + esc(field.placeholder || '') + '" data-field="' + esc(field.key) + '" data-field-type="' + (field.type || 'text') + '" class="' + (field.mono ? 'mono' : '') + '" autocomplete="off" spellcheck="false"' + disabled + ' />' + hint + '</div>';
}

function nodeConfigureHtml(node) {
  const type = NODE_TYPES[node.type];
  const disabled = appState.run.status === 'running' ? ' disabled' : '';
  return '<div class="inspect-body">' +
    '<div class="field"><label class="field-label" for="field-name">Display name</label>' +
      '<input id="field-name" type="text" value="' + esc(node.name) + '" data-node-name="true" autocomplete="off" spellcheck="false"' + disabled + ' />' +
      '<p class="field-hint">Shown on the canvas and in execution traces.</p></div>' +
    type.fields.map(function (field) { return fieldMarkup(field, node.config[field.key]); }).join('') +
    '<div class="field"><div class="toggle-row"><div class="toggle-copy"><strong>Send to trace</strong><span>Log this step’s input and output.</span></div><label class="switch"><input type="checkbox" checked disabled /><span></span></label></div></div>' +
  '</div>';
}

function nodeTestHtml(node) {
  const type = NODE_TYPES[node.type];
  const output = node.lastOutput;
  return '<div class="inspect-body">' +
    '<div class="node-test-card"><div class="test-head">' +
      '<span class="test-orb" style="--nc:' + type.color + '">' + iconSvg(type.icon, 14) + '</span>' +
      '<div class="test-copy"><strong>Test this step</strong><span>Runs locally with mock upstream data.</span></div>' +
      '<button class="btn btn-ghost btn-sm" data-action="test-node" style="height:26px;font-size:8.5px" ' + (node.status === 'running' ? 'disabled' : '') + '>' + iconSvg('play', 11) + ' Test</button>' +
    '</div>' +
    (output ? '<div class="test-output">' + esc(JSON.stringify(output, null, 2)) + '</div>' : '<div class="test-empty">No sample output yet.<br />Test the step to inspect its result.</div>') +
    '</div>' +
    '<div class="field" style="margin-top:14px"><div class="toggle-row"><div class="toggle-copy"><strong>Mock upstream data</strong><span>Use the latest trigger sample.</span></div><label class="switch"><input type="checkbox" checked disabled /><span></span></label></div></div>' +
    '<div class="inspect-section" style="margin:14px 0 0"><div class="inspect-section-head"><h3>Runtime</h3></div>' +
      '<div class="stat-grid" style="margin:0"><div class="stat-cell"><span>Status</span><strong style="font-size:10px;text-transform:capitalize">' + esc(node.status === 'idle' ? 'not tested' : node.status) + '</strong></div><div class="stat-cell"><span>Last duration</span><strong>' + (node.duration ? formatDuration(node.duration) : '—') + '</strong></div></div>' +
    '</div>' +
  '</div>';
}

function nodeDocsHtml(node) {
  const type = NODE_TYPES[node.type];
  const inputs = getInputPorts(node.type).length;
  const outputs = typeOutputs(node.type).length;
  return '<div class="inspect-body">' +
    '<div class="docs-copy"><h3>' + esc(type.label) + '</h3><p>' + type.docs + '</p></div>' +
    '<div class="docs-tip" style="margin:12px 0">' + iconSvg('sparkles', 13) + '<span><strong>Tip.</strong> Double-click any step to inspect it. Drag from an output port to an input port to connect steps.</span></div>' +
    '<div class="inspect-section" style="margin:0"><div class="inspect-section-head"><h3>Ports</h3></div>' +
      '<div class="stat-grid" style="margin:0"><div class="stat-cell"><span>Inputs</span><strong>' + inputs + '</strong></div><div class="stat-cell"><span>Outputs</span><strong>' + outputs + '</strong></div></div>' +
    '</div>' +
    '<div class="inspect-section" style="margin:16px 0 0"><div class="inspect-section-head"><h3>Output schema</h3></div>' +
      '<div class="test-output" style="margin:0">' + esc(JSON.stringify(sampleOutputFor(node), null, 2)) + '</div>' +
    '</div>' +
  '</div>';
}

function inspectorOverviewHtml() {
  const nodes = appState.workflow.nodes;
  const validation = validateWorkflow();
  const ai = nodes.filter(function (n) { return NODE_TYPES[n.type].category === 'AI'; }).length;
  const human = nodes.filter(function (n) { return NODE_TYPES[n.type].category === 'Human'; }).length;
  const offset = (138.2 * (1 - validation.health / 100)).toFixed(1);
  const recent = appState.runHistory.slice(0, 3);
  return '<div class="inspect-head"><div class="inspect-head-copy"><span class="eyebrow">Workflow overview</span><h2 title="' + esc(appState.workflow.name) + '">' + esc(appState.workflow.name) + '</h2></div>' +
      '<button class="icon-btn subtle sm" data-action="show-help" aria-label="Workflow help">' + iconSvg('help', 14) + '</button></div>' +
    '<div class="inspector-scroll">' +
      '<div class="health-card"><div class="health-ring"><svg viewBox="0 0 50 50"><circle class="track" cx="25" cy="25" r="22"></circle><circle class="meter" cx="25" cy="25" r="22" style="stroke-dashoffset:' + offset + '"></circle></svg><div class="health-ring-text"><strong>' + validation.health + '</strong><span>HEALTH</span></div></div>' +
        '<div class="health-copy"><h3>' + (validation.ready ? 'Ready to run' : 'A little tuning left') + '</h3><p>' + (validation.ready ? 'Every step is connected and reachable from a trigger.' : esc(validation.errors.concat(validation.warnings)[0].message)) + '</p><button class="inline-link" data-action="validate-workflow">' + (validation.ready ? 'Run a check' : 'Inspect issues') + ' ' + iconSvg('arrow-right', 10) + '</button></div></div>' +
      '<div class="stat-grid"><div class="stat-cell"><span>Steps</span><strong>' + nodes.length + '</strong><em class="neutral">total</em></div>' +
        '<div class="stat-cell"><span>Connections</span><strong>' + appState.workflow.edges.length + '</strong><em class="neutral">edges</em></div>' +
        '<div class="stat-cell"><span>AI steps</span><strong>' + ai + '</strong><em>smart</em></div>' +
        '<div class="stat-cell"><span>Human checks</span><strong>' + human + '</strong><em class="neutral">gates</em></div></div>' +
      '<div class="inspect-section"><div class="inspect-section-head"><h3>About this workflow</h3></div><textarea class="overview-desc" id="overviewDesc" data-overview-desc placeholder="What does this workflow do?">' + esc(appState.workflow.description || '') + '</textarea></div>' +
      '<div class="inspect-section"><div class="inspect-section-head"><h3>Recent runs</h3><button data-action="view-runs">View all</button></div><div class="overview-runs">' +
        recent.map(function (r) {
          return '<button class="overview-run" data-run-id="' + esc(r.id) + '">' + runStatusIcon(r.status) + '<span class="overview-run-copy"><strong>' + (r.status === 'success' ? 'Succeeded' : r.status === 'error' ? 'Failed' : 'Stopped') + ' · ' + formatDuration(r.duration) + '</strong><span>' + relativeTime(r.startedAt) + ' · ' + esc(r.environment || 'Sandbox') + '</span></span><span class="overview-run-time">' + formatClock(r.startedAt) + '</span></button>';
        }).join('') +
      '</div></div>' +
      '<div class="ask-copilot-card"><div class="ask-copilot-card-head">' + iconSvg('sparkles', 13) + ' Ask Copilot</div><p>“Turn this into a customer onboarding flow with a human welcome check.”</p><button data-action="open-copilot">Generate a variation ' + iconSvg('arrow-right', 11) + '</button></div>' +
    '</div>';
}

function inspectorNodeHtml(node) {
  const type = NODE_TYPES[node.type];
  const tab = appState.inspectorTab || 'configure';
  const body = tab === 'test' ? nodeTestHtml(node) : (tab === 'docs' ? nodeDocsHtml(node) : nodeConfigureHtml(node));
  return '<div class="inspect-head"><div class="inspect-head-copy"><span class="eyebrow">' + esc(type.category) + ' step</span>' +
      '<div class="inspect-node-head"><span class="inspect-node-icon" style="--nc:' + type.color + '">' + iconSvg(type.icon, 16) + '</span><div class="inspect-node-meta"><h2 title="' + esc(node.name) + '">' + esc(node.name) + '</h2><span>' + esc(type.label) + ' · ' + esc(node.id.slice(-5)) + '</span></div></div></div>' +
      '<button class="icon-btn subtle sm" data-action="close-inspector" aria-label="Back to overview">' + iconSvg('x', 13) + '</button></div>' +
    '<div class="inspect-tabs"><button class="inspect-tab ' + (tab === 'configure' ? 'is-active' : '') + '" data-inspect-tab="configure">Configure</button><button class="inspect-tab ' + (tab === 'test' ? 'is-active' : '') + '" data-inspect-tab="test">Test</button><button class="inspect-tab ' + (tab === 'docs' ? 'is-active' : '') + '" data-inspect-tab="docs">Docs</button></div>' +
    '<div class="inspector-scroll">' + body + '</div>' +
    '<div class="inspect-footer"><div class="node-enabled"><label class="switch"><input type="checkbox" data-node-enabled="true"' + (node.enabled === false ? '' : ' checked') + (appState.run.status === 'running' ? ' disabled' : '') + ' /><span></span></label><span>Enabled</span></div>' +
      '<button class="btn btn-ghost test-btn" data-action="test-node" ' + (node.status === 'running' || appState.run.status === 'running' ? 'disabled' : '') + '>' + iconSvg('flask', 13) + ' Test step</button></div>';
}

function inspectorEdgeHtml(edge) {
  const from = getNode(edge.from);
  const to = getNode(edge.to);
  if (!from || !to) return inspectorOverviewHtml();
  const fromType = NODE_TYPES[from.type];
  const toType = NODE_TYPES[to.type];
  const fromPort = typeOutputs(from.type).find(function (p) { return p.id === edge.fromPort; });
  const toPort = getInputPorts(to.type).find(function (p) { return p.id === edge.toPort; });
  return '<div class="inspect-head"><div class="inspect-head-copy"><span class="eyebrow">Connection</span><h2>Step handoff</h2></div>' +
      '<button class="icon-btn subtle sm" data-action="close-inspector" aria-label="Back to overview">' + iconSvg('x', 13) + '</button></div>' +
    '<div class="inspector-scroll"><div class="inspect-body">' +
      '<div class="node-test-card" style="padding:12px">' +
        '<div style="display:flex;align-items:center;gap:9px"><span class="test-orb" style="--nc:' + fromType.color + '">' + iconSvg(fromType.icon, 14) + '</span><div class="test-copy"><strong>' + esc(from.name) + '</strong><span>' + esc(fromType.label) + ' · ' + esc(fromPort ? fromPort.label || 'Output' : edge.fromPort) + '</span></div></div>' +
        '<div style="display:flex;align-items:center;gap:6px;margin:9px 0;color:var(--text-4);font-size:8px;font-family:var(--font-mono)"><span style="height:1px;flex:1;background:var(--line)"></span>' + iconSvg('arrow-right', 12) + '<span>passes payload to</span><span style="height:1px;flex:1;background:var(--line)"></span></div>' +
        '<div style="display:flex;align-items:center;gap:9px"><span class="test-orb" style="--nc:' + toType.color + '">' + iconSvg(toType.icon, 14) + '</span><div class="test-copy"><strong>' + esc(to.name) + '</strong><span>' + esc(toType.label) + ' · ' + esc(toPort && toPort.label ? 'Input ' + toPort.label : 'Input') + '</span></div></div>' +
      '</div>' +
      '<div class="inspect-section" style="margin:16px 0 0"><div class="inspect-section-head"><h3>Connection details</h3></div>' +
        '<div class="stat-grid" style="margin:0"><div class="stat-cell"><span>Direction</span><strong style="font-size:9.5px">Left → right</strong></div><div class="stat-cell"><span>Transport</span><strong style="font-size:9.5px">JSON</strong></div></div>' +
      '</div>' +
      '<div class="inspect-section" style="margin:16px 0 0"><div class="inspect-section-head"><h3>Remove connection</h3></div><p class="field-hint" style="margin:0 0 8px">Disconnecting does not delete either step.</p><button class="btn btn-ghost" data-action="delete-edge" style="width:100%;justify-content:center;color:var(--red);border-color:color-mix(in srgb,var(--red) 28%,var(--line))">' + iconSvg('trash', 13) + ' Remove connection</button></div>' +
    '</div></div>';
}

function renderInspector() {
  if (!elements.inspector) return;
  const node = getSelectedNode();
  let html;
  if (appState.selectedEdgeId) {
    const edge = getEdge(appState.selectedEdgeId);
    html = edge ? inspectorEdgeHtml(edge) : inspectorOverviewHtml();
  } else if (node) {
    html = inspectorNodeHtml(node);
  } else {
    html = inspectorOverviewHtml();
  }
  elements.inspector.innerHTML = html;
  elements.inspector.classList.toggle('is-mobile-open', Boolean(appState.selectedNodeId || appState.selectedEdgeId));
}

function displayedRun() {
  const run = appState.run;
  const explicitId = appState.viewingRunId;
  if (explicitId && explicitId !== run.id) {
    const chosen = appState.runHistory.find(function (r) { return r.id === explicitId; });
    if (chosen) {
      return {
        current: false,
        id: chosen.id,
        status: chosen.status,
        logs: chosen.logs || [],
        duration: chosen.duration,
        startedAt: chosen.startedAt,
        output: chosen.output || null,
        sample: String(chosen.id || '').indexOf('run_seed_') === 0,
        progress: typeof chosen.progress === 'number' ? chosen.progress : (chosen.status === 'success' ? 100 : 0),
        planLength: chosen.logs ? chosen.logs.length : 0
      };
    }
  }
  if (run.status !== 'idle' || run.logs.length) {
    return {
      current: true,
      id: run.id || 'current',
      status: run.status,
      logs: run.logs,
      duration: run.duration,
      startedAt: run.startedAt ? new Date(run.startedAt).toISOString() : new Date().toISOString(),
      output: run.output,
      progress: run.progress,
      planLength: run.planIds.length
    };
  }
  const id = appState.viewingRunId || appState.selectedRunId;
  if (!id) return null;
  const record = appState.runHistory.find(function (r) { return r.id === id; });
  if (!record) return null;
  return {
    current: false,
    id: record.id,
    status: record.status,
    logs: record.logs || [],
    duration: record.duration,
    startedAt: record.startedAt,
    output: record.output || null,
    sample: String(record.id || '').indexOf('run_seed_') === 0,
    progress: typeof record.progress === 'number' ? record.progress : (record.status === 'success' ? 100 : 0),
    planLength: record.logs ? record.logs.length : 0
  };
}

function runStatusText(status) {
  if (status === 'running') return 'Running';
  if (status === 'success') return 'Succeeded';
  if (status === 'error') return 'Failed';
  if (status === 'cancelled') return 'Stopped';
  return 'Ready';
}

function traceIcon(status) {
  if (status === 'success') return iconSvg('check', 10);
  if (status === 'running') return iconSvg('refresh', 10);
  if (status === 'error') return iconSvg('alert-triangle', 10);
  if (status === 'skipped') return iconSvg('minus', 10);
  return iconSvg('info', 10);
}

function consoleSummaryFor(run) {
  if (!run) return 'No runs yet — press Run to test this flow';
  if (run.status === 'running') {
    const done = run.logs.filter(function (l) { return l.status === 'success' && l.type !== 'system'; }).length;
    return 'Running · step ' + Math.min(done + 1, run.planLength || done + 1) + ' of ' + (run.planLength || '?') + ' · ' + run.progress + '%';
  }
  return runStatusText(run.status) + ' · ' + formatDuration(run.duration || 0) + ' · ' + relativeTime(run.startedAt) + (run.sample ? ' · sample trace' : '');
}

function renderConsole() {
  if (!elements.consoleContent) return;
  const run = displayedRun();
  const isOpen = appState.consoleOpen;
  if (elements.consoleDock) {
    elements.consoleDock.classList.toggle('is-open', isOpen);
    elements.consoleDock.classList.toggle('is-running', Boolean(run && run.status === 'running'));
    elements.consoleDock.classList.toggle('is-success', Boolean(run && run.status === 'success'));
    elements.consoleDock.classList.toggle('is-error', Boolean(run && run.status === 'error'));
    elements.consoleDock.classList.toggle('is-cancelled', Boolean(run && run.status === 'cancelled'));
  }
  if (elements.canvas) elements.canvas.classList.toggle('console-open', isOpen);
  if (elements.consoleChevron) {
    const span = elements.consoleChevron.querySelector('[data-icon]');
    if (span) {
      span.setAttribute('data-icon', isOpen ? 'chevron-down' : 'chevron-up');
      hydrateIcons(elements.consoleChevron);
    }
    if (elements.consoleHead) elements.consoleHead.setAttribute('aria-expanded', String(isOpen));
    elements.consoleChevron.setAttribute('aria-label', isOpen ? 'Collapse execution panel' : 'Expand execution panel');
  }
  if (elements.runOrb) {
    elements.runOrb.className = 'run-orb' + (run && run.status === 'success' ? ' is-success' : '') + (run && run.status === 'error' ? ' is-error' : '') + (run && run.status === 'cancelled' ? ' is-cancelled' : '') + (run && run.status === 'running' ? ' is-running' : '');
  }
  if (elements.consoleSummary) elements.consoleSummary.textContent = consoleSummaryFor(run);
  if (elements.consoleDuration) {
    elements.consoleDuration.textContent = run ? (run.status === 'running' ? run.progress + '%' : formatDuration(run.duration || 0)) : '—';
  }
  if (elements.runProgress) {
    const bar = elements.runProgress.firstElementChild;
    const percent = !run ? 0 : (run.status === 'success' ? 100 : run.progress);
    if (bar) bar.style.width = percent + '%';
  }
  if (elements.traceCount) elements.traceCount.textContent = run ? run.logs.length : '0';
  $$('.console-tab[data-console-tab]').forEach(function (tab) {
    tab.classList.toggle('is-active', tab.getAttribute('data-console-tab') === appState.consoleTab);
  });

  if (!run) {
    elements.consoleContent.innerHTML = '<div class="console-empty">' + iconSvg('terminal', 15) + '<span>No execution yet. Press <strong>Run</strong> or test a single step.</span></div>';
    return;
  }
  if (appState.consoleTab === 'output') {
    if (!run.output) {
      const message = run.current ? 'Output appears when the run completes.' : 'Output was not captured for this earlier run.';
      elements.consoleContent.innerHTML = '<div class="console-empty">' + iconSvg('braces', 15) + '<span>' + message + '</span></div>';
      return;
    }
    const json = JSON.stringify(run.output, null, 2);
    elements.consoleContent.innerHTML = '<div class="output-view"><div class="output-meta"><span>application/json · ' + json.length + ' bytes · ' + esc(run.id) + '</span><button class="inline-link" data-action="copy-output" style="margin:0;color:var(--text-3)">' + iconSvg('copy', 10) + ' Copy</button></div>' +
      '<pre class="code-output">' + esc(json) + '</pre></div>';
    return;
  }
  if (!run.logs.length) {
    elements.consoleContent.innerHTML = '<div class="console-empty">' + iconSvg('terminal', 15) + '<span>No trace recorded for this run.</span></div>';
    return;
  }
  elements.consoleContent.innerHTML = '<div class="trace-list">' + run.logs.map(function (log) {
    const status = log.status || 'info';
    const cls = status === 'success' ? 'success' : (status === 'error' ? 'error' : (status === 'running' ? 'running' : (status === 'skipped' ? 'skipped' : 'info')));
    return '<div class="trace-row"><span class="trace-status ' + cls + '">' + traceIcon(status) + '</span>' +
      '<span class="trace-main"><span class="trace-name">' + esc(log.name) + '</span><span class="trace-msg" title="' + esc(log.message) + '">' + esc(log.message) + '</span></span>' +
      (log.duration != null ? '<span class="trace-duration">' + formatDuration(log.duration) + '</span>' : '') +
      '<span class="trace-time">' + esc(log.time || '') + '</span></div>';
  }).join('') + '</div>';
  if (run.status === 'running' && isOpen) elements.consoleContent.scrollTop = elements.consoleContent.scrollHeight;
}

function openConsole() {
  if (appState.view !== 'builder') revealCanvas();
  if (window.innerWidth <= 820 && (appState.selectedNodeId || appState.selectedEdgeId)) clearSelection();
  appState.consoleOpen = true;
  renderConsole();
  if (elements.consoleDock) elements.consoleDock.classList.add('is-open');
  if (elements.canvas) elements.canvas.classList.add('console-open');
  updateMinimap();
}

function closeConsole() {
  appState.consoleOpen = false;
  renderConsole();
  if (elements.consoleDock) elements.consoleDock.classList.remove('is-open');
  if (elements.canvas) elements.canvas.classList.remove('console-open');
  updateMinimap();
}

function toggleConsole() {
  if (appState.consoleOpen) closeConsole();
  else openConsole();
}

function renderStatus() {
  refreshCanvasMeta();
  const note = document.querySelector('.status-note');
  if (note) {
    note.innerHTML = appState.storageAvailable
      ? iconSvg('database', 12) + ' Autosaved locally'
      : iconSvg('alert-triangle', 12) + ' Local save unavailable';
  }
}
