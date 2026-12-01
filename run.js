/* Conduit — validation, local run simulation, and step testing. */

function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }

function validateWorkflow() {
  const nodes = appState.workflow.nodes;
  const edges = appState.workflow.edges;
  const issues = [];
  const triggers = nodes.filter(function (n) {
    const type = NODE_TYPES[n.type];
    return type && type.category === 'Trigger' && n.enabled !== false;
  });

  if (!triggers.length) {
    issues.push({ level: 'error', message: 'Add an enabled trigger to start this workflow.' });
  }
  triggers.forEach(function (trigger) {
    if (!edges.some(function (e) { return e.from === trigger.id; })) {
      issues.push({ level: 'warning', nodeId: trigger.id, message: '“' + trigger.name + '” is not connected to a first step.' });
    }
  });

  const reachable = {};
  const queue = triggers.map(function (t) { return t.id; });
  while (queue.length) {
    const id = queue.shift();
    if (reachable[id]) continue;
    reachable[id] = true;
    edges.forEach(function (e) {
      if (e.from !== id || reachable[e.to]) return;
      const next = getNode(e.to);
      if (next && next.enabled !== false) queue.push(e.to);
    });
  }

  nodes.forEach(function (node) {
    if (!reachable[node.id] && node.enabled !== false) {
      issues.push({ level: 'warning', nodeId: node.id, message: '“' + node.name + '” is not reachable from a trigger.' });
    }
    const type = NODE_TYPES[node.type];
    if (type && type.category !== 'Trigger' && node.enabled !== false) {
      if (!edges.some(function (e) { return e.to === node.id; })) {
        issues.push({ level: 'warning', nodeId: node.id, message: '“' + node.name + '” has no incoming connection.' });
      }
    }
  });

  const errors = issues.filter(function (i) { return i.level === 'error'; });
  const warnings = issues.filter(function (i) { return i.level === 'warning'; });
  const health = Math.max(36, 100 - errors.length * 24 - warnings.length * 9);
  return {
    issues: issues,
    errors: errors,
    warnings: warnings,
    triggers: triggers,
    reachable: reachable,
    health: health,
    ready: errors.length === 0 && warnings.length === 0
  };
}

function branchPortFor(node) {
  if (!node) return 'out';
  if (node.type === 'condition') return node.config.preview === 'false' ? 'false' : 'true';
  if (node.type === 'approval') return node.config.preview === 'rejected' ? 'rejected' : 'approved';
  return 'out';
}

function buildRunPlan(triggers) {
  const visited = {};
  const postorder = [];
  function visit(id) {
    if (visited[id]) return;
    const node = getNode(id);
    if (!node || node.enabled === false) return;
    visited[id] = true;
    const branch = branchPortFor(node);
    appState.workflow.edges.forEach(function (edge) {
      if (edge.from !== id) return;
      if (edge.fromPort !== branch) return;
      visit(edge.to);
    });
    postorder.push(id);
  }
  triggers.forEach(function (t) { visit(t.id); });
  return postorder.reverse();
}

