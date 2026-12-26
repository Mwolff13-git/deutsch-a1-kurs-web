// Course-owned namespace. Backup protocol keys are unchanged; only storage slots differ.
(function (root) {
  'use strict';
  const prefix = 'a1-kurs:verben:';
  const failed = new Set();
  function indicate(scope, ok) {
    if (ok && scope==='reset') failed.clear();
    else if (ok) failed.delete(scope);
    else failed.add(scope);
    const status=root.document?.querySelector('#verbStorageStatus');
    if(status)status.hidden=failed.size===0;
    return ok;
  }
  function allowed(){
    if(root.document?.body?.hasAttribute('data-exam-blocked'))return false;
    try{
      const raw=root.localStorage.getItem('de-a1.exam-attempts.v1');
      if(raw===null)return true;
      const state=JSON.parse(raw);
      return state?.schemaVersion===1&&state.current===null&&state.completed!==null&&typeof state.completed==='object'&&!Array.isArray(state.completed);
    }catch{return false;}
  }
  function save(scope, entries) {
    if(!allowed())return false;
    const previous=[], written=[];
    const write=(storage,key,value)=>value===null?storage.removeItem(key):storage.setItem(key,value);
    try {
      const storage=root.localStorage;
      for(const [key,value] of entries) previous.push([prefix+key,storage.getItem(prefix+key),value]);
      for(const [key,old,value] of previous){
        if(old===value)continue;
        write(storage,key,value);
        written.push([key,old,value]);
      }
      return indicate(scope,true);
    } catch {
      // Restore earlier successful members of this batch, without overwriting any newer value.
      for(const [key,old,value] of written.reverse())try{
        const storage=root.localStorage;
        if(storage.getItem(key)===value)write(storage,key,old);
      }catch{}
      return indicate(scope,false);
    }
  }
  root.A1CourseVerbsStorage = Object.freeze({
    getItem(key) { return root.localStorage.getItem(prefix + key); },
    setItem(key, value) { if(!allowed())throw Error('blocked');root.localStorage.setItem(prefix + key, value); },
    removeItem(key) { if(!allowed())throw Error('blocked');root.localStorage.removeItem(prefix + key); },
    save, allowed, report:indicate
  });
})(window);
