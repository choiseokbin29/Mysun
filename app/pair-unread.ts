import {env} from 'cloudflare:workers';
export async function unreadForDevice(deviceId:string,role:string){
 const room='pair-room-v1';
 const row=await env.DB!.prepare("SELECT data FROM records WHERE id=? AND kind='pair-read' AND parent=?").bind('pair-read-device-'+deviceId,room).first<{data:string}>();
 const read=row?JSON.parse(row.data):{};
 const result=await env.DB!.prepare("SELECT COUNT(*) AS count FROM records WHERE kind='pair-message' AND json_extract(data,'$.type')<>'deleted' AND parent=? AND ((coalesce(json_extract(data,'$.senderDevice'),'')<>'' AND json_extract(data,'$.senderDevice')<>?) OR (coalesce(json_extract(data,'$.senderDevice'),'')='' AND json_extract(data,'$.sender')<>?)) AND (created>? OR (created=? AND id>?))").bind(room,deviceId,role,read.messageTime||'',read.messageTime||'',read.messageId||'').first<{count:number}>();
 return result?.count||0;
}