function sampleOutputFor(node) {
  const cfg = node.config || {};
  const condition = appState.workflow.nodes.find(function (n) { return n.type === 'condition'; });
  const priority = condition && condition.config.preview === 'true' ? 'urgent' : 'normal';
  const baseTicket = {
    id: 'ZD-48219',
    subject: 'I was charged twice for my subscription',
    priority: priority,
    channel: 'email',
    requester: { first_name: 'Jamie', last_name: 'Rivera', email: 'jamie@northwind.co' }
  };
  const outputs = {
    webhook: { event: 'ticket.created', received_at: new Date().toISOString(), ticket: baseTicket },
    schedule: { scheduled_for: new Date().toISOString(), timezone: cfg.timezone || 'UTC', payload: { topic: 'Weekly ecosystem brief' } },
    form: { form: cfg.formName || 'Request a demo', submission_id: 'sub_9f82', data: { name: 'Priya Shah', email: 'priya@northstar.io', company: 'Northstar Labs', message: 'Interested in a team plan.' } },
    llm: { intent: 'billing', sentiment: 'frustrated', urgency: priority, confidence: 0.96, summary: 'Customer was charged twice and wants a refund confirmation.', model: cfg.model || 'Claude Sonnet 4.5', tokens: { input: 842, output: 196 } },
    agent: { goal: 'Resolve duplicate charge', actions: ['searched_billing_history', 'confirmed_duplicate', 'drafted_refund'], confidence: 0.91, stop_reason: 'goal_satisfied' },
    classifier: { label: priority === 'urgent' ? 'p1' : 'billing', confidence: 0.94, alternatives: [{ label: 'technical', score: 0.04 }], model: cfg.model || 'GPT-4.1 mini' },
    embedding: { query: baseTicket.subject, matches: [{ source: 'refund-policy.md', score: 0.91 }, { source: 'billing-faq.md', score: 0.87 }], namespace: cfg.namespace || 'support-docs' },
    condition: { result: cfg.preview !== 'false', branch: cfg.preview === 'false' ? 'false' : 'true', expression: cfg.variable + ' ' + cfg.operator + ' ' + cfg.value },
    merge: { mode: cfg.mode || 'Wait for all', merged_keys: ['branch_a', 'branch_b'] },
    transform: { transformed: true, fields_changed: 3, preview: { displayName: 'Jamie Rivera', isVip: false } },
    http: { status: 200, duration_ms: 612, body: { ok: true, id: 'req_' + Math.random().toString(36).slice(2, 8) } },
    slack: { channel: cfg.channel || '#support-leads', ts: '1730429182.441', delivered: true, preview: 'Urgent ticket needs review: ' + baseTicket.subject },
    email: { to: cfg.to || 'jamie@northwind.co', subject: cfg.subject || baseTicket.subject, provider: 'Postmark', message_id: 'pm_' + Math.random().toString(36).slice(2, 9), delivered: true },
    database: { operation: cfg.operation || 'Insert row', table: cfg.table || 'support_tickets', rows_affected: 1, transaction: cfg.transaction !== false },
    approval: { decision: cfg.preview === 'rejected' ? 'rejected' : 'approved', actor: 'maya@acme.com', channel: cfg.channel || 'Slack', waited_ms: 31200, note: 'Verified against the billing history.' },
    code: { language: cfg.language || 'JavaScript', return_value: { summary: baseTicket.subject.toUpperCase(), processedAt: new Date().toISOString() }, runtime_ms: 18 },
    delay: { waited: (cfg.duration || 5) + ' ' + (cfg.unit || 'minutes'), resumed_at: new Date().toISOString() }
  };
  return outputs[node.type] || { ok: true };
}

function stepMessage(node, output, branch) {
  const cfg = node.config || {};
  switch (node.type) {
    case 'webhook': return (cfg.method || 'POST') + ' ' + (cfg.path || '/hook') + ' · 200 OK · event received';
    case 'schedule': return 'Schedule fired · ' + (cfg.timezone || 'UTC');
    case 'form': return 'Submission received · ' + (cfg.formName || 'Form');
    case 'llm': return 'Intent: ' + output.intent + ' · ' + Math.round(output.confidence * 100) + '% confidence · ' + output.tokens.output + ' tokens';
    case 'agent': return output.actions.length + ' tool calls · ' + Math.round(output.confidence * 100) + '% confidence';
    case 'classifier': return 'Label: ' + output.label + ' · ' + Math.round(output.confidence * 100) + '% confidence';
    case 'embedding': return output.matches.length + ' relevant passages · top score ' + output.matches[0].score;
    case 'condition': return (cfg.variable || 'value') + ' ' + (cfg.operator || 'equals') + ' ' + (cfg.value || '') + ' → ' + branch;
    case 'merge': return 'Merged ' + output.merged_keys.length + ' branches · ' + output.mode;
    case 'transform': return 'Payload transformed · ' + output.fields_changed + ' fields changed';
    case 'http': return output.status + ' OK · ' + (cfg.method || 'GET') + ' ' + (cfg.url || '').replace('https://', '').slice(0, 44);
    case 'slack': return 'Posted to ' + output.channel + ' · delivered';
    case 'email': return 'Delivered to ' + output.to + ' · ' + output.provider;
    case 'database': return output.operation + ' · ' + output.rows_affected + ' row in ' + output.table;
    case 'approval': return output.decision === 'approved' ? 'Approved by ' + output.actor + ' · ' + Math.round(output.waited_ms / 1000) + 's' : 'Rejected by ' + output.actor + ' · request closed';
    case 'code': return output.runtime_ms + 'ms · ' + output.language + ' sandbox';
    case 'delay': return 'Resumed after ' + output.waited;
    default: return 'Step completed';
  }
}

function simulatedDuration(node) {
  const base = { webhook: 0.2, schedule: 0.1, form: 0.3, llm: 1.7, agent: 2.6, classifier: 0.9, embedding: 1.0, condition: 0.1, merge: 0.1, transform: 0.2, http: 0.8, slack: 0.5, email: 0.9, database: 0.5, approval: 0.7, code: 0.3, delay: 0.2 };
  const value = base[node.type] || 0.6;
  return Math.round((value + Math.random() * 0.25) * 100) / 100;
}

