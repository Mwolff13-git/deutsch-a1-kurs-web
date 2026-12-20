import {progressState} from './skill-network-progress.js';

const examples={
 "grundlagen-wochentage|menschen-transfer-geburtstag":["Wochentage helfen dir, den Geburtstag vom Tag der Feier zu unterscheiden.","看懂星期几，就能区分生日当天和聚会日期。"],
 "grundlagen-ziffern|menschen-transfer-rueckruf":["Genaues Lesen der Ziffern hilft dir, die neue Nummer statt der alten zu wählen.","仔细核对数字，就能拨对新号码，而不是旧号码。"],
 "grundlagen-bitte|einkaufen-transfer-ohne-milch":["Mit „bitte“ bestellst du höflich; mit „ohne Milch“ sagst du, was nicht in den Kaffee soll.","用 bitte 礼貌地点单，用 ohne Milch 说明咖啡不加奶。"],
 "unterwegs-links|einkaufen-transfer-marktstand":["Mit „links“ und „rechts“ folgst du dem Weg zum Obststand.","看懂“向左”和“向右”，就能按照指示找到水果摊。"],
 "unterwegs-rechts|einkaufen-transfer-marktstand":["Mit „links“ und „rechts“ folgst du dem Weg zum Obststand.","看懂“向左”和“向右”，就能按照指示找到水果摊。"],
 "einkaufen-transfer-preis|unterwegs-transfer-hotelnaechte":["Wie beim Stückpreis rechnest du hier Preis pro Nacht mal Anzahl der Nächte.","像算单价一样，用每晚价格乘以住宿晚数。"],
 "unterwegs-naechte|unterwegs-transfer-hotelnaechte":["Wer „pro Nacht“ versteht, kann den Gesamtpreis für zwei Nächte berechnen.","理解“每晚”的意思，就能算出住两晚的总价。"],
 "grundlagen-wochentage|unterwegs-transfer-dienstag":["Mit den Wochentagen findest du die passende Zeile im Fahrplan.","认识星期几，就能找到时刻表里对应的一行。"],
 "zug-gleis|unterwegs-transfer-dienstag":["Du brauchst aus derselben Fahrplanzeile die Abfahrtszeit und das Gleis.","要从时刻表的同一行找出发车时间和站台。"],
 "grundlagen-wohnort|organisation-transfer-kursformular":["Beim Formular hilft dir der Unterschied zwischen Wohnort und Straße.","填表时要区分居住的城市和街道。"],
 "grundlagen-bitte|organisation-transfer-schalter":["Eine höfliche Bitte hilft dir am Schalter, wenn du ein Wort nicht verstehst.","在柜台遇到不懂的词时，可以用礼貌的问句求助。"],
 'zug-halb|organisation-transfer-arztzeit':['Mit „halb elf“ kannst du die neue Uhrzeit beim Arzt richtig verstehen.','读懂“halb elf”（十点半），就能弄清改后的就诊时间。'],
 'organisation-zeitangaben|einkaufen-transfer-abholen':['Mit „ab“ und „bis“ erkennst du, ab wann und bis wann du eine Bestellung abholen kannst.','读懂 ab（从……起）和 bis（到……为止），就知道从几点起可以取货、最晚几点取。'],
 'organisation-zeitangaben|unterwegs-transfer-bibliothek':['Mit „ab“ und „bis“ findest du heraus, ob du vor der Schließzeit an der Bibliothek ankommst.','读懂 ab（从……起）和 bis（到……为止），就能判断能否在图书馆关门前到达。'],
 'unterwegs-rechts|menschen-transfer-besuch':['Mit „rechts“ findest du nach dem Klingeln den richtigen Weg im Haus.','读懂 rechts（右边），拜访时按完门铃就能找到进门后的路线。'],
 'einkaufen-transfer-preis|unterwegs-transfer-fahrkarte':['Mit Stückpreis und Menge berechnest du, ob dein Geld für alle Fahrkarten reicht.','用单价和数量算一算，你的钱够不够买所有车票。'],
 'unterwegs-richtung-und-ziel|organisation-transfer-praxisweg':['Mit Richtungs- und Ortsangaben findest du den Weg zur Praxis.','读懂方向和位置说明，就能找到去诊所的路。'],
 'grundlagen-volle-stunde|zug-volle-stunde':['Volle Stunden wie „elf Uhr“ helfen dir später beim Lesen der Abfahrtszeit.','读懂“十一点”等整点时间，有助于之后看懂发车时间。']
};
const label={
 relation:['Wissen anwenden','运用所学'],
 sequence:['Empfohlene Reihenfolge','建议顺序'],
 member:['Teil eines Lernzweigs','学习分支中的一步'],
 group:['Lernbereiche im Netz','学习网络中的领域']
};
export function explainEdge(edge){
 return {label:label[edge.kind],reason:examples[edge.a+'|'+edge.b]??({
   relation:['Wende etwas aus dem ersten Lernschritt in einer anderen Aufgabe wieder an.','把前一步学过的内容运用到另一道题里。'],
   sequence:['Der erste Schritt bereitet auf den zweiten vor. Du kannst beide jederzeit öffnen.','前一步为后一步做准备，两步都可以随时打开。'],
   member:['Der zweite Knoten ist ein Schritt im ersten Lernzweig. Die Linie zeigt keine Pflicht.','第二个节点是第一个学习分支中的一步。这条线不表示必须先学什么。'],
   group:['Die Linie zeigt, wie die Bereiche im Lernnetz zusammengehören.','这条线表示两个区域在学习网络中的归属关系。']
 })[edge.kind]};
}

