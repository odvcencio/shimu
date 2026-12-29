// Compiled from web/client/browser/scene_host.kd. Rebuild with kuda run cmd/browser.
import * as kd_shellApi from "../shell/shell.mjs";
import * as kd_kdbApi from "../kdb/kdb.js";
export {kd_CreateSceneHost as createSceneHost};
function kd_CreateSceneHost(kd_givenOptions){
const kd_env=globalThis;
const kd_options=((kd_givenOptions===(void 0))?({}):kd_givenOptions);
const kd_canvas=(kd_options.canvas??null);
const kd_root=(kd_options.root??null);
const kd_renderer=(kd_options.renderer??null);
const kd_modules=(kd_options.modules??null);
const kd_audioSink=(kd_options.audioSink??null);
const kd_storage=(kd_options.storage??null);
const kd_wsUrl=((kd_options.wsUrl===(void 0))?"":kd_options.wsUrl);
const kd_fixedHz=((kd_options.fixedHz===(void 0))?60:kd_options.fixedHz);
const kd_maxDtSec=((kd_options.maxDtSec===(void 0))?0.05:kd_options.maxDtSec);
const kd_maxSteps=((kd_options.maxSteps===(void 0))?5:kd_options.maxSteps);
const kd_onStep=(kd_options.onStep??null);
const kd_onRender=(kd_options.onRender??null);
const kd_onWsMessage=(kd_options.onWsMessage??null);
const kd_onError=(kd_options.onError??null);
const kd_applyKdbFn=((kd_options.applyKdbFn===(void 0))?kd_kdbApi.applyKdb:kd_options.applyKdbFn);
const kd_decodeAudioFn=((kd_options.decodeAudioFn===(void 0))?kd_shellApi.decodeAudioCues16:kd_options.decodeAudioFn);
const kd_win=(((kd_options.windowObj??kd_env.window))??null);
const kd_doc=(((kd_options.documentObj??kd_env.document))??null);
const kd_nav=(((kd_options.navigatorObj??kd_env.navigator))??null);
const kd_ResizeObsCtor=(((kd_options.ResizeObserverCtor??kd_env.ResizeObserver))??null);
const kd_WsCtor=(((kd_options.wsCtor??kd_env.WebSocket))??null);
const kd_rafFn=(kd_options.rafFn??(((kd_win?.["requestAnimationFrame"])?.["bind"]?.(kd_win))??kd_env.requestAnimationFrame));
const kd_cafFn=(kd_options.cafFn??(((kd_win?.["cancelAnimationFrame"])?.["bind"]?.(kd_win))??kd_env.cancelAnimationFrame));
const kd_nowFn=(kd_options.nowFn??(((kd_ignored)=>{
return ((kd_env.performance?.["now"]?.())??kd_env.Date.now());
}
)));
const kd_stepDt=(1/kd_env.Math.max(1,kd_fixedHz));
const kd_keys=new (kd_env.Set)();
const kd_cleanups=[];
let kd_running=false;
let kd_paused=false;
let kd_disposed=false;
let kd_rafId=0;
let kd_lastTimeMs=0;
let kd_accumulator=0;
let kd_lastAudioSeq=(-1);
let kd_socket=null;
let kd_resizeObs=null;
const kd_safeError=((kd_err)=>{
if(((typeof kd_onError)==="function")){
kd_onError(kd_err);
}
}
);
const kd_syncCanvasSize=((kd_ignored)=>{
if(!(kd_canvas)){
return ({width:0,height:0,dpr:1,});
}
const kd_dpr=kd_env.Math.max(1,kd_env.Math.min(3,(kd_env.Number((kd_win?.["devicePixelRatio"]))||1)));
const kd_cssW=kd_env.Math.max(1,kd_env.Math.round(((kd_canvas.clientWidth||kd_canvas.width)||1)));
const kd_cssH=kd_env.Math.max(1,kd_env.Math.round(((kd_canvas.clientHeight||kd_canvas.height)||1)));
const kd_pxW=kd_env.Math.max(1,kd_env.Math.round((kd_cssW*kd_dpr)));
const kd_pxH=kd_env.Math.max(1,kd_env.Math.round((kd_cssH*kd_dpr)));
if((kd_canvas.width!==kd_pxW)){
kd_canvas.width=kd_pxW;
}
if((kd_canvas.height!==kd_pxH)){
kd_canvas.height=kd_pxH;
}
(kd_renderer?.["resize"]?.(kd_pxW,kd_pxH));
return ({width:kd_pxW,height:kd_pxH,dpr:kd_dpr,});
}
);
const kd_clearInput=((kd_ignored)=>{
return kd_keys.clear();
}
);
const kd_onKeyDown=((kd_e)=>{
if((kd_e?.["code"])){
kd_keys.add(kd_e.code);
}
}
);
const kd_onKeyUp=((kd_e)=>{
if((kd_e?.["code"])){
kd_keys.delete(kd_e.code);
}
}
);
const kd_onBlur=((kd_ignored)=>{
return kd_clearInput();
}
);
const kd_onVisibilityChange=((kd_ignored)=>{
if((kd_doc?.["hidden"])){
kd_paused=true;
kd_clearInput();
}
else {
kd_paused=false;
kd_lastTimeMs=kd_nowFn();
kd_accumulator=0;
}
}
);
const kd_pollGamepads=((kd_ignored)=>{
const kd_pads=(kd_nav?.["getGamepads"]?.());
if(!(kd_pads)){
return [];
}
const kd_out=[];
{const $start=0,$end=kd_pads.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_p=kd_pads[kd_i];
if(((!kd_p)||(!kd_p.connected))){
continue;
}
let kd_buttons=0;
const kd_bLen=kd_env.Math.min(32,((kd_p.buttons?.["length"])??0));
{const $start=0,$end=kd_bLen;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_b=$start;kd_b<$end;kd_b++){
if((kd_p.buttons[kd_b]?.["pressed"])){
kd_buttons|=(1<<kd_b);
}
}
}
kd_out.push(({index:(kd_p.index??kd_i),id:(kd_p.id??""),buttons:(kd_buttons>>>0),axes:(kd_p.axes?kd_env.Array.from(kd_p.axes):[]),}));
}
}
return kd_out;
}
);
const kd_submitFrame=((kd_givenFrame)=>{
const kd_frame=((kd_givenFrame===(void 0))?({}):kd_givenFrame);
if(kd_disposed){
return ;
}
if(((kd_frame.stageBytes&&kd_renderer)&&((typeof kd_renderer.render)==="function"))){
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
return kd_renderer.render(kd_env.Object.assign(({}),kd_frame,({dt:(kd_frame.dt??kd_stepDt),})));
}
),((kd_err)=>{
return kd_safeError(kd_err);
}
));
}
if(((kd_frame.uiBytes&&kd_root)&&((typeof kd_applyKdbFn)==="function"))){
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
return kd_applyKdbFn(kd_frame.uiBytes,kd_root);
}
),((kd_err)=>{
return kd_safeError(kd_err);
}
));
}
if((kd_frame.audioBytes&&((typeof kd_audioSink)==="function"))){
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
const kd_decoded=kd_decodeAudioFn(kd_frame.audioBytes);
const kd_fresh=[];
for(const kd_cue of kd_decoded){
const kd_seq=(kd_cue.seq>>>0);
const kd_delta=((kd_seq-kd_lastAudioSeq)>>>0);
if(((kd_lastAudioSeq<0)||((kd_delta>0)&&(kd_delta<0x80000000)))){
kd_fresh.push(kd_cue);
kd_lastAudioSeq=kd_seq;
}
}
if((kd_fresh.length>0)){
kd_audioSink(kd_fresh);
}
}
),((kd_err)=>{
return kd_safeError(kd_err);
}
));
}
}
);
const kd_animation=({});
kd_animation.tick=((kd_tsMs)=>{
if(((!kd_running)||kd_disposed)){
return ;
}
if((!kd_paused)){
const kd_rawDt=kd_env.Math.max(0,(((kd_tsMs-kd_lastTimeMs))/1000));
kd_lastTimeMs=kd_tsMs;
const kd_clampedDt=kd_env.Math.min(kd_maxDtSec,kd_rawDt);
kd_accumulator+=kd_clampedDt;
let kd_steps=0;
const kd_pads=kd_pollGamepads();
while(((kd_accumulator>=kd_stepDt)&&(kd_steps<kd_maxSteps))){
kd_accumulator-=kd_stepDt;
kd_steps+=1;
if(((typeof kd_onStep)==="function")){
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
return kd_onStep(({dt:kd_stepDt,keys:kd_keys,gamepads:kd_pads,modules:kd_modules,}));
}
),((kd_err)=>{
return kd_safeError(kd_err);
}
));
}
}
if((kd_accumulator>=kd_stepDt)){
kd_accumulator%=kd_stepDt;
}
if(((typeof kd_onRender)==="function")){
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
const kd_out=kd_onRender(({dt:kd_clampedDt,alpha:(kd_accumulator/kd_stepDt),modules:kd_modules,}));
if(kd_out){
kd_submitFrame(kd_out);
}
}
),((kd_err)=>{
return kd_safeError(kd_err);
}
));
}
}
else {
kd_lastTimeMs=kd_tsMs;
}
if(((kd_running&&(!kd_disposed))&&((typeof kd_rafFn)==="function"))){
kd_rafId=kd_rafFn(kd_animation.tick);
}
}
);
const kd_attachListeners=((kd_ignored)=>{
if((kd_win?.["addEventListener"])){
kd_win.addEventListener("keydown",kd_onKeyDown);
kd_win.addEventListener("keyup",kd_onKeyUp);
kd_win.addEventListener("blur",kd_onBlur);
kd_cleanups.push(((kd_ignoredLocal)=>{
kd_win.removeEventListener("keydown",kd_onKeyDown);
kd_win.removeEventListener("keyup",kd_onKeyUp);
return kd_win.removeEventListener("blur",kd_onBlur);
}
));
}
if((kd_doc?.["addEventListener"])){
kd_doc.addEventListener("visibilitychange",kd_onVisibilityChange);
kd_cleanups.push(((kd_ignoredLocal)=>{
return kd_doc.removeEventListener("visibilitychange",kd_onVisibilityChange);
}
));
}
if((kd_canvas&&((typeof kd_ResizeObsCtor)==="function"))){
kd_resizeObs=new (kd_ResizeObsCtor)(((kd_ignoredLocal)=>{
return kd_syncCanvasSize();
}
));
kd_resizeObs.observe(kd_canvas);
kd_cleanups.push(((kd_ignoredLocal)=>{
(kd_resizeObs?.["disconnect"]?.());
kd_resizeObs=null;
}
));
}
if((kd_wsUrl&&((typeof kd_WsCtor)==="function"))){
kd_socket=new (kd_WsCtor)(kd_wsUrl);
kd_socket.binaryType="arraybuffer";
const kd_msgHandler=((kd_evt)=>{
if(((typeof kd_onWsMessage)==="function")){
kd_onWsMessage(kd_evt.data);
}
}
);
const kd_errHandler=((kd_err)=>{
return kd_safeError(kd_err);
}
);
(kd_socket?.["addEventListener"]?.("message",kd_msgHandler));
(kd_socket?.["addEventListener"]?.("error",kd_errHandler));
kd_cleanups.push(((kd_ignoredLocal)=>{
(kd_socket?.["removeEventListener"]?.("message",kd_msgHandler));
(kd_socket?.["removeEventListener"]?.("error",kd_errHandler));
(kd_socket?.["close"]?.());
kd_socket=null;
}
));
}
}
);
const kd_sendWs=((kd_data)=>{
if(((!kd_socket)||(kd_socket.readyState!==1))){
return false;
}
kd_socket.send(kd_data);
return true;
}
);
const kd_start=((kd_ignored)=>{
if((kd_running||kd_disposed)){
return ;
}
if((kd_cleanups.length===0)){
kd_attachListeners();
}
kd_syncCanvasSize();
kd_running=true;
kd_paused=(!((!(kd_doc?.["hidden"]))));
kd_lastTimeMs=kd_nowFn();
kd_accumulator=0;
if(((typeof kd_rafFn)==="function")){
kd_rafId=kd_rafFn(kd_animation.tick);
}
}
);
const kd_stop=((kd_ignored)=>{
if(!(kd_running)){
return ;
}
kd_running=false;
kd_clearInput();
if((kd_rafId&&((typeof kd_cafFn)==="function"))){
kd_cafFn(kd_rafId);
kd_rafId=0;
}
}
);
const kd_stepOnce=((kd_givenDt)=>{
const kd_dt=((kd_givenDt===(void 0))?kd_stepDt:kd_givenDt);
if(kd_disposed){
return ;
}
const kd_pads=kd_pollGamepads();
(kd_onStep?.["call"]?.((void 0),({dt:kd_dt,keys:kd_keys,gamepads:kd_pads,modules:kd_modules,})));
const kd_out=(kd_onRender?.["call"]?.((void 0),({dt:kd_dt,alpha:0,modules:kd_modules,})));
if(kd_out){
kd_submitFrame(kd_out);
}
}
);
const kd_dispose=((kd_ignored)=>{
if(kd_disposed){
return ;
}
kd_stop();
kd_disposed=true;
kd_clearInput();
while((kd_cleanups.length>0)){
const kd_callback=kd_cleanups.pop();
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
return kd_callback();
}
),((kd_err)=>{
return kd_safeError(kd_err);
}
));
}
}
);
return ({start:kd_start,stop:kd_stop,stepOnce:kd_stepOnce,submitFrame:kd_submitFrame,syncCanvasSize:kd_syncCanvasSize,pollGamepads:kd_pollGamepads,sendWs:kd_sendWs,getKeys:((kd_ignored)=>{
return kd_env.Array.from(kd_keys);
}
),getState:((kd_ignored)=>{
return ({running:kd_running,paused:kd_paused,disposed:kd_disposed,lastAudioSeq:kd_lastAudioSeq,keyCount:kd_keys.size,});
}
),dispose:kd_dispose,});
}
