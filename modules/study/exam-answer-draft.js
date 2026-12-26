// At most one unsaved answer in this document. Never passed to storage,
// backup or scoring without the learner explicitly pressing "Save answer".
const scope = (attempt, entryId) => JSON.stringify([
  attempt.id, attempt.setId, attempt.fingerprint, attempt.revision, entryId,
]);
const copy = value => Array.isArray(value) ? value.slice() : value;

export function createExamAnswerDraft({warningTarget} = {}) {
  let key, draft, readable = false, warningInstalled = false;
  const warnBeforeLeave = event => { event.preventDefault(); event.returnValue = true; };
  // The warning follows the unsaved document-local data, not the question's
  // mounted DOM. A route change can hide the active exam without ending it.
  function syncWarning() {
    const needed = draft !== undefined;
    if (!warningTarget || needed === warningInstalled) return;
    if (needed) warningTarget.addEventListener('beforeunload', warnBeforeLeave);
    else warningTarget.removeEventListener('beforeunload', warnBeforeLeave);
    warningInstalled = needed;
  }

  function clear() {
    key = undefined;
    draft = undefined;
    readable = false;
    syncWarning();
  }

  return {
    reconcile(state) {
      // A failed storage read proves neither that the attempt ended nor
      // that its question changed. Keep the draft hidden until revalidated.
      readable = state.ok;
      if (state.reason === 'unavailable') return;
      const attempt = state.ok ? state.current : null;
      const next = attempt?.status === 'active'
        ? scope(attempt, attempt.entries[attempt.index]) : undefined;
      if (next !== key) draft = undefined;
      key = next;
      syncWarning();
    },
    forQuestion(attempt, entryId) {
      const question = scope(attempt, entryId);
      const visible = () => readable && key === question;
      return {
        read: () => visible() && draft ? {value: copy(draft.value)} : undefined,
        write(value) {
          if (visible()) { draft = {value: copy(value)}; syncWarning(); }
        },
        discard() {
          if (visible()) { draft = undefined; syncWarning(); }
        },
      };
    },
    clear,
  };
}
