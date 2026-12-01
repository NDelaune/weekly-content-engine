# Conduit

A local-first visual studio for designing AI workflows, automations, and human approval steps.

## Open the studio

Double-click `index.html`. Conduit runs entirely in the browser with no build step, package install, or server required.

For the smoothest experience, serve this folder from a local web server instead:

```powershell
python -m http.server 8080
```

Then visit `http://127.0.0.1:8080/`.

## What you can do

- Drag steps from the node library, connect ports, and shape a workflow on the canvas.
- Pan with a drag or Space + drag; zoom with the wheel, trackpad, or the zoom controls.
- Select a step to edit its configuration in the inspector. Select an edge to inspect or delete it.
- Use condition and approval branches to model true/false and approved/rejected paths.
- Run the workflow to watch a branch-aware simulated execution, step trace, and JSON output.
- Save versions, restore earlier drafts, duplicate a workflow, or export/import JSON.
- Start from a template, generate an editable draft with Copilot, or ask Copilot for a suggestion.
- Publish through a staging/production preview flow with validation checks and release notes.
- Switch between dark and light canvases, open the command palette, and use the minimap to navigate.

## Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Command palette | Ctrl/Cmd + K |
| Save a version | Ctrl/Cmd + S |
| Run / stop | Ctrl/Cmd + Enter |
| Undo / redo | Ctrl/Cmd + Z / Ctrl/Cmd + Shift + Z |
| Duplicate selection | Ctrl/Cmd + D |
| Delete selection | Delete or Backspace |
| Fit workflow to view | F |
| Toggle execution console | Ctrl/Cmd + J |
| Open Copilot | Ctrl/Cmd + I |
| Auto-layout steps | Shift + L |
| Help and shortcuts | ? |
| Close a panel or clear selection | Escape |

## A good first workflow

1. Open the starter workflow or choose a template from the library.
2. Click **Run** and watch the trace advance along the configured branch.
3. Open **Publish** to see validation, choose a target environment, and add release notes.
4. Save a version, make a change, then restore the earlier version from history.
5. Use **Export** to download the workflow as JSON, and **Import** to bring it back.

## Local-first behavior

- Workflows, versions, run history, and preferences are stored in this browser under `conduit.studio.v2`.
- Clearing site data or opening the folder in a different browser starts a fresh workspace.
- If browser storage is unavailable, Conduit keeps working in memory and tells you that local saving is unavailable.
- The Google Fonts request is optional. Offline, the interface falls back to system fonts.

## Simulation boundaries

Conduit is a fully local product prototype. Workflow execution, AI reasoning, publishing, deployment, and integrations are **simulated** in the browser. No prompts, tickets, emails, Slack messages, HTTP requests, or deployments leave your machine. Copilot maps your prompt to an editable blueprint rather than calling a language model. The execution console, run metrics, and approval traces are demo data and local simulations.

## Files

- `index.html` — application shell
- `styles.css` — visual system and responsive layout
- `icons.js` — inline SVG icon set
- `templates.js` — node catalog, starter templates, and Copilot blueprints
- `core.js` — state, persistence, canvas, and workflow operations
- `run.js` — validation and simulated execution
- `panels.js` — library, inspector, runs, insights, and console
- `modals.js` — command palette and Copilot
- `dialogs.js` — templates, versions, publish, import/export, and help
- `events.js` — interaction wiring and keyboard controls
- `boot.js` — startup sequence
