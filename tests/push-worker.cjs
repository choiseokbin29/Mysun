const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const handlers={},store=new Map(),badges=[],notifications=[];let count=1;
const database={close(){},transaction(){const t={objectStore:()=>({get:key=>{const r={};queueMicrotask(()=>{r.result=store.get(key);r.onsuccess?.()});return r},put:(v,k)=>{store.set(k,v);queueMicrotask(()=>t.oncomplete?.())}})};return t}};
const registration={getNotifications:async()=>notifications.filter(n=>!n.closed),showNotification:async(title,options)=>{for(const n of notifications)if(n.tag===options.tag)n.closed=true;notifications.push({title,...options,close(){this.closed=true}})}};
const timers=[];let fakeNow=1000;const ctx={Date:{now:()=>fakeNow},setTimeout:(cb,ms)=>{timers.push(ms);fakeNow+=ms;queueMicrotask(cb)},URL,Promise,Number,JSON,AbortSignal,console,indexedDB:{open(){const r={};queueMicrotask(()=>{r.result=database;r.onsuccess?.()});return r}},fetch:async()=>({ok:true,json:async()=>({unread:count})}),self:{addEventListener:(type,fn)=>handlers[type]=fn,skipWaiting(){},clients:{claim(){},matchAll:async()=>[]},location:{origin:'https://pair.test'},navigator:{setAppBadge:async n=>badges.push(n),clearAppBadge:async()=>badges.push(0)},registration}};
vm.runInNewContext(fs.readFileSync('public/pair-sw.js','utf8'),ctx);
async function emit(type,data){let pending;handlers[type]({...data,waitUntil:p=>pending=p});await pending}
(async()=>{
await emit('message',{source:{url:'https://pair.test/'},data:{type:'pair-badge-token',token:'a'.repeat(64)}});
await emit('push');assert.equal(badges.at(-1),1);assert.match(notifications.at(-1).body,/새 메시지/);
count=2;await emit('push');assert.equal(badges.at(-1),2);assert.match(notifications.at(-1).body,/새 메시지/);assert.equal(notifications.filter(n=>!n.closed).length,2);
assert.equal(notifications.at(-1).silent,false);assert.ok(notifications.at(-1).vibrate.length);
count=0;await emit('message',{source:{url:'https://pair.test/'},data:{type:'pair-badge-refresh'}});assert.equal(badges.at(-1),0);assert.equal(notifications.filter(n=>!n.closed).length,0);assert.ok(timers.some(ms=>ms>=5000));
ctx.indexedDB.open=()=>{throw Error('storage blocked')};await emit('push');assert.match(notifications.at(-1).body,/새 메시지/);assert.equal(notifications.filter(n=>!n.closed).length,1);
assert.equal(store.has('text'),false);console.log('PASS: background pushes set OS notification + badge 1→2; server read clears badge and message notifications; only count/token stored.');
})().catch(e=>{console.error(e);process.exit(1)});
