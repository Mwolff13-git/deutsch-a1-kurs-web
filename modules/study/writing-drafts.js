// Temporary answers belong only to the current document. No storage or
// backup API is called, even for exercises that ask for contact details.
export function createWritingDrafts(limit=20){
  const drafts=new Map();
  return {
    forTask(setId,entryId){
      const key=JSON.stringify([setId,entryId]);
      return {
        read:()=>drafts.get(key)?.values?.slice(),
        isDirty:()=>drafts.get(key)?.dirty===true,
        confirm(){const draft=drafts.get(key);if(draft)draft.dirty=false;},
        write(values){
          drafts.delete(key);
          drafts.set(key,{values:values.some(value=>value.trim())?values.slice():undefined,dirty:true});
          while(drafts.size>limit)drafts.delete(drafts.keys().next().value);
        },
      };
    },
    clear:()=>drafts.clear(),
  };
}
