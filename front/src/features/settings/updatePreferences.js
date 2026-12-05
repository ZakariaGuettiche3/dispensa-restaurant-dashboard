import { session } from '../../state/session.js';
import { refreshWorkspace } from '../../app/refreshWorkspace.js';
import { captureInputs, restoreInputs } from '../../forms/fieldValues.js';
import { executeCommand } from '../../services/restaurantSession.js';
import { useAuthStore } from '../../store/useAuthStore.js';
async function preference(change) {
  if (!session.model) {
    session.language = change.lang || session.language;
    refreshWorkspace();
    return;
  }
  if (session.model.preview) {
    if (change.lang) {
      session.language = change.lang;
      refreshWorkspace();
      return;
    }
    throw Error('preview');
  }
  const saved = captureInputs();
  const updated = await executeCommand('preferences', {
    lang: session.language,
    theme: session.model.actor.theme,
    mode: session.model.actor.mode,
    ...change,
  });
  const preferences = {
    lang: updated.lang,
    theme: updated.theme,
    mode: updated.mode,
  };
  const user = useAuthStore.getState().user;
  if (user) useAuthStore.setState({ user: { ...user, ...preferences } });
  const staff = session.restaurant?.staff?.find((row) => row.id === session.accountId);
  if (staff) Object.assign(staff, preferences);
  if (session.model?.actor) Object.assign(session.model.actor, preferences);
  session.language = preferences.lang || session.language;
  refreshWorkspace();
  restoreInputs(saved);
}
export { preference };
