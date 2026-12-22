// At most one unsaved answer in this document. Never passed to storage,
// backup or scoring without the learner explicitly pressing "Save answer".
const scope = (attempt, entryId) => JSON.stringify([
  attempt.id, attempt.setId, attempt.fingerprint, attempt.revision, entryId,
]);
const copy = value => Array.isArray(value) ? value.slice() : value;

export function createExamAnswerDraft() {
  let key, draft, readable = false;

  function clear() {
    key = undefined;
    draft = undefined;
    readable = false;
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
    },
    forQuestion(attempt, entryId) {
      const question = scope(attempt, entryId);
      const visible = () => readable && key === question;
      return {
        read: () => visible() && draft ? {value: copy(draft.value)} : undefined,
        write(value) {
          if (visible()) draft = {value: copy(value)};
        },
        discard() {
          if (visible()) draft = undefined;
        },
      };
    },
    clear,
  };
}
