// Anker in der Lehrreihenfolge aus dem Lernnetz-Gesamtplan, Abschnitt 8.
// Ein Ziel ist eine bestehende Schritt-ID oder eine Kombination aus Sammlung und Aufgabe.
// Aufgabenangaben, Hörtexte und Rückmeldungen bleiben in ihren jeweiligen Quellen.
export const capabilitiesVersion = 1;

const step = (targetId, mode, context, reason) => ({targetId, mode, context, reason});

export const learningCapabilities = [
  {
    id: 'sich-und-andere-vorstellen',
    title: ['Sich und andere vorstellen', '介绍自己和他人'],
    goal: ['Stell dich und eine andere Person mit Namen und passenden Angaben vor.', '介绍自己和他人，说出姓名和相关信息。'],
    keywords: ['Vorstellung', 'Herkunft', 'Wohnort', '姓名', '家乡', '居住地'],
    steps: [
      step('grundlagen-name', 'example', ['Kennenlernen', '初次见面'],
        ['Sieh dir an, wie du deinen Namen sagen kannst.', '看例句，学习怎么说自己的姓名。']),
      step('grundlagen-profil-schreiben', 'write', ['Persönliches Profil', '个人简介'],
        ['Schreib eine kurze Vorstellung mit Herkunft und Wohnort.', '写一段简短的自我介绍，说明来自哪里、住在哪里。']),
      step('module-familie/familie-write', 'write', ['Familie', '家庭'],
        ['Stell jetzt eine Person aus deiner Familie vor.', '现在介绍一位家人。']),
    ],
    transferHint: ['Nenne den Namen, die Beziehung und den Wohnort der Person.', '说出对方的姓名、与你的关系以及居住地。'],
    variantIds: ['lernnetz-transfer-vertiefung/transfer-vorstellung-sportgruppe'],
  },
  {
    id: 'namen-und-nummern',
    title: ['Namen und Nummern genau aufnehmen', '听清姓名和号码'],
    goal: ['Übernimm einen buchstabierten Namen oder eine Nummer vollständig und in der richtigen Reihenfolge.', '准确记下逐字拼出的姓名或号码，保持正确的顺序。'],
    keywords: ['Nachname', 'buchstabieren', 'Rückruf', 'Abholnummer', '姓氏', '拼写', '回电', '取件号码'],
    steps: [
      step('module-kennenlernen/kennenlernen-hear', 'hear', ['Kennenlernen', '初次见面'],
        ['Hör einen buchstabierten Nachnamen und ordne die Buchstaben zu.', '听别人逐字拼读姓氏，辨认每个字母。']),
      step('a1-m01-l04/m01-l04-write', 'write', ['Namensliste', '姓名名单'],
        ['Bitte schriftlich um eine Korrektur und buchstabiere den Namen.', '写信请求更正，并逐字拼出姓名。']),
      step('menschen-transfer-rueckruf', 'read', ['Rückruf im Alltag', '日常回电'],
        ['Übernimm aus einer Nachricht die Telefonnummer für den Rückruf.', '从消息里找出要回拨的电话号码。']),
    ],
    transferHint: ['Prüfe die Ziffern der Reihe nach. Welche Nummer gilt jetzt?', '按顺序核对每一位数字。现在用哪个号码？'],
    variantIds: ['lernnetz-transfer/transfer-buchstabieren-kurs'],
  },
  {
    id: 'zeit-und-datum',
    title: ['Zeit und Datum zuordnen', '分清日期和时间'],
    goal: ['Unterscheide Wochentag, Uhrzeit und Zeitfenster in einem Hinweis oder einer Nachricht.', '分辨通知或消息里的星期、具体时间和时间段。'],
    keywords: ['Wochentag', 'Uhrzeit', 'Zeitfenster', 'um', 'ab', 'bis', 'um/ab/bis', '星期', '几点', '时间段'],
    steps: [
      step('grundlagen-wochentage', 'example', ['Verabredung', '约见'],
        ['Unterscheide den Wochentag von der Uhrzeit in einer Verabredung.', '区分约见的星期和具体时间。']),
      step('unterwegs-transfer-dienstag', 'read', ['Fahrplan', '时刻表'],
        ['Finde die Fahrplanzeile, die zu deinem Reisetag passt.', '找到与出行日期对应的时刻表一行。']),
      step('a1-m02-l02/m02-l02-write', 'write', ['Kinobesuch', '看电影'],
        ['Schreib eine Nachricht mit der Anfangszeit des Films und einer Treffzeit.', '写一条消息，分别说明电影几点开始和几点见面。']),
    ],
    transferHint: ['Halte Beginn und Treffzeit in deiner Nachricht auseinander.', '在消息里分别写出开始时间和见面时间。'],
    variantIds: ['lernnetz-transfer-vertiefung/transfer-zeit-buecherei'],
  },
  {
    id: 'termine-vereinbaren-und-aendern',
    title: ['Termine vereinbaren und ändern', '约定和更改时间'],
    goal: ['Erkenne, ob ein Termin abgesagt, angeboten oder bestätigt ist, und bitte höflich um eine passende Zeit.', '判断预约是被取消、提出了新时间，还是已经确认，并礼貌地提出合适的时间。'],
    keywords: ['Termin', 'Terminänderung', 'Termin ändern', 'Absage', 'Bestätigung', '改期', '预约', '确认'],
    steps: [
      step('organisation-terminstatus', 'example', ['Terminmitteilung', '预约通知'],
        ['Vergleiche typische Formulierungen für Absage, Angebot und Bestätigung.', '比较取消、提出时间和确认预约的常用说法。']),
      step('menschen-transfer-treffzeit', 'read', ['Treffen mit Freunden', '和朋友见面'],
        ['Finde heraus, welche Treffzeit am Ende gilt.', '找出最后约定的见面时间。']),
      step('a1-m10-l03/m10-l03-write', 'write', ['Termin im Büro', '办公室预约'],
        ['Bitte das Büro schriftlich um einen anderen Termin.', '写信请办公室另约时间。']),
    ],
    transferHint: ['Sag, dass die vereinbarte Zeit nicht passt, und bitte höflich um eine andere Zeit.', '说明原定时间不方便，再礼貌地请求换个时间。'],
    variantIds: ['lernnetz-transfer/transfer-termin-fahrrad'],
  },
  {
    id: 'hoeflich-nachfragen',
    title: ['Höflich nachfragen', '礼貌询问'],
    goal: ['Stell eine höfliche Frage nach einer Information oder bitte um Hilfe.', '礼貌地询问信息或请求帮助。'],
    keywords: ['Nachfrage', 'nachfragen', 'fragen', 'bitte', 'Hilfe', '询问', '问一下', '求助'],
    steps: [
      step('grundlagen-bitte', 'example', ['Höfliche Bitte', '礼貌请求'],
        ['Lerne die Wendung mit „bitte“ kennen.', '学习用 bitte 表达礼貌请求。']),
      step('einkaufen-zutat-erfragen', 'write', ['Bestellung im Restaurant', '餐厅点餐'],
        ['Frage nach einer Zutat und formuliere deinen Wunsch.', '询问配料，再说明自己的要求。']),
      step('organisation-transfer-schalter', 'read', ['Infoschalter', '咨询柜台'],
        ['Wähle eine höfliche Bitte um Hilfe bei einem Formular.', '选出一句礼貌的求助用语，向工作人员询问表格。']),
    ],
    transferHint: ['Überlege, bei welcher Sache du Hilfe brauchst und wie du eine fremde Person ansprichst.', '想一想你需要什么帮助，以及怎么称呼不认识的工作人员。'],
    variantIds: ['lernnetz-transfer-vertiefung/transfer-nachfrage-kopierladen'],
  },
  {
    id: 'mengen-preise-budget',
    title: ['Mengen, Preise und Budget verstehen', '理解数量、价格和预算'],
    goal: ['Unterscheide Stückzahl und Gewicht und prüfe mit einem Einzelpreis den Gesamtpreis.', '区分件数和重量，用单价算出总价并核对预算。'],
    keywords: ['Stückpreis', 'Gewicht', 'Menge', 'Fahrkarte', '单价', '重量', '预算', '车票'],
    steps: [
      step('einkaufen-stueck-und-gewicht', 'example', ['Einkauf nach Stück oder Gewicht', '按件数或重量购物'],
        ['Vergleiche Mengenangaben beim Einkaufen.', '比较购物时表示数量和重量的说法。']),
      step('einkaufen-transfer-preis', 'read', ['Marktstand', '市场摊位'],
        ['Berechne den Einkaufspreis aus Stückpreisen und Mengen.', '用单价和数量计算总价。']),
      step('unterwegs-transfer-fahrkarte', 'read', ['Fahrkartenautomat', '售票机'],
        ['Prüfe, welche Fahrkarten ins gemeinsame Budget passen.', '看看哪些车票符合两个人的预算。']),
    ],
    transferHint: ['Prüfe den Preis pro Person, die Anzahl der Fahrgäste und das Budget.', '核对每人的票价、乘客人数和总预算。'],
    variantIds: ['lernnetz-transfer-vertiefung/transfer-budget-uebernachtung'],
  },
  {
    id: 'bestellen-und-zutaten',
    title: ['Bestellen und Zutaten klären', '点餐并确认配料'],
    goal: ['Lies eine Speisekarte, bestell mit einer Mengenangabe und kläre Zutaten.', '看懂菜单，点餐时说明数量，并确认配料。'],
    keywords: ['bestellen', 'Bestellung', 'Speisekarte', 'Zutaten', '点餐', '订购', '菜单', '配料'],
    steps: [
      step('einkaufen-speisekarte', 'read', ['Speisekarte', '菜单'],
        ['Lies die Angaben zu den Zutaten auf der Speisekarte.', '阅读菜单上的配料说明。']),
      step('einkaufen-transfer-ohne-milch', 'read', ['Café', '咖啡馆'],
        ['Wähle eine passende Bestellung für einen Zutatenwunsch.', '根据配料要求选出合适的点餐说法。']),
      step('einkaufen-transfer-marktbestellung', 'write', ['Marktstand', '市场摊位'],
        ['Schreib eine Bestellung und frage nach einer Zutat.', '写一条订购消息，并询问一种配料。']),
    ],
    transferHint: ['Schreib, was du möchtest und wie viel. Frage nach, wenn eine Zutat unklar ist.', '写清想买什么和买多少。有不清楚的配料就询问。'],
    variantIds: ['lernnetz-transfer/transfer-bestellen-baeckerei'],
  },
  {
    id: 'dinge-beschreiben-und-wiederfinden',
    title: ['Dinge beschreiben und wiederfinden', '描述与寻找物品'],
    goal: ['Erkenne Merkmale wie Farbe und Größe und beschreibe einen Gegenstand so, dass man ihn wiederfinden kann.', '听懂颜色、尺码等特征，并把物品描述清楚，方便别人寻找。'],
    keywords: ['Farbe', 'Größe', 'Umtausch', 'Fundbüro', '颜色', '尺码', '换货', '失物招领处'],
    steps: [
      step('module-kleidung/kleidung-hear', 'hear', ['Schuhgeschäft', '鞋店'],
        ['Hör, welche Größe und Farbe gesucht werden.', '听对方想要什么尺码和颜色。']),
      step('einkaufen-situation-umtausch', 'read', ['Umtausch im Geschäft', '商店换货'],
        ['Lies den Kassenbon und finde heraus, wie du die Jacke umtauschst.', '阅读购物小票，找出怎么换夹克。']),
      step('a1-m10-l02/m10-l02-write', 'write', ['Fundbüro', '失物招领处'],
        ['Melde einen Verlust und beschreibe den Gegenstand in deiner Nachricht.', '写一条失物报告，并描述丢失的物品。']),
    ],
    transferHint: ['Schreib, was fehlt, woran man es erkennt und wo du es verloren hast.', '写清丢了什么、有什么特征、在哪里丢的。'],
    variantIds: ['lernnetz-transfer-vertiefung/transfer-fundsache-sporthalle'],
  },
  {
    id: 'ort-weg-richtung',
    title: ['Ort, Weg und Richtung unterscheiden', '区分位置、路线和方向'],
    goal: ['Unterscheide, wo ein Ort liegt, wo du abbiegst und in welche Richtung du gehst.', '分清地点的位置、在哪里转弯以及往哪个方向走。'],
    keywords: ['Wegbeschreibung', 'abbiegen', 'Eingang', 'Post', '问路', '转弯', '入口', '邮局'],
    steps: [
      step('unterwegs-richtung-und-ziel', 'read', ['Weg in der Stadt', '市内路线'],
        ['Unterscheide die Stelle zum Abbiegen von der Lage des Ziels.', '区分转弯的位置和目的地的位置。']),
      step('unterwegs-hoertransfer-post', 'hear', ['Weg zur Post', '去邮局的路'],
        ['Hör die Wegbeschreibung und achte auf die Abfolge.', '听路线说明，留意先后顺序。']),
      step('organisation-transfer-praxisweg', 'read', ['Eingang zur Praxis', '诊所入口'],
        ['Finde mit der Nachricht der Praxis den offenen Eingang.', '根据诊所的消息找到开放的入口。']),
    ],
    transferHint: ['Achte auf die Stelle zum Abbiegen und den Ort, an dem du den Eingang findest.', '留意在哪里转弯，以及入口在什么位置。'],
    variantIds: ['lernnetz-transfer-vertiefung/transfer-weg-sporthalle'],
  },
  {
    id: 'verkehrshinweise-weitergeben',
    title: ['Verkehrshinweise weitergeben', '转告交通信息'],
    goal: ['Entnimm einem Fahrplan oder einer Durchsage die relevante Information und gib Änderungen weiter.', '从时刻表或广播中找出所需信息，并转告有变化的内容。'],
    keywords: ['Fahrplan', 'Abfahrt', 'Ankunft', 'Gleiswechsel', 'Durchsage', 'Verspätung', '发车', '到站', '站台变更', '广播', '延误'],
    steps: [
      step('zug-abfahrt-lesen', 'read', ['Zugfahrplan', '火车时刻表'],
        ['Unterscheide die Zeiten für Ankunft und Abfahrt.', '区分到达时间和发车时间。']),
      step('zug-gleiswechsel-hoeren', 'hear', ['Bahnhofsdurchsage', '车站广播'],
        ['Finde beim Hören heraus, welche Gleisangabe jetzt gilt.', '听广播，找出现在从哪个站台发车。']),
      step('goethe-a1-schreiben-alltag/r1-reparatur-verspaetung', 'write', ['Nachricht an die Werkstatt', '给修车店的消息'],
        ['Schreib der Werkstatt, denn die Verspätung betrifft deinen Termin.', '给修车店写消息，说明交通延误会影响预约。']),
    ],
    transferHint: ['Erkläre kurz, was unterwegs passiert ist und was das für deinen Termin bedeutet.', '简单说明路上发生了什么，以及这对预约有什么影响。'],
    optionalSteps: [{
      ...step('finder-24/a1-alltag-o04', 'hear', ['Verkehrsmeldung', '交通广播'],
        ['Hör eine Meldung über eine Verspätung als Vorbereitung auf die Schreibaufgabe.', '先听一则交通延误的消息，为写作做准备。']),
      beforeStep: 2,
    }],
    variantIds: ['lernnetz-transfer/transfer-gleis-nachricht-hoeren', 'lernnetz-transfer/transfer-gleis-nachricht'],
  },
  {
    id: 'unterkunft-anfragen',
    title: ['Unterkunft anfragen', '询问住宿'],
    goal: ['Verstehe Hinweise zu Hotelzeiten und frag mit Reisedaten schriftlich ein Zimmer an.', '读懂酒店时间说明，并写信询问有无符合出行日期的房间。'],
    keywords: ['Hotel', 'Zimmer', 'Übernachtung', 'Anreise', 'Abreise', 'Frühstück', '酒店', '住宿', '入住', '离店', '早餐'],
    steps: [
      step('unterwegs-hotelzeiten', 'read', ['Hotelhinweis', '酒店通知'],
        ['Lies, welche Zeiten im Hotel für Anreise und Abreise wichtig sind.', '阅读酒店通知，找出入住和离店时要注意的时间。']),
      step('a1-m08-l01/m08-l01-listen', 'hear', ['Reisebüro', '旅行社'],
        ['Unterscheide im Gespräch das Datum der Hinfahrt vom Datum der Rückfahrt.', '听对话，区分去程日期和返程日期。']),
      step('a1-m08-l02/m08-l02-write', 'write', ['Zimmeranfrage beim Hotel', '向酒店询问客房'],
        ['Übernimm die Reisedaten in die Zimmeranfrage und frage nach dem Frühstück.', '在客房咨询中写清出行日期，并询问早餐。']),
    ],
    transferHint: ['Halte Anreise und Abreise getrennt. Frag nach, welche Leistungen im Preis enthalten sind.', '分别写明入住和离店日期，并询问房价包含哪些服务。'],
    variantIds: ['lernnetz-transfer-vertiefung/transfer-unterkunft-jugendherberge'],
  },
  {
    id: 'einladen-zusagen-absagen',
    title: ['Einladen, zusagen und absagen', '邀请、答应与婉拒'],
    goal: ['Entnimm einer Einladung die wichtigen Angaben und schreibe eine passende Antwort oder Einladung.', '找出邀请中的重要信息，并写一条合适的回复或邀请。'],
    keywords: ['Einladung', 'Zusage', 'Absage', 'Treffpunkt', 'mitbringen', '邀请', '答应', '婉拒', '见面地点', '带上'],
    steps: [
      step('menschen-situation-besuch-mitbringen', 'read', ['Frühstück bei Nachbarn', '邻里早餐'],
        ['Lies die Einladung und erkenne, wann du kommen und was du mitbringen sollst.', '读懂邀请，找出几点到、要带什么。']),
      step('organisation-zusage-schreiben', 'write', ['Antwort an einen Freund', '回复朋友'],
        ['Sage zu und bestätige die vorgeschlagene Zeit.', '答应邀请，并确认对方提出的时间。']),
      step('menschen-schreiben-einladung', 'write', ['Einladung zum Picknick', '野餐邀请'],
        ['Schreib eine eigene Einladung mit Zeit und Treffpunkt.', '自己写一条邀请，说清时间和见面地点。']),
    ],
    transferHint: ['Prüfe, ob die eingeladene Person aus deiner Nachricht weiß, wann und wohin sie kommen soll.', '检查收到消息的人能不能看懂几点到、在哪里见面。'],
    variantIds: ['lernnetz-transfer-vertiefung/transfer-absage-buechereifuehrung'],
  },
  {
    id: 'wohnen-und-stoerungen',
    title: ['Wohnen und Störungen melden', '说住房情况并报修'],
    goal: ['Verstehe eine Störungsmeldung und melde einen Defekt mit Ort und Erreichbarkeit.', '听懂故障报告，并在报修时写清故障地点和可以联系的时间。'],
    keywords: ['Wohnung', 'Störung', 'Reparatur', 'Hausservice', 'Kundendienst', '报修', '故障', '住房', '维修'],
    steps: [
      step('a1-m07-l04/m07-l04-listen', 'hear', ['Anruf beim Hausservice', '打电话给物业维修'],
        ['Hör, welcher Defekt beim Hausservice gemeldet wird.', '听对方向物业报告了什么故障。']),
      step('a1-m07-l04/m07-l04-write', 'write', ['Hausservice-Formular', '物业维修表'],
        ['Füll das Formular aus und bitte den Hausservice um einen Termin.', '填写报修表，并请物业约一个上门时间。']),
      step('a1-m10-l04/m10-l04-write', 'write', ['Nachricht an den Kundendienst', '给客服的消息'],
        ['Melde einen anderen Defekt und sag, wann du zu Hause bist.', '报告另一种故障，并说明什么时候在家。']),
    ],
    transferHint: ['Beschreibe das Problem konkret und gib an, wann jemand dich erreichen kann.', '具体说明出了什么问题，并写清什么时候可以联系到你。'],
    variantIds: ['lernnetz-transfer/transfer-stoerung-klingel'],
  },
  {
    id: 'arbeit-kurs-verfuegbarkeit',
    title: ['Arbeit, Kurs und Verfügbarkeit', '工作、课程与空闲时间'],
    goal: ['Unterscheide Arbeits- und Kurszeiten, wähle einen passenden Kurs und teile mit, wann du Zeit hast.', '分清工作和上课时间，选出合适的课程，并说明自己什么时候有空。'],
    keywords: ['Arbeitszeit', 'Schicht', 'Pause', 'Deutschkurs', 'Kurszeit', 'Erreichbarkeit', '上班', '休息', '德语课', '有空'],
    steps: [
      step('a1-m09-l02/m09-l02-listen', 'hear', ['Schicht am Arbeitsplatz', '工作班次'],
        ['Hör die Nachricht und unterscheide Arbeitsbeginn und Pause.', '听语音消息，区分上班时间和休息时间。']),
      step('a1-m09-l04/m09-l04-read', 'read', ['Kursangebot', '课程安排'],
        ['Vergleiche Kurszeiten und wähle einen zeitlich passenden Kurs.', '比较课程时间，选出时间合适的一门。']),
      step('a1-m11-l01/m11-l01-write', 'write', ['Freizeitgruppe', '兴趣小组'],
        ['Stell dich der Gruppe vor und schreib, wann du Zeit hast.', '向兴趣小组介绍自己，并写明什么时候有空。']),
    ],
    transferHint: ['Gib deine freien Zeiten so an, dass die Gruppe damit planen kann.', '写清自己有空的时间，方便小组安排。'],
    variantIds: ['lernnetz-transfer-vertiefung/transfer-verfuegbarkeit-reparaturtreff'],
  },
  {
    id: 'formulare-und-unterlagen',
    title: ['Formulare und Unterlagen', '填表与准备材料'],
    goal: ['Ordne Angaben den passenden Formularfeldern zu und kläre, welche Unterlagen du mitbringen musst.', '把信息填到正确的栏目，并确认需要携带哪些材料。'],
    keywords: ['Formular', 'Anmeldung', 'Wohnort', 'Adresse', 'Pass', 'mitbringen', '表格', '报名', '地址', '护照', '带上'],
    steps: [
      step('organisation-formular-lesen', 'read', ['Hinweis im Bürgerbüro', '市民服务处的通知'],
        ['Lies, welche Schritte das Bürgerbüro verlangt und in welcher Reihenfolge.', '看懂市民服务处要求先做什么、后做什么。']),
      step('organisation-transfer-kursformular', 'read', ['Kursanmeldung', '课程报名'],
        ['Ordne Wohnort und Straße den passenden Feldern zu.', '把居住城市和街道信息填到对应的栏目。']),
      step('organisation-passfrage', 'write', ['Nachricht an das Bürgerbüro', '给市民服务处的消息'],
        ['Bitte schriftlich um einen Termin und frage nach der nötigen Unterlage.', '写信预约，并询问是否需要携带相关证件。']),
    ],
    transferHint: ['Bitte um einen Termin und stell eine eigene Frage zu den benötigten Unterlagen.', '提出预约请求，再单独问一句需要带什么材料。'],
    variantIds: ['lernnetz-transfer/transfer-mitbringen-vereinsraum'],
  },
  {
    id: 'beschwerden-und-hilfe',
    title: ['Beschwerden und Hilfe', '说明不适并求助'],
    goal: ['Beschreibe eine einfache Beschwerde, bitte um Hilfe und verstehe Angaben für einen Rückruf.', '说明简单的身体不适、请求帮助，并看懂回电所需的信息。'],
    keywords: ['Beschwerde', 'Praxis', 'Arzttermin', 'Rückruf', 'Zeitfenster', '不舒服', '诊所', '看医生', '回电'],
    steps: [
      step('module-gesundheit/gesundheit-frame', 'read', ['Beschwerden beschreiben', '描述身体不适'],
        ['Ergänze einen einfachen Satz, mit dem du Beschwerden beschreibst.', '把一个描述身体不适的简单句子补完整。']),
      step('module-gesundheit/gesundheit-write', 'write', ['Nachricht an die Praxis', '给诊所的消息'],
        ['Schreib, was dir fehlt, und bitte die Praxis um einen Termin.', '写明哪里不舒服，并向诊所预约。']),
      step('menschen-transfer-rueckruf', 'read', ['Rückruf im Alltag', '日常回电'],
        ['Übertrage das genaue Lesen von Angaben auf einen Rückruf.', '用仔细核对信息的方法，找出应回拨的号码。']),
    ],
    transferHint: ['Prüfe, welche Kontaktdaten für den Rückruf gelten.', '核对回电时应该用哪个联系方式。'],
    languageHelp: ['Bis wann soll ich zurückrufen?', '我最迟什么时候回电话？'],
    variantIds: ['lernnetz-transfer-vertiefung/transfer-hilfe-zahnarztpraxis'],
  },
];

