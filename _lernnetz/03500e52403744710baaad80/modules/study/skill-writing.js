// Original A1 writing tasks. The sample is a self-check, never an automated grade.
const task=(id,title,from,text,scenario,goals,sample)=>({
 id,transferTitle:title,from:[from],entry:{
  type:'self',prompt:text[0],zh:text[1],passage:scenario[0],passageZh:scenario[1],
  goals:goals.map(([de,zh])=>({de,zh})),solution:sample[0],solutionZh:sample[1],
  criteria:goals.map(([, ,de,zh])=>({de,zh}))
 }
});
export const writingSteps={
 menschen: task('menschen-schreiben-einladung',['Mei zum Picknick einladen','邀请小梅去野餐'],'organisation-zeitangaben',
  ['Schreib Mei eine kurze Einladung.','给小梅写一条简短的邀请消息。'],
  ['Picknick am Samstag. Treffpunkt: Haupteingang am Stadtpark. Beginn: 14 Uhr.','周六野餐。见面地点：城市公园正门。开始时间：14 点。'],
  [
   ['Lade Mei zum Picknick ein.','邀请小梅去野餐。','Ich lade Mei zum Picknick ein.','我邀请了小梅去野餐。'],
   ['Nenne den Tag und die Uhrzeit.','写明星期几和几点。','Samstag um 14 Uhr steht in meinem Text.','我写明了周六 14 点。'],
   ['Nenne den Treffpunkt.','写明见面地点。','Ich nenne den Haupteingang am Stadtpark.','我写明了城市公园正门。']
  ],
  ['Hallo Mei, kommst du mit zum Picknick? Wir treffen uns am Samstag um 14 Uhr am Haupteingang des Stadtparks. Bis dann!','你好，小梅！你想一起去野餐吗？我们周六 14 点在城市公园正门见。到时见！']),
 einkaufen: task('einkaufen-schreiben-backwaren',['Beim Bäcker vorbestellen','向面包店预订'],'organisation-zeitangaben',
  ['Schreib der Bäckerei eine kurze Nachricht.','给面包店写一条简短的消息。'],
  ['Du möchtest vier Brötchen. Du kannst sie am Samstag um 11 Uhr abholen. Auf der Preisliste aus dem letzten Jahr steht 0,60 € pro Brötchen. Du weißt den aktuellen Preis nicht.','你想买四个小面包，可以在周六 11 点取。去年的价目表上写着每个 0.60 欧元，但你不知道现在的价格。'],
  [
   ['Bestelle die Brötchen.','预订小面包。','Ich bestelle vier Brötchen.','我预订了四个小面包。'],
   ['Nenne Tag und Uhrzeit für die Abholung.','写明取货的日期和时间。','Ich schreibe Samstag um 11 Uhr.','我写明了周六 11 点。'],
   ['Frage nach dem aktuellen Preis pro Brötchen.','询问目前每个小面包的价格。','Ich frage, was ein Brötchen jetzt kostet.','我问了现在一个小面包多少钱。']
  ],
  ['Guten Tag, ich möchte vier Brötchen bestellen. Ich hole sie am Samstag um 11 Uhr ab. Was kostet ein Brötchen jetzt? Vielen Dank!','您好，我想预订四个小面包。我周六 11 点来取。请问现在一个小面包多少钱？谢谢！']),
 unterwegs: task('unterwegs-schreiben-bahnhof',['Jemanden am Bahnhof abholen','去火车站接人'],'menschen-transfer-treffzeit',
  ['Schreib Alex eine kurze Nachricht für die Ankunft.','给 Alex 写一条简短的到站消息。'],
  ['Alex kommt um 17:10 Uhr am Bahnhof an. Der Ausgang Nord ist heute geschlossen. Um 17:20 Uhr wartest du am Ausgang Süd.','Alex 17:10 到火车站。北出口今天关闭。你 17:20 在南出口等。'],
  [
   ['Sag, welcher Ausgang geschlossen ist.','说明哪个出口关闭了。','Ich schreibe, dass der Ausgang Nord geschlossen ist.','我写明了北出口关闭。'],
   ['Nenne den neuen Treffpunkt.','写明新的见面地点。','Ich sage, dass ich am Ausgang Süd warte.','我写明了我在南出口等。'],
   ['Nenne die Uhrzeit, zu der du dort wartest.','写明你几点在那里等。','Ich schreibe 17:20 Uhr, nicht die Ankunftszeit 17:10 Uhr.','我写的是 17:20，不是到站时间 17:10。']
  ],
  ['Hallo Alex, der Ausgang Nord ist heute zu. Ich warte um 17:20 Uhr am Ausgang Süd. Bis gleich!','你好，Alex！北出口今天关了。我 17:20 在南出口等你。一会儿见！']),
 organisation: task('organisation-schreiben-arzt',['Der Praxis antworten','回复诊所'],'zug-viertel-vor',
  ['Schreib der Praxis eine kurze Antwort.','给诊所写一条简短的回复。'],
  ['Praxis: „Ihr Termin am Donnerstag um 9 Uhr fällt aus. Wir haben am Freitag um Viertel vor elf oder um 13 Uhr Zeit.“ Du arbeitest am Freitag ab 12 Uhr.','诊所：“您周四 9 点的预约取消了。我们周五 10:45 或 13 点有空。”你周五从 12 点开始工作。'],
  [
   ['Wähle einen passenden Termin und nenne Tag und Uhrzeit in Ziffern.','选一个合适的预约，写明星期几并用数字写时间。','Ich nenne Freitag um 10:45 Uhr.','我写明了周五 10:45。'],
   ['Bitte um eine Bestätigung.','请诊所确认预约。','Ich bitte die Praxis, den Termin zu bestätigen.','我请诊所确认了这个时间。'],
   ['Frage, ob du deine Versichertenkarte mitbringen sollst.','询问是否需要带医保卡。','Ich frage nach der Versichertenkarte.','我问了是否需要带医保卡。']
  ],
  ['Guten Tag, Freitag um 10:45 Uhr passt mir. Können Sie den Termin bitte bestätigen? Soll ich meine Versichertenkarte mitbringen? Vielen Dank!','您好，周五 10:45 我方便。请问您能确认一下预约吗？我需要带医保卡吗？谢谢！'])
};

