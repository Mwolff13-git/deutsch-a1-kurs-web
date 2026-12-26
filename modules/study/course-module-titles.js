// Editorial learning goals, not derived from prompts, options or solutions.
const lessonListening = {
  'm01-l01':['Eine neue Person im Kurs erkennen','听出谁是班上的新同学'],
  'm01-l02':['Einen Wohnort heraushören','听出居住地点'],
  'm01-l03':['Eine Hausnummer heraushören','听出门牌号'],
  'm01-l04':['Die Schreibweise eines Namens erkennen','听出姓名的拼写'],
  'm02-l01':['Eine Telefonnummer heraushören','听出电话号码'],
  'm02-l02':['Eine Anfangszeit heraushören','听出开始时间'],
  'm02-l03':['Eine Terminzeit heraushören','听出预约时间'],
  'm02-l04':['Das Datum eines Fests heraushören','听出活动日期'],
  'm03-l01':['Ein Familienmitglied erkennen','听出是哪位家庭成员'],
  'm03-l02':['Eine Frühstückszeit heraushören','听出早餐时间'],
  'm03-l03':['Eine Tätigkeit zu Hause erkennen','听出在家做什么'],
  'm03-l04':['Eine Treffzeit heraushören','听出见面时间'],
  'm04-l01':['Einen Einkauf am Markt verstehen','听懂在市场要买什么'],
  'm04-l02':['Eine Kaffeebestellung verstehen','听懂顾客怎么点咖啡'],
  'm04-l03':['Ein vegetarisches Gericht erkennen','听出哪道菜是素的'],
  'm04-l04':['Heraushören, was man mitbringen soll','听出需要带什么'],
  'm05-l01':['Den Gesamtpreis heraushören','听出总价'],
  'm05-l02':['Eine Abholzeit heraushören','听出取货时间'],
  'm05-l03':['Eine Kleiderwahl verstehen','听懂顾客选了哪件衣服'],
  'm05-l04':['Heraushören, wo Kartenzahlung möglich ist','听出哪里可以刷卡'],
  'm06-l01':['Eine Weganweisung an der Ampel verstehen','听懂在红绿灯处怎么走'],
  'm06-l02':['Eine Linie zum Bahnhof heraushören','听出哪条线路到火车站'],
  'm06-l03':['Eine Änderung am Bahnhof verstehen','听懂车站的变更通知'],
  'm06-l04':['Eine vereinbarte Zeit heraushören','听出约好的时间'],
  'm07-l01':['Einen Besichtigungstermin heraushören','听出看房时间'],
  'm07-l02':['Die Position eines Gegenstands heraushören','听出物品放在哪里'],
  'm07-l03':['Eine Anweisung zum Abstellen verstehen','听懂东西该放在哪里'],
  'm07-l04':['Eine Störung im Haus verstehen','听懂报告了什么故障'],
  'm08-l01':['Den Tag einer Rückfahrt heraushören','听出返程日期'],
  'm08-l02':['Den Ort fürs Frühstück heraushören','听出在哪里吃早餐'],
  'm08-l03':['Eine Wettervorhersage verstehen','听懂天气预报'],
  'm08-l04':['Eine Treffzeit für den Ausflug heraushören','听出出游的集合时间'],
  'm09-l01':['Den Arbeitsort im Hotel heraushören','听出在酒店哪里工作'],
  'm09-l02':['Eine Arbeitszeit heraushören','听出上班时间'],
  'm09-l03':['Eine Seitenzahl im Kurs heraushören','听出课上说的是哪一页'],
  'm09-l04':['Den Ort für die Anmeldung heraushören','听出报名地点'],
  'm10-l01':['Das Ziel eines Pakets heraushören','听出包裹寄到哪里'],
  'm10-l02':['Eine Auskunft zur Abholung verstehen','听懂可以领取什么'],
  'm10-l03':['Einen neuen Termin heraushören','听出改约后的时间'],
  'm10-l04':['Heraushören, wie sich jemand meldet','听出对方怎么联系'],
  'm11-l01':['Eine Freizeitaktivität heraushören','听出周末做什么'],
  'm11-l02':['Den Tag einer Feier heraushören','听出哪天举行聚会'],
  'm11-l03':['Eine Treffzeit fürs Kino heraushören','听出去看电影的见面时间'],
  'm11-l04':['Eine Planänderung verstehen','听懂计划有什么变化'],
  'm12-l01':['Ein Zeitlimit heraushören','听出最晚到几点'],
  'm12-l02':['Ein Vorhaben auf dem Markt verstehen','听懂在市场打算做什么'],
  'm12-l03':['Eine fehlende Formularangabe erkennen','听出表格缺少哪项信息'],
  'm12-l04':['Ein buchstabiertes Wort erkennen','听出拼写的是哪个词'],
};
const exactListening = {
  'a1-d-h1-01':['Einen bezahlten Betrag heraushören','听出付了多少钱'],
  'a1-d-h1-02':['Ein Fahrtziel heraushören','听出要去哪里'],
  'a1-d-h2-01':['Eine Aussage mit dem Hörtext abgleichen','判断说法是否符合听到的内容'],
  'a1-d-h2-02':['Eine Aussage mit dem Hörtext abgleichen','判断说法是否符合听到的内容'],
  'a1-d-h3-01':['Heraushören, was jemand mitbringt','听出对方会带什么'],
  'a1-d-h3-02':['Eine gewünschte Treffzeit heraushören','听出对方想几点见面'],
  'm01-l01-listen':['Einen Treffpunkt heraushören','听出在哪里见面'],
  'kennenlernen-hear':['Einen buchstabierten Nachnamen erkennen','听出姓氏的拼写'],
  'familie-hear':['Heraushören, wer eine Tätigkeit ausübt','听出是谁在做这件事'],
  'wohnen-hear':['Heraushören, wo jemand eine Wohnung findet','听出对方在哪里找到住房'],
  'lebensmittel-hear':['Eine gewünschte Menge heraushören','听出顾客要多少'],
  'bestellen-hear':['Eine Bestellung verstehen','听懂顾客点了什么'],
  'kleidung-hear':['Größe und Farbe heraushören','听出尺码和颜色'],
  'wege-hear':['Die Stelle zum Abbiegen heraushören','听出在哪里转弯'],
  'verkehr-hear':['Das aktuelle Abfahrtsgleis heraushören','听出火车从哪个站台出发'],
  'reisen-hear':['Eine Zimmernummer heraushören','听出房间号'],
  'freizeit-hear':['Einen neuen Treffpunkt heraushören','听出新的见面地点'],
  'arbeit-hear':['Heraushören, was man mitbringen soll','听出需要带什么'],
  'gesundheit-hear':['Eine Frist für den Rückruf heraushören','听出最晚什么时候回电话'],
  'dienste-hear':['Eine Abholnummer heraushören','听出领取号码'],
  'module-termin-alltag-t02':['Eine Terminzeit heraushören','听出预约时间'],
  'module-termin-alltag-m02':['Eine angebotene Uhrzeit heraushören','听出对方提出的时间'],
  'termine-quarter':['Wochentag und Uhrzeit aus einer Nachricht entnehmen','听出留言中的星期和时间'],
  'arzttermin-nachricht':['Absage und Terminvorschlag unterscheiden','区分取消预约和提出新时间'],
  'kuchen-kueche-hoeren-1':['Ähnlich klingende Wörter unterscheiden','区分发音相近的词'],
  'kuchen-kueche-hoeren-2':['Ähnlich klingende Wörter unterscheiden','区分发音相近的词'],
};
const vocabularyTopics = {
  'module-kennenlernen':['Wörter fürs Kennenlernen üben','练习初次见面用语'],
  'module-familie':['Wörter für Familie und Freunde lernen','学习家人和朋友相关词汇'],
  'module-wohnen':['Wörter rund ums Wohnen lernen','学习住房相关词汇'],
  'module-lebensmittel':['Lebensmittel und Mengeneinheiten benennen','学习食品名称和计量单位'],
  'module-bestellen':['Wörter für eine Bestellung üben','练习点餐用语'],
  'module-kleidung':['Wörter für den Kleidungskauf üben','练习买衣服用语'],
  'module-wege':['Richtungen und Orientierungspunkte benennen','学习方向和地标相关词汇'],
  'module-verkehr':['Wörter für Bus und Bahn lernen','学习公共汽车和火车相关词汇'],
  'module-reisen':['Wörter für die Übernachtung lernen','学习住宿相关词汇'],
  'module-freizeit':['Wörter für Freizeit und Verabredungen lernen','学习休闲和约见相关词汇'],
  'module-arbeit':['Wörter für Arbeit und Deutschkurs lernen','学习工作和德语课相关词汇'],
  'module-gesundheit':['Wörter für Arztbesuch und Hilfe lernen','学习看病和求助用语'],
  'module-dienste':['Wörter für Post, Bank und Behörde lernen','学习邮局、银行和办事机构相关词汇'],
  'special-m06-l03-walkthrough':['Eine Änderung am Bahnhof am Beispiel verstehen','通过示例理解车站变更'],
  'special-m03-l02-word-order-illustration':['Wortstellung im Beispielsatz erkennen','观察例句的词序'],
  'special-m01-l04-spelling-illustration':['Ähnliche Namensschreibweisen unterscheiden','区分拼写相近的人名'],
  'special-m12-l02-sign-comparison':['„Nur“ und „außer“ auf Schildern vergleichen','比较标识上「仅限」和「除外」的用法'],
  'kuchen-kueche':['Ähnlich klingende Wörter im Satz verstehen','在句子中理解发音相近的词'],
  'themenwortschatz-m01':['Wörter für erste Kontakte lernen','学习初次见面相关词汇'],
  'themenwortschatz-m02':['Wörter für Arztbesuche und Termine lernen','学习看病和预约相关词汇'],
  'themenwortschatz-m03':['Wörter zu Familie und Alltag lernen','学习家庭和日常生活相关词汇'],
  'themenwortschatz-m04':['Wörter fürs Essen und Trinken lernen','学习饮食相关词汇'],
  'themenwortschatz-m05':['Wörter für Einkauf und Bank lernen','学习购物和银行相关词汇'],
  'themenwortschatz-m06':['Orte und Verkehrsmittel benennen','学习地点和交通工具的名称'],
  'themenwortschatz-m07':['Wörter für Wohnung und Umzug lernen','学习住房和搬家相关词汇'],
  'themenwortschatz-m08':['Wörter für Reisen und Jahreszeiten lernen','学习旅行和季节相关词汇'],
  'themenwortschatz-m09':['Wörter für Arbeit und Ausbildung lernen','学习工作和职业培训相关词汇'],
  'themenwortschatz-m10':['Wörter zum Verschicken und Kopieren lernen','学习寄件和复印相关词汇'],
  'themenwortschatz-m11':['Wörter für Sport und Musik lernen','学习运动和音乐相关词汇'],
  'themenwortschatz-m12':['Wörter für Aufgaben und Prüfungen lernen','学习作业和考试相关词汇'],
};
const get=(map,id)=>Object.hasOwn(map,id)?map[id]:undefined;
export function courseModuleTitle(module,setId,entryId){
  if(module==='hoeren'){
    if(setId==='a1-m04-l03'&&entryId==='m04-l03-lh1')return ['Ein Gericht ohne Fleisch erkennen','听出哪道菜不含肉'];
    const lesson=/^a1-(m\d{2}-l\d{2})$/.exec(setId)?.[1];
    const knownLesson=lesson&&['listen','lh1','lh2'].some(suffix=>entryId===`${lesson}-${suffix}`);
    const fromTopic=(setId==='finder-41'&&entryId.startsWith('a1-d-h'))||
      (setId==='a1-m01-l01'&&entryId==='m01-l01-listen')||
      (setId.startsWith('module-')&&entryId===setId.slice(7)+'-hear')||
      (setId==='module-termine'&&['module-termin-alltag-t02','module-termin-alltag-m02','termine-quarter'].includes(entryId))||
      (setId==='arzttermin-vertiefen'&&entryId==='arzttermin-nachricht')||
      (setId==='kuchen-kueche'&&/^kuchen-kueche-hoeren-[12]$/.test(entryId));
    return (fromTopic&&get(exactListening,entryId))||(knownLesson&&get(lessonListening,lesson))||['Wichtige Informationen aus dem Hörtext entnehmen','从听力材料中提取关键信息'];
  }
  if(module==='wortschatz')return get(vocabularyTopics,setId)||['Wörter und Wendungen im Kontext lernen','结合语境学习词语和表达'];
  if(module==='satzbau')return ['Wörter zu einem Satz ordnen','把词语按顺序组成句子'];
  return ['',''];
}
