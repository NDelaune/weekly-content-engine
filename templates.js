/* Conduit node catalog, workflow helpers, and starter templates. */

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

let __nodeUid = 0;
function uid(prefix) {
  __nodeUid += 1;
  return (prefix || 'n') + '_' + Date.now().toString(36) + '_' + __nodeUid;
}

const CATEGORY_META = {
  Trigger: { label: 'Triggers', color: '#d7ff72', order: 0 },
  AI: { label: 'AI steps', color: '#a78bfa', order: 1 },
  Logic: { label: 'Logic', color: '#ffc46b', order: 2 },
  Action: { label: 'Actions', color: '#69d7ff', order: 3 },
  Human: { label: 'Human in the loop', color: '#ff9e7a', order: 4 },
  Utility: { label: 'Utilities', color: '#a6b0c3', order: 5 }
};

function field(type, key, label, def, extra) {
  return Object.assign({ type: type, key: key, label: label, default: def }, extra || {});
}
const fText = function (key, label, def, extra) { return field('text', key, label, def, extra); };
const fTextarea = function (key, label, def, extra) { return field('textarea', key, label, def, extra); };
const fSelect = function (key, label, def, options, extra) { return field('select', key, label, def, Object.assign({ options: options }, extra || {})); };
const fNumber = function (key, label, def, extra) { return field('number', key, label, def, extra); };
const fPassword = function (key, label, def, extra) { return field('password', key, label, def, extra); };
const fRange = function (key, label, def, extra) { return field('range', key, label, def, Object.assign({ min: 0, max: 1, step: 0.1 }, extra || {})); };
const fCode = function (key, label, def, extra) { return field('code', key, label, def, extra); };
const fToggle = function (key, label, def, extra) { return field('toggle', key, label, def, extra); };

