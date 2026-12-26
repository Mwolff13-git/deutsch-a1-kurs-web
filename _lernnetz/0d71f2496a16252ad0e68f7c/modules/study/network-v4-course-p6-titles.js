// Only the reviewed full-view destination title. The old listening clue
// is not exposed as a search alias.
const next=Object.freeze(['Wohin fährt die Person?','听出目的地']);
export function courseNetworkP6Title(row,title){
 if(row.kind==='entry'&&row.id==='finder-41/a1-d-h1-02'&&row.setId==='finder-41'&&
    row.entryId==='a1-d-h1-02'&&row.progressId===row.id&&row.href==='#ueben/'+row.id&&
    title[0]==='Wohin fährt die Person?'&&title[1]==='听懂去洗车的路线信息')return next;
 return title;
}
