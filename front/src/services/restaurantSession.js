import { saveRestaurant, saveAccount } from './browserStorage.js';
import { session } from '../state/session.js';
import { Dispensa } from '../domain/index.js';
import { workspaceService } from '../api/workspace.js';

let reloadWorkspaceFn = null;

export function setReloadWorkspace(fn) {
  reloadWorkspaceFn = fn;
}

function refreshRoleProjection() {
  session.model = session.accountId
    ? Dispensa.project(session.restaurant, session.accountId, session.previewId)
    : null;
  if (session.model) session.language = session.model.actor.lang;
}

async function executeCommand(op, body) {
  if (!session.model || session.model.preview) throw Error(session.model ? 'preview' : 'unauthorized');

  // Sync with backend first (authoritative source of truth)
  const id = await workspaceService.call(op, body);

  // Reload from backend to get authoritative state
  if (reloadWorkspaceFn) await reloadWorkspaceFn();

  return id;
}
export { executeCommand, refreshRoleProjection };
