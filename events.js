/* Conduit — interaction wiring for the canvas, panels, dialogs, and keyboard. */

function updateUndoAvailability() {
  const undoBtn = document.getElementById('undoBtn');
  const redoBtn = document.getElementById('redoBtn');
  if (undoBtn) undoBtn.disabled = appState.undoStack.length === 0;
  if (redoBtn) redoBtn.disabled = appState.redoStack.length === 0;
}

function loadTemplate(key) {
  const def = getTemplateDef(key);
  if (!def) return;
  if (isRunLocked('loading a template')) return;
  recordUndo();
  applyWorkflowData(templateWorkflow(def), { fit: true });
  saveVersion('Template: ' + def.name, 'import', true);
  revealCanvas();
  showToast('Template loaded — “' + def.name + '”', 'success', 2600);
}

function handleDataAction(action, target, event) {
  if (!action) return;
  switch (action) {
    case 'open-copilot':
      openCopilot();
      break;
    case 'submit-copilot':
      submitCopilotPrompt();
      break;
    case 'apply-copilot':
      applyCopilotBlueprint();
      break;
    case 'retry-copilot':
      renderCopilotHome(appState.copilot.prompt || '');
      break;
    case 'add-webhook':
      addNode('webhook');
      break;
    case 'show-help':
      openHelp();
      break;
    case 'validate-workflow': {
      const validation = validateWorkflow();
      if (validation.errors.length) showToast(validation.errors[0].message, 'error', 3200);
      else if (validation.warnings.length) showToast(validation.warnings[0].message, 'warning', 3200);
      else showToast('All checks passed · every step is connected and reachable', 'success', 2600);
      break;
    }
    case 'view-runs':
      setView('runs');
      break;
    case 'run-now':
      setView('builder');
      runWorkflow();
      break;
    case 'close-inspector':
      clearSelection();
      break;
    case 'test-node': {
      const node = getSelectedNode();
      if (node) testNode(node.id);
      break;
    }
    case 'delete-edge':
      if (appState.selectedEdgeId) deleteEdge(appState.selectedEdgeId);
      break;
    case 'save-version-now':
      saveVersion('Manual save', 'manual');
      if (appState.modalOpen) openVersionHistory();
      break;
    case 'copy-output': {
      const run = displayedRun();
      if (!run || !run.output) { showToast('No output to copy yet', 'warning'); break; }
      copyText(JSON.stringify(run.output, null, 2)).then(function (ok) {
        showToast(ok ? 'Run output copied' : 'Could not access the clipboard', ok ? 'success' : 'error', 1900);
      });
      break;
    }
    default:
      break;
  }
}

function bindDelegatedEvents() {
  document.addEventListener('click', function (event) {
    const actionEl = event.target.closest('[data-action]');
    if (actionEl && !actionEl.disabled) {
      event.preventDefault();
      handleDataAction(actionEl.getAttribute('data-action'), actionEl, event);
      return;
    }

    const railBtn = event.target.closest('.rail-btn[data-view]');
    if (railBtn) {
      setView(railBtn.getAttribute('data-view'));
      return;
    }

    const libItem = event.target.closest('[data-node-type]');
    if (libItem) {
      if (appState.libraryDragAt && Date.now() - appState.libraryDragAt < 400) return;
      addNode(libItem.getAttribute('data-node-type'));
      return;
    }

    const templateCard = event.target.closest('[data-template]');
    if (templateCard) {
      loadTemplate(templateCard.getAttribute('data-template'));
      return;
    }

    const runRow = event.target.closest('[data-run-id]');
    if (runRow) {
      const id = runRow.getAttribute('data-run-id');
      const record = appState.runHistory.find(function (r) { return r.id === id; });
      if (record) {
        appState.viewingRunId = id;
        appState.selectedRunId = id;
        appState.consoleTab = 'trace';
        if (typeof closeSideOverlay === 'function') closeSideOverlay();
        openConsole();
        renderConsole();
        showToast('Loaded run from ' + relativeTime(record.startedAt), 'info', 1800);
      }
      return;
    }

    const consoleTab = event.target.closest('[data-console-tab]');
    if (consoleTab) {
      appState.consoleTab = consoleTab.getAttribute('data-console-tab');
      renderConsole();
      return;
    }

    const inspectTab = event.target.closest('[data-inspect-tab]');
    if (inspectTab) {
      appState.inspectorTab = inspectTab.getAttribute('data-inspect-tab');
      renderInspector();
      return;
    }

    const nodeMenu = event.target.closest('[data-node-menu]');
    if (nodeMenu) {
      event.stopPropagation();
      const rect = nodeMenu.getBoundingClientRect();
      openNodeMenu(nodeMenu.getAttribute('data-node-menu'), rect.right - 4, rect.bottom + 4);
      return;
    }

    const edgeEl = event.target.closest('[data-edge-id]');
    if (edgeEl) {
      setSelectedEdge(edgeEl.getAttribute('data-edge-id'));
    }
  });

  document.addEventListener('pointerdown', function (event) {
    if (!elements.contextMenu || elements.contextMenu.hidden) return;
    if (!elements.contextMenu.contains(event.target)) hideContextMenu();
  }, true);
}

