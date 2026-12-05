/**
 * Workspace bridge — connects original frontend domain actions to the backend API.
 * After a successful command, the reload callback re-fetches all data and republishes
 * the workspace model.
 */
let reloadCallback = null;

export function setReloadCallback(cb) {
  reloadCallback = cb;
}

export async function reloadWorkspace() {
  if (reloadCallback) await reloadCallback();
}

export async function callDomainCommand(key, value, recordId) {
  const { workspaceService } = await import('../api/workspace.js');
  const result = await workspaceService.call(key, value, recordId);
  if (reloadCallback) await reloadCallback();
  return result;
}