function setRunUi() {
  const running = appState.run.status === 'running';
  const button = elements.runBtn;
  if (!button) return;
  button.classList.toggle('is-running', running);
  const iconSpan = button.querySelector('.run-ico');
  if (iconSpan) iconSpan.innerHTML = iconSvg(running ? 'square' : 'play', 14);
  if (elements.runBtnLabel) elements.runBtnLabel.textContent = running ? 'Stop' : 'Run';
  button.setAttribute('title', running ? 'Stop this run' : 'Run workflow (Ctrl/Cmd + Enter)');
  if (elements.consoleDock) elements.consoleDock.classList.toggle('is-running', running);
  if (elements.runProgress) {
    const bar = elements.runProgress.firstElementChild;
    const percent = running ? appState.run.progress : (appState.run.status === 'success' ? 100 : (appState.run.status === 'cancelled' ? appState.run.progress : 0));
    if (bar) bar.style.width = percent + '%';
  }
  document.body.classList.toggle('is-running', running);
}

function addRunLog(entry) {
  appState.run.logs.push(Object.assign({ id: uid('log'), time: ((Date.now() - appState.run.startedAt) / 1000).toFixed(1) + 's' }, entry));
}

function buildRunOutput() {
  const run = appState.run;
  const planNodes = run.planIds.map(getNode).filter(Boolean);
  const last = planNodes.length ? planNodes[planNodes.length - 1] : null;
  return {
    run_id: run.id,
    status: run.status,
    workflow: appState.workflow.name,
    environment: 'Sandbox',
    started_at: new Date(run.startedAt).toISOString(),
    duration_s: run.duration,
    steps: planNodes.map(function (n) {
      return { id: n.id, name: n.name, type: n.type, status: n.status, duration_s: n.duration };
    }),
    result: last ? last.lastOutput : null,
    summary: run.status === 'cancelled' ? 'Run stopped after ' + planNodes.filter(function (n) { return n.status === 'success'; }).length + ' completed steps.' : planNodes.length + ' steps completed with no errors.'
  };
}

function recordRun(status) {
  const run = appState.run;
  const trigger = appState.workflow.nodes.find(function (n) { return NODE_TYPES[n.type] && NODE_TYPES[n.type].category === 'Trigger'; });
  const record = {
    id: run.id,
    status: status,
    duration: run.duration,
    progress: run.progress,
    startedAt: new Date(run.startedAt).toISOString(),
    workflow: appState.workflow.name,
    trigger: trigger ? trigger.name : 'Manual run',
    environment: 'Sandbox',
    logs: deepClone(run.logs),
    output: run.output ? deepClone(run.output) : null
  };
  appState.runHistory.unshift(record);
  appState.runHistory = appState.runHistory.slice(0, 16);
  const priorTotal = appState.metrics.totalRuns;
  const priorRate = appState.metrics.successRate;
  appState.metrics.totalRuns = priorTotal + 1;
  appState.metrics.successRate = Math.round(((priorRate * priorTotal) + (status === 'success' ? 100 : 0)) / (priorTotal + 1) * 10) / 10;
  appState.selectedRunId = record.id;
  appState.viewingRunId = record.id;
  return record;
}