function bindStaticControls() {
  if (elements.mobileMenuBtn) elements.mobileMenuBtn.addEventListener('click', openCommandPalette);
  if (elements.sidePanelBtn) elements.sidePanelBtn.addEventListener('click', function () {
    if (window.innerWidth <= 1050) toggleSideOverlay();
    else togglePanelCollapse();
  });
  if (elements.themeBtn) elements.themeBtn.addEventListener('click', toggleTheme);
  if (elements.runBtn) elements.runBtn.addEventListener('click', runWorkflow);
  if (elements.helpBtn) elements.helpBtn.addEventListener('click', openHelp);
  if (elements.brandHome) elements.brandHome.addEventListener('click', function (event) {
    event.preventDefault();
    if (typeof revealCanvas === 'function') revealCanvas();
    fitView(true);
  });
  if (elements.historyBtn) elements.historyBtn.addEventListener('click', openVersionHistory);
  if (elements.shareBtn) elements.shareBtn.addEventListener('click', shareWorkflow);
  if (elements.publishBtn) elements.publishBtn.addEventListener('click', openPublishModal);
  if (elements.workspaceBtn) elements.workspaceBtn.addEventListener('click', function (event) {
    const rect = elements.workspaceBtn.getBoundingClientRect();
    showContextMenu([
      { label: 'Acme Ops', icon: 'check', action: function () { showToast('Already viewing Acme Ops', 'info', 1500); } },
      { label: 'Personal sandbox', icon: 'user', action: function () { showToast('Workspace switching is local to this demo', 'info', 2200); } },
      { sep: true },
      { label: 'Create workspace', icon: 'plus', action: function () { showToast('Workspace creation is simulated in this local build', 'info', 2400); } }
    ], rect.left, rect.bottom + 8, 'Workspace');
  });
  if (elements.docMenuBtn) elements.docMenuBtn.addEventListener('click', function (event) {
    event.stopPropagation();
    openDocMenu();
  });
  if (elements.panelCollapseBtn) elements.panelCollapseBtn.addEventListener('click', function () {
    if (window.innerWidth <= 1050) closeSideOverlay();
    else togglePanelCollapse();
  });
  if (elements.zoomOutBtn) elements.zoomOutBtn.addEventListener('click', function () { zoomBy(0.85); updateMinimap(); });
  if (elements.zoomInBtn) elements.zoomInBtn.addEventListener('click', function () { zoomBy(1.18); updateMinimap(); });
  if (elements.zoomReadout) elements.zoomReadout.addEventListener('click', function () { resetZoom(); updateMinimap(); });
  if (elements.fitBtn) elements.fitBtn.addEventListener('click', function () { fitView(true); });
  if (elements.autoLayoutBtn) elements.autoLayoutBtn.addEventListener('click', autoLayout);

  if (elements.workflowName) {
    elements.workflowName.addEventListener('input', function () {
      appState.workflow.name = elements.workflowName.value;
      syncTopbar();
      const h2 = elements.inspector ? elements.inspector.querySelector('.inspect-head-copy h2') : null;
      if (h2 && !appState.selectedNodeId && !appState.selectedEdgeId) h2.textContent = appState.workflow.name;
      scheduleSave();
    });
    elements.workflowName.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') { event.preventDefault(); elements.workflowName.blur(); }
    });
    elements.workflowName.addEventListener('blur', function () {
      if (!elements.workflowName.value.trim()) {
        appState.workflow.name = 'Untitled workflow';
        elements.workflowName.value = appState.workflow.name;
        syncTopbar();
        scheduleSave();
      }
    });
  }

  if (elements.consoleHead) {
    elements.consoleHead.addEventListener('click', function (event) {
      if (event.target.closest('#clearRunBtn') || event.target.closest('button:not(#consoleChevron)')) return;
      toggleConsole();
    });
    elements.consoleHead.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleConsole();
      }
    });
  }
  if (elements.clearRunBtn) {
    elements.clearRunBtn.addEventListener('click', function (event) {
      event.stopPropagation();
      if (appState.run.status === 'running') stopRun();
      appState.viewingRunId = null;
      appState.selectedRunId = null;
      resetExecution(true);
      showToast('Execution panel cleared', 'info', 1600);
    });
  }

  if (elements.sideContent) {
    elements.sideContent.addEventListener('input', function (event) {
      if (event.target.id !== 'nodeSearch') return;
      appState.nodeQuery = event.target.value;
      const query = appState.nodeQuery.trim().toLowerCase();
      const groups = Object.keys(CATEGORY_META).sort(function (a, b) { return CATEGORY_META[a].order - CATEGORY_META[b].order; })
        .map(function (cat) { return nodeGroupHtml(cat, query); }).filter(Boolean).join('');
      const host = document.getElementById('nodeGroups');
      if (host) host.innerHTML = groups || '<div class="no-results"><strong>No building blocks found</strong>Try a different search or ask Copilot.</div>';
    });
    elements.sideContent.addEventListener('dragstart', function (event) {
      const item = event.target.closest('[data-node-type]');
      if (!item) return;
      event.dataTransfer.effectAllowed = 'copy';
      event.dataTransfer.setData('text/plain', item.getAttribute('data-node-type'));
      appState.libraryDragAt = Date.now();
      item.classList.add('is-dragging');
    });
    elements.sideContent.addEventListener('dragend', function (event) {
      const item = event.target.closest('[data-node-type]');
      if (item) item.classList.remove('is-dragging');
      appState.libraryDragAt = Date.now();
    });
  }

  if (elements.minimap) {
    elements.minimap.addEventListener('pointerdown', function (event) { event.stopPropagation(); });
    elements.minimap.addEventListener('click', function (event) {
      const svg = elements.minimap;
      const point = svg.createSVGPoint();
      point.x = event.clientX;
      point.y = event.clientY;
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const world = point.matrixTransform(ctm.inverse());
      appState.pan.x = elements.canvas.clientWidth / 2 - world.x * appState.zoom;
      appState.pan.y = elements.canvas.clientHeight / 2 - world.y * appState.zoom;
      applyTransform();
      updateMinimap();
    });
  }

  window.addEventListener('resize', function () {
    if (window.innerWidth > 1050) closeSideOverlay();
    hideContextMenu();
    updateMinimap();
  });
  window.addEventListener('beforeunload', function () { persistWorkspace(); });
  window.addEventListener('pagehide', function () { persistWorkspace(); });
}

