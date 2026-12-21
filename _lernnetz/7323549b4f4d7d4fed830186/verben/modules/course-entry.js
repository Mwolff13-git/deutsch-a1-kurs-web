// Canonical course-side entry points. Unrecognized, repeated and mixed
// selections land on the normal start; the actual lesson catalog is authoritative.
export function resolveCourseEntry(search, verbs, grammar) {
  const params = new URLSearchParams(search);
  const values = [...params.getAll('verb'), ...params.getAll('grammatik')];
  if (!values.length) {
    const view=params.getAll('ansicht');
    return view.length===1&&view[0]==='grammatik'?{type:'basics'}:null;
  }
  if (values.length !== 1) return null;
  const id = values[0];
  if (id.length > 100 || !/^[\p{L}\p{M}\p{N}-]+$/u.test(id)) return null;
  if (params.has('verb') && verbs.has(id)) return {type:'verb',id};
  if (params.has('grammatik') && grammar.has(id)) return {type:'grammatik',id};
  return null;
}
