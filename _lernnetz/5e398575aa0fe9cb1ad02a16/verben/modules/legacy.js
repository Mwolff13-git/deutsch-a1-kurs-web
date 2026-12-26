
const verbs=[
['sein','是',['bin','bist','ist','sind','seid','sind'],[['Ich bin müde.','我累了。'],['Du bist hier.','你在这里。'],['Wir sind zu Hause.','我们在家。']]],
['haben','有',['habe','hast','hat','haben','habt','haben'],[['Ich habe Zeit.','我有时间。'],['Hast du Hunger?','你饿了吗？'],['Wir haben ein Buch.','我们有一本书。']]],
['heißen','叫',['heiße','heißt','heißt','heißen','heißt','heißen'],[['Ich heiße Anna.','我叫安娜。'],['Wie heißt du?','你叫什么名字？'],['Er heißt Ben.','他叫本。']]],
['kommen','来；来自',['komme','kommst','kommt','kommen','kommt','kommen'],[['Ich komme aus China.','我来自中国。'],['Kommst du morgen?','你明天来吗？'],['Wir kommen heute.','我们今天来。']]],
['wohnen','居住',['wohne','wohnst','wohnt','wohnen','wohnt','wohnen'],[['Ich wohne in Wuhan.','我住在武汉。'],['Wo wohnst du?','你住在哪里？'],['Sie wohnt in Berlin.','她住在柏林。']]],
['lernen','学习',['lerne','lernst','lernt','lernen','lernt','lernen'],[['Ich lerne Deutsch.','我学习德语。'],['Lernst du Deutsch?','你学德语吗？'],['Wir lernen zusammen.','我们一起学习。']]],
['sprechen','说',['spreche','sprichst','spricht','sprechen','sprecht','sprechen'],[['Ich spreche Deutsch.','我说德语。'],['Sprichst du Englisch?','你会说英语吗？'],['Wir sprechen langsam.','我们说得慢。']]],
['machen','做',['mache','machst','macht','machen','macht','machen'],[['Was machst du?','你在做什么？'],['Ich mache Kaffee.','我煮咖啡。'],['Wir machen eine Pause.','我们休息一下。']]],
['gehen','走；去',['gehe','gehst','geht','gehen','geht','gehen'],[['Ich gehe nach Hause.','我回家。'],['Gehst du zur Schule?','你去学校吗？'],['Wir gehen jetzt.','我们现在走。']]],
['fahren','乘车；驾驶',['fahre','fährst','fährt','fahren','fahrt','fahren'],[['Ich fahre mit dem Bus.','我乘公交车。'],['Fährst du nach Berlin?','你去柏林吗？'],['Wir fahren morgen.','我们明天出发。']]],
['essen','吃',['esse','isst','isst','essen','esst','essen'],[['Ich esse Reis.','我吃米饭。'],['Was isst du?','你吃什么？'],['Wir essen zusammen.','我们一起吃饭。']]],
['trinken','喝',['trinke','trinkst','trinkt','trinken','trinkt','trinken'],[['Ich trinke Wasser.','我喝水。'],['Trinkst du Tee?','你喝茶吗？'],['Wir trinken Kaffee.','我们喝咖啡。']]],
['kaufen','买',['kaufe','kaufst','kauft','kaufen','kauft','kaufen'],[['Ich kaufe Brot.','我买面包。'],['Was kaufst du?','你买什么？'],['Wir kaufen Obst.','我们买水果。']]],
['brauchen','需要',['brauche','brauchst','braucht','brauchen','braucht','brauchen'],[['Ich brauche Hilfe.','我需要帮助。'],['Brauchst du Wasser?','你需要水吗？'],['Wir brauchen Zeit.','我们需要时间。']]],
['möchten','想要（礼貌表达）',['möchte','möchtest','möchte','möchten','möchtet','möchten'],[['Ich möchte Tee.','我想要茶。'],['Möchtest du Kaffee?','你想喝咖啡吗？'],['Wir möchten bezahlen.','我们想结账。']]],
['können','能够；会',['kann','kannst','kann','können','könnt','können'],[['Ich kann Deutsch sprechen.','我会说德语。'],['Kannst du kommen?','你能来吗？'],['Wir können helfen.','我们能帮忙。']]],
['müssen','必须',['muss','musst','muss','müssen','müsst','müssen'],[['Ich muss arbeiten.','我必须工作。'],['Musst du gehen?','你必须走吗？'],['Wir müssen lernen.','我们必须学习。']]],
['arbeiten','工作',['arbeite','arbeitest','arbeitet','arbeiten','arbeitet','arbeiten'],[['Ich arbeite heute.','我今天工作。'],['Wo arbeitest du?','你在哪里工作？'],['Wir arbeiten morgen.','我们明天工作。']]],
['lesen','阅读',['lese','liest','liest','lesen','lest','lesen'],[['Ich lese ein Buch.','我读一本书。'],['Liest du gern?','你喜欢阅读吗？'],['Wir lesen zusammen.','我们一起读书。']]],
['schreiben','写',['schreibe','schreibst','schreibt','schreiben','schreibt','schreiben'],[['Ich schreibe eine Nachricht.','我写一条消息。'],['Schreibst du eine E-Mail?','你在写电子邮件吗？'],['Wir schreiben heute.','我们今天写字。']]]
];
const $=s=>document.querySelector(s),content=$('#content');
const persons=['ich','du','er/sie/es','wir','ihr','sie/Sie'];
const personZh=['我','你','他／她／它','我们','你们','他们／她们／您'];
const topicZh={'Regelmäßige Verben':'规则动词','Unregelmäßige Verben':'不规则动词','Aussagesatz':'陈述句','Ja/Nein-Frage':'一般疑问句','W-Frage':'特殊疑问句','Verneinung':'否定','Modalverben':'情态动词','Höfliche Wünsche':'礼貌表达愿望'};
let tab='learn',idx=0,qidx=0,testIndex=0,score=0,answered=false,selected=[],testQuestions=[],testMistakes=[];
let practiceIndex=0,practiceCorrect=0,practiceWrong=[],practiceFinished=false,practiceChoice=null;let practiceHistory={attempts:0,best:0};let saved={},mistakes={},successes={};let orderRound=0,conjPerson=0,conjIndex=0;try{saved=JSON.parse(window.A1CourseVerbsStorage.getItem('a1-verben-v2')||'{}')||{};mistakes=JSON.parse(window.A1CourseVerbsStorage.getItem('a1-verben-errors-v3')||'{}')||{};practiceHistory=JSON.parse(window.A1CourseVerbsStorage.getItem('a1-grammar-history-v1')||'{"attempts":0,"best":0}')||{attempts:0,best:0};successes=JSON.parse(window.A1CourseVerbsStorage.getItem('a1-verben-success-v1')||'{}')||{}}catch(e){};
const storage=window.A1CourseVerbsStorage;
const legacyEntries=(mastered,errors,grammar,success)=>[
 ['a1-verben-v2',JSON.stringify(mastered)],['a1-verben-errors-v3',JSON.stringify(errors)],
 ['a1-grammar-history-v1',JSON.stringify(grammar)],['a1-verben-success-v1',JSON.stringify(success)]
];
function save(){return storage.save('legacy',legacyEntries(saved,mistakes,practiceHistory,successes));}
function refreshLegacy(){
 try{mistakes=JSON.parse(storage.getItem('a1-verben-errors-v3')||'{}');successes=JSON.parse(storage.getItem('a1-verben-success-v1')||'{}');saved=JSON.parse(storage.getItem('a1-verben-v2')||'{}');practiceHistory=JSON.parse(storage.getItem('a1-grammar-history-v1')||'{"attempts":0,"best":0}');}catch{return false;}
 return true;
}
function recordAnswer(name,ok){if(!refreshLegacy())return false;
 if(ok){successes[name]=(successes[name]||0)+1;mistakes[name]=Math.max(0,(mistakes[name]||0)-1)}else{mistakes[name]=(mistakes[name]||0)+1;successes[name]=0}save()}