async function runWorkflow() {
  if (appState.run.status === 'running') {
    stopRun();
    return;
  }
  const validation = validateWorkflow();
  if (!validation.triggers.length) {
    showToast('Add a trigger before running this workflow', 'warning', 3000);
    if (typeof setView === 'function' && appState.view !== 'builder') setView('builder');
    return;
  }
  const plan = buildRunPlan(validation.triggers);
  if (!plan.length) {
    showToast('Connect your trigger to a first step', 'warning', 2800);
    return;
  }

  appState.runToken += 1;
  const token = appState.runToken;
  const started = Date.now();
  appState.run = {
    id: 'run_' + Date.now().toString(36),
    status: 'running',
    logs: [],
    startedAt: started,
    duration: null,
    progress: 0,
    planIds: plan.slice(),
    output: null
  };
  appState.selectedRunId = appState.run.id;
  appState.viewingRunId = appState.run.id;
  appState.workflow.nodes.forEach(function (n) {
    n.status = plan.indexOf(n.id) >= 0 ? 'idle' : 'skipped';
    n.duration = null;
    n.lastOutput = null;
  });
  addRunLog({ name: 'Run started', status: 'success', message: 'Local sandbox · ' + plan.length + ' steps planned', duration: null, type: 'system' });
  if (typeof closeSideOverlay === 'function') closeSideOverlay();
  if (window.innerWidth <= 820 && (appState.selectedNodeId || appState.selectedEdgeId) && typeof clearSelection === 'function') clearSelection();
  if (typeof openConsole === 'function') openConsole();
  setRunUi();
  renderNodes();
  renderEdges();
  renderConsole();
  if (typeof renderInspector === 'function') renderInspector();

  let total = 0;
  for (let i = 0; i < plan.length; i += 1) {
    if (token !== appState.runToken) return;
    const node = getNode(plan[i]);
    if (!node) continue;
    node.status = 'running';
    const branch = branchPortFor(node);
    const log = { id: uid('log'), name: node.name, status: 'running', message: 'Executing ' + NODE_TYPES[node.type].label.toLowerCase() + '…', duration: null, type: NODE_TYPES[node.type].category === 'AI' ? 'AI' : (NODE_TYPES[node.type].category === 'Human' ? 'Human' : 'node'), time: ((Date.now() - started) / 1000).toFixed(1) + 's' };
    appState.run.logs.push(log);
    appState.run.progress = Math.round((i / plan.length) * 100);
    setRunUi();
    renderNodes();
    renderEdges();
    renderConsole();
    if (typeof renderInspector === 'function') renderInspector();

    const wait = node.type === 'approval' ? 850 : 380 + Math.round(Math.random() * 170);
    await sleep(wait);
    if (token !== appState.runToken) return;

    const duration = simulatedDuration(node);
    const output = sampleOutputFor(node);
    node.status = 'success';
    node.duration = duration;
    node.lastOutput = output;
    total += duration;
    log.status = 'success';
    log.message = stepMessage(node, output, branch);
    log.duration = duration;
    log.time = ((Date.now() - started) / 1000).toFixed(1) + 's';
    appState.run.progress = Math.round(((i + 1) / plan.length) * 100);
    setRunUi();
    renderNodes();
    renderEdges();
    renderConsole();
    if (typeof renderInspector === 'function') renderInspector();
  }

  if (token !== appState.runToken) return;
  appState.run.status = 'success';
  appState.run.duration = Math.round((total + 0.4) * 10) / 10;
  appState.run.progress = 100;
  addRunLog({ name: 'Run completed', status: 'success', message: formatDuration(appState.run.duration) + ' total · ' + plan.length + ' steps · no errors', duration: null, type: 'system' });
  appState.run.output = buildRunOutput();
  recordRun('success');
  setRunUi();
  renderNodes();
  renderEdges();
  renderConsole();
  renderInspector();
  renderSidePanel();
  renderStatus();
  scheduleSave();
  showToast('Workflow completed in ' + formatDuration(appState.run.duration), 'success', 2800);
}

function stopRun() {
  if (appState.run.status !== 'running') return;
  appState.runToken += 1;
  appState.run.status = 'cancelled';
  appState.run.duration = Math.round(((Date.now() - appState.run.startedAt) / 1000) * 10) / 10;
  appState.run.logs.forEach(function (log) {
    if (log.status === 'running') {
      log.status = 'info';
      log.message = 'Stopped before completion · no output emitted';
    }
  });
  appState.workflow.nodes.forEach(function (n) { if (n.status === 'running') n.status = 'idle'; });
  addRunLog({ name: 'Run stopped', status: 'info', message: 'Stopped by user · no further steps executed', duration: null, type: 'system' });
  appState.run.output = buildRunOutput();
  recordRun('cancelled');
  setRunUi();
  renderNodes();
  renderEdges();
  renderConsole();
  renderInspector();
  renderStatus();
  scheduleSave();
  showToast('Run stopped', 'info', 2200);
}

function resetExecution(silent) {
  appState.runToken += 1;
  appState.run = { id: null, status: 'idle', logs: [], startedAt: null, duration: null, progress: 0, planIds: [], output: null };
  appState.workflow.nodes.forEach(function (n) { n.status = 'idle'; n.duration = null; n.lastOutput = null; });
  setRunUi();
  renderNodes();
  renderEdges();
  renderConsole();
  renderInspector();
  renderStatus();
  if (!silent) showToast('Execution panel cleared', 'info', 1600);
}

let __testingNode = null;
async function testNode(id) {
  const node = getNode(id);
  if (!node || __testingNode) return;
  if (appState.run.status === 'running') {
    showToast('Stop the active run before testing a single step', 'warning', 2400);
    return;
  }
  const token = appState.runToken;
  __testingNode = id;
  appState.inspectorTab = 'test';
  node.status = 'running';
  renderNodes();
  renderInspector();
  showToast('Testing “' + node.name + '”…', 'info', 1800);
  await sleep(760);
  if (token !== appState.runToken || getNode(id) !== node) { __testingNode = null; return; }
  const elapsed = Math.round((0.4 + Math.random() * 0.9) * 100) / 100;
  node.status = 'success';
  node.duration = elapsed;
  node.lastOutput = sampleOutputFor(node);
  __testingNode = null;
  renderNodes();
  renderEdges();
  renderInspector();
  renderConsole();
  showToast('Test passed · ' + formatDuration(elapsed), 'success', 2200);
}