function beginFieldEdit() {
  if (appState.editSnapshot) {
    recordUndo(appState.editSnapshot);
    appState.editSnapshot = null;
  }
}

function bindInspectorEvents() {
  if (!elements.inspector) return;
  elements.inspector.addEventListener('focusin', function (event) {
    if (event.target.closest('[data-field],[data-node-name],[data-overview-desc]')) {
      appState.editSnapshot = snapshot();
    }
  });
  elements.inspector.addEventListener('input', function (event) {
    const node = getSelectedNode();
    const nameInput = event.target.closest('[data-node-name]');
    if (nameInput && node) {
      beginFieldEdit();
      const value = nameInput.value.trim();
      if (value) node.name = value;
      const title = elements.inspector.querySelector('.inspect-node-meta h2');
      if (title) title.textContent = node.name;
      updateNodeVisual(node);
      scheduleSave();
      return;
    }
    const field = event.target.closest('[data-field]');
    if (field && node) {
      beginFieldEdit();
      const key = field.getAttribute('data-field');
      const kind = field.getAttribute('data-field-type');
      let value;
      if (kind === 'toggle') value = field.checked;
      else if (kind === 'range' || kind === 'number') {
        value = Number(field.value);
        if (Number.isNaN(value)) value = 0;
      } else value = field.value;
      node.config[key] = value;
      if (kind === 'range') {
        const out = elements.inspector.querySelector('#range-' + key);
        if (out) out.textContent = value;
      }
      updateNodeVisual(node);
      scheduleSave();
      return;
    }
    const desc = event.target.closest('[data-overview-desc]');
    if (desc) {
      beginFieldEdit();
      appState.workflow.description = desc.value;
      scheduleSave();
    }
  });
  elements.inspector.addEventListener('change', function (event) {
    const enabled = event.target.closest('[data-node-enabled]');
    if (enabled) {
      const node = getSelectedNode();
      if (!node) return;
      if (isRunLocked('changing this step')) { enabled.checked = node.enabled !== false; return; }
      recordUndo();
      node.enabled = enabled.checked;
      refreshAfterMutation();
      showToast('“' + node.name + '” ' + (node.enabled ? 'enabled' : 'disabled'), 'info', 1700);
      return;
    }
  });
  elements.inspector.addEventListener('focusout', function (event) {
    const nameInput = event.target.closest('[data-node-name]');
    if (!nameInput) return;
    const node = getSelectedNode();
    if (node && !nameInput.value.trim()) nameInput.value = node.name;
  });
}

