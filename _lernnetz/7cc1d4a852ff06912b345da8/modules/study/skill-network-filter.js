// The Zug pilot is nested in Unterwegs, not a fifth main branch.
const branch=node=>node?.group==='zug'?'unterwegs':node?.group;
export function isCrossBranch(edge,byId){
 const a=branch(byId.get(edge.a)),b=branch(byId.get(edge.b));
 return edge.kind==='relation'&&Boolean(a&&b&&a!==b);
}