export const capabilityById = new Map(learningCapabilities.map(capability => [capability.id, capability]));

export const capabilityVariants = new Map([
  ['lernnetz-transfer/transfer-termin-fahrrad', {
    title: ['Einen Werkstatttermin ändern', '更改修车预约'], mode: 'write',
  }],
  ['lernnetz-transfer/transfer-bestellen-baeckerei', {
    title: ['In der Bäckerei vorbestellen', '向面包店预订'], mode: 'write',
  }],
  ['lernnetz-transfer/transfer-stoerung-klingel', {
    title: ['Eine defekte Klingel melden', '报告门铃故障'], mode: 'write',
  }],
  ['lernnetz-transfer/transfer-gleis-nachricht-hoeren', {
    title: ['Gleiswechsel mitteilen (Hörvariante)', '转告站台变更（听力版）'], mode: 'hear',
  }],
  ['lernnetz-transfer/transfer-gleis-nachricht', {
    title: ['Gleiswechsel mitteilen (Lesevariante)', '转告站台变更（阅读版）'], mode: 'read',
  }],
  ['lernnetz-transfer/transfer-buchstabieren-kurs', {
    title: ['Einen Namen auf der Kursliste korrigieren', '更正课程名单上的姓名'], mode: 'write',
  }],
  ['lernnetz-transfer/transfer-mitbringen-vereinsraum', {
    title: ['Eine Mitbring-Anweisung weitergeben', '转告需要携带的物品'], mode: 'write',
  }],
  ['lernnetz-transfer-vertiefung/transfer-vorstellung-sportgruppe', {
    title: ['Eine Nachbarin in der Sportgruppe vorstellen', '在运动小组里介绍一位邻居'], mode: 'write',
  }],
  ['lernnetz-transfer-vertiefung/transfer-zeit-buecherei', {
    title: ['Eine Abholfrist und eine Treffzeit weitergeben', '转告取书截止时间和见面时间'], mode: 'write',
  }],
  ['lernnetz-transfer-vertiefung/transfer-nachfrage-kopierladen', {
    title: ['Im Kopierladen höflich um Hilfe bitten', '在复印店礼貌地请求帮助'], mode: 'write',
  }],
  ['lernnetz-transfer-vertiefung/transfer-budget-uebernachtung', {
    title: ['Zwei Übernachtungen mit einem Budget planen', '用预算安排两晚住宿'], mode: 'write',
  }],
  ['lernnetz-transfer-vertiefung/transfer-fundsache-sporthalle', {
    title: ['Eine Trinkflasche in der Sporthalle wiederfinden', '寻找落在体育馆的水瓶'], mode: 'write',
  }],
  ['lernnetz-transfer-vertiefung/transfer-weg-sporthalle', {
    title: ['Einen neuen Weg zur Sporthalle erklären', '说明去体育馆的新路线'], mode: 'write',
  }],
  ['lernnetz-transfer-vertiefung/transfer-unterkunft-jugendherberge', {
    title: ['In einer Jugendherberge ein Zimmer anfragen', '向青年旅社询问有没有房间'], mode: 'write',
  }],
  ['lernnetz-transfer-vertiefung/transfer-absage-buechereifuehrung', {
    title: ['Eine Einladung von der Bücherei höflich absagen', '礼貌谢绝图书馆的邀请'], mode: 'write',
  }],
  ['lernnetz-transfer-vertiefung/transfer-verfuegbarkeit-reparaturtreff', {
    title: ['Eine passende Zeit zum Mithelfen finden', '找一个合适的帮忙时段'], mode: 'write',
  }],
  ['lernnetz-transfer-vertiefung/transfer-hilfe-zahnarztpraxis', {
    title: ['Eine Zahnarztpraxis um Rückruf bitten', '请牙科诊所回电'], mode: 'write',
  }],
]);

