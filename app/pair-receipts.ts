export function isOwnMessage(m:any,c:{role:string;deviceId?:string}){return m.senderDevice&&c.deviceId?m.senderDevice===c.deviceId:m.sender===c.role;}
export function readByOther(m:any,reads:any[]){return reads.some(r=>(m.senderDevice?r.deviceId&&r.deviceId!==m.senderDevice:r.role!==m.sender)&&(r.messageTime>m.created||r.messageTime===m.created&&r.messageId>=m.id));}
