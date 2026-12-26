// Only the three reviewed active full-map labels. Do not expose the
// previous answer-revealing captions as search aliases.
const exact=new Map([
 ["finder-01/a1-alltag-e05",["Einen Kaffee bestellen: Artikel","点咖啡时选冠词"],["Im Café bestellen: Artikel","点咖啡时选冠词"]],
 ["a1-m12-l04/m12-l04-lh1",["Einen buchstabierten Nachnamen erkennen","听辨拼出的姓氏"],["Ein buchstabiertes Wort erkennen (1)","听辨拼出的词（一）"]],
 ["a1-m12-l04/m12-l04-lh2",["Einen buchstabierten Vornamen erkennen","听辨拼出的名字"],["Ein buchstabiertes Wort erkennen (2)","听辨拼出的词（二）"]],
].map(([id,prior,next])=>[id,{prior,next:Object.freeze(next)}]));

export function courseNetworkP3Title(row,title){
 const target=exact.get(row.id);
 if(target&&row.kind==='entry'&&row.id===row.setId+'/'+row.entryId&&row.progressId===row.id&&
    row.href==='#ueben/'+row.id&&title[0]===target.prior[0]&&title[1]===target.prior[1])return target.next;
 return title;
}
