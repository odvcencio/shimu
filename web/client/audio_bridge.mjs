// Compiled from web/client/browser/audio_bridge.kd. Rebuild with kuda run cmd/browser.
export {kd_CreateAudioWorkletBridge as createAudioWorkletBridge};
function kd_clamp(kd_v,kd_lo,kd_hi){
const kd_env=globalThis;
if(!(kd_env.Number.isFinite(kd_v))){
return kd_lo;
}
return ((kd_v<kd_lo)?kd_lo:((kd_v>kd_hi)?kd_hi:kd_v));
}
function kd_readStoredMute(kd_storage,kd_key){
if(((!kd_storage)||(!kd_key))){
return false;
}
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
return (kd_storage.getItem(kd_key)==="off");
}
),((kd_err)=>{
return false;
}
));
}
function kd_writeStoredMute(kd_storage,kd_key,kd_muted){
if(((!kd_storage)||(!kd_key))){
return ;
}
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
return kd_storage.setItem(kd_key,(kd_muted?"off":"on"));
}
),((kd_err)=>{
}
));
}
function kd_normalizeCue(kd_cueRecord16){
const kd_env=globalThis;
if(!(kd_cueRecord16)){
return null;
}
if((kd_cueRecord16 instanceof kd_env.Uint8Array)){
if((kd_cueRecord16.byteLength<16)){
return null;
}
const kd_dv=new (kd_env.DataView)(kd_cueRecord16.buffer,kd_cueRecord16.byteOffset,16);
return ({code:kd_cueRecord16[0],bus:kd_cueRecord16[1],escalation:kd_cueRecord16[2],variantId:kd_cueRecord16[3],combo:kd_cueRecord16[2],actorId:kd_cueRecord16[3],intensity:(kd_dv.getUint16(4,true)/1000),pan:(kd_dv.getInt16(6,true)/1000),depth:(kd_dv.getInt16(8,true)/1000),flags:kd_dv.getUint16(10,true),seq:kd_dv.getUint32(12,true),});
}
if((((typeof kd_cueRecord16)==="object")&&((typeof kd_cueRecord16.code)==="number"))){
const kd_escalation=((((kd_cueRecord16.escalation??kd_cueRecord16.combo))??0)>>>0);
const kd_variantId=((((((kd_cueRecord16.variantId??kd_cueRecord16.actorId))??kd_cueRecord16.charId))??0)>>>0);
return ({code:(kd_cueRecord16.code>>>0),bus:((kd_cueRecord16.bus??0)>>>0),escalation:kd_escalation,variantId:kd_variantId,combo:kd_escalation,actorId:kd_variantId,intensity:(((typeof kd_cueRecord16.intensity)==="number")?kd_cueRecord16.intensity:(((kd_cueRecord16.intensityQ1000??1000))/1000)),pan:(((typeof kd_cueRecord16.pan)==="number")?kd_cueRecord16.pan:(((kd_cueRecord16.panQ1000??0))/1000)),depth:(((typeof kd_cueRecord16.depth)==="number")?kd_cueRecord16.depth:(((kd_cueRecord16.depthQ1000??0))/1000)),flags:((kd_cueRecord16.flags??0)>>>0),seq:((kd_cueRecord16.seq??0)>>>0),});
}
return null;
}
function kd_CreateAudioWorkletBridge(kd_givenOptions){
const kd_env=globalThis;
const kd_options=((kd_givenOptions===(void 0))?({}):kd_givenOptions);
const kd_workletUrl=((kd_options.workletUrl===(void 0))?"":kd_options.workletUrl);
const kd_processorName=((kd_options.processorName===(void 0))?"shimu-audio":kd_options.processorName);
const kd_kernelWasmUrl=((kd_options.kernelWasmUrl===(void 0))?"":kd_options.kernelWasmUrl);
const kd_cueMap=(kd_options.cueMap??null);
const kd_storageKey=((kd_options.storageKey===(void 0))?"":kd_options.storageKey);
const kd_sampleRate=((kd_options.sampleRate===(void 0))?48000:kd_options.sampleRate);
const kd_baseGain=((kd_options.baseGain===(void 0))?0.85:kd_options.baseGain);
const kd_processorOptions=((kd_options.processorOptions===(void 0))?({}):kd_options.processorOptions);
const kd_onReady=(kd_options.onReady??null);
const kd_onMessage=(kd_options.onMessage??null);
const kd_onError=(kd_options.onError??null);
const kd_AudioCtxCtor=(((((kd_options.AudioContextCtor??kd_env.AudioContext))??kd_env.webkitAudioContext))??null);
const kd_WorkletNodeCtor=(((kd_options.AudioWorkletNodeCtor??kd_env.AudioWorkletNode))??null);
const kd_fetchFn=(kd_options.fetchFn??kd_env.fetch);
let kd_storage=kd_options.storage;
if(((kd_storage===(void 0))&&kd_storageKey)){
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
kd_storage=kd_env.localStorage;
}
),((kd_err)=>{
kd_storage=null;
}
));
}
const kd_setTimer=(kd_options.setTimeoutFn??kd_env.setTimeout);
const kd_clearTimer=(kd_options.clearTimeoutFn??kd_env.clearTimeout);
let kd_ctx=null;
let kd_node=null;
let kd_gainNode=null;
let kd_unlockPromise=null;
let kd_ready=false;
let kd_disposed=false;
let kd_muted=kd_readStoredMute(kd_storage,kd_storageKey);
let kd_currentState="";
let kd_duckTimer=0;
let kd_duckLevel=1;
let kd_lastError="";
const kd_macros=new (kd_env.Map)();
const kd_gestureCleanups=[];
const kd_applyGain=((kd_ignored)=>{
if(((!(kd_gainNode?.["gain"]))||(!kd_ctx))){
return ;
}
const kd_target=(kd_muted?0:kd_clamp((kd_baseGain*kd_duckLevel),0,1.5));
const kd_now=(kd_ctx.currentTime??0);
if(((typeof kd_gainNode.gain.setTargetAtTime)==="function")){
kd_gainNode.gain.setTargetAtTime(kd_target,kd_now,0.015);
}
else {
kd_gainNode.gain.value=kd_target;
}
}
);
const kd_post=((kd_msg)=>{
if(((!(kd_node?.["port"]))||kd_disposed)){
return false;
}
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
kd_node.port.postMessage(kd_msg);
return true;
}
),((kd_err)=>{
kd_lastError=kd_env.String(((kd_err?.["message"])??kd_err));
(kd_onError?.["call"]?.((void 0),kd_err));
return false;
}
));
}
);
const kd_reportError=((kd_err)=>{
kd_lastError=kd_env.String(((kd_err?.["message"])??kd_err));
return (kd_onError?.["call"]?.((void 0),kd_err));
}
);
const kd_initWorklet=(async(kd_ignored)=>{
if(kd_disposed){
return false;
}
if((((!kd_AudioCtxCtor)||(!kd_WorkletNodeCtor))||(!kd_workletUrl))){
return false;
}
return (await (async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_attempt)=>{
kd_ctx=new (kd_AudioCtxCtor)(({sampleRate:kd_sampleRate,}));
if(((kd_ctx.state==="suspended")&&((typeof kd_ctx.resume)==="function"))){
(await kd_ctx.resume());
}
if(kd_disposed){
return false;
}
(await kd_ctx.audioWorklet.addModule(kd_workletUrl));
if(kd_disposed){
return false;
}
let kd_wasmModule=(kd_options.wasmModule??null);
if((((!kd_wasmModule)&&kd_kernelWasmUrl)&&((typeof kd_fetchFn)==="function"))){
const kd_res=(await kd_fetchFn(kd_kernelWasmUrl));
if((!kd_res.ok)){
((e)=>{throw e})(new (kd_env.Error)(((("failed to fetch audio kernel "+kd_env.String(kd_kernelWasmUrl))+": HTTP ")+kd_env.String(kd_res.status))));
}
const kd_bytes=(await kd_res.arrayBuffer());
kd_wasmModule=(await kd_env.WebAssembly.compile(kd_bytes));
}
if(kd_disposed){
return false;
}
const kd_settings=kd_env.Object.assign(({}),kd_processorOptions);
if(kd_wasmModule){
kd_settings.m=kd_wasmModule;
}
const kd_config=({numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:kd_settings,});
kd_node=new (kd_WorkletNodeCtor)(kd_ctx,kd_processorName,kd_config);
if(kd_node.port){
kd_node.port.onmessage=((kd_evt)=>{
return (kd_onMessage?.["call"]?.((void 0),kd_evt.data));
}
);
}
if(((typeof kd_ctx.createGain)==="function")){
kd_gainNode=kd_ctx.createGain();
kd_node.connect(kd_gainNode);
kd_gainNode.connect(kd_ctx.destination);
}
else {
kd_node.connect(kd_ctx.destination);
}
kd_ready=true;
kd_applyGain();
if((kd_currentState!=="")){
kd_post(({t:"state",state:kd_currentState,}));
}
for(const kd_row of kd_macros.entries()){
const kd_name=kd_row[0];
const kd_value=kd_row[1];
kd_post(({t:"macro",name:kd_name,value:kd_value,}));
}
(kd_onReady?.["call"]?.((void 0),({ctx:kd_ctx,node:kd_node,gainNode:kd_gainNode,})));
return true;
}
),(async(kd_err)=>{
if(kd_disposed){
return false;
}
kd_reportError(kd_err);
if(kd_ctx){
(await (async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_attempt)=>{
return (await (kd_ctx?.["close"]?.()));
}
),((kd_errLocal)=>{
}
)));
}
kd_ctx=null;
kd_node=null;
kd_gainNode=null;
kd_ready=false;
return false;
}
)));
}
);
const kd_unlock=((kd_ignored)=>{
if(kd_disposed){
return kd_env.Promise.resolve(false);
}
if(kd_ready){
if((((kd_ctx?.["state"])==="suspended")&&((typeof kd_ctx.resume)==="function"))){
return kd_ctx.resume().then(((kd_ignoredLocal)=>{
return true;
}
),((kd_ignoredLocal)=>{
return false;
}
));
}
return kd_env.Promise.resolve(true);
}
if((!kd_unlockPromise)){
kd_unlockPromise=kd_initWorklet().finally(((kd_ignoredLocal)=>{
kd_unlockPromise=null;
}
));
}
return kd_unlockPromise;
}
);
const kd_bindUnlock=((kd_target)=>{
if((kd_disposed||(!(kd_target?.["addEventListener"])))){
return ((kd_ignored)=>{
}
);
}
const kd_evts=["pointerdown","keydown"];
const kd_subscription=({});
kd_subscription.remove=((kd_ignored)=>{
for(const kd_ev of kd_evts){
(kd_target?.["removeEventListener"]?.(kd_ev,kd_subscription.handler,true));
}
const kd_i=kd_gestureCleanups.indexOf(kd_subscription.remove);
if((kd_i>=0)){
kd_gestureCleanups.splice(kd_i,1);
}
}
);
kd_subscription.handler=(async(kd_ignored)=>{
if((await kd_unlock())){
while(kd_gestureCleanups.length){
kd_gestureCleanups.pop()();
}
}
}
);
for(const kd_ev of kd_evts){
kd_target.addEventListener(kd_ev,kd_subscription.handler,true);
}
kd_gestureCleanups.push(kd_subscription.remove);
return kd_subscription.remove;
}
);
const kd_play=((kd_cueRecord16)=>{
if(kd_disposed){
return false;
}
const kd_cue=kd_normalizeCue(kd_cueRecord16);
if(((!kd_cue)||(kd_cue.code===0))){
return false;
}
const kd_mapped=((kd_cueMap&&((typeof kd_cueMap)==="object"))?(kd_cueMap[kd_cue.code]??null):null);
if((kd_cueMap&&(!kd_mapped))){
return false;
}
return kd_post(({t:"cue",name:kd_mapped,cue:kd_cue,}));
}
);
const kd_setState=((kd_state)=>{
if((kd_disposed||((typeof kd_state)!=="string"))){
return false;
}
kd_currentState=kd_state;
if(!(kd_ready)){
return false;
}
return kd_post(({t:"state",state:kd_state,}));
}
);
const kd_setMacro=((kd_name,kd_value)=>{
if((kd_disposed||((typeof kd_name)!=="string"))){
return false;
}
const kd_v=kd_clamp(kd_env.Number(kd_value),0,1);
kd_macros.set(kd_name,kd_v);
if(!(kd_ready)){
return false;
}
return kd_post(({t:"macro",name:kd_name,value:kd_v,}));
}
);
const kd_setMuted=((kd_nextMuted)=>{
kd_muted=(!((!kd_nextMuted)));
kd_writeStoredMute(kd_storage,kd_storageKey,kd_muted);
kd_applyGain();
kd_post(({t:"muted",muted:kd_muted,}));
return kd_muted;
}
);
const kd_duck=((kd_givenLevel,kd_givenHoldMs)=>{
const kd_level=((kd_givenLevel===(void 0))?0.25:kd_givenLevel);
const kd_holdMs=((kd_givenHoldMs===(void 0))?350:kd_givenHoldMs);
if(kd_disposed){
return ;
}
kd_duckLevel=kd_clamp(kd_env.Number(kd_level),0.05,1);
kd_applyGain();
if((kd_duckTimer!==0)){
kd_clearTimer(kd_duckTimer);
kd_duckTimer=0;
}
const kd_ms=kd_env.Math.max(0,(kd_env.Number(kd_holdMs)||0));
kd_duckTimer=kd_setTimer(((kd_ignored)=>{
kd_duckTimer=0;
kd_duckLevel=1;
return kd_applyGain();
}
),kd_ms);
}
);
const kd_dispose=((kd_ignored)=>{
if(kd_disposed){
return ;
}
kd_disposed=true;
kd_ready=false;
if((kd_duckTimer!==0)){
kd_clearTimer(kd_duckTimer);
kd_duckTimer=0;
}
while(kd_gestureCleanups.length){
kd_gestureCleanups.pop()();
}
if((kd_node?.["port"])){
kd_node.port.onmessage=null;
}
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
return (kd_node?.["disconnect"]?.());
}
),((kd_err)=>{
}
));
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attemptLocal)=>{
return (kd_gainNode?.["disconnect"]?.());
}
),((kd_err)=>{
}
));
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt2)=>{
return kd_env.Promise.resolve((kd_ctx?.["close"]?.())).catch(((kd_ignoredLocal)=>{
}
));
}
),((kd_err)=>{
}
));
kd_node=null;
kd_gainNode=null;
kd_ctx=null;
}
);
return ({unlock:kd_unlock,bindUnlock:kd_bindUnlock,play:kd_play,setState:kd_setState,setMacro:kd_setMacro,setMuted:kd_setMuted,isMuted:((kd_ignored)=>{
return kd_muted;
}
),duck:kd_duck,getState:((kd_ignored)=>{
return ({ready:kd_ready,disposed:kd_disposed,muted:kd_muted,state:kd_currentState,duckLevel:kd_duckLevel,lastError:kd_lastError,macroCount:kd_macros.size,});
}
),dispose:kd_dispose,});
}