function startConnection(nodeId, portId, event) {
  const node = getNode(nodeId);
  if (!node) return;
  const start = portCenter(node, 'out', portId);
  appState.connection = { fromId: nodeId, fromPort: portId, start: { x: start.x, y: start.y }, current: { x: start.x, y: start.y }, target: null };
  if (elements.canvas) elements.canvas.classList.add('is-connecting');
  if (elements.ghostEdge) {
    elements.ghostEdge.style.opacity = '0.85';
    elements.ghostEdge.setAttribute('d', bezierPath(start, start));
  }
  event.preventDefault();
  event.stopPropagation();
}

function clearConnectionHighlight() {
  if (!elements.nodeLayer) return;
  $$('.node.is-drop-target', elements.nodeLayer).forEach(function (el) { el.classList.remove('is-drop-target'); });
}

function updateConnectionDrag(event) {
  const connection = appState.connection;
  if (!connection) return;
  const world = screenToWorld(event.clientX, event.clientY);
  let end = world;
  connection.target = null;
  clearConnectionHighlight();
  const overPort = document.elementFromPoint(event.clientX, event.clientY);
  const portEl = overPort ? overPort.closest('.port.in') : null;
  if (portEl) {
    const nodeEl = portEl.closest('.node');
    const targetId = nodeEl ? nodeEl.getAttribute('data-node-id') : null;
    if (targetId && targetId !== connection.fromId) {
      const targetNode = getNode(targetId);
      if (targetNode) {
        const center = portCenter(targetNode, 'in', portEl.getAttribute('data-port'));
        end = center;
        connection.target = { nodeId: targetId, portId: portEl.getAttribute('data-port') };
        if (nodeEl) nodeEl.classList.add('is-drop-target');
      }
    }
  }
  connection.current = { x: world.x, y: world.y };
  if (elements.ghostEdge) elements.ghostEdge.setAttribute('d', bezierPath(connection.start, end));
}

