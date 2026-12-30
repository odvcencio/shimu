// Compiled from web/shell/browser/shell.kd. Rebuild with kuda run cmd/browser.
import * as kd_kdb from "../kdb/kdb.js";
export {kd_STAGE_MAGIC_KST1 as STAGE_MAGIC_KST1};
export {kd_UI_MAGIC_KDB1 as UI_MAGIC_KDB1};
export {kd_SAVE_MAGIC_SHSV as SAVE_MAGIC_SHSV};
export {kd_SETTINGS_MAGIC_SHST as SETTINGS_MAGIC_SHST};
export {kd_AUDIO_RECORD_BYTES as AUDIO_RECORD_BYTES};
export {kd_DecodeAudioCues16 as decodeAudioCues16};
export {kd_SaveEnvelope as saveEnvelope};
export {kd_LoadEnvelope as loadEnvelope};
export {kd_LoadWasmModule as loadWasmModule};
export {kd_CreateShimuShell as createShimuShell};
const kd_STAGE_MAGIC_KST1=0x3154534b;
const kd_UI_MAGIC_KDB1=0x3142444b;
const kd_SAVE_MAGIC_SHSV=0x56534853;
const kd_SETTINGS_MAGIC_SHST=0x54534853;
const kd_AUDIO_RECORD_BYTES=16;
function kd_toU8(kd_bytes){
const kd_env=globalThis;
if((kd_bytes instanceof kd_env.Uint8Array)){
return kd_bytes;
}
return new (kd_env.Uint8Array)((kd_bytes.buffer||kd_bytes),(kd_bytes.byteOffset||0),kd_bytes.byteLength);
}
function kd_DecodeAudioCues16(kd_bytes){
const kd_env=globalThis;
if(((!kd_bytes)||(kd_bytes.byteLength<kd_AUDIO_RECORD_BYTES))){
return [];
}
const kd_u8=kd_toU8(kd_bytes);
const kd_dv=new (kd_env.DataView)(kd_u8.buffer,kd_u8.byteOffset,kd_u8.byteLength);
const kd_out=[];
let kd_off=0;
while(((kd_off+kd_AUDIO_RECORD_BYTES)<=kd_u8.byteLength)){
const kd_intensityQ1000=kd_dv.getUint16((kd_off+4),true);
const kd_panQ1000=kd_dv.getInt16((kd_off+6),true);
kd_out.push(({code:kd_u8[kd_off],bus:kd_u8[(kd_off+1)],escalation:kd_u8[(kd_off+2)],variantId:kd_u8[(kd_off+3)],combo:kd_u8[(kd_off+2)],charId:kd_u8[(kd_off+3)],intensityQ1000:kd_intensityQ1000,panQ1000:kd_panQ1000,depthQ1000:kd_dv.getInt16((kd_off+8),true),flags:kd_dv.getUint16((kd_off+10),true),seq:kd_dv.getUint32((kd_off+12),true),gain:(kd_intensityQ1000/1000),pan:(kd_panQ1000/1000),}));
kd_off+=kd_AUDIO_RECORD_BYTES;
}
return kd_out;
}
function kd_toBase64(kd_bytes){
const kd_env=globalThis;
if(((typeof kd_env.Buffer)!=="undefined")){
return kd_env.Buffer.from(kd_bytes).toString("base64");
}
let kd_bin="";
{const $start=0,$end=kd_bytes.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_bin+=kd_env.String.fromCharCode(kd_bytes[kd_i]);
}
}
return kd_env.btoa(kd_bin);
}
function kd_fromBase64(kd_raw){
const kd_env=globalThis;
if(((typeof kd_env.Buffer)!=="undefined")){
return new (kd_env.Uint8Array)(kd_env.Buffer.from(kd_raw,"base64"));
}
const kd_bin=kd_env.atob(kd_raw);
const kd_out=new (kd_env.Uint8Array)(kd_bin.length);
{const $start=0,$end=kd_bin.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_out[kd_i]=kd_bin.charCodeAt(kd_i);
}
}
return kd_out;
}
function kd_SaveEnvelope(kd_storage,kd_key,kd_bytes,kd_expectedMagic){
const kd_env=globalThis;
if(((((!kd_storage)||(!kd_key))||(!kd_bytes))||(kd_bytes.byteLength<8))){
return false;
}
const kd_u8=kd_toU8(kd_bytes);
const kd_dv=new (kd_env.DataView)(kd_u8.buffer,kd_u8.byteOffset,kd_u8.byteLength);
if((kd_expectedMagic&&(kd_dv.getUint32(0,true)!==kd_expectedMagic))){
return false;
}
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_run)=>{
kd_storage.setItem(kd_key,kd_toBase64(kd_u8));
return true;
}
),((kd_err)=>{
return false;
}
));
}
function kd_LoadEnvelope(kd_storage,kd_key,kd_expectedMagic){
const kd_env=globalThis;
if(((!kd_storage)||(!kd_key))){
return null;
}
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_run)=>{
const kd_raw=kd_storage.getItem(kd_key);
if((!kd_raw)){
return null;
}
const kd_u8=kd_fromBase64(kd_raw);
if((kd_u8.byteLength<8)){
return null;
}
const kd_dv=new (kd_env.DataView)(kd_u8.buffer,kd_u8.byteOffset,kd_u8.byteLength);
if((kd_expectedMagic&&(kd_dv.getUint32(0,true)!==kd_expectedMagic))){
return null;
}
return kd_u8;
}
),((kd_err)=>{
return null;
}
));
}
async function kd_LoadWasmModule(kd_source,kd_givenImports,kd_sig){
const kd_env=globalThis;
const kd_imports=((kd_givenImports===(void 0))?({}):kd_givenImports);
if((kd_source instanceof kd_env.WebAssembly.Module)){
const kd_inst=(await kd_env.WebAssembly.instantiate(kd_source,kd_imports));
return kd_inst.exports;
}
if(((kd_source instanceof kd_env.Uint8Array)||(kd_source instanceof kd_env.ArrayBuffer))){
const kd_res=(await kd_env.WebAssembly.instantiate(kd_source,kd_imports));
return ((kd_res.instance||kd_res)).exports;
}
const kd_resp=(await kd_env.fetch(kd_env.String(kd_source),({signal:kd_sig,})));
if((!kd_resp.ok)){
((e)=>{throw e})(new (kd_env.Error)(("wasm fetch failed: "+kd_resp.status)));
}
if(((typeof kd_env.WebAssembly.instantiateStreaming)==="function")){
const kd_streamed=(async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_tryStream)=>{
const kd_sRes=(await kd_env.WebAssembly.instantiateStreaming(kd_resp.clone(),kd_imports));
return kd_sRes.instance.exports;
}
),((kd_errStream)=>{
return null;
}
));
const kd_got=(await kd_streamed);
if(kd_got){
return kd_got;
}
}
const kd_buf=(await kd_resp.arrayBuffer());
const kd_fin=(await kd_env.WebAssembly.instantiate(kd_buf,kd_imports));
return kd_fin.instance.exports;
}
async function kd_CreateShimuShell(kd_givenOpts){
const kd_env=globalThis;
const kd_options=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=kd_env.document;
const kd_win=kd_env.window;
const kd_nav=kd_env.navigator;
const kd_wasmSource=kd_options.wasmSource;
const kd_wasmImports=(kd_options.wasmImports??({}));
const kd_root=((kd_options.root===(void 0))?((kd_doc?.["body"])||null):kd_options.root);
const kd_canvas=((kd_options.canvas===(void 0))?((kd_root?.["querySelector"]?.("canvas"))||null):kd_options.canvas);
const kd_renderer=(kd_options.renderer??null);
const kd_audioSink=(kd_options.audioSink??null);
const kd_storage=((kd_options.storage===(void 0))?(kd_env.localStorage||null):kd_options.storage);
const kd_wsUrl=(kd_options.wsUrl??"");
const kd_stepHz=(kd_options.stepHz??60);
const kd_maxDtSec=(kd_options.maxDtSec??0.05);
const kd_maxSteps=(kd_options.maxSteps??4);
const kd_kdbFn=((kd_options.kdbFn===(void 0))?kd_kdb.applyKdb:kd_options.kdbFn);
const kd_onStep=(kd_options.onStep??null);
const kd_onExport=(kd_options.onExport??null);
const kd_onWsMessage=(kd_options.onWsMessage??null);
const kd_onError=(kd_options.onError??null);
const kd_raf=(kd_env.requestAnimationFrame||(((kd_cb)=>{
return kd_env.setTimeout(((kd_ignoredT)=>{
return kd_cb(kd_env.Date.now());
}
),16);
}
)));
const kd_caf=(kd_env.cancelAnimationFrame||(((kd_cid)=>{
return kd_env.clearTimeout(kd_cid);
}
)));
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
const kd_fixedDt=(1/kd_env.Math.max(1,kd_stepHz));
const kd_keys=new (kd_env.Set)();
let kd_disposed=false;
let kd_paused=false;
let kd_running=false;
let kd_rafId=0;
let kd_lastTs=0;
let kd_accum=0;
let kd_frameCount=0;
let kd_stepCount=0;
let kd_ws=null;
let kd_ro=null;
let kd_exports=null;
let kd_lastAudioSeq=(-1);
if(kd_wasmSource){
kd_exports=(await kd_LoadWasmModule(kd_wasmSource,kd_wasmImports,kd_sig));
}
const kd_samplePads=((kd_ignoredPads)=>{
const kd_padsOut=((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_tryPads)=>{
const kd_raw=(kd_nav?.["getGamepads"]?.());
if((!kd_raw)){
return [];
}
const kd_list=[];
{const $start=0,$end=kd_raw.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_p=kd_raw[kd_i];
if(((!kd_p)||(!kd_p.connected))){
continue;
}
const kd_axes=(kd_p.axes?kd_env.Array.from(kd_p.axes):[]);
const kd_btns=(kd_p.buttons?kd_env.Array.from(kd_p.buttons,((kd_b)=>{
if(((typeof kd_b)==="number")){
return kd_b;
}
const kd_bv=(kd_b?.["value"]);
if((kd_bv!==(void 0))){
return kd_bv;
}
if((kd_b?.["pressed"])){
return 1;
}
return 0;
}
)):[]);
kd_list.push(({index:(kd_p.index??kd_i),axes:kd_axes,buttons:kd_btns,}));
}
}
return kd_list;
}
),((kd_errPads)=>{
return [];
}
));
return kd_padsOut;
}
);
const kd_pumpOutputs=((kd_out)=>{
if((!kd_out)){
return ;
}
if((((kd_out.stageBytes?.["byteLength"])>=16)&&(kd_renderer?.["render"]))){
const kd_sdv=new (kd_env.DataView)(kd_out.stageBytes.buffer,kd_out.stageBytes.byteOffset,kd_out.stageBytes.byteLength);
if((kd_sdv.getUint32(0,true)===kd_STAGE_MAGIC_KST1)){
kd_renderer.render(({stageBytes:kd_out.stageBytes,jointPalettes:(kd_out.jointPalettes||null),particles:(kd_out.particles||null),particleCount:(kd_out.particleCount||0),dt:kd_fixedDt,}));
}
}
if(((((kd_out.kdbBytes?.["byteLength"])>=8)&&kd_root)&&((typeof kd_kdbFn)==="function"))){
const kd_kdv=new (kd_env.DataView)(kd_out.kdbBytes.buffer,kd_out.kdbBytes.byteOffset,kd_out.kdbBytes.byteLength);
if((kd_kdv.getUint32(0,true)===kd_UI_MAGIC_KDB1)){
kd_kdbFn(kd_out.kdbBytes,kd_root);
}
}
if((((kd_out.audioBytes?.["byteLength"])>=kd_AUDIO_RECORD_BYTES)&&kd_audioSink)){
const kd_cues=kd_DecodeAudioCues16(kd_out.audioBytes);
for(const kd_c of kd_cues){
if((kd_c.seq>kd_lastAudioSeq)){
kd_lastAudioSeq=kd_c.seq;
if(((typeof kd_audioSink.play)==="function")){
kd_audioSink.play(kd_c);
}
else if(((typeof kd_audioSink.postMessage)==="function")){
kd_audioSink.postMessage(kd_c);
}
}
}
}
}
);
const kd_tickBox=({fn:null,frame:null,});
kd_tickBox.fn=((kd_nowMs,kd_scheduleNext)=>{
if(kd_disposed){
return ;
}
if((kd_scheduleNext&&kd_running)){
kd_rafId=kd_raf(kd_tickBox.frame);
}
const kd_rawDt=((kd_lastTs>0)?(((kd_nowMs-kd_lastTs))/1000):kd_fixedDt);
kd_lastTs=kd_nowMs;
if(kd_paused){
return ;
}
const kd_clampedRaw=(kd_env.Number.isFinite(kd_rawDt)?kd_rawDt:kd_fixedDt);
const kd_dt=kd_env.Math.max(0,kd_env.Math.min(kd_maxDtSec,kd_clampedRaw));
kd_accum+=kd_dt;
let kd_steps=0;
const kd_input=({keys:kd_keys,pads:kd_samplePads(),});
while(((kd_accum>=kd_fixedDt)&&(kd_steps<kd_maxSteps))){
kd_accum-=kd_fixedDt;
kd_steps+=1;
kd_stepCount+=1;
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_tryStep)=>{
if(kd_onStep){
kd_onStep(kd_fixedDt,kd_input,({exports:kd_exports,stepCount:kd_stepCount,frameCount:kd_frameCount,}));
}
}
),((kd_errStep)=>{
if(kd_onError){
kd_onError(kd_errStep);
}
}
));
}
kd_frameCount+=1;
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_tryExp)=>{
if(kd_onExport){
kd_pumpOutputs(kd_onExport(({exports:kd_exports,stepCount:kd_stepCount,frameCount:kd_frameCount,dt:kd_dt,})));
}
}
),((kd_errExp)=>{
if(kd_onError){
kd_onError(kd_errExp);
}
}
));
}
);
kd_tickBox.frame=((kd_nowMs)=>{
return kd_tickBox.fn(kd_nowMs,true);
}
);
const kd_evOpts=({signal:kd_sig,});
if((kd_doc?.["addEventListener"])){
kd_doc.addEventListener("keydown",((kd_ekd)=>{
if(kd_ekd.code){
kd_keys.add(kd_ekd.code);
}
}
),kd_evOpts);
kd_doc.addEventListener("keyup",((kd_eku)=>{
if(kd_eku.code){
kd_keys.delete(kd_eku.code);
}
}
),kd_evOpts);
kd_doc.addEventListener("visibilitychange",((kd_ignoredVis)=>{
if(kd_doc.hidden){
kd_keys.clear();
}
}
),kd_evOpts);
}
if((kd_win?.["addEventListener"])){
kd_win.addEventListener("blur",((kd_ignoredBlur)=>{
return kd_keys.clear();
}
),kd_evOpts);
}
if(((kd_canvas&&(kd_renderer?.["resize"]))&&((typeof kd_env.ResizeObserver)==="function"))){
const kd_syncSize=((kd_ignoredSz)=>{
const kd_rect=(kd_canvas?.["getBoundingClientRect"]?.());
const kd_dpr=kd_env.Math.min(2,((kd_win?.["devicePixelRatio"])||1));
const kd_rw=(((kd_rect?.["width"])||kd_canvas.clientWidth)||1280);
const kd_rh=(((kd_rect?.["height"])||kd_canvas.clientHeight)||720);
return kd_renderer.resize(kd_env.Math.max(1,kd_env.Math.round((kd_rw*kd_dpr))),kd_env.Math.max(1,kd_env.Math.round((kd_rh*kd_dpr))));
}
);
kd_ro=new (kd_env.ResizeObserver)(kd_syncSize);
kd_ro.observe(kd_canvas);
kd_syncSize();
}
if((kd_wsUrl&&((typeof kd_env.WebSocket)==="function"))){
kd_ws=new (kd_env.WebSocket)(kd_wsUrl);
kd_ws.binaryType="arraybuffer";
(kd_ws?.["addEventListener"]?.("message",((kd_wsev)=>{
if(kd_disposed){
return ;
}
if(((kd_wsev.data instanceof kd_env.ArrayBuffer)&&kd_onWsMessage)){
kd_onWsMessage(new (kd_env.Uint8Array)(kd_wsev.data));
}
}
),kd_evOpts));
}
const kd_dispose=((kd_ignoredDisp)=>{
if(kd_disposed){
return ;
}
kd_disposed=true;
kd_running=false;
if((kd_rafId!==0)){
kd_caf(kd_rafId);
kd_rafId=0;
}
kd_abort.abort();
(kd_ro?.["disconnect"]?.());
kd_ro=null;
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_tryClose)=>{
return (kd_ws?.["close"]?.());
}
),((kd_ignoredCloseErr)=>{
}
));
kd_ws=null;
return kd_keys.clear();
}
);
return ({exports:kd_exports,start:((kd_ignoredStart)=>{
if(((!kd_disposed)&&(!kd_running))){
kd_running=true;
kd_rafId=kd_raf(kd_tickBox.frame);
}
}
),stepFrame:((kd_nowMs)=>{
return kd_tickBox.fn(kd_nowMs,false);
}
),setPaused:((kd_v)=>{
kd_paused=(!((!kd_v)));
if(kd_paused){
kd_keys.clear();
}
}
),send:((kd_bytes)=>{
if(((kd_ws?.["readyState"])===1)){
kd_ws.send(kd_bytes);
return true;
}
return false;
}
),saveGame:((kd_k,kd_b)=>{
return kd_SaveEnvelope(kd_storage,kd_k,kd_b,kd_SAVE_MAGIC_SHSV);
}
),loadGame:((kd_k)=>{
return kd_LoadEnvelope(kd_storage,kd_k,kd_SAVE_MAGIC_SHSV);
}
),saveSettings:((kd_k,kd_b)=>{
return kd_SaveEnvelope(kd_storage,kd_k,kd_b,kd_SETTINGS_MAGIC_SHST);
}
),loadSettings:((kd_k)=>{
return kd_LoadEnvelope(kd_storage,kd_k,kd_SETTINGS_MAGIC_SHST);
}
),stats:((kd_ignoredStats)=>{
return ({frameCount:kd_frameCount,stepCount:kd_stepCount,disposed:kd_disposed,paused:kd_paused,heldKeys:kd_keys.size,});
}
),dispose:kd_dispose,});
}
