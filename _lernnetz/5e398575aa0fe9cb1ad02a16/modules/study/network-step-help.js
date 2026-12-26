// Optional native-module entrances. These are not graph nodes, score rules,
// or additional learning targets. Only exact established module routes.
const grammar=(id,de,zh)=>Object.freeze({id:'grammar:'+id,kind:'grammar',href:'./verben/?grammatik='+id,title:[de,zh]});
const verb=(id,zh)=>Object.freeze({id:'verb:'+id,kind:'verb',href:'./verben/?verb='+id,title:[id,zh]});
const numbers=Object.freeze({id:'tool:course-numbers',kind:'tool',href:'./#modul/zahlen',title:['Zahlen & Mengen','数字与数量']});
const clock=Object.freeze({id:'tool:course-clock',kind:'tool',href:'./uhr/',title:['Uhrzeit','时间']});
const grammarStages=new Map([
 [1,[grammar('aussage','Aussagesatz','陈述句'),grammar('w-fragen','W-Fragen','特殊疑问句'),verb('sein','是')]],
 [2,[grammar('ja-nein','Ja/Nein-Fragen','一般疑问句'),grammar('artikel','Artikel','冠词'),grammar('negation','Verneinung','否定'),grammar('pronomen','Pronomen','代词')]],
 [3,[grammar('modal','Modalverben','情态动词'),grammar('trennbare-verben','Trennbare Verben','可分动词'),grammar('personalpronomen','Personalpronomen','人称代词'),grammar('ort-zeit','Präpositionen','介词')]],
 [4,[grammar('bitten','Bitten und Imperativ','请求与祈使句'),grammar('zeitformen','Zeitformen','时态'),verb('abheben','取款')]]
]);
export function stepHelpLinks({group,family,rows=[],numberIds=new Set()}={}){
 if(!group||!['step-group'].includes(group.kind))return [];
 const lane=group.lane?.id,titles=[family?.title?.[0],...rows.map(r=>r.node?.title?.[0]??r.title?.[0])].filter(Boolean);
 const help=[];
 if(lane==='grammar')help.push(...(grammarStages.get(group.stage)??[]));
 if(rows.some(r=>numberIds.has(r.node?.id??r.id))||titles.some(t=>/Zahlen|Ziffern|Telefonnummer|Preis und Zahlung/u.test(t)))help.push(numbers);
 if(titles.some(t=>/Uhrzeit|Arbeitszeit|Zeit und Verabredung|Zeitangabe|Fahrplan|Zahlen und Zeit/u.test(t)))help.push(clock);
 return [...new Map(help.map(h=>[h.id,h])).values()];
}
