'use client';
// Some embedded/privacy browsers throw even when obtaining localStorage.
// Keep non-secret preferences in memory when persistence is unavailable.
function safeStore(kind:'localStorage'|'sessionStorage'){
 const memory=new Map<string,string>();
 return {
  getItem(key:string):string|null{try{const value=window[kind].getItem(key);if(value!==null){memory.set(key,value);return value}}catch{}return memory.get(key)??null},
  setItem(key:string,value:string){memory.set(key,value);try{window[kind].setItem(key,value)}catch{}},
  removeItem(key:string){memory.delete(key);try{window[kind].removeItem(key)}catch{}}
 };
}
export const safeLocal=safeStore('localStorage');
export const safeSession=safeStore('sessionStorage');
