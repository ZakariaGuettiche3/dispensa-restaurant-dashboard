import { viewState } from '../../state/viewState.js';
import { refreshWorkspace } from '../../app/refreshWorkspace.js';
import { executeCommand } from '../../services/restaurantSession.js';
import { routeTo } from '../../navigation/router.js';
import { afterSave } from '../../forms/submitForm.js';
import { notifyUser } from '../../services/notifications.js';

async function categoryAction(key, v, z) {
  if (key === 'categoryDelete') {
    if (!viewState.confirm) {
      viewState.confirm = { op: 'categoryDelete', id: v };
      refreshWorkspace();
      document.querySelector('.confirmbox button')?.focus();
      return;
    }
    if (viewState.confirm.op === 'categoryDelete' && viewState.confirm.id === v) {
      await executeCommand('categoryDelete', v);
      routeTo(afterSave.categoryDelete);
      notifyUser('categoryDelete');
      return;
    }
  }
}
export { categoryAction };