const legacyInsightTokens=new Map();
function legacyInsightId(mode,task){
 const prior=legacyInsightTokens.get(mode);
 if(prior?.task===task)return prior.id;
 const id=window.A1Flow?.newInsightId?.();
 if(id)legacyInsightTokens.set(mode,{task,id});
 return id;
}
function legacyFirst(id,mode,verbId,ok,person){if(id)window.A1Flow?.legacyInsight?.(id,{mode,verbId,ok,person,index:0,first:true});}
function safeCount(x){return Object.values(x).reduce((a,b)=>a+(Number(b)||0),0)}
function zh(t){return `<div class="zh" lang="zh-Hans" ${$('#showZh').checked?'':'hidden'}>${escapeHtml(t)}</div>`}
const mediaStatus=document.querySelector('#mediaStatus');
const statusAudio={missing:'音频尚不可用。 · Audio noch nicht verfügbar.',error:'无法播放音频，请重试。 · Audio konnte nicht abgespielt werden.',playing:'正在播放。 · Wiedergabe läuft.',ended:'播放完毕。 · Wiedergabe beendet.'};
const googlePlayer=window.A1VerbenAudio?.create(window.A1_VERBEN_GOOGLE_AUDIO,{onStatus:state=>{mediaStatus.textContent=statusAudio[state]||'';}});
// This host owns a single player. Keep the listeners across bfcache restores,
// but never resume a recording implicitly.
document.addEventListener?.('visibilitychange',()=>{if(document.hidden)googlePlayer?.stop();});
window.addEventListener?.('pagehide',()=>googlePlayer?.stop());
function speak(t,exactClip,report){if(storage.allowed?.()===false)return false;if(!googlePlayer){mediaStatus.textContent=statusAudio.missing;report?.('missing');return false;}return googlePlayer.speak(t,exactClip,report);}
function escapeHtml(t){return String(t).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
const deText=t=>'<span lang="de">'+escapeHtml(t)+'</span>';
const zhText=t=>'<span lang="zh-Hans">'+escapeHtml(t)+'</span>';
const bi=(de,cn)=>deText(de)+' · '+zhText(cn);
const correctCopy=()=>bi('✅ Richtig!','回答正确！');
const incorrectCopy=()=>bi('❌ Nicht ganz.','暂不正确。');
const choiceButton=o=>'<button class="option" lang="de" data-value="'+escapeHtml(o)+'">'+escapeHtml(o)+'</button>';
const formPrompt=p=>deText('Wähle die Verbform zu „'+persons[p]+'“.')+' '+zhText('选择与主语')+' '+deText(persons[p])+' '+zhText('（'+personZh[p]+'）搭配的动词形式。');
function wordButtons(t){return t.split(/(\s+)/).map(part=>/^\s+$/.test(part)?part:`<button type="button" class="word" lang="de" data-sentence="${escapeHtml(t)}" data-word="${escapeHtml(part.replace(/^[^A-Za-zÄÖÜäöüß]+|[^A-Za-zÄÖÜäöüß]+$/g,''))}">${escapeHtml(part)}</button>`).join('')}
// Plain fallback keeps the legacy view usable if guided boot is unavailable.
function exerciseLine(text,...parts){
 const id=JSON.stringify(parts);
 return window.A1Flow?.exerciseMarkup?.textMarkup(text,{id,verb:parts[1]})??escapeHtml(text);
}
function focusExerciseFeedback(){
 const el=content.querySelector('#feedback');
 el?.setAttribute('tabindex','-1');el?.focus();
}
function exerciseAudio(text,...parts){
 return window.A1Flow?.exerciseMarkup?.audioMarkup(JSON.stringify(parts),text)??'';
}
const wordZh={ich:'我',du:'你',er:'他',sie:'她／他们／您（依语境）',es:'它',wir:'我们',ihr:'你们',bin:'是',bist:'是',ist:'是',sind:'是',seid:'是',habe:'有',hast:'有',hat:'有',haben:'有',heiße:'叫',heißt:'叫',komme:'来自／来',kommst:'来',kommt:'来',wohne:'住',wohnst:'住',wohnt:'住',lerne:'学习',lernst:'学习',lernt:'学习',spreche:'说',sprichst:'说',spricht:'说',sprechen:'说',mache:'做',machst:'做',macht:'做',gehe:'去／走',gehst:'去／走',geht:'去／走',fahre:'乘车／开车',fährst:'乘车／开车',fährt:'乘车／开车',esse:'吃',isst:'吃',essen:'吃',trinke:'喝',trinkst:'喝',trinkt:'喝',kaufe:'买',kaufst:'买',kauft:'买',brauche:'需要',brauchst:'需要',braucht:'需要',möchte:'想要',möchtest:'想要',möchten:'想要',kann:'能／会',kannst:'能／会',können:'能／会',muss:'必须',musst:'必须',müssen:'必须',arbeite:'工作',arbeitest:'工作',arbeitet:'工作',lese:'阅读',liest:'阅读',lesen:'阅读',schreibe:'写',schreibst:'写',schreibt:'写',schreiben:'写',deutsch:'德语',englisch:'英语',china:'中国',wuhan:'武汉',berlin:'柏林',anna:'安娜',ben:'本',müde:'累的',hier:'这里',zu:'到／在',hause:'家',zeit:'时间',hunger:'饥饿',ein:'一个',eine:'一个',buch:'书',wie:'怎样／如何',aus:'来自',morgen:'明天',heute:'今天',in:'在……里',wo:'哪里',zusammen:'一起',langsam:'慢慢地',was:'什么',kaffee:'咖啡',pause:'休息',nach:'向／到',zur:'去……',schule:'学校',jetzt:'现在',mit:'和／乘',dem:'定冠词（第三格）',bus:'公交车',reis:'米饭',wasser:'水',tee:'茶',brot:'面包',obst:'水果',hilfe:'帮助',bezahlen:'付款',helfen:'帮助',arbeiten:'工作',gehen:'走／去',kommen:'来',lernen:'学习',gern:'喜欢',nachricht:'消息',e:'',mail:'邮件',machen:'做',fahren:'乘车／出发',trinken:'喝',kaufen:'买',brauchen:'需要','e-mail':'电子邮件'};
const wordInSentence={
 'Sie wohnt in Berlin.':{sie:'她'},'Wir sind zu Hause.':{sind:'在',zu:'在（zu Hause = 在家）'},'Du bist hier.':{bist:'在（表示位置）'},'Ich bin müde.':{bin:'是（与 müde 一起表示“累了”）'},'Hast du Hunger?':{hast:'有（Hunger haben = 饿了）',hunger:'饥饿（这里指“饿了”）'},'Ich komme aus China.':{komme:'来自（和 aus 连用）',aus:'从……／来自……'},'Ich mache Kaffee.':{mache:'煮／冲泡'},'Wir machen eine Pause.':{machen:'做（eine Pause machen = 休息一下）'},'Ich gehe nach Hause.':{nach:'往……去（nach Hause = 回家）'},'Gehst du zur Schule?':{zur:'去（zu der 的缩合）'},'Ich fahre mit dem Bus.':{fahre:'乘车',mit:'乘坐',dem:'定冠词（mit 后用第三格）'},'Wir fahren morgen.':{fahren:'出发'},'Wir möchten bezahlen.':{bezahlen:'付钱／结账'},'Liest du gern?':{gern:'喜欢（与 liest 一起表示“喜欢阅读”）'}
};
function attachWords(){content.querySelectorAll('[data-word]').forEach(b=>b.onclick=()=>{const w=b.dataset.word;if(!w)return;speak(w);const h=content.querySelector('#wordHelp');if(h){h.hidden=false;const k=w.toLocaleLowerCase('de-DE');const translation=wordInSentence[b.dataset.sentence]?.[k]||wordZh[k];h.replaceChildren();const strong=document.createElement('strong');strong.textContent='🔊 '+w;strong.lang='de';h.appendChild(strong);const desc=document.createElement('div');desc.textContent=translation?'中文：'+translation:'中文：请参考完整句子的翻译';h.appendChild(desc);}})}
function writeHeader(n,total,mode){
 const label=$('#counterKind'),p=$('#taskProgress');
 $('#counter').textContent=n===null?'— / '+total:n+' / '+total;
 if(label){
  label.hidden=mode!=='learned';
  if(mode==='learned')label.innerHTML=bi('Gelernte Verben','已学动词');
 }
 $('#bar').style.width=(total?n/total*100:0)+'%';
 if(p){
  p.setAttribute('aria-label',mode==='learned'?'Gelernte Verben · 已学动词':'Aktueller Lern- oder Übungsstand · 当前学习或练习进度');
  p.setAttribute('aria-valuemax',total);
  if(n===null)p.removeAttribute('aria-valuenow');else p.setAttribute('aria-valuenow',n);
  p.setAttribute('aria-valuetext',n===null?'Lernstand nicht verfügbar · 学习进度不可用':mode==='learned'?n+' von '+total+' Verben · 已学 '+n+' / '+total+' 个动词':n+' / '+total);
 }
}
function updateHeader(){
 if(['grammar','practice'].includes(tab)&&window.A1Flow?.learnedHeader){window.A1Flow.learnedHeader();return;}
 let n=tab==='home'?0:tab==='grammar'?1:tab==='practice'?Math.min(practiceIndex+1,grammarQuestions.length):tab==='learn'?idx+1:tab==='test'?Math.min(testIndex+1,testQuestions.length):tab==='conj'?conjIndex+1:qidx+1;
 const max=tab==='home'?verbs.length:tab==='grammar'?1:tab==='practice'?grammarQuestions.length:tab==='test'?testQuestions.length:verbs.length;
 if(tab==='home')n=verbs.filter(v=>saved[v[0]]).length;
 writeHeader(n,max,tab==='home'?'learned':'legacy');
 document.querySelectorAll('[data-tab]').forEach(b=>{b.classList.toggle('active',b.dataset.tab===tab);b.setAttribute('aria-current',b.dataset.tab===tab?'page':'false')});
}
function render(){
 window.A1Flow?.clearExerciseMedia?.();
  answered=false;
  if(tab==='test'&&!testQuestions.length)startTest();
  updateHeader();if(tab==='home')home();else if(tab==='learn')learn();else if(tab==='conj')conjugate();else if(tab==='gap')gap();else if(tab==='order')order();else if(tab==='grammar')grammar();else if(tab==='practice')practice();else test();
  if(['conj','gap','order','test'].includes(tab))content.querySelector('article')?.insertAdjacentHTML('afterbegin',
    '<p class="hint gv-legacy-scope">'+bi('Auswahl: '+verbs.length+' Verben (von insgesamt 152)','基础动词：'+verbs.length+'／152 个')+'</p>');
}
function home(){const learned=verbs.filter(v=>saved[v[0]]).length;const difficult=verbs.map(v=>({name:v[0],errors:mistakes[v[0]]||0})).filter(x=>x.errors>0).sort((a,b)=>b.errors-a.errors).slice(0,5);content.innerHTML=`<article class="card"><small>Dein Lernstand · 学习进度</small><h2>欢迎回来！ 👋</h2><p><span class="badge">📖 ${learned} / ${verbs.length} 个动词已学</span> <span class="badge">🎯 ${practiceHistory.best||0} / 12 语法练习最高分</span></p><div class="progress"><div style="width:${learned/verbs.length*100}%"></div></div><p class="hint">先学习动词，再练习变位，最后用小测验检验学习效果。</p><div class="actions"><button class="primary" id="homeLearn">📖 学习</button><button id="homePractice">🎯 语法练习</button><button id="homeTest">🏆 小测验</button></div></article><article class="card"><h3>🔁 Wiederholen · 复习</h3>${difficult.length?difficult.map(x=>`<p class="test-error">${escapeHtml(x.name)} · 错过 ${x.errors} 次</p>`).join(''):'<p>目前没有需要复习的错题。继续加油！</p>'}<button id="homeReview">练习容易出错的动词 →</button></article>`;$('#homeLearn').onclick=()=>{tab='learn';render()};$('#homePractice').onclick=()=>{tab='practice';render()};$('#homeTest').onclick=()=>{tab='test';render()};$('#homeReview').onclick=()=>{if(difficult.length){conjIndex=verbs.findIndex(v=>v[0]===difficult[0].name);conjPerson=0}tab='conj';render()}}
function grammar(){
 const rules=[
 ['1 · Regelmäßige Verben · 规则动词','Bei vielen Verben werden die Endungen -e, -st, -t, -en, -t, -en an den Stamm angehängt.','许多规则动词的现在时词尾依次是 -e、-st、-t、-en、-t、-en。','lernen: ich lerne · du lernst · er lernt · wir lernen'],
 ['2 · Unregelmäßige Verben · 不规则动词','Einige Verben verändern den Stamm oder haben besondere Formen. Lerne sie mit Beispielen.','有些动词会发生词干变化，或具有特殊形式，需要结合例句记忆。','sprechen: ich spreche · du sprichst · er spricht; sein: ich bin · du bist'],
 ['3 · Aussagesatz · 陈述句','Im einfachen Aussagesatz steht das konjugierte Verb an Position 2. Ein Zeitwort kann an Position 1 stehen.','德语陈述句中，变位动词通常位于第二位。时间状语也可以放在句首。','Ich lerne heute Deutsch. / Heute lerne ich Deutsch.'],
 ['4 · Ja/Nein-Frage · 一般疑问句','Bei einer Ja/Nein-Frage steht das konjugierte Verb am Anfang.','一般疑问句中，变位动词放在句首。','Lernst du Deutsch? · Hast du Zeit?'],
 ['5 · W-Frage · 特殊疑问句','Fragewort zuerst, dann das konjugierte Verb, danach meistens das Subjekt.','特殊疑问句通常是：疑问词 + 变位动词 + 主语。','Wo wohnst du? · Wie heißt du?'],
 ['6 · Verneinung · 否定','Nicht verneint häufig Verben oder Aussagen; kein verneint Nomen ohne bestimmten Artikel. Die Stellung hängt vom Satz ab.','nicht 常用于否定动作或陈述；kein 用于否定不带定冠词的名词，具体位置依句子而定。','Ich komme heute nicht. · Ich habe keine Zeit.'],
 ['7 · Modalverben · 情态动词','Nach können oder müssen steht das zweite Verb normalerweise im Infinitiv am Satzende.','können、müssen 等情态动词后，第二个动词通常以原形位于句末。','Ich kann Deutsch sprechen. · Ich muss heute arbeiten.']
 ];
 content.innerHTML='<article class="card"><h2>📚 A1-Grammatik · 语法</h2><p class="hint">每条规则都附有德语例句。页面顶部可隐藏词义和例句翻译；操作说明和语法解释仍保留。</p></article>'+rules.map(r=>`<article class="card"><h3>${escapeHtml(r[0])}</h3><p>${escapeHtml(r[1])}</p><div class="zh-guide" lang="zh-Hans">${escapeHtml(r[2])}</div><div class="tip" lang="de">${escapeHtml(r[3])}</div></article>`).join('');
}
const grammarQuestions=[
 {topic:'Regelmäßige Verben',de:'Ich _____ Deutsch.',cn:'我学习德语。',choices:['lerne','lernst','lernen'],answer:'lerne',ex:'Nach „ich“ steht bei „lernen“ die Endung -e.',zh:'主语是 ich，lernen 的词尾变成 -e。'},
 {topic:'Regelmäßige Verben',de:'Du _____ in Wuhan.',cn:'你住在武汉。',choices:['wohne','wohnst','wohnt'],answer:'wohnst',ex:'Nach „du“ steht normalerweise die Endung -st.',zh:'主语是 du，动词通常以 -st 结尾。'},
 {topic:'Unregelmäßige Verben',de:'Er _____ Deutsch.',cn:'他说德语。',choices:['spreche','spricht','sprecht'],answer:'spricht',ex:'sprechen: er spricht. Der Stammvokal verändert sich.',zh:'sprechen 是不规则动词：er spricht，词干元音发生变化。'},
 {topic:'Aussagesatz',de:'请选择正确的德语语序。',cn:'我今天学习德语。',choices:['Ich heute lerne Deutsch.','Ich lerne heute Deutsch.','Ich Deutsch lerne heute.'],answer:'Ich lerne heute Deutsch.',ex:'Im normalen Aussagesatz steht das konjugierte Verb an Position 2.',zh:'普通陈述句中，变位动词位于第二位。'},
 {topic:'Ja/Nein-Frage',de:'哪一句是动词放在句首的一般疑问句？',cn:'你学德语吗？',choices:['Du lernst Deutsch?','Lernst du Deutsch?','Deutsch du lernst?'],answer:'Lernst du Deutsch?',ex:'In neutralen Ja/Nein-Fragen steht das konjugierte Verb zuerst. „Du lernst Deutsch?“ ist als Rückfrage möglich, aber hier ist eine neutrale Frage gefragt.',zh:'中性一般疑问句中，变位动词放在句首。Du lernst Deutsch? 可以用于确认或反问，但本题要求中性问句。'},
 {topic:'W-Frage',de:'_____ wohnst du?',cn:'你住在哪里？',choices:['Was','Wo','Wer'],answer:'Wo',ex:'„Wo“ fragt nach einem Ort.',zh:'Wo 用来询问地点。'},
 {topic:'Verneinung',de:'Ich habe _____ Zeit.',cn:'我没有时间。',choices:['nicht','kein','keine'],answer:'keine',ex:'„Zeit“ ist feminin. Nach „haben“: keine Zeit.',zh:'Zeit 是阴性名词，这里用 keine 来否定。'},
 {topic:'Verneinung',de:'Ich komme heute _____.',cn:'我今天不来。',choices:['kein','keine','nicht'],answer:'nicht',ex:'„nicht“ verneint hier die Handlung „kommen“.',zh:'这里用 nicht 否定动作 kommen。'},
 {topic:'Modalverben',de:'Ich kann Deutsch _____.',cn:'我会说德语。',choices:['spreche','sprichst','sprechen'],answer:'sprechen',ex:'Nach dem Modalverb „kann“ steht der Infinitiv am Satzende.',zh:'情态动词 kann 后，另一个动词以原形放在句末。'},
 {topic:'Modalverben',de:'Wir _____ heute lernen.',cn:'我们今天必须学习。',choices:['muss','müsst','müssen'],answer:'müssen',ex:'Zu „wir“ gehört die Form „müssen“.',zh:'主语 wir 对应 müssen。'},
 {topic:'Höfliche Wünsche',de:'Ich _____ einen Tee.',cn:'我想要一杯茶。',choices:['möchte','möchtest','möchten'],answer:'möchte',ex:'„Ich möchte ...“ ist eine höfliche Bitte.',zh:'Ich möchte ... 是礼貌表达愿望的常用句型。'},
 {topic:'Unregelmäßige Verben',de:'Du _____ ein Buch.',cn:'你在读一本书。',choices:['lese','liest','lesen'],answer:'liest',ex:'lesen: du liest, er/sie/es liest.',zh:'lesen 的 du 形式为 liest。'}
];
const practicePromptDe={
  '请选择正确的德语语序。':'Wähle die richtige deutsche Wortstellung.',
  '哪一句是动词放在句首的一般疑问句？':'Bilde eine neutrale Ja/Nein-Frage, bei der das konjugierte Verb zuerst steht.'
};
function practice(){
 const total=grammarQuestions.length;
 if(practiceIndex>=total){
  if(!practiceFinished){
   practiceHistory.attempts=(practiceHistory.attempts||0)+1;
   practiceHistory.best=Math.max(practiceHistory.best||0,practiceCorrect);save();practiceFinished=true;
  }
  content.innerHTML=`<article class="card"><h2>${bi('🎯 Grammatiktraining abgeschlossen!','语法练习完成！')}</h2>
    <p>${bi(practiceCorrect+' / '+total+' richtig',practiceCorrect+' / '+total+' 道答对')}</p>
    <p>${practiceWrong.length?bi('Diese Antworten kannst du wiederholen:','建议复习以下内容：'):bi('Alles richtig!','太棒了！全部答对。')}</p>
    ${practiceWrong.map(x=>`<div class="test-error">${bi(x.topic,topicZh[x.topic]||x.topic)}: ${deText(x.answer)}</div>`).join('')}
    <button class="primary" id="againGrammar">${bi('Noch einmal üben ↻','再练一次')}</button></article>`;
  $('#againGrammar').onclick=()=>{practiceIndex=0;practiceCorrect=0;practiceWrong=[];practiceFinished=false;practiceChoice=null;render()};return;
 }
 const q=grammarQuestions[practiceIndex], n=practiceIndex+1;
 const prompt=Object.prototype.hasOwnProperty.call(practicePromptDe,q.de)?bi(practicePromptDe[q.de],q.de):deText(q.de);
 content.innerHTML=`<article class="card"><small>${bi(q.topic+' · Frage '+n+'/'+total,(topicZh[q.topic]||q.topic)+' · 第 '+n+'/'+total+' 题')}</small><p class="hint">${bi('Diese Basisrunde hat eine eigene Wertung; sie fließt nicht in die Verben-Analyse ein.','此基础练习独立计分，不计入动词分析。')}</p>
   <h2>${prompt}</h2>${zh(q.cn)}<div class="choices">${q.choices.map((a,i)=>`<button class="option" lang="de" data-choice="${i}">${escapeHtml(a)}</button>`).join('')}</div>
   <div id="feedback" aria-live="polite"></div></article><button class="primary" id="nextGrammar" hidden>${bi('Nächste Frage →','下一题')}</button><button id="restartGrammar">${bi('Runde neu starten','重新开始本轮')}</button>`;
 const choices=[...content.querySelectorAll('[data-choice]')];
 $('#restartGrammar').onclick=()=>{if(confirm('Diese Runde neu starten? · 重新开始本轮？')){practiceIndex=0;practiceCorrect=0;practiceWrong=[];practiceFinished=false;practiceChoice=null;render();}};
 function showPracticeAnswer(){
  const chosen=q.choices[practiceChoice],ok=chosen===q.answer;
  choices.forEach(x=>{x.disabled=true;if(q.choices[Number(x.dataset.choice)]===q.answer)x.classList.add('correct')});
  if(!ok)choices[practiceChoice].classList.add('wrong');
  $('#feedback').innerHTML=`<div class="feedback">${ok?correctCopy():bi('❌ Richtige Antwort:','正确答案：')+' '+deText(q.answer)}
    <p lang="de">${escapeHtml(q.ex)}</p><div class="zh-guide" lang="zh-Hans">${escapeHtml(q.zh)}</div></div>`;
  $('#nextGrammar').hidden=false;
 }
 if(practiceChoice!==null)showPracticeAnswer();
 choices.forEach((b,i)=>b.onclick=()=>{
  if(tab!=='practice'||practiceChoice!==null)return;
  practiceChoice=i;
  if(q.choices[i]===q.answer)practiceCorrect++;else practiceWrong.push({topic:q.topic,answer:q.answer});
  showPracticeAnswer();
 });
 $('#nextGrammar').onclick=()=>{if(tab==='practice'&&practiceChoice!==null){practiceIndex++;practiceChoice=null;render()}};

}
function learn(){let v=verbs[idx];content.innerHTML=`<article class="card"><div class="verb" lang="de">${escapeHtml(v[0])}</div>${zh(v[1])}<button id="speakVerb">🔊 听动词</button> <span class="badge">${saved[v[0]]?'✓ 已学':'○ 待学习'}</span><h3>Präsens · 现在时</h3><table class="conj" lang="de" aria-label="德语现在时动词变位表">${persons.map((p,i)=>`<tr><td>${p}</td><td>${escapeHtml(v[2][i])}</td></tr>`).join('')}</table><h3>例句 <small lang="de">· Beispielsätze</small></h3>${v[3].map((s,i)=>`<div class="sentence"><div class="de">${wordButtons(s[0])} <button data-say="${i}" aria-label="听德语例句">🔊</button></div>${zh(s[1])}</div>`).join('')}<div id="wordHelp" class="word-help" hidden aria-live="polite"></div></article><div class="actions"><button id="prev" ${idx===0?'disabled':''}>← 上一个</button><button id="mark">${saved[v[0]]?'✓ 已学':'✓ 标为已学'}</button><button class="primary" id="next">${idx===verbs.length-1?'回到第一个':'继续 →'}</button></div><p class="subtle">已学：${Object.keys(saved).filter(k=>saved[k]===true).length} / ${verbs.length} 个动词 · 待复习错题：${safeCount(mistakes)}</p>`;$('#speakVerb').onclick=()=>speak(v[0]);attachWords();content.querySelectorAll('[data-say]').forEach(b=>b.onclick=()=>speak(v[3][Number(b.dataset.say)][0]));$('#prev').onclick=()=>{idx=Math.max(0,idx-1);render()};$('#mark').onclick=()=>{saved[v[0]]=!saved[v[0]];save();render()};$('#next').onclick=()=>{idx=(idx+1)%verbs.length;render()}}
// Each gap is built from an authentic example sentence, not an invented nonsensical sentence.
const gapItems=verbs.map((v,i)=>{for(const example of v[3]){const sentence=example[0];const matches=[...sentence.matchAll(/[A-Za-zÄÖÜäöüß]+/g)];for(const m of matches){const form=v[2].find(f=>f.toLocaleLowerCase('de-DE')===m[0].toLocaleLowerCase('de-DE'));if(form){return {vi:i,sentence:sentence.slice(0,m.index)+'_____'+sentence.slice(m.index+m[0].length),target:form,full:sentence,zh:example[1]}}}}throw new Error('Keine passende Verbform in Beispielsätzen: '+v[0])});
function conjugate(){
 const v=verbs[conjIndex],p=conjPerson,target=v[2][p],opts=optionsFor(target,conjIndex),insightId=legacyInsightId('conjugation',conjIndex+':'+p);
 content.innerHTML=`<article class="card"><small>${bi('Konjugation','动词变位')}</small><h2 lang="de">${escapeHtml(v[0])}</h2>
   ${zh(v[1])}<p>${formPrompt(p)}</p>${opts.map(choiceButton).join('')}<div id="feedback" role="status"></div></article>
   <button class="primary" id="nextConj" hidden>${bi('Weiter →','继续')}</button>`;
 content.querySelectorAll('[data-value]').forEach(b=>b.onclick=()=>{
  if(answered)return;answered=true;
  const ok=b.dataset.value===target;recordAnswer(v[0],ok);legacyFirst(insightId,'conjugation',v[0],ok,p);
  content.querySelectorAll('[data-value]').forEach(x=>{x.disabled=true;if(x.dataset.value===target)x.classList.add('correct')});
  if(!ok)b.classList.add('wrong');
  $('#feedback').innerHTML=(ok?correctCopy():bi('❌ Richtige Antwort:','正确答案：'))+' '+deText(persons[p]+' '+target);
  $('#nextConj').hidden=false;
 });
 $('#nextConj').onclick=()=>{legacyInsightTokens.delete('conjugation');conjPerson=(conjPerson+1)%6;if(conjPerson===0)conjIndex=(conjIndex+1)%verbs.length;render()};
}
function shuffled(choices){
 const a=[...choices];
 for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}
 return a;
}
function optionsFor(target,vi,finite=false){
 const v=verbs[vi],forms=[...new Set([...v[2],v[0]].map(x=>finite?x.split(/\s+/u)[0]:x))];
 return shuffled([target,...forms.filter(x=>x!==target).slice(0,3)]);
}
function gap(){
 const item=gapItems[qidx],v=verbs[item.vi],insightId=legacyInsightId('gap',qidx);
 // Expansion choices fill the exact printed gap, not a full conjugated phrase.
 const opts=item.options?shuffled(item.options):optionsFor(item.target,item.vi,['anrufen','abfahren','einsteigen','aussteigen','aufstehen','einkaufen'].includes(v[0])&&!item.target.includes(' '));
 content.innerHTML=`<article class="card"><small>${bi('Wähle die richtige Verbform','选择正确的动词形式')}</small>
   <h2 lang="de">${escapeHtml(v[0])}</h2>${zh(item.zh)}<h2 lang="de">${exerciseLine(item.sentence,'legacy-gap',v[0],'prompt')}</h2>
   ${opts.map(choiceButton).join('')}<div id="feedback" role="status"></div></article>
   <button class="primary" id="nextQ" hidden>${bi('Nächste Frage →','下一题')}</button>`;
 content.querySelectorAll('[data-value]').forEach(b=>b.onclick=()=>{
  if(answered)return;answered=true;
  const ok=b.dataset.value===item.target;recordAnswer(v[0],ok);legacyFirst(insightId,'gap',v[0],ok);b.classList.add(ok?'correct':'wrong');
  content.querySelectorAll('[data-value]').forEach(x=>{x.disabled=true;if(x.dataset.value===item.target)x.classList.add('correct')});
  $('#feedback').innerHTML=`<div class="feedback">${ok?correctCopy():incorrectCopy()}<p lang="de"><strong>${exerciseLine(item.full,'legacy-gap',v[0])}</strong></p>
    ${exerciseAudio(item.full,'legacy-gap',v[0])}<br>
    ${deText(v[0]+' → '+item.target)}<p class="tip">${bi('Achte auf die Person und die richtige Verbform.','请注意主语人称和正确的动词变位。')}</p></div>`;
  $('#nextQ').hidden=false;focusExerciseFeedback();
 });
 $('#nextQ').onclick=()=>{legacyInsightTokens.delete('gap');qidx=(qidx+1)%verbs.length;render()};
}
function order(){
 const v=verbs[qidx],s=v[3][orderRound%v[3].length],words=s[0].replace(/[.!?]$/,'').split(' ');
 const insightId=legacyInsightId('order',qidx+':'+orderRound);
 const scrambled=shuffled(words.map((_,i)=>i));
 if(scrambled.length>1&&scrambled.every((x,i)=>x===i))scrambled.reverse();
 selected=[];
 const orderWord=(i,k)=>k===0?words[i].charAt(0).toLocaleUpperCase('de-DE')+words[i].slice(1):i===0&&['Ich','Du','Er','Es','Wir','Ihr'].includes(words[i])?words[i].toLocaleLowerCase('de-DE'):words[i];
 content.innerHTML=`<article class="card"><small>${bi('Baue den Satz','组成句子')}</small>${zh(s[1])}
   <h2>${bi('Tippe die Wörter in der richtigen Reihenfolge an.','请按正确顺序点击单词。')}</h2>${!['Ich lerne Deutsch.','Wir lernen zusammen.'].includes(s[0])?'<p class="hint">Beginne mit „'+escapeHtml(words[0])+'“. 请以 „'+escapeHtml(words[0])+'“ 开头。</p>':''}
   <p class="hint">${bi('Tippe ein Wort im Antwortfeld an, um es zurückzunehmen.','点击答案中的单词可撤销。')}</p>
   <div class="answer" id="answer" role="group" aria-label="Meine Antwort · 我的答案"></div>
   <div class="wordbank" id="bank" role="group" aria-label="Wortauswahl · 待选德语单词"></div><div id="feedback" role="status"></div>
   <div class="row"><button id="undo">${bi('↶ Rückgängig','撤销上一步')}</button><button class="primary" id="check">${bi('Antwort prüfen ✓','检查答案')}</button></div></article>
   <button class="primary" id="nextQ" hidden>${bi('Nächster Satz →','下一句')}</button>`;
 function paint(){
  const bank=$('#bank'),answer=$('#answer');bank.replaceChildren();answer.replaceChildren();
  scrambled.forEach(i=>{let b=document.createElement('button');b.lang='de';b.textContent=orderWord(i,selected.length);b.disabled=selected.includes(i);b.onclick=()=>{selected.push(i);paint()};bank.appendChild(b)});
  selected.forEach((i,k)=>{let b=document.createElement('button');b.lang='de';b.textContent=orderWord(i,k);b.onclick=()=>{selected.splice(k,1);paint()};answer.appendChild(b)});
 }
 paint();$('#undo').onclick=()=>{selected.pop();paint()};
 $('#check').onclick=()=>{
  if(selected.length!==words.length){
   $('#feedback').innerHTML='<div class="feedback">'+bi('Bitte alle Wörter auswählen.','请选完所有单词。')+'</div>';return;
  }
  const attempt=selected.map(orderWord).join(' '), main=words.join(' '), accepted=[main];
  if(s[0]==='Ich lerne Deutsch.')accepted.push('Deutsch lerne ich');if(s[0]==='Wir lernen zusammen.')accepted.push('Zusammen lernen wir');
  const ok=accepted.includes(attempt);recordAnswer(v[0],ok);legacyFirst(insightId,'order',v[0],ok);
  const rule=/\?$/.test(s[0])?
    bi('Frage: Das konjugierte Verb steht oft am Anfang (Ja/Nein-Frage) oder nach dem Fragewort.','疑问句：动词常在句首或疑问词之后。'):
    bi('Aussagesatz: Das konjugierte Verb steht normalerweise an Position 2.','陈述句：变位动词通常在第二位。');
  $('#feedback').innerHTML=`<div class="feedback">${ok?correctCopy():bi('❌ Richtige Reihenfolge:','正确顺序：')}<p lang="de"><strong>${exerciseLine(s[0],'legacy-order',v[0],orderRound%v[3].length)}</strong></p>
    ${exerciseAudio(s[0],'legacy-order',v[0],orderRound%v[3].length)}
    ${ok&&attempt!==main?'<p>'+bi('Diese Reihenfolge ist auch richtig.','这个语序也正确。')+'</p>':''}<p class="tip">${rule}</p></div>`;
  $('#check').disabled=true;$('#undo').disabled=true;content.querySelectorAll('#bank button,#answer button').forEach(b=>b.disabled=true);$('#nextQ').hidden=false;focusExerciseFeedback();
 };
 $('#nextQ').onclick=()=>{orderRound++;qidx=(qidx+1)%verbs.length;render()};
}
let testFlushed=false;
function startTest(){testFlushed=false;testMistakes=[];const pool=Array.from({length:verbs.length},(_,i)=>i).sort((a,b)=>(mistakes[verbs[b][0]]||0)-(mistakes[verbs[a][0]]||0));const learnedPool=pool.filter(i=>{const id=verbs[i][0],pin=window.A1Flow?.repeatStatus?.(id);return pin?pin==='learned':saved[id]||window.A1Flow?.learned(id);});if(learnedPool.length)pool.splice(0,pool.length,...learnedPool);const priority=pool.filter(i=>(mistakes[verbs[i][0]]||0)>0).slice(0,5);const rest=pool.filter(i=>!priority.includes(i));for(let i=rest.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[rest[i],rest[j]]=[rest[j],rest[i]]}testQuestions=[...priority,...rest].slice(0,10).map(vi=>{const p=Math.floor(Math.random()*6);return {vi,p,opts:optionsFor(verbs[vi][2][p],vi),choice:null};});testIndex=0;score=0}
function test(){
 const total=testQuestions.length,goal=Math.ceil(total*0.8);
 if(testIndex>=total){
  if(!testFlushed&&testQuestions.every(q=>q.choice!==null)&&!document.body?.hasAttribute?.('data-exam-blocked')){
    testFlushed=true;
    for(const q of testQuestions){const v=verbs[q.vi],ok=q.choice===v[2][q.p];recordAnswer(v[0],ok);legacyFirst(q.insightId,'test',v[0],ok,q.p);}
  }
  content.innerHTML=`<article class="card"><h2>${bi('🏆 Verben-Quiz abgeschlossen!','小测验完成！')}</h2>
    <h2>${bi(score+' / '+total+' richtig',score+' / '+total+' 道答对')} · ${Math.round(score/total*100)}%</h2>
    <p class="badge">${score>=goal?bi('Übungsziel erreicht','已达到练习目标'):bi('Weiter üben','还需继续练习')}</p>
    <p>${score>=goal?bi('Sehr gut!','太棒了！'):bi('Versuch es noch einmal.','继续加油！')}</p>
    ${testMistakes.length?'<h3>'+bi('Diese Verbformen kannst du wiederholen','建议复习以下动词形式')+'</h3>'+testMistakes.map(x=>'<div class="test-error" lang="de">'+escapeHtml(x)+'</div>').join(''):''}
    <button class="primary" id="again">${bi('Noch einmal testen','再测一次')}</button></article>`;
  $('#again').onclick=()=>{startTest();render()};return;
 }
 const q=testQuestions[testIndex],v=verbs[q.vi],target=v[2][q.p],opts=q.opts,locked=q.choice!==null,n=testIndex+1;
 content.innerHTML=`<article class="card"><small>${bi('Verben-Quiz · Frage '+n+' / '+total,'小测验 · 第 '+n+' / '+total+' 题')}</small>
   <h2 lang="de">${escapeHtml(v[0])}</h2><p>${formPrompt(q.p)}</p>${opts.map(choiceButton).join('')}<div id="feedback" role="status"></div></article>
   <button class="primary" id="advance" hidden>${bi('Weiter →','继续')}</button><button type="button" id="restartVerbTest">${bi('Test neu starten','重新开始小测验')}</button>`;
 const buttons=content.querySelectorAll('[data-value]');
  function showAnswer(){
    for(const b of buttons){b.disabled=true;b.setAttribute('aria-pressed',String(b.dataset.value===q.choice));}
    $('#feedback').innerHTML=bi('Antwort erfasst. Ergebnis am Ende.','已记录回答，结束后查看结果。');
    $('#advance').hidden=false;
  }
  if(locked)showAnswer();
  buttons.forEach(b=>b.onclick=()=>{
    if(tab!=='test'||testQuestions[testIndex]!==q||q.choice!==null)return;
    q.choice=b.dataset.value;
    const ok=q.choice===target;
    if(ok)score++;else testMistakes.push(persons[q.p]+' '+target+' ('+v[0]+')');
    q.insightId??=window.A1Flow?.newInsightId?.();showAnswer();
  });
  $('#advance').onclick=()=>{if(tab==='test'&&testQuestions[testIndex]===q&&q.choice!==null){testIndex++;render();}};
  $('#restartVerbTest').onclick=()=>{if(confirm('Diesen Test neu starten? · 重新开始本次小测验？')){startTest();render();}};}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render()});$('#showZh').onchange=()=>{if(window.A1Flow?.isActive()){window.A1Flow.onZh();return;}content.querySelectorAll('.zh, .gv-translation').forEach(el=>el.hidden=!$('#showZh').checked)};$('#reset').onclick=()=>{
 if(!confirm('Nur den Verben-Lernstand auf diesem Gerät zurücksetzen? Das lässt sich nicht rückgängig machen.\n仅重置本设备上的动词学习进度？此操作无法撤销。'))return;
 const grammar={attempts:0,best:0}, entries=legacyEntries({},{},grammar,{});
 const ok=window.A1Flow?window.A1Flow.reset(entries):storage.save('reset',entries);
 if(!ok)return;
 legacyInsightTokens.clear();saved={};mistakes={};successes={};practiceHistory=grammar;testQuestions=[];testMistakes=[];testIndex=0;score=0;testFlushed=false;practiceIndex=0;practiceCorrect=0;practiceWrong=[];practiceFinished=false;practiceChoice=null;
 idx=0;qidx=0;conjIndex=0;conjPerson=0;
 if(!window.A1Flow)render();
};try{render()}catch(e){console.error(e);content.textContent='无法加载练习，请重新打开网页。'}

