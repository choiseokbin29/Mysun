/* No messages or passwords cached. IndexedDB stores only an unread count and a
   revocable count-only token so badges can update after the screen locks. */
self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
function openState(){return new Promise((resolve,reject)=>{const r=indexedDB.open('pair-notification-state',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function stateGet(key){const db=await openState();try{return await new Promise((resolve,reject)=>{const r=db.transaction('state').objectStore('state').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}finally{db.close()}}
async function stateSet(key,value){const db=await openState();try{await new Promise((resolve,reject)=>{const t=db.transaction('state','readwrite');t.objectStore('state').put(value,key);t.oncomplete=()=>resolve();t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error)})}finally{db.close()}}
async function serverUnread(){const token=await stateGet('token');if(!token)return null;try{const r=await fetch('/api/push/badge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),cache:'no-store',signal:AbortSignal.timeout(5000)});if(!r.ok)return null;const d=await r.json();return Number.isSafeInteger(d.unread)&&d.unread>=0?d.unread:null}catch{return null}}
async function applyBadge(count){await stateSet('unread',count);try{if(count>0)await self.navigator.setAppBadge?.(count);else await self.navigator.clearAppBadge?.()}catch{}const notifications=await self.registration.getNotifications();await Promise.all(notifications.map(async n=>{if(n.tag.startsWith('pair-new-message')&&(count===0||n.data?.unread>count)){const remaining=Math.max(0,5000-(Date.now()-(n.data?.shownAt||0)));if(remaining)await new Promise(r=>setTimeout(r,remaining));if(Number(await stateGet('unread'))===count)n.close()}}))}
// Serialize reads/pushes so a delayed response cannot overwrite a newer count.
let queue=Promise.resolve();function enqueue(task){const work=queue.then(task);queue=work.catch(()=>{});return work}
self.addEventListener('message',event=>{const d=event.data;if(!event.source||new URL(event.source.url).origin!==self.location.origin)return;if(d?.type==='pair-badge-token'&&/^[a-f0-9]{64}$/.test(d.token)){event.waitUntil(enqueue(async()=>{await stateSet('token',d.token);const n=await serverUnread();if(n!==null)await applyBadge(n)}))}else if(d?.type==='pair-badge-refresh'){event.waitUntil(enqueue(async()=>{const n=await serverUnread();if(n!==null)await applyBadge(n)}))}else if(d?.type==='pair-badge-disable'){event.waitUntil(enqueue(async()=>{await stateSet('token',null);await applyBadge(0)}))}});
let notificationSequence=0;
self.addEventListener('push',event=>{event.waitUntil((async()=>{
 // Notification display must never depend on an IndexedDB read or a badge fetch.
 const tag='pair-new-message-'+Date.now()+'-'+(++notificationSequence);
 const options={body:'새 메시지가 도착했어요. 눌러서 확인하세요.',icon:'/favicon.svg',badge:'/notification-badge.svg',tag,renotify:true,silent:false,requireInteraction:true,vibrate:[180,80,180],data:{url:'/',unread:null,shownAt:Date.now()}};
 await self.registration.showNotification('에너지AI · 우리 사이',options);
 await enqueue(async()=>{try{let count=await serverUnread();if(count===null)count=Number(await stateGet('unread')||0)+1;await stateSet('unread',count);try{if(count>0)await self.navigator.setAppBadge?.(count);else await self.navigator.clearAppBadge?.()}catch{}}catch{}});
})())});
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});for(const client of windows){if(new URL(client.url).origin===self.location.origin){await client.focus();client.postMessage({type:'pair-open-notification'});return}}await self.clients.openWindow(new URL('/',self.location.origin).href)})())});
