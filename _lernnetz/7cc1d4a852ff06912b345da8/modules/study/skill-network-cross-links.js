// Optional practice, separate from the curriculum and its prerequisite edges.
export const crossLinks=[
 ['zug-gleiswechsel-hoeren','unterwegs-transfer','Bei „statt“ das neue Gleis erkennen','听懂 statt，找出新站台'],
 ['zug-abfahrt-lesen','unterwegs-transfer','Abfahrtszeit für einen genannten Ort finden','查找指定地点的发车时间'],
 ['unterwegs-ab-und-bis','unterwegs-transfer','Mit „ab“ die früheste Zeit verstehen','用 ab 判断最早时间'],
 ['grundlagen-zeit-lesen','zug-abfahrt-lesen','Uhrzeiten im Fahrplan finden und lesen','在时刻表中查找并读懂时间'],
 ['grundlagen-wochentage','organisation-geaenderten-termin-lesen','Den neuen Wochentag eines Termins erkennen','找出预约改到了星期几'],
 ['einkaufen-stueck-und-gewicht','einkaufen-transfer-marktbestellung','Die passende Stückzahl oder Gewichtsangabe wählen','选择合适的件数或重量'],
 ["organisation-situation-unterlagen","einkaufen-situation-umtausch","Wohin musst du gehen und was musst du mitbringen?","去哪里办理？需要带什么？"],
 ["menschen-hoertransfer-treffpunkt","unterwegs-schreiben-bahnhof","Eine Treffpunktänderung verstehen und selbst klar schreiben","听懂集合地点的变更，再写清楚新的集合地点。"],
 ["unterwegs-ab-und-bis","einkaufen-transfer-abholen","Mit „ab“ und „bis“ ein Zeitfenster verstehen","用 ab 和 bis 判断最早和最晚的时间。"],
 ["grundlagen-profil-schreiben","organisation-transfer-kursformular","Wohnort und Straßenadresse im Satz und im Formular unterscheiden","在句子和表格中区分居住城市和街道地址。"]
];
export function focusedCrossLinks(network,id,fallback=[]){
 const nodes=new Map(network.nodes.filter(n=>n.position&&n.href).map(n=>[n.id,n]));
 const links=new Map();
 // Prefer specific authored explanations, then preserve existing optional relations.
 for(const [a,b,de,zh] of [...crossLinks.filter(r=>r[1]===id),...crossLinks.filter(r=>r[0]===id)]){
   const target=a===id?b:a,n=nodes.get(target);
   if(n&&target!==id&&!links.has(target))links.set(target,{...n,reason:[de,zh]});
 }
 for(const n of fallback)if(nodes.has(n.id)&&n.id!==id&&!links.has(n.id))links.set(n.id,n);
 return [...links.values()].slice(0,3);
}