function finishConnection() {
  const connection = appState.connection;
  if (!connection) return;
  const target = connection.target;
  cancelConnection();
  if (target) {
    const result = connectNodes(connection.fromId, connection.fromPort, target.nodeId, target.portId);
    if (!result.ok) showToast(result.error, 'error', 2400);
    else if (!result.unchanged) showToast('Connection added', 'success', 1500);
  }
}

function cancelConnection() {
  appState.connection = null;
  clearConnectionHighlight();
  if (elements.canvas) elements.canvas.classList.remove('is-connecting');
  if (elements.ghostEdge) {
    elements.ghostEdge.setAttribute('d', '');
    elements.ghostEdge.style.opacity = '';
  }
}

function onNodePointerDown(event) {
  if (event.button !== 0) return;
  const nodeEl = event.target.closest('.node');
  if (!nodeEl) return;
  const nodeId = nodeEl.getAttribute('data-node-id');
  const node = getNode(nodeId);
  if (!node) return;
  if (isSideOverlayOpen()) closeSideOverlay();

  const port = event.target.closest('.port.out');
  if (port) {
    startConnection(nodeId, port.getAttribute('data-port'), event);
    return;
  }
  if (event.target.closest('.node-menu')) return;

  event.preventDefault();
  event.stopPropagation();
  hideContextMenu();
  const mobileTap = window.innerWidth <= 820;
  if (!mobileTap && appState.selectedNodeId !== nodeId) setSelectedNode(nodeId);
  const fresh = elements.nodeLayer.querySelector('.node[data-node-id="' + nodeId + '"]');
  appState.drag = {
    id: nodeId,
    startX: event.clientX,
    startY: event.clientY,
    nodeX: node.x,
    nodeY: node.y,
    x: node.x,
    y: node.y,
    snapshot: snapshot(),
    moved: false,
    recorded: false,
    deferredSelect: mobileTap,
    element: fresh
  };
}

function onCanvasPointerDown(event) {
  if (event.button !== 0 && event.button !== 1) return;
  if (isSideOverlayOpen()) closeSideOverlay();
  if (event.target.closest('.node, .console-dock, .canvas-tools, .minimap, .canvas-empty, .edge-group')) return;
  hideContextMenu();
  appState.panning = {
    startX: event.clientX,
    startY: event.clientY,
    panX: appState.pan.x,
    panY: appState.pan.y,
    moved: false,
    clearOnUp: !event.target.closest('button, a, input, textarea, select')
  };
  elements.canvas.classList.add('is-panning');
  if (event.button === 1) event.preventDefault();
}

function onWindowPointerMove(event) {
  if (appState.drag) {
    const dx = (event.clientX - appState.drag.startX) / appState.zoom;
    const dy = (event.clientY - appState.drag.startY) / appState.zoom;
    if (!appState.drag.moved && (Math.abs(dx) > 2.5 || Math.abs(dy) > 2.5)) {
      appState.drag.moved = true;
      if (!appState.drag.recorded) {
        recordUndo(appState.drag.snapshot);
        appState.drag.recorded = true;
      }
      if (appState.drag.element) appState.drag.element.classList.add('is-dragging');
    }
    if (appState.drag.moved) {
      const node = getNode(appState.drag.id);
      if (node) {
        node.x = Math.round(appState.drag.nodeX + dx);
        node.y = Math.round(appState.drag.nodeY + dy);
        if (appState.drag.element) {
          appState.drag.element.style.left = node.x + 'px';
          appState.drag.element.style.top = node.y + 'px';
        }
        renderEdges();
        updateMinimap();
      }
    }
    return;
  }
  if (appState.connection) {
    updateConnectionDrag(event);
    return;
  }
  if (appState.panning) {
    const dx = event.clientX - appState.panning.startX;
    const dy = event.clientY - appState.panning.startY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) appState.panning.moved = true;
    appState.pan.x = appState.panning.panX + dx;
    appState.pan.y = appState.panning.panY + dy;
    applyTransform();
    updateMinimap();
  }
}

