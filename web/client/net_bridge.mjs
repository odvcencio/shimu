// Compiled from web/client/browser/net_bridge.kd. Rebuild with kuda run cmd/browser.
export {kd_NET_STATE as NET_STATE};
export {kd_CreateNetBridge as createNetBridge};
const kd_NET_STATE=globalThis.Object.freeze(({IDLE:"idle",CONNECTING:"connecting",OPEN:"open",RECONNECTING:"reconnecting",CLOSED:"closed",}));
function kd_toBinaryPayload(kd_data){
const kd_env=globalThis;
if((kd_data instanceof kd_env.Uint8Array)){
if(((kd_data.byteOffset===0)&&(kd_data.byteLength===kd_data.buffer.byteLength))){
return kd_data;
}
return kd_data.subarray(0,kd_data.byteLength);
}
if((kd_data instanceof kd_env.ArrayBuffer)){
return new (kd_env.Uint8Array)(kd_data);
}
if(kd_env.ArrayBuffer.isView(kd_data)){
return new (kd_env.Uint8Array)(kd_data.buffer,kd_data.byteOffset,kd_data.byteLength);
}
return ((e)=>{throw e})(new (kd_env.TypeError)("net_bridge.send requires a Uint8Array, TypedArray, or ArrayBuffer"));
}
function kd_normalizeIncomingBytes(kd_data){
const kd_env=globalThis;
if((kd_data instanceof kd_env.Uint8Array)){
return kd_data;
}
if((kd_data instanceof kd_env.ArrayBuffer)){
return new (kd_env.Uint8Array)(kd_data);
}
if(kd_env.ArrayBuffer.isView(kd_data)){
return new (kd_env.Uint8Array)(kd_data.buffer,kd_data.byteOffset,kd_data.byteLength);
}
return null;
}
function kd_CreateNetBridge(kd_givenOptions){
const kd_env=globalThis;
const kd_options=((kd_givenOptions===(void 0))?({}):kd_givenOptions);
const kd_url=((kd_options.url===(void 0))?"":kd_options.url);
const kd_protocols=kd_options.protocols;
const kd_WebSocketImpl=((kd_options.WebSocketImpl===(void 0))?kd_env.WebSocket:kd_options.WebSocketImpl);
const kd_reconnectMs=((kd_options.reconnectMs===(void 0))?500:kd_options.reconnectMs);
const kd_maxReconnectMs=((kd_options.maxReconnectMs===(void 0))?30000:kd_options.maxReconnectMs);
const kd_backoffFactor=((kd_options.backoffFactor===(void 0))?2:kd_options.backoffFactor);
const kd_jitter=((kd_options.jitter===(void 0))?0:kd_options.jitter);
const kd_maxRetries=((kd_options.maxRetries===(void 0))?5:kd_options.maxRetries);
const kd_autoConnect=((kd_options.autoConnect===(void 0))?true:kd_options.autoConnect);
const kd_setTimeoutFn=((kd_options.setTimeoutFn===(void 0))?(((kd_callback,kd_ms)=>{
return kd_env.setTimeout(kd_callback,kd_ms);
}
)):kd_options.setTimeoutFn);
const kd_clearTimeoutFn=((kd_options.clearTimeoutFn===(void 0))?(((kd_id)=>{
return kd_env.clearTimeout(kd_id);
}
)):kd_options.clearTimeoutFn);
const kd_randomFn=((kd_options.randomFn===(void 0))?kd_env.Math.random:kd_options.randomFn);
const kd_onPacket=(kd_options.onPacket??null);
const kd_onStateChange=(kd_options.onStateChange??null);
const kd_onError=(kd_options.onError??null);
let kd_ws=null;
let kd_state=kd_NET_STATE.IDLE;
let kd_disposed=false;
let kd_intentionalClose=false;
let kd_attempt=0;
let kd_retryTimer=null;
let kd_packetsReceived=0;
let kd_packetsSent=0;
let kd_bytesReceived=0;
let kd_bytesSent=0;
const kd_setState=((kd_next,kd_givenInfo)=>{
const kd_info=((kd_givenInfo===(void 0))?({}):kd_givenInfo);
if(((kd_state===kd_next)&&(kd_info.delayMs===(void 0)))){
return ;
}
kd_state=kd_next;
if((!kd_disposed)){
(kd_onStateChange?.["call"]?.((void 0),kd_state,kd_env.Object.assign(({state:kd_state,attempt:kd_attempt,}),kd_info)));
}
}
);
const kd_cancelRetry=((kd_ignored)=>{
if((kd_retryTimer!==null)){
kd_clearTimeoutFn(kd_retryTimer);
kd_retryTimer=null;
}
}
);
const kd_detachSocket=((kd_sock)=>{
if(!(kd_sock)){
return ;
}
kd_sock.onopen=null;
kd_sock.onmessage=null;
kd_sock.onerror=null;
kd_sock.onclose=null;
}
);
const kd_computeDelay=((kd_retryIndex)=>{
const kd_base=kd_env.Math.min(kd_maxReconnectMs,(kd_reconnectMs*kd_env.Math.pow(kd_backoffFactor,kd_env.Math.max(0,(kd_retryIndex-1)))));
if((kd_jitter>0)){
const kd_span=(kd_base*kd_env.Math.min(1,kd_jitter));
return kd_env.Math.max(0,kd_env.Math.round((kd_base+((((kd_randomFn()*2)-1))*kd_span))));
}
return kd_env.Math.max(0,kd_env.Math.round(kd_base));
}
);
const kd_connection=({});
const kd_scheduleReconnect=((kd_code,kd_reason)=>{
if((((kd_disposed||kd_intentionalClose)||(kd_attempt>=kd_maxRetries))||(!kd_url))){
kd_setState(kd_NET_STATE.CLOSED,({code:kd_code,reason:kd_reason,}));
return ;
}
kd_attempt+=1;
const kd_delayMs=kd_computeDelay(kd_attempt);
kd_setState(kd_NET_STATE.RECONNECTING,({code:kd_code,reason:kd_reason,delayMs:kd_delayMs,}));
if(((kd_disposed||kd_intentionalClose)||(kd_state!==kd_NET_STATE.RECONNECTING))){
return ;
}
kd_retryTimer=kd_setTimeoutFn(((kd_ignored)=>{
kd_retryTimer=null;
if(((!kd_disposed)&&(!kd_intentionalClose))){
kd_connection.open();
}
}
),kd_delayMs);
}
);
kd_connection.open=((kd_ignored)=>{
if((kd_disposed||(!kd_url))){
return false;
}
if(((typeof kd_WebSocketImpl)!=="function")){
const kd_err=new (kd_env.Error)("WebSocket implementation unavailable");
(kd_onError?.["call"]?.((void 0),kd_err));
kd_setState(kd_NET_STATE.CLOSED,({reason:kd_err.message,}));
return false;
}
kd_cancelRetry();
kd_intentionalClose=false;
if(kd_ws){
kd_detachSocket(kd_ws);
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attemptLocal)=>{
return kd_ws.close();
}
),((kd_err)=>{
}
));
kd_ws=null;
}
kd_setState(kd_NET_STATE.CONNECTING);
if(((kd_disposed||kd_intentionalClose)||(kd_state!==kd_NET_STATE.CONNECTING))){
return false;
}
const kd_sock=((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_connectAttempt)=>{
return ((kd_protocols!==(void 0))?new (kd_WebSocketImpl)(kd_url,kd_protocols):new (kd_WebSocketImpl)(kd_url));
}
),((kd_err)=>{
(kd_onError?.["call"]?.((void 0),kd_err));
kd_scheduleReconnect(1006,((kd_err?.["message"])||"construct failed"));
return null;
}
));
if(!(kd_sock)){
return false;
}
kd_ws=kd_sock;
kd_sock.binaryType="arraybuffer";
kd_sock.onopen=((kd_ignoredLocal)=>{
if((kd_disposed||(kd_ws!==kd_sock))){
return ;
}
kd_attempt=0;
return kd_setState(kd_NET_STATE.OPEN);
}
);
kd_sock.onmessage=((kd_ev)=>{
if((kd_disposed||(kd_ws!==kd_sock))){
return ;
}
const kd_bytes=kd_normalizeIncomingBytes((kd_ev?.["data"]));
if(!(kd_bytes)){
return ;
}
kd_packetsReceived+=1;
kd_bytesReceived+=kd_bytes.byteLength;
return (kd_onPacket?.["call"]?.((void 0),kd_bytes,kd_ev));
}
);
kd_sock.onerror=((kd_ev)=>{
if((kd_disposed||(kd_ws!==kd_sock))){
return ;
}
return (kd_onError?.["call"]?.((void 0),((kd_ev?.["error"])||kd_ev)));
}
);
kd_sock.onclose=((kd_ev)=>{
if((kd_ws!==kd_sock)){
return ;
}
kd_detachSocket(kd_sock);
kd_ws=null;
if(kd_disposed){
kd_state=kd_NET_STATE.CLOSED;
return ;
}
const kd_code=((kd_ev?.["code"])??1006);
const kd_reason=((kd_ev?.["reason"])??"");
if(kd_intentionalClose){
kd_setState(kd_NET_STATE.CLOSED,({code:kd_code,reason:kd_reason,}));
return ;
}
return kd_scheduleReconnect(kd_code,kd_reason);
}
);
return true;
}
);
const kd_connect=((kd_ignored)=>{
if(kd_disposed){
return false;
}
if(((kd_state===kd_NET_STATE.OPEN)||(kd_state===kd_NET_STATE.CONNECTING))){
return true;
}
kd_attempt=0;
return kd_connection.open();
}
);
const kd_send=((kd_data)=>{
const kd_payload=kd_toBinaryPayload(kd_data);
if(((kd_disposed||(!kd_ws))||(kd_ws.readyState!==1))){
return false;
}
kd_ws.send(kd_payload);
kd_packetsSent+=1;
kd_bytesSent+=kd_payload.byteLength;
return true;
}
);
const kd_close=((kd_givenCode,kd_givenReason)=>{
const kd_code=((kd_givenCode===(void 0))?1000:kd_givenCode);
const kd_reason=((kd_givenReason===(void 0))?"":kd_givenReason);
if(kd_disposed){
return ;
}
kd_intentionalClose=true;
kd_cancelRetry();
if(kd_ws){
const kd_sock=kd_ws;
kd_ws=null;
kd_detachSocket(kd_sock);
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attemptLocal)=>{
return kd_sock.close(kd_code,kd_reason);
}
),((kd_err)=>{
}
));
}
return kd_setState(kd_NET_STATE.CLOSED,({code:kd_code,reason:kd_reason,}));
}
);
const kd_dispose=((kd_ignored)=>{
if(kd_disposed){
return ;
}
kd_disposed=true;
kd_intentionalClose=true;
kd_cancelRetry();
if(kd_ws){
const kd_sock=kd_ws;
kd_ws=null;
kd_detachSocket(kd_sock);
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attemptLocal)=>{
return kd_sock.close(1000,"disposed");
}
),((kd_err)=>{
}
));
}
kd_state=kd_NET_STATE.CLOSED;
}
);
if((kd_autoConnect&&kd_url)){
kd_connection.open();
}
return ({connect:kd_connect,send:kd_send,close:kd_close,dispose:kd_dispose,getState:((kd_ignored)=>{
return kd_state;
}
),getAttempt:((kd_ignored)=>{
return kd_attempt;
}
),isOpen:((kd_ignored)=>{
return (((!kd_disposed)&&(kd_state===kd_NET_STATE.OPEN))&&((kd_ws?.["readyState"])===1));
}
),stats:((kd_ignored)=>{
return ({state:kd_state,attempt:kd_attempt,packetsReceived:kd_packetsReceived,packetsSent:kd_packetsSent,bytesReceived:kd_bytesReceived,bytesSent:kd_bytesSent,disposed:kd_disposed,});
}
),});
}
