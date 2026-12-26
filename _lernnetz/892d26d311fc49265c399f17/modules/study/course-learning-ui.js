// Shared presentation and dismissal only; callers own their records and audio.
export function bindWordTipDismissal(holder,button,close){
  const doc=holder.ownerDocument;
  const click=event=>{
    if(!holder.contains(event.target))close();
  };
  const escape=event=>{
    if(event.key!=='Escape'||event.defaultPrevented)return;
    const restore=holder.contains(doc.activeElement);
    if(restore)event.preventDefault();
    close();
    if(restore&&button.isConnected)button.focus({preventScroll:true});
  };
  // Close the old tip before an outside control can start a new audio clip.
  doc.addEventListener('click',click,true);
  doc.addEventListener('keydown',escape);
  return ()=>{
    doc.removeEventListener('click',click,true);
    doc.removeEventListener('keydown',escape);
  };
}
export const answerResultCopy=ok=>ok?['Richtig.','答对了。']:['Noch nicht richtig.','还不正确。'];

export function accuracyCopy(stars,correct,total){
  if(!total||correct===null)return ['Treffsicherheit: noch nicht bewertet','答题准确率：尚未评分'];
  return ['Treffsicherheit: '+stars+'/5 Sterne · '+correct+' von '+total+' richtig',
    '答题准确率：'+stars+'/5 星 · '+total+' 题中答对 '+correct+' 题'];
}
