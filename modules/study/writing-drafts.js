// Temporary answers belong only to the current document. No storage or
// backup API is called, even for exercises that ask for contact details.
export function createWritingDrafts(limit=20){
  const drafts=new Map();
  return {
    forTask(setId,entryId){
      const key=JSON.stringify([setId,entryId]);
      return {
        read:()=>drafts.get(key)?.slice(),
        write(values){
          drafts.delete(key);
          if(values.some(value=>value.trim()))drafts.set(key,values.slice());
          while(drafts.size>limit)drafts.delete(drafts.keys().next().value);
        },
      };
    },
    clear:()=>drafts.clear(),
  };
}