const NODE_TYPES = {
  webhook: {
    label: 'Webhook', category: 'Trigger', icon: 'bolt', color: '#d7ff72',
    desc: 'Start on an inbound HTTP request', inputs: 0, outputs: [{ id: 'out', label: '' }],
    docs: 'Receives an HTTP request and starts the workflow. Use a signing secret to verify that the request is authentic. The request body, headers, and query string are exposed to downstream steps as <code>trigger.*</code>.',
    fields: [
      fSelect('method', 'HTTP method', 'POST', ['POST', 'GET', 'PUT', 'DELETE'], { hint: 'Most webhook providers send POST requests.' }),
      fText('path', 'Endpoint path', '/hooks/zendesk/ticket', { mono: true, hint: 'Your workspace endpoint is unique to this flow.' }),
      fSelect('auth', 'Verification', 'Signature', ['Signature', 'Bearer token', 'None']),
      fPassword('secret', 'Signing secret', '', { placeholder: 'whsec_...', hint: 'Stored locally in this preview.' })
    ],
    summary: function (c) { return c.method + ' ' + c.path; }
  },
  schedule: {
    label: 'Schedule', category: 'Trigger', icon: 'clock', color: '#c5f06a',
    desc: 'Run on a recurring cadence', inputs: 0, outputs: [{ id: 'out', label: '' }],
    docs: 'Starts the workflow on a recurring schedule. Cron expressions use five fields: minute, hour, day of month, month, and day of week. Schedules respect the selected timezone, including daylight saving changes.',
    fields: [
      fSelect('frequency', 'Cadence', 'Weekdays at 09:00', ['Every 15 minutes', 'Hourly', 'Weekdays at 09:00', 'Custom cron']),
      fText('cron', 'Cron expression', '0 9 * * 1-5', { mono: true }),
      fSelect('timezone', 'Timezone', 'America/New_York', ['America/New_York', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Singapore', 'UTC']),
      fToggle('skipHolidays', 'Skip holidays', false, { hint: 'Uses your workspace holiday calendar.' })
    ],
    summary: function (c) { return c.frequency + ' · ' + c.timezone.replace('America/', '').replace('Europe/', '').replace('Asia/', ''); }
  },
  form: {
    label: 'Form intake', category: 'Trigger', icon: 'form', color: '#bde85d',
    desc: 'Start when a form is submitted', inputs: 0, outputs: [{ id: 'out', label: '' }],
    docs: 'Publishes a hosted form and starts the workflow on each submission. Submission fields are available as <code>form.*</code>. You can add hidden fields to capture campaign or source data.',
    fields: [
      fText('formName', 'Form name', 'Request a demo'),
      fText('successMessage', 'Success message', 'Thanks — we will be in touch shortly.'),
      fToggle('doubleOptIn', 'Double opt-in', false, { hint: 'Ask submitters to confirm their email.' }),
      fText('redirect', 'Redirect URL', '', { placeholder: 'https://acme.com/thank-you' })
    ],
    summary: function (c) { return 'Form · ' + c.formName; }
  },
  llm: {
    label: 'AI prompt', category: 'AI', icon: 'sparkles', color: '#b49cff',
    desc: 'Reason over data with an LLM', inputs: 1, outputs: [{ id: 'out', label: '' }],
    docs: 'Calls a language model with a system instruction and a task prompt. Use <code>{{trigger.field}}</code> or <code>{{step.output}}</code> interpolation to inject upstream data. Structured JSON output is validated before continuing.',
    fields: [
      fSelect('model', 'Model', 'Claude Sonnet 4.5', ['Claude Sonnet 4.5', 'GPT-4.1', 'Gemini 2.5 Pro', 'Llama 4 Maverick'], { hint: 'Model access is managed per workspace.' }),
      fTextarea('system', 'System instruction', 'You are a precise operations assistant. Follow the output schema exactly.', { hint: 'Sets the model’s role and guardrails.' }),
      fTextarea('prompt', 'Prompt', 'Read the incoming ticket. Extract the intent, sentiment, urgency, and a two-sentence summary. Return structured JSON.', { hint: 'Use {{ }} to reference previous step data.' }),
      fRange('temperature', 'Creativity', 0.2, { hint: 'Lower values are more deterministic.' }),
      fSelect('outputFormat', 'Output format', 'Structured JSON', ['Structured JSON', 'Plain text', 'Markdown'])
    ],
    summary: function (c) { return c.model + ' · ' + c.outputFormat; }
  },
  agent: {
    label: 'AI agent', category: 'AI', icon: 'bot', color: '#a78bfa',
    desc: 'Plan and act with tools', inputs: 1, outputs: [{ id: 'out', label: '' }],
    docs: 'An autonomous agent that can reason, select tools, and iterate toward a goal. Give it a narrow objective and an explicit stop condition. Tool calls and intermediate reasoning appear in the execution trace.',
    fields: [
      fSelect('model', 'Model', 'Claude Sonnet 4.5', ['Claude Sonnet 4.5', 'GPT-4.1', 'Gemini 2.5 Pro', 'Llama 4 Maverick']),
      fTextarea('instructions', 'Objective', 'Investigate the request, use the available tools, then return the best resolution with a confidence score.', { hint: 'Describe the outcome, constraints, and when to stop.' }),
      fText('tools', 'Allowed tools', 'web_search, zendesk, slack', { mono: true, hint: 'Comma-separated tool names.' }),
      fNumber('maxSteps', 'Max reasoning steps', 6, { min: 1, max: 20 })
    ],
    summary: function (c) { return c.model + ' · ' + c.maxSteps + ' steps max'; }
  },
  classifier: {
    label: 'Classifier', category: 'AI', icon: 'tags', color: '#9b8cff',
    desc: 'Route by intent or category', inputs: 1, outputs: [{ id: 'out', label: '' }],
    docs: 'Classifies free-form input into a fixed set of labels. The top label, confidence, and reasoning are added to the step output. Use a condition node next to branch on the result.',
    fields: [
      fSelect('model', 'Model', 'GPT-4.1 mini', ['GPT-4.1 mini', 'Claude Haiku 4', 'Gemini 2.5 Flash', 'Llama 4 Scout']),
      fTextarea('categories', 'Categories', 'billing, technical, account, cancellation, other', { hint: 'Comma-separated labels.' }),
      fTextarea('instructions', 'Classification guidance', 'Choose the single best category. Prefer billing when payment or invoices are mentioned.'),
      fSelect('fallback', 'Fallback category', 'other', ['other', 'billing', 'technical'])
    ],
    summary: function (c) { return c.categories.split(',').length + ' categories · ' + c.model; }
  },
  embedding: {
    label: 'Embed & retrieve', category: 'AI', icon: 'layers', color: '#8f7ef2',
    desc: 'Search a knowledge base', inputs: 1, outputs: [{ id: 'out', label: '' }],
    docs: 'Embeds the input, searches a connected knowledge base, and returns the most relevant chunks. Use this before an AI prompt to ground answers in your own documentation.',
    fields: [
      fSelect('model', 'Embedding model', 'text-embedding-3-large', ['text-embedding-3-large', 'Cohere embed v4', 'Voyage 3']),
      fText('namespace', 'Knowledge base', 'support-docs'),
      fNumber('topK', 'Results to retrieve', 5, { min: 1, max: 20 }),
      fText('minScore', 'Minimum similarity', '0.72', { mono: true })
    ],
    summary: function (c) { return c.model + ' · top ' + c.topK; }
  },
  condition: {
    label: 'Condition', category: 'Logic', icon: 'branch', color: '#ffc46b',
    desc: 'Branch on a rule', inputs: 1, outputs: [{ id: 'true', label: 'True' }, { id: 'false', label: 'False' }],
    docs: 'Evaluates a value against a rule and follows the true or false output. The sandbox preview route determines which branch is explored during a local run. Outside this sandbox, the same rule would evaluate against live data.',
    fields: [
      fText('variable', 'Field', 'ticket.priority', { mono: true }),
      fSelect('operator', 'Operator', 'equals', ['equals', 'contains', 'greater than', 'less than', 'is empty', 'is not empty']),
      fText('value', 'Compare to', 'urgent', { mono: true }),
      fSelect('preview', 'Preview route', 'true', ['true', 'false'], { hint: 'Used only by sandbox runs in this preview.' })
    ],
    summary: function (c) { return c.variable + ' ' + c.operator + ' ' + c.value; }
  },
  merge: {
    label: 'Merge', category: 'Logic', icon: 'merge', color: '#ffb457',
    desc: 'Join two branches together', inputs: 2, inputLabels: ['A', 'B'], outputs: [{ id: 'out', label: '' }],
    docs: 'Combines two upstream branches into one output. <strong>Wait for all</strong> is deterministic and ideal before a final action. <strong>Append</strong> preserves both payloads as an array. <strong>First complete</strong> is useful for racing lookups.',
    fields: [
      fSelect('mode', 'Merge mode', 'Wait for all', ['Wait for all', 'Append', 'First complete']),
      fText('outputKey', 'Output key', 'merged', { mono: true })
    ],
    summary: function (c) { return c.mode + ' · ' + c.outputKey; }
  },
  transform: {
    label: 'Transform', category: 'Logic', icon: 'braces', color: '#f0b95d',
    desc: 'Reshape data with a function', inputs: 1, outputs: [{ id: 'out', label: '' }],
    docs: 'Runs a small JavaScript expression against the incoming payload. Return a new object to replace the payload. Keep transforms pure; use action nodes for network calls. A 50 ms execution limit is typical in production.',
    fields: [
      fCode('expression', 'JavaScript expression', 'return {\n  ...input,\n  displayName: input.firstName + " " + input.lastName,\n  isVip: input.plan === "enterprise"\n};'),
      fToggle('stopOnError', 'Stop on error', true)
    ],
    summary: function () { return 'JavaScript · pure transform'; }
  },
  http: {
    label: 'HTTP request', category: 'Action', icon: 'globe', color: '#69d7ff',
    desc: 'Call any API endpoint', inputs: 1, outputs: [{ id: 'out', label: '' }],
    docs: 'Makes an authenticated HTTP request to any API. Responses are parsed by content type. Use <code>{{ }}</code> interpolation in the URL, headers, and body. Failed requests retry twice with exponential backoff by default.',
    fields: [
      fSelect('method', 'Method', 'POST', ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
      fText('url', 'URL', 'https://api.acme.com/v1/resolve', { mono: true }),
      fCode('headers', 'Headers (JSON)', '{\n  "Authorization": "Bearer {{secrets.api_key}}",\n  "Content-Type": "application/json"\n}'),
      fCode('body', 'Request body', '{\n  "ticket_id": "{{trigger.ticket.id}}",\n  "resolution": "{{ai.output.summary}}"\n}'),
      fNumber('timeout', 'Timeout (seconds)', 20, { min: 1, max: 120 })
    ],
    summary: function (c) { return c.method + ' ' + c.url.replace('https://', '').slice(0, 30); }
  },
  slack: {
    label: 'Slack message', category: 'Action', icon: 'hash', color: '#ff8fa8',
    desc: 'Notify a channel or person', inputs: 1, outputs: [{ id: 'out', label: '' }],
    docs: 'Posts a message to a Slack channel or user. Supports rich blocks and threaded replies. Use the approval node instead when you need a decision, not just a notification.',
    fields: [
      fText('channel', 'Channel', '#support-leads'),
      fText('message', 'Message', 'Urgent ticket needs review: {{trigger.ticket.subject}}'),
      fSelect('unfurl', 'Link previews', 'Off', ['Off', 'On']),
      fText('threadTs', 'Thread timestamp', '', { placeholder: 'Optional', mono: true })
    ],
    summary: function (c) { return c.channel + ' · ' + (c.unfurl === 'On' ? 'previews on' : 'previews off'); }
  },
  email: {
    label: 'Send email', category: 'Action', icon: 'mail', color: '#64c8ef',
    desc: 'Send a templated message', inputs: 1, outputs: [{ id: 'out', label: '' }],
    docs: 'Sends a transactional email through your connected provider. Supports dynamic variables, plain text, and simple HTML. Delivery and bounce events are captured in the run trace.',
    fields: [
      fText('to', 'To', '{{ticket.requester.email}}', { mono: true }),
      fText('subject', 'Subject', 'Re: {{ticket.subject}}'),
      fTextarea('body', 'Message', 'Hi {{ticket.requester.first_name}},\n\nThanks for reaching out. We have resolved the issue and your account is back in good standing.\n\n— The Acme team'),
      fSelect('from', 'From', 'support@acme.com', ['support@acme.com', 'success@acme.com', 'billing@acme.com'])
    ],
    summary: function (c) { return c.to + ' · ' + c.subject.slice(0, 25); }
  },
  database: {
    label: 'Database', category: 'Action', icon: 'database', color: '#5bc6e8',
    desc: 'Read or write structured data', inputs: 1, outputs: [{ id: 'out', label: '' }],
    docs: 'Reads from or writes to a connected SQL database. Parameterized queries protect against injection. Use transactions when several writes must succeed together.',
    fields: [
      fSelect('operation', 'Operation', 'Insert row', ['Insert row', 'Update row', 'Query rows', 'Delete row']),
      fText('table', 'Table', 'support_tickets', { mono: true }),
      fCode('query', 'Query', 'insert into support_tickets (id, intent, priority, resolution)\nvalues ({{trigger.ticket.id}}, {{ai.output.intent}}, {{trigger.ticket.priority}}, {{approval.status}})'),
      fToggle('transaction', 'Use transaction', true)
    ],
    summary: function (c) { return c.operation + ' · ' + c.table; }
  },
  approval: {
    label: 'Human approval', category: 'Human', icon: 'user-check', color: '#ff9e7a',
    desc: 'Pause for a human decision', inputs: 1, outputs: [{ id: 'approved', label: 'Approve' }, { id: 'rejected', label: 'Reject' }],
    docs: 'Pauses the workflow and asks a person to approve or reject the payload. Every decision, comment, and timestamp is recorded. Use approval nodes for money movement, destructive actions, and anything customer-facing.',
    fields: [
      fSelect('channel', 'Request via', 'Slack', ['Slack', 'Email', 'In-app']),
      fText('approvers', 'Approvers', '#support-leads', { hint: 'Comma-separated people or channels.' }),
      fNumber('timeout', 'Timeout (minutes)', 30, { min: 1, max: 1440 }),
      fTextarea('message', 'Review message', 'An urgent ticket needs a human decision before we reply. Review the AI draft and approve or reject.'),
      fSelect('preview', 'Preview decision', 'approved', ['approved', 'rejected'], { hint: 'Used only by sandbox runs in this preview.' })
    ],
    summary: function (c) { return c.channel + ' · ' + c.approvers + ' · ' + c.timeout + 'm'; }
  },
  code: {
    label: 'Code step', category: 'Utility', icon: 'code', color: '#b1bccd',
    desc: 'Run custom code in isolation', inputs: 1, outputs: [{ id: 'out', label: '' }],
    docs: 'Runs a short, sandboxed script. Secrets are injected at runtime and never logged. Use code steps for precise transformations that are awkward to express visually.',
    fields: [
      fSelect('language', 'Language', 'JavaScript', ['JavaScript', 'Python', 'SQL']),
      fCode('code', 'Code', 'const summary = input.ticket.subject.toUpperCase();\nreturn { summary, processedAt: new Date().toISOString() };'),
      fNumber('timeout', 'Timeout (ms)', 2000, { min: 100, max: 10000 })
    ],
    summary: function (c) { return c.language + ' · isolated sandbox'; }
  },
  delay: {
    label: 'Delay', category: 'Utility', icon: 'clock', color: '#9eabba',
    desc: 'Wait before the next step', inputs: 1, outputs: [{ id: 'out', label: '' }],
    docs: 'Pauses the workflow for a fixed duration. Long delays survive restarts and do not consume worker time. For waits tied to real-world events, use a webhook or approval instead.',
    fields: [
      fNumber('duration', 'Wait for', 5, { min: 1, max: 1440 }),
      fSelect('unit', 'Unit', 'minutes', ['seconds', 'minutes', 'hours'])
    ],
    summary: function (c) { return 'Wait ' + c.duration + ' ' + c.unit; }
  }
};

const NODE_TYPE_KEYS = Object.keys(NODE_TYPES);

function defaultConfig(typeKey) {
  const type = NODE_TYPES[typeKey];
  const config = {};
  if (!type) return config;
  type.fields.forEach(function (f) {
    config[f.key] = deepClone(f.default);
  });
  return config;
}

function makeNode(typeKey, name, x, y, config, id) {
  const type = NODE_TYPES[typeKey];
  return {
    id: id || uid('node'),
    type: typeKey,
    name: name || (type ? type.label : 'Step'),
    x: typeof x === 'number' ? x : 120,
    y: typeof y === 'number' ? y : 180,
    config: Object.assign(defaultConfig(typeKey), config || {}),
    enabled: true,
    status: 'idle',
    duration: null,
    lastOutput: null
  };
}

function normalizeNode(node) {
  if (!node || !NODE_TYPES[node.type]) return null;
  const normalized = makeNode(node.type, node.name, node.x, node.y, node.config, node.id);
  normalized.enabled = node.enabled !== false;
  normalized.status = 'idle';
  normalized.duration = null;
  normalized.lastOutput = null;
  return normalized;
}

function normalizeWorkflow(wf) {
  const src = wf && typeof wf === 'object' ? wf : {};
  const seenNodeIds = new Set();
  const nodes = (Array.isArray(src.nodes) ? src.nodes : []).map(function (raw) {
    const node = normalizeNode(raw);
    if (!node) return null;
    if (seenNodeIds.has(node.id)) node.id = uid('node');
    seenNodeIds.add(node.id);
    return node;
  }).filter(Boolean);
  const nodeMap = new Map(nodes.map(function (n) { return [n.id, n]; }));
  const seenEdgeIds = new Set();
  const seenEdges = new Set();
  const edges = (Array.isArray(src.edges) ? src.edges : [])
    .filter(function (e) {
      if (!e || typeof e !== 'object') return false;
      const from = nodeMap.get(e.from);
      const to = nodeMap.get(e.to);
      if (!from || !to) return false;
      const fromPort = e.fromPort || 'out';
      const toPort = e.toPort || 'in';
      const outputOk = typeOutputs(from.type).some(function (p) { return p.id === fromPort; });
      const inputOk = getInputPorts(to.type).some(function (p) { return p.id === toPort; });
      const signature = [e.from, fromPort, e.to, toPort].join('|');
      if (!outputOk || !inputOk || seenEdges.has(signature)) return false;
      seenEdges.add(signature);
      return true;
    })
    .map(function (e) {
      let id = e.id || uid('edge');
      if (seenEdgeIds.has(id)) id = uid('edge');
      seenEdgeIds.add(id);
      return {
        id: id,
        from: e.from,
        fromPort: e.fromPort || 'out',
        to: e.to,
        toPort: e.toPort || 'in'
      };
    });
  return {
    name: src.name || 'Untitled workflow',
    description: src.description || 'A visual workflow built in Conduit.',
    environment: src.environment === 'Production' ? 'Production' : (src.environment === 'Staging' ? 'Staging' : 'Sandbox'),
    publishedAt: src.publishedAt || null,
    nodes: nodes,
    edges: edges
  };
}

function typeOutputs(typeKey) {
  const type = NODE_TYPES[typeKey];
  return (type && type.outputs) || [{ id: 'out', label: '' }];
}

function typeInputs(typeKey) {
  const type = NODE_TYPES[typeKey];
  return type && typeof type.inputs === 'number' ? type.inputs : 1;
}

function nodeSummary(node) {
  const type = NODE_TYPES[node.type];
  if (!type || !type.summary) return type ? type.desc : '';
  try {
    return type.summary(node.config || {});
  } catch (err) {
    return type.desc || '';
  }
}

function compileWorkflow(def) {
  const idMap = {};
  const nodes = def.nodes.map(function (spec, index) {
    const id = 'n' + (index + 1);
    idMap[spec.key] = id;
    return makeNode(spec.type, spec.name, spec.x, spec.y, spec.config, id);
  });
  const edges = (def.edges || []).map(function (spec, index) {
    return {
      id: 'e' + (index + 1),
      from: idMap[spec.from],
      fromPort: spec.fromPort || 'out',
      to: idMap[spec.to],
      toPort: spec.toPort || 'in'
    };
  });
  return {
    name: def.name,
    description: def.description,
    nodes: nodes,
    edges: edges
  };
}

const TEMPLATE_DEFS = [
  {
    key: 'support',
    name: 'Support triage copilot',
    kicker: 'Support · AI + human',
    description: 'Classify inbound tickets, escalate urgent issues to a human, and send the right reply automatically.',
    outcome: 'Resolve routine tickets in seconds while keeping a human in control of anything urgent.',
    copilot: 'I mapped the ticket lifecycle into one AI triage step, a branch on priority, a human checkpoint for urgent work, and an automatic reply for everything else.',
    nodes: [
      { key: 'webhook', type: 'webhook', name: 'New Zendesk ticket', x: 40, y: 235, config: { method: 'POST', path: '/hooks/zendesk/ticket', auth: 'Signature' } },
      { key: 'llm', type: 'llm', name: 'Triage with Claude', x: 315, y: 235, config: { model: 'Claude Sonnet 4.5', outputFormat: 'Structured JSON', temperature: 0.2, prompt: 'Read the incoming ticket. Extract the intent, sentiment, urgency, and a two-sentence summary. Return structured JSON.' } },
      { key: 'condition', type: 'condition', name: 'Priority check', x: 590, y: 235, config: { variable: 'ticket.priority', operator: 'equals', value: 'urgent', preview: 'true' } },
      { key: 'approval', type: 'approval', name: 'Human approval', x: 865, y: 90, config: { channel: 'Slack', approvers: '#support-leads', timeout: 30, preview: 'approved', message: 'An urgent ticket needs a human decision before we reply. Review the AI draft and approve or reject.' } },
      { key: 'email', type: 'email', name: 'Auto-reply + resolve', x: 865, y: 385, config: { to: '{{ticket.requester.email}}', subject: 'Re: {{ticket.subject}}', body: 'Hi {{ticket.requester.first_name}},\n\nThanks for reaching out. We have resolved the issue and your account is back in good standing.\n\n— The Acme team' } }
    ],
    edges: [
      { from: 'webhook', to: 'llm' },
      { from: 'llm', to: 'condition' },
      { from: 'condition', to: 'approval', fromPort: 'true' },
      { from: 'condition', to: 'email', fromPort: 'false' }
    ]
  },
  {
    key: 'content',
    name: 'Weekly content engine',
    kicker: 'Marketing · Multi-model',
    description: 'Research a topic, draft channel-ready copy, and route the final edit to your content lead.',
    outcome: 'A repeatable publishing pipeline that turns one idea into reviewed, channel-specific copy.',
    copilot: 'I set up a weekday trigger, a research prompt, a writer prompt that produces channel variants, an editorial approval gate, and a publish call.',
    nodes: [
      { key: 'schedule', type: 'schedule', name: 'Weekday content brief', x: 40, y: 235, config: { frequency: 'Weekdays at 09:00', cron: '0 9 * * 1-5', timezone: 'America/New_York' } },
      { key: 'research', type: 'llm', name: 'Research & outline', x: 315, y: 235, config: { model: 'GPT-4.1', prompt: 'Research the assigned topic. Produce a concise outline with three credible sources, a clear point of view, and five key takeaways.' } },
      { key: 'write', type: 'llm', name: 'Write channel variants', x: 590, y: 235, config: { model: 'Claude Sonnet 4.5', prompt: 'Turn the outline into a 900-word newsletter section, a LinkedIn post, and three short social hooks. Match the brand voice guide.' } },
      { key: 'approval', type: 'approval', name: 'Editor approval', x: 865, y: 235, config: { channel: 'Slack', approvers: '#content-review', timeout: 120, preview: 'approved', message: 'The weekly issue is drafted. Review tone, factual claims, and links before publication.' } },
      { key: 'publish', type: 'http', name: 'Publish via Buffer', x: 1140, y: 235, config: { method: 'POST', url: 'https://api.bufferapp.com/1/updates/create.json', headers: '{\n  "Authorization": "Bearer {{secrets.buffer_key}}"\n}', body: '{\n  "text": "{{write.output.linkedin}}",\n  "profile_ids": ["{{secrets.profile_id}}"]\n}' } }
    ],
    edges: [
      { from: 'schedule', to: 'research' },
      { from: 'research', to: 'write' },
      { from: 'write', to: 'approval' },
      { from: 'approval', to: 'publish', fromPort: 'approved' }
    ]
  },
  {
    key: 'invoice',
    name: 'Invoice approval guard',
    kicker: 'Finance · Human-in-the-loop',
    description: 'Extract invoice data, flag large amounts for finance sign-off, and log everything to the ledger.',
    outcome: 'Straight-through processing for small invoices and an auditable human check for big ones.',
    copilot: 'I added structured invoice extraction, a threshold branch at $2,000, a finance approval checkpoint, a ledger write, and a notification path for auto-approved invoices.',
    nodes: [
      { key: 'webhook', type: 'webhook', name: 'Invoice received', x: 40, y: 240, config: { method: 'POST', path: '/hooks/invoices/inbound', auth: 'Signature' } },
      { key: 'extract', type: 'llm', name: 'Extract invoice data', x: 315, y: 240, config: { model: 'Claude Sonnet 4.5', outputFormat: 'Structured JSON', prompt: 'Extract vendor, invoice number, line items, subtotal, tax, total, currency, and due date. Flag any line that does not match the purchase order.' } },
      { key: 'condition', type: 'condition', name: 'Over $2,000?', x: 590, y: 240, config: { variable: 'invoice.total', operator: 'greater than', value: '2000', preview: 'true' } },
      { key: 'approval', type: 'approval', name: 'Finance sign-off', x: 865, y: 95, config: { channel: 'Slack', approvers: '#finance-approvals', timeout: 240, preview: 'approved', message: 'This invoice exceeds the auto-approval threshold. Check the vendor, amount, and PO match before approving.' } },
      { key: 'notify', type: 'email', name: 'Auto-approve & notify', x: 865, y: 390, config: { to: 'ap@acme.com', subject: 'Auto-approved invoice {{invoice.number}}', body: 'Invoice {{invoice.number}} for {{invoice.total}} was auto-approved and queued for payment.' } },
      { key: 'ledger', type: 'database', name: 'Log to ledger', x: 1140, y: 95, config: { operation: 'Insert row', table: 'invoice_ledger', query: 'insert into invoice_ledger (invoice_id, vendor, total, approved_by)\nvalues ({{invoice.number}}, {{invoice.vendor}}, {{invoice.total}}, {{approval.actor}})' } }
    ],
    edges: [
      { from: 'webhook', to: 'extract' },
      { from: 'extract', to: 'condition' },
      { from: 'condition', to: 'approval', fromPort: 'true' },
      { from: 'condition', to: 'notify', fromPort: 'false' },
      { from: 'approval', to: 'ledger', fromPort: 'approved' }
    ]
  },
  {
    key: 'lead',
    name: 'Enterprise lead router',
    kicker: 'Revenue · Enrich + route',
    description: 'Enrich every demo request, score the account, and alert sales when an enterprise lead arrives.',
    outcome: 'Speed-to-lead under a minute, with clean CRM data and instant alerts for high-value accounts.',
    copilot: 'I connected form intake to an enrichment call, an AI lead classifier, an enterprise branch, a Slack alert for sales, and a CRM write for every other lead.',
    nodes: [
      { key: 'form', type: 'form', name: 'Demo request', x: 40, y: 240, config: { formName: 'Request a demo', successMessage: 'Thanks — your demo request is in. We will be in touch today.' } },
      { key: 'enrich', type: 'http', name: 'Enrich with Clearbit', x: 315, y: 240, config: { method: 'GET', url: 'https://company.clearbit.com/v2/companies/find?domain={{form.email_domain}}', headers: '{\n  "Authorization": "Bearer {{secrets.clearbit_key}}"\n}', body: '' } },
      { key: 'classify', type: 'classifier', name: 'Score the lead', x: 590, y: 240, config: { model: 'GPT-4.1 mini', categories: 'enterprise, mid-market, smb', instructions: 'Use employee count, revenue, industry, and the request notes. Enterprise means 1,000+ employees or a top-500 account.' } },
      { key: 'condition', type: 'condition', name: 'Enterprise lead?', x: 865, y: 240, config: { variable: 'lead.segment', operator: 'equals', value: 'enterprise', preview: 'true' } },
      { key: 'slack', type: 'slack', name: 'Alert sales', x: 1140, y: 100, config: { channel: '#sales-enterprise', message: 'New enterprise demo request: {{form.company}} · {{form.name}} · score {{classify.confidence}}' } },
      { key: 'crm', type: 'database', name: 'Create CRM contact', x: 1140, y: 390, config: { operation: 'Insert row', table: 'crm_contacts', query: 'insert into crm_contacts (name, email, company, segment, source)\nvalues ({{form.name}}, {{form.email}}, {{form.company}}, {{classify.label}}, "demo")' } }
    ],
    edges: [
      { from: 'form', to: 'enrich' },
      { from: 'enrich', to: 'classify' },
      { from: 'classify', to: 'condition' },
      { from: 'condition', to: 'slack', fromPort: 'true' },
      { from: 'condition', to: 'crm', fromPort: 'false' }
    ]
  },
  {
    key: 'incident',
    name: 'Incident commander',
    kicker: 'Engineering · Escalation',
    description: 'Assess alert severity, page the right responders, and open an incident channel automatically.',
    outcome: 'Faster, calmer incident response with a human gate for customer-facing outages.',
    copilot: 'I turned your alerting flow into a severity classifier with a P1 branch, an on-call approval gate, a Slack incident channel, and a status-page update for lower-severity alerts.',
    nodes: [
      { key: 'webhook', type: 'webhook', name: 'Alert from Datadog', x: 40, y: 240, config: { method: 'POST', path: '/hooks/datadog/alert', auth: 'Signature' } },
      { key: 'classify', type: 'classifier', name: 'Assess severity', x: 315, y: 240, config: { model: 'Claude Haiku 4', categories: 'p1, p2, p3', instructions: 'P1 means full outage, data loss, or a security event. P2 is major degradation. P3 is minor.' } },
      { key: 'condition', type: 'condition', name: 'P1 incident?', x: 590, y: 240, config: { variable: 'classify.label', operator: 'equals', value: 'p1', preview: 'true' } },
      { key: 'approval', type: 'approval', name: 'On-call approval', x: 865, y: 95, config: { channel: 'Slack', approvers: '@on-call', timeout: 10, preview: 'approved', message: 'A P1 incident is suspected. Confirm severity before we page the full response team and update the status page.' } },
      { key: 'page', type: 'slack', name: 'Page incident channel', x: 1140, y: 95, config: { channel: '#incident-bridge', message: 'P1 declared: {{trigger.alert.title}}. Bridge open. Incident commander: {{approval.actor}}' } },
      { key: 'status', type: 'http', name: 'Update status page', x: 865, y: 390, config: { method: 'POST', url: 'https://api.statuspage.io/v1/pages/{{secrets.page_id}}/incidents', headers: '{\n  "Authorization": "OAuth {{secrets.status_key}}"\n}', body: '{\n  "incident": {\n    "name": "{{trigger.alert.title}}",\n    "status": "investigating"\n  }\n}' } }
    ],
    edges: [
      { from: 'webhook', to: 'classify' },
      { from: 'classify', to: 'condition' },
      { from: 'condition', to: 'approval', fromPort: 'true' },
      { from: 'approval', to: 'page', fromPort: 'approved' },
      { from: 'condition', to: 'status', fromPort: 'false' }
    ]
  },
  {
    key: 'router',
    hidden: true,
    name: 'AI request router',
    kicker: 'Copilot blueprint',
    description: 'Understand any incoming request, decide whether a human is needed, and route to resolution.',
    outcome: 'A general-purpose intake flow you can adapt to any team.',
    copilot: 'I built a general-purpose intake router: an AI understanding step, a human-review branch, an approval checkpoint for sensitive work, an automated resolution call, and a reply path.',
    nodes: [
      { key: 'webhook', type: 'webhook', name: 'Incoming request', x: 40, y: 240, config: { method: 'POST', path: '/hooks/requests', auth: 'Signature' } },
      { key: 'llm', type: 'llm', name: 'Understand request', x: 315, y: 240, config: { model: 'Claude Sonnet 4.5', prompt: 'Understand the request. Identify the requester’s goal, missing information, risk level, and a recommended next action. Return structured JSON.' } },
      { key: 'condition', type: 'condition', name: 'Needs human review?', x: 590, y: 240, config: { variable: 'request.risk', operator: 'equals', value: 'high', preview: 'true' } },
      { key: 'approval', type: 'approval', name: 'Human sign-off', x: 865, y: 95, config: { channel: 'In-app', approvers: 'Workspace admins', timeout: 60, preview: 'approved', message: 'This request carries elevated risk. Review the AI recommendation before we take action.' } },
      { key: 'resolve', type: 'http', name: 'Resolve & log', x: 1140, y: 95, config: { method: 'POST', url: 'https://api.acme.com/v1/requests/resolve', headers: '{\n  "Authorization": "Bearer {{secrets.api_key}}"\n}', body: '{\n  "request_id": "{{trigger.request.id}}",\n  "action": "{{llm.output.recommendation}}",\n  "approved_by": "{{approval.actor}}"\n}' } },
      { key: 'reply', type: 'email', name: 'Reply with answer', x: 865, y: 390, config: { to: '{{trigger.request.email}}', subject: 'Update on your request', body: 'Hi {{trigger.request.first_name}},\n\n{{llm.output.answer}}\n\nIf you need anything else, just reply to this email.' } }
    ],
    edges: [
      { from: 'webhook', to: 'llm' },
      { from: 'llm', to: 'condition' },
      { from: 'condition', to: 'approval', fromPort: 'true' },
      { from: 'condition', to: 'reply', fromPort: 'false' },
      { from: 'approval', to: 'resolve', fromPort: 'approved' }
    ]
  }
];

function getTemplateDef(key) {
  return TEMPLATE_DEFS.find(function (t) { return t.key === key; }) || null;
}

function templateWorkflow(def) {
  const wf = compileWorkflow(def);
  wf.templateKey = def.key;
  return wf;
}

function createDefaultWorkflow() {
  return templateWorkflow(getTemplateDef('support'));
}

function generateWorkflowFromPrompt(prompt) {
  const text = String(prompt || '').toLowerCase();
  let key = 'router';
  if (/(invoice|billing|payment|expense|finance|receipt)/.test(text)) key = 'invoice';
  else if (/(incident|outage|alert|on-call|pager|severity|datadog)/.test(text)) key = 'incident';
  else if (/(content|blog|social|newsletter|marketing|linkedin|copy)/.test(text)) key = 'content';
  else if (/(lead|demo|sales|crm|prospect|enrich)/.test(text)) key = 'lead';
  else if (/(support|ticket|zendesk|customer|helpdesk|triage)/.test(text)) key = 'support';

  const def = getTemplateDef(key);
  const wf = templateWorkflow(def);
  const trimmed = String(prompt || '').trim().replace(/\s+/g, ' ');
  if (trimmed) {
    wf.description = 'Generated from: “' + trimmed.slice(0, 180) + '”';
  }
  return { workflow: wf, def: def, explanation: def.copilot, matched: key !== 'router' };
}

const RUN_SEED_OFFSETS = [7 * 60000, 42 * 60000, 3 * 3600000, 26 * 3600000];

function seedRunHistory() {
  const now = Date.now();
  const makeLog = function (name, status, message, duration, type) {
    return { id: uid('log'), name: name, status: status, message: message, duration: duration, type: type || 'node', time: '0.0s' };
  };
  return [
    {
      id: 'run_seed_1', status: 'success', duration: 3.8, startedAt: new Date(now - RUN_SEED_OFFSETS[0]).toISOString(),
      workflow: 'Support triage copilot', trigger: 'New Zendesk ticket', environment: 'Production',
      logs: [
        { id: uid('log'), name: 'Run started', status: 'success', message: 'Simulated runtime · 5 steps planned', duration: null, type: 'system', time: '0.0s' },
        makeLog('New Zendesk ticket', 'success', 'POST /hooks/zendesk/ticket · 200 OK', 0.2),
        makeLog('Triage with Claude', 'success', 'Intent: billing · urgency: normal · 96% confidence', 1.6, 'AI'),
        makeLog('Priority check', 'success', 'ticket.priority equals urgent → false', 0.1),
        makeLog('Human approval', 'skipped', 'Branch not selected on this path', null, 'Human'),
        makeLog('Auto-reply + resolve', 'success', 'Delivered to jamie@northwind.co · ticket resolved', 1.1),
        { id: uid('log'), name: 'Run completed', status: 'success', message: '3.8s total · 1 AI step · no errors', duration: null, type: 'system', time: '3.8s' }
      ]
    },
    {
      id: 'run_seed_2', status: 'success', duration: 4.6, startedAt: new Date(now - RUN_SEED_OFFSETS[1]).toISOString(),
      workflow: 'Support triage copilot', trigger: 'New Zendesk ticket', environment: 'Production',
      logs: [
        { id: uid('log'), name: 'Run started', status: 'success', message: 'Simulated runtime · 5 steps planned', duration: null, type: 'system', time: '0.0s' },
        makeLog('New Zendesk ticket', 'success', 'POST /hooks/zendesk/ticket · 200 OK', 0.3),
        makeLog('Triage with Claude', 'success', 'Intent: account access · urgency: urgent · 98% confidence', 1.7, 'AI'),
        makeLog('Priority check', 'success', 'ticket.priority equals urgent → true', 0.1),
        makeLog('Human approval', 'success', 'Approved by @maya in 31s · “Looks good, send it.”', 0.7, 'Human'),
        makeLog('Auto-reply + resolve', 'skipped', 'Branch not selected on this path', null),
        { id: uid('log'), name: 'Run completed', status: 'success', message: '4.6s total · 1 AI step · human approved', duration: null, type: 'system', time: '4.6s' }
      ]
    },
    {
      id: 'run_seed_3', status: 'error', duration: 2.4, startedAt: new Date(now - RUN_SEED_OFFSETS[2]).toISOString(),
      workflow: 'Support triage copilot', trigger: 'New Zendesk ticket', environment: 'Production',
      logs: [
        { id: uid('log'), name: 'Run started', status: 'success', message: 'Simulated runtime · 5 steps planned', duration: null, type: 'system', time: '0.0s' },
        makeLog('New Zendesk ticket', 'success', 'POST /hooks/zendesk/ticket · 200 OK', 0.2),
        makeLog('Triage with Claude', 'success', 'Intent: billing · urgency: normal · 94% confidence', 1.5, 'AI'),
        makeLog('Priority check', 'success', 'ticket.priority equals urgent → false', 0.1),
        makeLog('Auto-reply + resolve', 'error', 'Mailbox unavailable · retry limit reached (SMTP 421)', 0.6),
        { id: uid('log'), name: 'Run failed', status: 'error', message: 'Action required · reconnect the email provider', duration: null, type: 'system', time: '2.4s' }
      ]
    },
    {
      id: 'run_seed_4', status: 'success', duration: 3.2, startedAt: new Date(now - RUN_SEED_OFFSETS[3]).toISOString(),
      workflow: 'Support triage copilot', trigger: 'New Zendesk ticket', environment: 'Staging',
      logs: [
        { id: uid('log'), name: 'Run started', status: 'success', message: 'Simulated runtime · 5 steps planned', duration: null, type: 'system', time: '0.0s' },
        makeLog('New Zendesk ticket', 'success', 'POST /hooks/zendesk/ticket · 200 OK', 0.2),
        makeLog('Triage with Claude', 'success', 'Intent: product question · urgency: normal · 91% confidence', 1.4, 'AI'),
        makeLog('Priority check', 'success', 'ticket.priority equals urgent → false', 0.1),
        makeLog('Auto-reply + resolve', 'success', 'Delivered to sam@acme.io · ticket resolved', 1.0),
        { id: uid('log'), name: 'Run completed', status: 'success', message: '3.2s total · 1 AI step · no errors', duration: null, type: 'system', time: '3.2s' }
      ]
    }
  ];
}