const topic = (groups, ...capabilityIds) => ({groups, capabilityIds});

export const topicCapabilities = new Map([
  ['module-kennenlernen', topic(['grundlagen'], 'sich-und-andere-vorstellen', 'namen-und-nummern')],
  ['module-familie', topic(['menschen'], 'sich-und-andere-vorstellen', 'einladen-zusagen-absagen')],
  ['module-wohnen', topic(['menschen'], 'wohnen-und-stoerungen', 'dinge-beschreiben-und-wiederfinden')],
  ['module-lebensmittel', topic(['einkaufen'], 'mengen-preise-budget', 'bestellen-und-zutaten')],
  ['module-bestellen', topic(['einkaufen'], 'bestellen-und-zutaten', 'hoeflich-nachfragen')],
  ['module-kleidung', topic(['einkaufen'], 'dinge-beschreiben-und-wiederfinden', 'hoeflich-nachfragen')],
  ['module-wege', topic(['unterwegs'], 'ort-weg-richtung', 'hoeflich-nachfragen')],
  ['module-verkehr', topic(['unterwegs', 'zug'], 'verkehrshinweise-weitergeben', 'zeit-und-datum', 'mengen-preise-budget')],
  ['module-reisen', topic(['unterwegs'], 'unterkunft-anfragen', 'zeit-und-datum')],
  ['module-freizeit', topic(['menschen'], 'einladen-zusagen-absagen', 'termine-vereinbaren-und-aendern', 'zeit-und-datum')],
  ['module-arbeit', topic(['organisation'], 'arbeit-kurs-verfuegbarkeit', 'formulare-und-unterlagen')],
  ['module-gesundheit', topic(['organisation'], 'beschwerden-und-hilfe', 'namen-und-nummern', 'termine-vereinbaren-und-aendern')],
  ['module-dienste', topic(['organisation'], 'formulare-und-unterlagen', 'namen-und-nummern', 'hoeflich-nachfragen')],
  ['module-termine', topic(['organisation', 'zug'], 'termine-vereinbaren-und-aendern', 'zeit-und-datum', 'arbeit-kurs-verfuegbarkeit')],
]);

// Diesen Verweis nur mit der Freigabe für die Prüfungsnachbereitung auflösen.
export const capabilityReviewLinks = [{
  capabilityId: 'einladen-zusagen-absagen',
  sourceId: 'pruefungstraining-gruppe-1/pruefungstraining-gruppe-1-schreiben',
  targetId: 'pruefungstraining-modell-b/modell-b-schreiben',
  reason: ['Privat und formell absagen', '从私人取消短信过渡到正式请假邮件'],
  reviewOnly: true,
}];
