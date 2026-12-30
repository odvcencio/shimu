// Compiled from web/runtime/browser/game.kd. Rebuild with kuda run cmd/browser.
import * as kd_eng from "./engine.js";
export {kd_Game as game};
function kd_Game(kd_cfg){
const kd_env=globalThis;
const kd_instance=kd_cfg.instance;
const kd_target=kd_cfg.target;
const kd_render=kd_cfg.render;
const kd_keys=((kd_cfg.keys===(void 0))?({Space:1,ArrowUp:1,}):kd_cfg.keys);
const kd_pointer=((kd_cfg.pointer===(void 0))?1:kd_cfg.pointer);
const kd_pages=((kd_cfg.pages===(void 0))?1:kd_cfg.pages);
const kd_api=kd_instance.exports;
if(((!kd_env.Number.isInteger(kd_pages))||(kd_pages<1))){
((e)=>{throw e})(new (kd_env.RangeError)("Invalid world size"));
}
const kd_world=(kd_api.memory.grow(kd_pages)*65536);
const kd_held=new (kd_env.Map)();
let kd_state="ready";
const kd_init=((kd_ignoredInit)=>{
kd_held.clear();
if((!kd_api.Init(kd_world,1))){
((e)=>{throw e})(new (kd_env.Error)("Game initialization failed"));
}
}
);
kd_init();
const kd_clockHolder=({value:null,});
const kd_change=((kd_next)=>{
kd_state=kd_next;
const kd_isPaused=(kd_state!=="playing");
if(kd_isPaused){
kd_held.clear();
}
kd_api.Pause(kd_world,1,kd_env.Number(kd_isPaused));
kd_clockHolder.value.pause(kd_isPaused);
kd_render(kd_api,kd_world,kd_state);
if((!kd_isPaused)){
kd_target.focus(({preventScroll:true,}));
}
}
);
const kd_clock=kd_eng.engine(({paused:true,maxDeltaMs:kd_env.Infinity,frame:((kd_now,kd_dt)=>{
const kd_ns=kd_env.BigInt(kd_env.Math.round((kd_dt*1000000000)));
if(kd_api.Frame(kd_world,1,kd_ns)){
kd_change("finished");
}
else {
kd_render(kd_api,kd_world,kd_state);
}
}
),dispose:((kd_ignoredDisp)=>{
kd_state="destroyed";
return kd_held.clear();
}
),}));
kd_clockHolder.value=kd_clock;
const kd_sig=kd_clock.signal;
const kd_pause=((kd_ignoredPause)=>{
if((kd_state==="playing")){
kd_change("paused");
}
}
);
const kd_sample=((kd_id,kd_value)=>{
if((kd_state!=="playing")){
return ;
}
if((kd_value!==0)){
kd_held.set(kd_id,kd_value);
}
else if((!kd_held.delete(kd_id))){
return ;
}
let kd_mask=0;
for(const kd_bit of kd_held.values()){
kd_mask|=kd_bit;
}
return kd_api.Sample(kd_world,1,kd_mask);
}
);
const kd_opts=({signal:kd_sig,});
kd_target.addEventListener("keydown",((kd_ev)=>{
if((((((kd_ev.target!==kd_target)||kd_ev.altKey)||kd_ev.metaKey)||kd_ev.ctrlKey)||(kd_state!=="playing"))){
return ;
}
if((kd_ev.code==="Escape")){
kd_pause();
return ;
}
if((!kd_env.Object.hasOwn(kd_keys,kd_ev.code))){
return ;
}
kd_ev.preventDefault();
if((!kd_ev.repeat)){
kd_sample(kd_ev.code,kd_keys[kd_ev.code]);
}
}
),kd_opts);
kd_env.window.addEventListener("keyup",((kd_evUp)=>{
return kd_sample(kd_evUp.code,0);
}
),kd_opts);
kd_target.addEventListener("pointerdown",((kd_evDown)=>{
if((((!kd_pointer)||(kd_evDown.button!==0))||(kd_state!=="playing"))){
return ;
}
kd_target.setPointerCapture(kd_evDown.pointerId);
return kd_sample(kd_evDown.pointerId,kd_pointer);
}
),kd_opts);
const kd_releaseTypes=["pointerup","pointercancel","lostpointercapture"];
for(const kd_kind of kd_releaseTypes){
kd_target.addEventListener(kd_kind,((kd_evRel)=>{
return kd_sample(kd_evRel.pointerId,0);
}
),kd_opts);
}
kd_env.window.addEventListener("blur",kd_pause,kd_opts);
kd_env.window.addEventListener("pagehide",kd_pause,kd_opts);
kd_env.document.addEventListener("visibilitychange",((kd_ignoredVis)=>{
if(kd_env.document.hidden){
kd_pause();
}
}
),kd_opts);
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
return kd_render(kd_api,kd_world,kd_state);
}
),((kd_err)=>{
kd_clock.destroy();
return ((e)=>{throw e})(kd_err);
}
));
const kd_handle=({signal:kd_sig,start:((kd_ignoredStart)=>{
if(kd_sig.aborted){
return ;
}
kd_clock.pause();
kd_init();
return kd_change("playing");
}
),pause:kd_pause,resume:((kd_ignoredResume)=>{
if((kd_state==="paused")){
kd_change("playing");
}
}
),destroy:kd_clock.destroy,});
kd_env.Object.defineProperty(kd_handle,"state",({get:((kd_ignoredGet)=>{
return kd_state;
}
),enumerable:true,}));
return kd_handle;
}
