// Share pending/successful reads; a failed read is tried only on the next caller action.
export function retryableRead(read) {
 const cached=new Map();
 return key=>{
   if(!cached.has(key)){
     const request=Promise.resolve().then(()=>read(key));
     cached.set(key,request);
     void request.catch(()=>{if(cached.get(key)===request)cached.delete(key);});
   }
   return cached.get(key);
 };
}