window.A1Legacy={
 mount:content,
 base:()=>verbs.slice(0,20).map(v=>JSON.parse(JSON.stringify(v))),
 extend:added=>{for(const v of added){
   if(verbs.some(r=>r[0]===v.de))continue;
   const t=v.task,vi=verbs.length,full=t.solution?.de||t.solution||t.de.replace(/_{2,}/,t.options[t.correct]);
   verbs.push([v.de,v.zh,v.forms,v.examples]);
   gapItems.push({vi,sentence:t.de,target:t.options[t.correct],options:[...t.options],full,zh:t.solution?.zh||t.zh});
 }},
 grammarQuestions:()=>grammarQuestions.map(q=>({...q,choices:[...q.choices]})),
 mastered:()=>({...saved}),
 zh:()=>$('#showZh').checked,
 header:writeHeader,
 open:mode=>{tab=mode;render();},
 play:speak,
 playLevelClip(record,report){
   if(document.body?.hasAttribute('data-exam-blocked')||!record||typeof record.text!=='string'||typeof record.clip!=='string')return false;
   if(record.repo==='kurs'&&/^medien\/lernen\/[0-9a-f]{64}\.wav$/.test(record.clip))return speak(record.text,record.clip,report);
   if(record.repo==='verben'&&/^audio\/[0-9a-f]{24}\.(?:mp3|wav)$/.test(record.clip))return speak(record.text,'shared-'+record.clip,report);
   return false;
 },
 stop:()=>{googlePlayer?.stop();mediaStatus.textContent='';},
 wordMeaning:(w,sentence)=>wordInSentence[sentence]?.[w.toLocaleLowerCase('de-DE')]||wordZh[w.toLocaleLowerCase('de-DE')]
};

// Legacy objective actions also share the browser's exclusive progress transaction.
document.addEventListener?.('click',event=>{
 const target=event.target.closest?.('button');
 if(target&&storage.allowed?.()===false){event.preventDefault();event.stopImmediatePropagation();return;}
 if(!target||(!content.contains(target)&&target.id!=='reset')||!window.A1Flow?.coordinate)return;
 if(!target.matches('[data-value],#check,#nextQ,#nextConj,#nextTest,#nextPractice,#advance,#reset,#mark,#nextGrammar,#practiceNext'))return;
 if(typeof target.onclick!=='function'||target.disabled)return;
 const handler=target.onclick;
 event.preventDefault();event.stopImmediatePropagation();
 void window.A1Flow.coordinate(()=>{if((content.contains(target)||target.id==='reset')&&!target.disabled&&(target.id==='reset'||refreshLegacy()))handler.call(target,event);},{resetRequested:target.id==='reset'});
},true);
