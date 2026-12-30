// Compiled from web/live/browser/live.kd. Rebuild with kuda run cmd/browser.
import * as kd_kdb from "../kdb/kdb.js";
export {kd_ConnectLive as connectLive};
export {kd_AutoConnectLive as autoConnectLive};
function kd_decodeBase64(kd_env,kd_data){
const kd_raw=kd_env.atob(kd_data);
const kd_len=kd_raw.length;
const kd_out=new (kd_env.Uint8Array)(kd_len);
{const $start=0,$end=kd_len;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_out[kd_i]=kd_raw.charCodeAt(kd_i);
}
}
return kd_out;
}
function kd_peekRevision(kd_env,kd_bytes){
if(((!kd_bytes)||(kd_bytes.length<12))){
return (-1);
}
const kd_view=new (kd_env.DataView)(kd_bytes.buffer,kd_bytes.byteOffset,kd_bytes.byteLength);
if((kd_view.getUint32(0,true)!==826426443)){
return (-1);
}
const kd_flagsVer=kd_view.getUint16(4,true);
if((((kd_flagsVer>>8))&16)){
return kd_view.getUint32(8,true);
}
return (-1);
}
function kd_ConnectLive(kd_url,kd_opts){
const kd_env=globalThis;
const kd_root=((kd_opts&&kd_opts.root)?kd_opts.root:kd_env.document);
let kd_lastRev=(-1);
let kd_closed=false;
const kd_applyFrame=((kd_bytes)=>{
if((kd_closed||(!kd_bytes))){
return false;
}
const kd_rev=kd_peekRevision(kd_env,kd_bytes);
if((((kd_rev>=0)&&(kd_lastRev>=0))&&(kd_rev<=kd_lastRev))){
return false;
}
const kd_res=kd_kdb.applyKdb(kd_bytes,kd_root,(kd_opts??({})));
if((!kd_res)){
return false;
}
if((kd_rev>=0)){
kd_lastRev=kd_rev;
}
return true;
}
);
const kd_isWs=((kd_url.indexOf("ws://")===0)||(kd_url.indexOf("wss://")===0));
if(kd_isWs){
const kd_ws=new (kd_env.WebSocket)(kd_url);
kd_ws.binaryType="arraybuffer";
kd_ws.addEventListener("message",((kd_ev)=>{
const kd_bytes=new (kd_env.Uint8Array)(kd_ev.data);
return kd_applyFrame(kd_bytes);
}
));
return ({transport:"ws",close:((kd_ignored)=>{
kd_closed=true;
return kd_ws.close();
}
),});
}
const kd_es=new (kd_env.EventSource)(kd_url);
kd_es.addEventListener("kdb",((kd_ev)=>{
const kd_bytes=kd_decodeBase64(kd_env,kd_ev.data);
return kd_applyFrame(kd_bytes);
}
));
return ({transport:"sse",close:((kd_ignored)=>{
kd_closed=true;
return kd_es.close();
}
),});
}
function kd_AutoConnectLive(kd_doc){
const kd_target=(kd_doc??globalThis.document);
let kd_count=0;
for(const kd_el of kd_target.querySelectorAll("[data-shimu-live],[data-kdm-live]")){
const kd_url=(kd_el.getAttribute("data-shimu-live")||kd_el.getAttribute("data-kdm-live"));
if(kd_url){
kd_ConnectLive(kd_url,({root:kd_el,}));
kd_count+=1;
}
}
return kd_count;
}