function onWindowPointerUp(event) {
  if (appState.drag) {
    const drag = appState.drag;
    const moved = drag.moved;
    if (drag.element) drag.element.classList.remove('is-dragging');
    appState.drag = null;
    if (moved) {
      scheduleSave();
      updateMinimap();
    } else if (drag.deferredSelect) {
      setSelectedNode(drag.id);
    }
  }
  if (appState.connection) {
    if (event) updateConnectionDrag(event);
    finishConnection();
  }
  if (appState.panning) {
    const wasClick = !appState.panning.moved && appState.panning.clearOnUp;
    appState.panning = null;
    elements.canvas.classList.remove('is-panning');
    if (wasClick) clearSelection();
  }
}

function bindCanvasEvents() {
  if (elements.nodeLayer) {
    elements.nodeLayer.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (event.target.closest('.node-menu')) return;
      const nodeEl = event.target.closest('.node[data-node-id]');
      if (!nodeEl) return;
      event.preventDefault();
      setSelectedNode(nodeEl.getAttribute('data-node-id'));
    });
    elements.nodeLayer.addEventListener('pointerdown', onNodePointerDown);
    elements.nodeLayer.addEventListener('dblclick', function (event) {
      const nodeEl = event.target.closest('.node');
      if (!nodeEl || event.target.closest('.node-menu')) return;
      const id = nodeEl.getAttribute('data-node-id');
      appState.inspectorTab = 'configure';
      setSelectedNode(id);
    });
    elements.nodeLayer.addEventListener('contextmenu', function (event) {
      const nodeEl = event.target.closest('.node');
      if (!nodeEl) return;
      event.preventDefault();
      event.stopPropagation();
      openNodeMenu(nodeEl.getAttribute('data-node-id'), event.clientX, event.clientY);
    });
  }
  if (elements.canvas) {
    elements.canvas.addEventListener('pointerdown', onCanvasPointerDown);
    elements.canvas.addEventListener('contextmenu', function (event) {
      if (event.target.closest('.node, .edge-group, .console-dock, .canvas-tools, .minimap, .canvas-empty button')) return;
      event.preventDefault();
      openCanvasMenu(event.clientX, event.clientY);
    });
    elements.canvas.addEventListener('wheel', function (event) {
      if (event.target.closest('.console-dock, .minimap')) return;
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0013);
      zoomAt(event.clientX, event.clientY, factor);
      updateMinimap();
    }, { passive: false });
    elements.canvas.addEventListener('dragover', function (event) {
      if (!event.dataTransfer.types || Array.prototype.indexOf.call(event.dataTransfer.types, 'text/plain') < 0) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      elements.canvas.classList.add('is-drop-active');
    });
    elements.canvas.addEventListener('dragleave', function (event) {
      if (event.relatedTarget && elements.canvas.contains(event.relatedTarget)) return;
      elements.canvas.classList.remove('is-drop-active');
    });
    elements.canvas.addEventListener('drop', function (event) {
      event.preventDefault();
      elements.canvas.classList.remove('is-drop-active');
      const type = event.dataTransfer.getData('text/plain');
      if (!NODE_TYPES[type]) return;
      const world = screenToWorld(event.clientX, event.clientY);
      addNode(type, world);
      appState.libraryDragAt = Date.now();
    });
  }
  if (elements.edgeGroup) {
    elements.edgeGroup.addEventListener('click', function (event) {
      const group = event.target.closest('[data-edge-id]');
      if (!group) return;
      setSelectedEdge(group.getAttribute('data-edge-id'));
    });
    elements.edgeGroup.addEventListener('contextmenu', function (event) {
      const group = event.target.closest('[data-edge-id]');
      if (!group) return;
      event.preventDefault();
      event.stopPropagation();
      const edgeId = group.getAttribute('data-edge-id');
      showContextMenu([
        { label: 'Inspect connection', icon: 'eye', action: function () { setSelectedEdge(edgeId); } },
        { sep: true },
        { label: 'Remove connection', icon: 'trash', danger: true, action: function () { deleteEdge(edgeId); } }
      ], event.clientX, event.clientY, 'Connection');
    });
  }
  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointercancel', onWindowPointerUp);
}