const titles={
 'grundlagen-name':['Den Namen sagen','说出姓名'],
 'grundlagen-volle-stunde':['Volle Stunden verstehen','理解整点时间'],
 'zug-halb':['Halbe Stunden verstehen','理解半点时间'],
 'zug-abfahrt-lesen':['Die Abfahrtszeit im Fahrplan finden','在时刻表里找发车时间'],
 'zug-gleiswechsel-lesen':['Einen Gleiswechsel lesen','看懂站台变更'],
};
export const guidanceTitle=node=>titles[node.id]??node.title;
export function recommendNext(network,snapshot={}){
 const all=network.nodes.filter(n=>n.kind==='step'||n.kind==='pilot');
 const mapped=new Map(all.map(n=>[n.id,n]));
 const state=id=>progressState(snapshot??{},id);
 const attempted=all.find(n=>state(n.id)==='attempted');
 if(attempted){
   const preparation=network.edges.find(e=>e.kind==='relation'&&e.b===attempted.id&&Object.hasOwn(examples,e.a+'|'+e.b)&&mapped.has(e.a)&&state(e.a)==='neu');
   if(preparation)return {node:mapped.get(preparation.a),returnTo:attempted,reason:explainEdge(preparation).reason};
   return {node:attempted,reason:['Diesen Schritt hast du schon versucht. Übe ihn noch einmal.','你已经试过这一步，可以再练一次。']};
 }
 const advanced=new Set(['correct','learned','reviewed']);
 const successor=network.edges.find(e=>e.kind==='sequence'&&mapped.has(e.a)&&mapped.has(e.b)&&advanced.has(state(e.a))&&state(e.b)==='neu');
 if(successor)return {node:mapped.get(successor.b),reason:['Hier kannst du nach einem bereits bearbeiteten Schritt weitermachen.','完成或自查过前一步后，可以接着做这一步。']};
 const next=all.find(n=>state(n.id)==='neu');
 return next?{node:next,reason:['Starte mit einem noch nicht bearbeiteten Lernschritt.','从还没有练习过的步骤开始。']}:null;
}

export const entryQuestions=[
 {id:'volle-stunde',target:'grundlagen-volle-stunde',question:['Ein Termin ist um neun Uhr morgens. Wann ist der Termin?','预约时间是几点？请阅读德语句子。'],options:['09:00','19:00','21:00'],correct:0},
 {id:'halb',target:'zug-halb',question:['Der Zug fährt um halb elf. Welche Uhrzeit ist das?','火车在 halb elf 发车，这是几点？'],options:['11:30','10:30','11:00'],correct:1},
 {id:'fahrplan',target:'zug-abfahrt-lesen',question:['Fahrplan: Abfahrt 10:40 · Ankunft 11:15 · Gleis 3. Wann fährt der Zug ab?','请读德语时刻表：火车几点发车？'],options:['11:15','03:00','10:40'],correct:2},
];
export function evaluateEntry(answers,nodes){
 if(!entryQuestions.every(q=>Number.isInteger(answers?.[q.id])&&answers[q.id]>=0&&answers[q.id]<q.options.length))return null;
 const firstGap=entryQuestions.find(q=>answers[q.id]!==q.correct);
 const target=firstGap?.target??'zug-gleiswechsel-lesen';
 const node=nodes.find(n=>n.id===target);
 if(!node)return null;
 return {node,reason:firstGap?['Beginne mit der ersten Aufgabe, bei der sich Wiederholen lohnt.','建议从第一道需要复习的题所对应的步骤开始。']:['Diese drei Aufgaben waren richtig. Probiere als Nächstes einen Gleiswechsel.','三题都答对了。接下来可以试试读懂站台变更。']};
}
