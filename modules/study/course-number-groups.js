const set=(id,...keys)=>keys.map(k=>id+'/'+k);
const extra=(id,n=3)=>set(id,...Array.from({length:n},(_,i)=>id+'-'+(i+1)));
export const numberGroups=[
 {title:['Grundzahlen','数字基础'],ids:[
  ...set('lernweg-tag-02','d02-m01-l03-listen-frage','d02-m01-l03-listen-wort1','d02-m01-l03-listen-quiz'),
  ...set('lernweg-tag-03','d03-m02-l01-read-wort2','d03-m02-l01-review-wort1','d03-m02-l01-listen-frage')]},
 {title:['Nummern & Adressen','号码与地址'],ids:[
  ...set('lernweg-tag-03','d03-redaktion-01-a','d03-redaktion-01-b','d03-redaktion-01-quiz','d03-redaktion-01-quiz-transfer','d03-web-write'),
  ...set('lernweg-tag-07','d07-redaktion-02-a','d07-redaktion-02-b','d07-redaktion-02-quiz'),
  ...set('a1-m02-l01','m02-l01-lh1','m02-l01-lh2','m02-l01-write'),
  ...set('a1-m01-l03','m01-l03-lh1','m01-l03-lh2'),...extra('extra-m02-l01-numberCheck')]},
 {title:['Preise & Geld','价格与金钱'],ids:[
  ...set('lernweg-tag-13','d13-m04-l01-review-wort1','d13-m04-l01-read-quiz','d13-m04-l01-review-quiz','d13-m05-l01-listen-quiz','d13-m05-l01-review-quiz'),
  'finder-01/a1-alltag-e04','finder-27/a1-alltag-aa01','finder-19/a1-alltag-d02','finder-22/a1-alltag-j01','a1-m08-l01/m08-l01-review','a1-m08-l02/m08-l02-review']},
 {title:['Mengen & Gewicht','数量与重量'],ids:[
  ...set('module-lebensmittel','lebensmittel-word-3','lebensmittel-word-4','lebensmittel-frame','lebensmittel-write','lebensmittel-hear'),
  ...set('finder-27','a1-alltag-aa02','a1-alltag-aa04','a1-alltag-aa05','a1-alltag-aa06'),
  'finder-36/a1-alltag-aj04','lernweg-tag-13/d13-web-write',
  ...extra('extra-m04-l01-unitPrice'),...extra('extra-m05-l02-bakery'),...extra('extra-m07-l01-apartment-count'),...extra('extra-m11-l02-guest-count'),...extra('extra-m08-l02-hotel-nights',2)]},
 {title:['Datum & Ordnungszahlen','日期与序数词'],ids:[
  ...set('lernweg-tag-05','d05-redaktion-01-a','d05-redaktion-01-b','d05-redaktion-01-quiz','d05-redaktion-01-quiz-transfer','d05-m02-l04-listen-quiz'),
  ...set('a1-m02-l04','m02-l04-lh1','m02-l04-lh2')]}
];
const labels=[
 [['Zahl 18 lernen','学习数字18'],['Zahl 80 lernen','学习数字80'],['Hausnummer hören','听门牌号'],['Die Null lernen','学习零'],['Zahl 2 lernen','学习数字2'],['Nach einer Menge fragen','询问数量']],
 [['Null am Anfang','开头的零'],['Telefonnummern sprechen','说电话号码'],['Nummer erkennen','识别号码'],['Telefonnummer vergleichen','比较电话号码'],['Adressformular ausfüllen','填写地址表'],['Die Hausnummer','门牌号'],['Die Postleitzahl','邮政编码'],['Hausnummer erkennen','识别门牌号'],['Menütaste für den Kurs hören','听课程对应的语音菜单按键'],['Menütaste für die Rezeption hören','听前台对应的语音菜单按键'],['Neue Nummer mitteilen','告知新号码'],['Hausnummer hören','听门牌号'],['Schuladresse hören','听学校地址'],...Array.from({length:3},(_,i)=>['Nummer prüfen '+(i+1),'核对号码 '+(i+1)])],
 [['Der Euro','欧元'],['Obstpreis lesen','阅读水果价格'],['Einkaufspreis berechnen','计算购物金额'],['Gesamtbetrag hören','听总价'],['Preis für eine Menge','计算对应数量的价格'],['Preis an der Kasse hören','听收银台价格'],['Marktpreis lesen','阅读市场价格'],['Reparaturpreis hören','听维修价格'],['Eintrittspreis lesen','阅读门票价格'],['Fahrpreis berechnen','计算车费'],['Hotelpreis berechnen','计算住宿费用']],
 [['Das Gramm','克'],['Das Kilo','千克'],['Menge beim Bestellen','订购时的数量'],['Bestellung schreiben','写订单'],['Bestellmenge hören','听订购数量'],['Käsemenge hören','听奶酪数量'],['Gewicht hören','听重量'],['Höflich eine Menge bestellen','礼貌地按数量订购'],['Nach dem Kilopreis fragen','询问每千克的价格'],['Anzahl der Kopien hören','听复印份数'],['Einkaufsliste schreiben','写购物清单'],...Array.from({length:3},(_,i)=>['Stück- oder Kilopreis '+(i+1),'按件或按千克计价 '+(i+1)]),...Array.from({length:3},(_,i)=>['Menge in der Bäckerei '+(i+1),'面包店的数量 '+(i+1)]),...Array.from({length:3},(_,i)=>['Zimmer zählen '+(i+1),'数房间 '+(i+1)]),...Array.from({length:3},(_,i)=>['Gäste zählen '+(i+1),'数来宾 '+(i+1)]),...Array.from({length:2},(_,i)=>['Übernachtungen zählen '+(i+1),'数住宿晚数 '+(i+1)])],
 [['Datum sagen','说日期'],['Datum eines Treffens','约见日期'],['Geburtstag erkennen','识别生日日期'],['Geburtstag vergleichen','比较生日日期'],['Datum des Festes hören','听庆典日期'],['Festdatum hören 1','听庆典日期 1'],['Festdatum hören 2','听庆典日期 2']]
];
// Only searchable study-card headwords, never solutions or transcripts of graded
// exercises. The menu labels remain concise, with the aliases used just for search.
const cardAliases=Object.freeze({
 'lernweg-tag-02/d02-m01-l03-listen-frage':['achtzehn'],
 'lernweg-tag-02/d02-m01-l03-listen-wort1':['achtzig'],
 'lernweg-tag-03/d03-m02-l01-read-wort2':['die Null','0'],
 'lernweg-tag-03/d03-m02-l01-review-wort1':['zwei'],
 'lernweg-tag-03/d03-m02-l01-listen-frage':['wie viel','wie viele'],
 'lernweg-tag-05/d05-redaktion-01-a':['fünfte','Dezember'],
 'lernweg-tag-05/d05-redaktion-01-b':['fünften','Dezember'],
});
export const numberIds=new Set(numberGroups.flatMap(g=>g.ids));
export function resolveNumberGroups(index){
 const byKey=new Map(index.all.map(row=>[row.key,row]));
 return numberGroups.map((g,i)=>({id:'zahlen-'+i,title:g.title,rows:g.ids.map((id,k)=>{const row=byKey.get(id);if(!row||!labels[i][k])throw Error('Missing number exercise '+id);return {...row,numberLabel:labels[i][k],numberAliases:cardAliases[id]??[]};})}));
}