function isEditableTarget(target) {
  if (!target || !target.tagName) return false;
  const tag = target.tagName.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
}

function onKeyDown(event) {
  const key = event.key;
  const mod = event.metaKey || event.ctrlKey;
  const lower = key.toLowerCase();

  if (appState.modalOpen) {
    if (key === 'Tab') {
      const focusables = $$('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', elements.modalRoot).filter(function (el) {
        return Boolean(el.offsetWidth || el.offsetHeight || el.getClientRects().length);
      });
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement;
      if (!elements.modalRoot.contains(active)) {
        event.preventDefault();
        first.focus();
      } else if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
      return;
    }
    if (key === 'Escape') {
      event.preventDefault();
      closeModal();
    } else if (mod && lower === 'k') {
      event.preventDefault();
      const isCommand = Boolean(elements.modalRoot.querySelector('.command-modal'));
      closeModal();
      if (!isCommand) setTimeout(openCommandPalette, 10);
    }
    return;
  }

  if (key === 'Escape') {
    if (elements.contextMenu && !elements.contextMenu.hidden) {
      event.preventDefault();
      hideContextMenu();
    } else if (appState.connection) {
      event.preventDefault();
      cancelConnection();
    } else if (appState.selectedNodeId || appState.selectedEdgeId) {
      event.preventDefault();
      clearSelection();
    } else if (isSideOverlayOpen()) {
      event.preventDefault();
      closeSideOverlay();
    } else if (appState.consoleOpen) {
      event.preventDefault();
      closeConsole();
    }
    return;
  }

  if (mod && lower === 'k') {
    event.preventDefault();
    openCommandPalette();
    return;
  }
  if (mod && key === 'Enter') {
    event.preventDefault();
    runWorkflow();
    return;
  }
  if (mod && lower === 's') {
    event.preventDefault();
    saveVersion('Manual save', 'manual');
    return;
  }
  if (mod && lower === 'i') {
    event.preventDefault();
    openCopilot();
    return;
  }
  if (mod && lower === 'j') {
    event.preventDefault();
    toggleConsole();
    return;
  }

  if (isEditableTarget(event.target)) return;

  if (mod && lower === 'z') {
    event.preventDefault();
    if (event.shiftKey) redo();
    else undo();
    return;
  }
  if (mod && lower === 'y') {
    event.preventDefault();
    redo();
    return;
  }
  if (mod && lower === 'd') {
    event.preventDefault();
    if (appState.selectedNodeId) duplicateNode(appState.selectedNodeId);
    return;
  }
  if (key === 'Delete' || key === 'Backspace') {
    if (appState.selectedNodeId) {
      event.preventDefault();
      deleteNode(appState.selectedNodeId);
    } else if (appState.selectedEdgeId) {
      event.preventDefault();
      deleteEdge(appState.selectedEdgeId);
    }
    return;
  }
  if (lower === 'f' && !mod) {
    event.preventDefault();
    fitView(true);
    return;
  }
  if (key === '?') {
    event.preventDefault();
    openHelp();
    return;
  }
  if (key === '+' || key === '=') {
    event.preventDefault();
    zoomBy(1.15);
    updateMinimap();
    return;
  }
  if (key === '-') {
    event.preventDefault();
    zoomBy(0.87);
    updateMinimap();
    return;
  }
  if (!mod && event.shiftKey && lower === 'l') {
    event.preventDefault();
    autoLayout();
  }
}

function bindEvents() {
  bindStaticControls();
  bindDelegatedEvents();
  bindInspectorEvents();
  bindCanvasEvents();
  window.addEventListener('keydown', onKeyDown);
  appState.consoleOpen = false;
  setRunUi();
  updateUndoAvailability();
}
