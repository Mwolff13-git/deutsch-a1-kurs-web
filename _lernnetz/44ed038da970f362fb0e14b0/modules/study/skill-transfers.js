// Alltagstransfer: original bilingual scenarios, no audio or recordings.
import {extraTransferSteps} from './skill-extra-transfers.js';
import {readingSituations} from './skill-situations.js';
import {listeningTransfers} from './skill-listening-transfers.js';
import {writingSteps} from './skill-writing.js';
const choice=(id,title,from,passage,question,options,correct,feedback)=>({
 id,from,transferTitle:title,entry:{
  type:'choice',prompt:question[0],zh:question[1],passage:passage[0],passageZh:passage[1],
  options:options.map(([text,zh])=>({text,zh})),correct:[correct],feedback:{de:feedback[0],zh:feedback[1]}
 }
});

export const transferSteps={
 menschen:[
  choice('menschen-transfer-treffzeit',['Später treffen','推迟见面'],['organisation-terminstatus'],
   ['Mei: „Wir treffen uns am Mittwoch um 17 Uhr.“\nBen: „Um 17 Uhr arbeite ich noch. Geht 18 Uhr?“\nMei: „Ja, 18 Uhr passt. Bis Mittwoch!“','小梅：“我们星期三 17 点见。”\n本：“17 点我还在工作。18 点可以吗？”\n小梅：“可以，18 点合适。星期三见！”'],
   ['Wann treffen sich Mei und Ben?','小梅和本什么时候见面？'],
   [['Mittwoch um 17 Uhr.','星期三 17 点。'],['Mittwoch um 18 Uhr.','星期三 18 点。'],['Donnerstag um 18 Uhr.','星期四 18 点。']],1,
   ['Mei bestätigt 18 Uhr. Der Wochentag bleibt Mittwoch.','小梅确认了 18 点，见面的日期仍是星期三。']),
  choice('menschen-transfer-besuch',['Besuch: Klingel und Weg','拜访：门铃和路线'],['unterwegs-rechts'],
   ['Eva schreibt: „Meine Schwester wohnt in der Gartenstraße 8. Klingel bei Lin. Im Haus gehst du nach rechts.“','埃娃写道：“我姐姐住在花园街 8 号。请按写着 Lin 的门铃。进门后向右走。”'],
   ['Was machst du am richtigen Haus?','到达正确的地址后，你怎么做？'],
   [['Bei Eva klingeln und nach rechts gehen.','按 Eva 的门铃，然后向右走。'],['Bei Lin klingeln und nach links gehen.','按 Lin 的门铃，然后向左走。'],['Bei Lin klingeln und nach rechts gehen.','按 Lin 的门铃，然后向右走。']],2,
   ['Eva schreibt die Nachricht, aber auf der Klingel steht Lin. Im Haus gehst du rechts.','发消息的人是 Eva，但门铃上写的是 Lin。进门后向右走。'])
 ],
 einkaufen:[
  choice('einkaufen-transfer-preis',['Stückpreis und Menge','单价和数量'],['grundlagen-ziffern'],
   ['Am Markt: Ein Brötchen kostet 0,50 €. Ein Apfel kostet 1 €. Du kaufst drei Brötchen und einen Apfel.','市场上：一个小面包 0.50 欧元，一个苹果 1 欧元。你买三个小面包和一个苹果。'],
   ['Wie viel bezahlst du?','你需要付多少钱？'],
   [['2,50 €','2.50 欧元'],['1,50 €','1.50 欧元'],['3,50 €','3.50 欧元']],0,
   ['Drei Brötchen kosten zusammen 1,50 €. Dazu kommt 1 € für den Apfel.','三个小面包一共 1.50 欧元，再加上苹果的 1 欧元。']),
  choice('einkaufen-transfer-abholen',['Bestellung rechtzeitig abholen','按时取货'],['organisation-zeitangaben'],
   ['Die Bäckerei schreibt: „Ihre Bestellung ist am Freitag ab 15 Uhr fertig. Wir schließen um 18 Uhr.“ Du arbeitest bis 16 Uhr.','面包店通知：“您的订单星期五 15 点起可以取。我们 18 点关门。”你工作到 16 点。'],
   ['Wann kannst du die Bestellung abholen?','你什么时候可以取货？'],
   [['Am Freitag um 14 Uhr.','星期五 14 点。'],['Am Freitag um 18:30 Uhr.','星期五 18:30。'],['Am Freitag um 17 Uhr.','星期五 17 点。']],2,
   ['Um 17 Uhr bist du fertig mit der Arbeit und die Bäckerei ist noch offen.','17 点你已经下班，面包店也还没关门。'])
 ],
 unterwegs:[
  choice('unterwegs-transfer-bibliothek',['Am Ziel vor Ladenschluss','关门前到达'],['organisation-zeitangaben'],
   ['Die Bibliothek schließt am Samstag um 12 Uhr. Bus 3 kommt um 11:40 Uhr an der Bibliothek an. Bus 5 kommt dort um 12:10 Uhr an.','图书馆星期六 12 点关门。3 路公交 11:40 到图书馆，5 路公交 12:10 到。'],
   ['Mit welchem Bus bist du vor 12 Uhr an der Bibliothek?','坐哪路公交能在 12 点前到图书馆？'],
   [['Nur mit Bus 5.','只能坐 5 路。'],['Nur mit Bus 3.','只能坐 3 路。'],['Mit beiden Bussen.','两路都可以。']],1,
   ['11:40 Uhr ist vor 12 Uhr. Bus 5 ist erst nach der Schließzeit dort.','11:40 在 12 点之前。5 路车到达时图书馆已经关门。']),
  choice('unterwegs-transfer-fahrkarte',['Fahrkarten mit festem Budget','按预算买车票'],['einkaufen-transfer-preis'],
   ['Am Automaten: Einzelfahrt 3 € pro Person. Tageskarte 7 € pro Person. Du und Mei wollt heute nur einmal fahren. Ihr habt zusammen 6 €.','售票机上写着：单程票每人 3 欧元，日票每人 7 欧元。你和小梅今天只坐一次车，两人一共带了 6 欧元。'],
   ['Welche Fahrkarten passen?','应该买什么票？'],
   [['Zwei Einzelfahrten.','两张单程票。'],['Eine Einzelfahrt und eine Tageskarte.','一张单程票和一张日票。'],['Zwei Tageskarten.','两张日票。']],0,
   ['Jede Person braucht eine Karte. Zwei Einzelfahrten kosten genau 6 €.','每人需要一张票。两张单程票正好 6 欧元。'])
 ],
 organisation:[
  choice('organisation-transfer-arztzeit',['Neue Uhrzeit beim Arzt','看医生的新时间'],['zug-halb'],
   ['Die Praxis schreibt: „Ihr Termin am Dienstag um 9 Uhr fällt aus. Können Sie am Dienstag um halb elf kommen?“ Du hast bis 10 Uhr einen Deutschkurs.','诊所发来消息：“您星期二 9 点的预约取消了。您星期二 10:30 能来吗？”你上德语课到 10 点。'],
   ['Welche Antwort passt, wenn du den neuen Termin annehmen möchtest?','如果你想接受新的预约时间，哪句回复合适？'],
   [['Dienstag um 9 Uhr passt mir.','星期二 9 点我方便。'],['Dienstag um 11:30 Uhr passt mir.','星期二 11:30 我方便。'],['Dienstag um 10:30 Uhr passt mir.','星期二 10:30 我方便。']],2,
   ['Halb elf ist 10:30 Uhr. Um 9 Uhr fällt der Termin aus.','halb elf 表示 10:30。原来 9 点的预约已取消。']),
  choice('organisation-transfer-praxisweg',['Der neue Weg zur Praxis','去诊所的新路线'],['unterwegs-richtung-und-ziel'],
   ['Nachricht der Praxis: „Der Eingang in der Parkstraße ist heute zu. Gehen Sie an der Ampel links. Der offene Eingang ist neben der Apotheke.“','诊所通知：“公园街的入口今天关闭。请在红绿灯处左转。开放的入口在药店旁边。”'],
   ['Wie kommst du heute hinein?','今天怎么进诊所？'],
   [['An der Ampel links gehen und den Eingang neben der Apotheke nehmen.','在红绿灯处左转，从药店旁的入口进去。'],['Erst an der Apotheke links gehen.','到了药店才左转。'],['Den Eingang in der Parkstraße nehmen.','从公园街的入口进去。']],0,
   ['Du biegst an der Ampel ab. Die Apotheke zeigt dir, wo der offene Eingang ist.','在红绿灯处转弯。药店是用来找到开放入口的参照物。'])
 ]
};

export function withTransfers(path){
 const additions=transferSteps[path.id];
 if(!additions)return path;
 const {steps}=path;
 return {...path,steps:[...steps.slice(0,-1),...additions,...(extraTransferSteps[path.id]??[]),...(readingSituations[path.id]??[]),...(listeningTransfers[path.id]??[]),writingSteps[path.id],steps.at(-1)]};
}
