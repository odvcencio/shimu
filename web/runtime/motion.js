// Compiled from web/runtime/browser/motion.kd. Rebuild with kuda run cmd/browser.
export {kd_EaseLinear as easeLinear};
export {kd_EaseInCubic as easeInCubic};
export {kd_EaseOutCubic as easeOutCubic};
export {kd_EaseInOutCubic as easeInOutCubic};
export {kd_EaseByName as easeByName};
export {kd_SpringStep as springStep};
export {kd_PrefersReducedMotion as prefersReducedMotion};
export {kd_CreateMotionDriver as createMotionDriver};
function kd_EaseLinear(kd_t){
const kd_env=globalThis;
return kd_env.Math.max(0,kd_env.Math.min(1,kd_t));
}
function kd_EaseInCubic(kd_t){
const kd_c=kd_EaseLinear(kd_t);
return ((kd_c*kd_c)*kd_c);
}
function kd_EaseOutCubic(kd_t){
const kd_c=(1-kd_EaseLinear(kd_t));
return (1-((kd_c*kd_c)*kd_c));
}
function kd_EaseInOutCubic(kd_t){
const kd_c=kd_EaseLinear(kd_t);
if((kd_c<0.5)){
return (((4*kd_c)*kd_c)*kd_c);
}
const kd_inv=(((-2)*kd_c)+2);
return (1-((((kd_inv*kd_inv)*kd_inv))/2));
}
function kd_EaseByName(kd_name,kd_t){
if(((kd_name==="in-cubic")||(kd_name==="easeInCubic"))){
return kd_EaseInCubic(kd_t);
}
if(((kd_name==="out-cubic")||(kd_name==="easeOutCubic"))){
return kd_EaseOutCubic(kd_t);
}
if(((kd_name==="in-out-cubic")||(kd_name==="easeInOutCubic"))){
return kd_EaseInOutCubic(kd_t);
}
return kd_EaseLinear(kd_t);
}
function kd_SpringStep(kd_pos,kd_vel,kd_target,kd_stiffness,kd_damping,kd_dt){
const kd_safeDt=globalThis.Math.max(0,globalThis.Math.min(0.05,kd_dt));
const kd_force=(((-kd_stiffness)*((kd_pos-kd_target)))-(kd_damping*kd_vel));
const kd_nextVel=(kd_vel+(kd_force*kd_safeDt));
const kd_nextPos=(kd_pos+(kd_nextVel*kd_safeDt));
const kd_settled=((globalThis.Math.abs((kd_nextPos-kd_target))<0.001)&&(globalThis.Math.abs(kd_nextVel)<0.001));
if(kd_settled){
return ({pos:kd_target,vel:0,settled:true,});
}
return ({pos:kd_nextPos,vel:kd_nextVel,settled:false,});
}
function kd_PrefersReducedMotion(kd_givenWin){
const kd_env=globalThis;
const kd_win=((kd_givenWin===(void 0))?kd_env.window:kd_givenWin);
const kd_mm=(kd_win?.["matchMedia"]?.("(prefers-reduced-motion: reduce)"));
return (!((!(kd_mm?.["matches"]))));
}
function kd_lerp(kd_a,kd_b,kd_t){
return (kd_a+(((kd_b-kd_a))*kd_t));
}
function kd_applyTarget(kd_target,kd_value,kd_uniformCb){
const kd_kind=(kd_target.kind||"style");
const kd_el=kd_target.element;
const kd_prop=(kd_target.prop||"");
const kd_unit=(kd_target.unit||"");
const kd_formatted=(globalThis.String(kd_value)+kd_unit);
if(((kd_kind==="css-var")||(kd_kind==="var"))){
if((kd_el?.["style"])){
(kd_el.style?.["setProperty"]?.(kd_prop,kd_formatted));
}
}
else if((kd_kind==="style")){
if((kd_el?.["style"])){
const kd_fn=kd_target.format;
kd_el.style[kd_prop]=(kd_fn?kd_fn(kd_value):kd_formatted);
}
}
else if((kd_kind==="uniform")){
if(((typeof kd_target.onUniform)==="function")){
kd_target.onUniform(kd_prop,kd_value,kd_target.nodeId);
}
else if(((typeof kd_uniformCb)==="function")){
kd_uniformCb(kd_target.nodeId,kd_prop,kd_value);
}
}
else if((kd_kind==="callback")){
if(((typeof kd_target.fn)==="function")){
kd_target.fn(kd_value);
}
}
}
function kd_CreateMotionDriver(kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_win=((kd_opts.win===(void 0))?kd_env.window:kd_opts.win);
const kd_doc=((kd_opts.doc===(void 0))?((kd_win?.["document"])||kd_env.document):kd_opts.doc);
const kd_raf=((kd_opts.raf===(void 0))?((kd_win?.["requestAnimationFrame"])||kd_env.requestAnimationFrame):kd_opts.raf);
const kd_caf=((kd_opts.caf===(void 0))?((kd_win?.["cancelAnimationFrame"])||kd_env.cancelAnimationFrame):kd_opts.caf);
const kd_onUniform=(kd_opts.onUniform??null);
const kd_tracks=new (kd_env.Map)();
const kd_scrollCleanups=[];
let kd_disposed=false;
let kd_paused=false;
let kd_rafId=null;
let kd_lastMs=null;
let kd_nextId=1;
let kd_reduced=((kd_opts.reducedMotion===(void 0))?kd_PrefersReducedMotion(kd_win):(!((!kd_opts.reducedMotion))));
const kd_mm=(kd_win?.["matchMedia"]?.("(prefers-reduced-motion: reduce)"));
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
const kd_applyTrack=((kd_tr,kd_val)=>{
const kd_targets=kd_tr.targets;
{const $start=0,$end=kd_targets.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_applyTarget(kd_targets[kd_i],kd_val,kd_onUniform);
}
}
if(kd_tr.onUpdate){
kd_tr.onUpdate(kd_val,kd_tr.progress);
}
}
);
const kd_stopRaf=((kd_ignoredSr)=>{
if((kd_rafId!==null)){
(kd_caf?.["call"]?.((void 0),kd_rafId));
kd_rafId=null;
}
kd_lastMs=null;
}
);
const kd_settleTrack=((kd_tr)=>{
kd_tr.progress=1;
kd_tr.elapsed=kd_tr.duration;
kd_tr.value=kd_tr.to;
kd_tr.vel=0;
kd_tr.done=true;
kd_applyTrack(kd_tr,kd_tr.to);
if(kd_tr.onComplete){
kd_tr.onComplete(kd_tr.to);
}
}
);
const kd_stepTrack=((kd_tr,kd_dtMs)=>{
if(kd_tr.done){
return true;
}
if(kd_reduced){
kd_settleTrack(kd_tr);
return true;
}
if(kd_tr.spring){
const kd_res=kd_SpringStep(kd_tr.value,kd_tr.vel,kd_tr.to,kd_tr.stiffness,kd_tr.damping,(kd_dtMs/1000));
kd_tr.value=kd_res.pos;
kd_tr.vel=kd_res.vel;
const kd_span=(kd_tr.to-kd_tr.from);
kd_tr.progress=((kd_span!==0)?kd_EaseLinear((((kd_tr.value-kd_tr.from))/kd_span)):1);
kd_applyTrack(kd_tr,kd_tr.value);
if(kd_res.settled){
kd_tr.done=true;
if(kd_tr.onComplete){
kd_tr.onComplete(kd_tr.to);
}
return true;
}
return false;
}
kd_tr.elapsed=kd_env.Math.min(kd_tr.duration,(kd_tr.elapsed+kd_dtMs));
const kd_raw=((kd_tr.duration>0)?(kd_tr.elapsed/kd_tr.duration):1);
kd_tr.progress=kd_raw;
const kd_eased=kd_EaseByName(kd_tr.ease,kd_raw);
kd_tr.value=kd_lerp(kd_tr.from,kd_tr.to,kd_eased);
kd_applyTrack(kd_tr,kd_tr.value);
if((kd_raw>=1)){
kd_tr.done=true;
if(kd_tr.onComplete){
kd_tr.onComplete(kd_tr.to);
}
return true;
}
return false;
}
);
const kd_stepAll=((kd_dtMs)=>{
if(kd_disposed){
return false;
}
let kd_active=0;
const kd_list=kd_env.Array.from(kd_tracks.values());
for(const kd_tr of kd_list){
if((!kd_tr.done)){
if((!kd_stepTrack(kd_tr,kd_dtMs))){
kd_active+=1;
}
}
}
return (kd_active>0);
}
);
const kd_tickBox=({fn:null,});
const kd_schedule=((kd_ignoredSch)=>{
if((((kd_disposed||kd_paused)||(kd_rafId!==null))||(!kd_raf))){
return ;
}
let kd_hasActive=false;
for(const kd_tr of kd_tracks.values()){
if((!kd_tr.done)){
kd_hasActive=true;
break;
}
}
if(kd_hasActive){
kd_rafId=kd_raf(kd_tickBox.fn);
}
}
);
kd_tickBox.fn=((kd_nowMs)=>{
kd_rafId=null;
if((kd_disposed||kd_paused)){
kd_lastMs=null;
return ;
}
const kd_dt=((kd_lastMs===null)?16:kd_env.Math.max(0,kd_env.Math.min(50,(kd_nowMs-kd_lastMs))));
kd_lastMs=kd_nowMs;
if(kd_stepAll(kd_dt)){
kd_schedule();
}
else {
kd_lastMs=null;
}
}
);
const kd_setReducedMotion=((kd_next)=>{
kd_reduced=(!((!kd_next)));
if(kd_reduced){
const kd_list=kd_env.Array.from(kd_tracks.values());
for(const kd_tr of kd_list){
if((!kd_tr.done)){
kd_settleTrack(kd_tr);
}
}
kd_stopRaf();
}
}
);
if((kd_mm?.["addEventListener"])){
kd_mm.addEventListener("change",((kd_ev)=>{
return kd_setReducedMotion((!((!kd_ev.matches))));
}
),({signal:kd_sig,}));
}
const kd_addTrack=((kd_cfg)=>{
const kd_id=(kd_cfg.id??(("track-"+kd_nextId)));
kd_nextId+=1;
const kd_fromVal=(kd_cfg.from??0);
const kd_toVal=(kd_cfg.to??1);
const kd_targets=(kd_cfg.targets?kd_cfg.targets:(kd_cfg.target?[kd_cfg.target]:[]));
const kd_tr=({id:kd_id,from:kd_fromVal,to:kd_toVal,value:kd_fromVal,vel:(kd_cfg.velocity??0),progress:0,elapsed:0,duration:(kd_cfg.duration??300),ease:(kd_cfg.ease??"out-cubic"),spring:(!((!kd_cfg.spring))),stiffness:(kd_cfg.stiffness??180),damping:(kd_cfg.damping??24),targets:kd_targets,onUpdate:(kd_cfg.onUpdate??null),onComplete:(kd_cfg.onComplete??null),done:false,});
kd_tracks.set(kd_id,kd_tr);
if(kd_reduced){
kd_settleTrack(kd_tr);
}
else {
kd_applyTrack(kd_tr,kd_fromVal);
kd_schedule();
}
return kd_id;
}
);
const kd_seek=((kd_id,kd_progress)=>{
const kd_tr=kd_tracks.get(kd_id);
if((!kd_tr)){
return false;
}
const kd_c=kd_EaseLinear(kd_progress);
kd_tr.progress=kd_c;
kd_tr.elapsed=(kd_c*kd_tr.duration);
const kd_eased=(kd_reduced?1:kd_EaseByName(kd_tr.ease,kd_c));
kd_tr.value=kd_lerp(kd_tr.from,kd_tr.to,kd_eased);
kd_tr.done=((kd_c>=1)||kd_reduced);
kd_applyTrack(kd_tr,kd_tr.value);
return true;
}
);
const kd_bindScroll=((kd_cfg)=>{
const kd_scroller=(kd_cfg.scroller??kd_win);
const kd_targets=(kd_cfg.targets??[]);
const kd_fromVal=(kd_cfg.from??0);
const kd_toVal=(kd_cfg.to??1);
const kd_easeName=(kd_cfg.ease??"linear");
const kd_update=((kd_ignoredUp)=>{
const kd_maxScroll=((kd_scroller===kd_win)?kd_env.Math.max(1,(((((kd_doc?.["documentElement"])?.["scrollHeight"])??0))-(((kd_win?.["innerHeight"])??0)))):kd_env.Math.max(1,(((kd_scroller.scrollHeight??0))-((kd_scroller.clientHeight??0)))));
const kd_pos=((kd_scroller===kd_win)?((kd_win?.["scrollY"])??0):(kd_scroller.scrollTop??0));
const kd_rp=((kd_pos>0)?1:0);
const kd_p=(kd_reduced?kd_rp:kd_EaseLinear((kd_pos/kd_maxScroll)));
const kd_val=kd_lerp(kd_fromVal,kd_toVal,kd_EaseByName(kd_easeName,kd_p));
{const $start=0,$end=kd_targets.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_applyTarget(kd_targets[kd_i],kd_val,kd_onUniform);
}
}
if(kd_cfg.onProgress){
kd_cfg.onProgress(kd_p,kd_val);
}
}
);
if((kd_scroller?.["addEventListener"])){
kd_scroller.addEventListener("scroll",kd_update,({passive:true,signal:kd_sig,}));
}
kd_update();
const kd_box=({fn:((kd_ignoredUnb)=>{
return (kd_scroller?.["removeEventListener"]?.("scroll",kd_update));
}
),});
kd_scrollCleanups.push(kd_box.fn);
return kd_box.fn;
}
);
const kd_destroy=((kd_ignoredDest)=>{
if(kd_disposed){
return ;
}
kd_disposed=true;
kd_stopRaf();
kd_abort.abort();
for(const kd_fn of kd_scrollCleanups){
kd_fn();
}
kd_scrollCleanups.length=0;
return kd_tracks.clear();
}
);
return ({addTrack:kd_addTrack,removeTrack:((kd_id)=>{
return kd_tracks.delete(kd_id);
}
),getTrack:((kd_id)=>{
return (kd_tracks.get(kd_id)??null);
}
),seek:kd_seek,step:kd_stepAll,bindScroll:kd_bindScroll,setUniform:((kd_nodeId,kd_prop,kd_value)=>{
if(((typeof kd_onUniform)==="function")){
kd_onUniform(kd_nodeId,kd_prop,kd_value);
}
}
),setCssVar:((kd_el,kd_prop,kd_value)=>{
const kd_target=(kd_el||(kd_doc?.["documentElement"]));
if((kd_target?.["style"])){
if((kd_value===null)){
(kd_target.style?.["removeProperty"]?.(kd_prop));
}
else {
(kd_target.style?.["setProperty"]?.(kd_prop,kd_env.String(kd_value)));
}
}
}
),pause:((kd_ignoredP)=>{
kd_paused=true;
return kd_stopRaf();
}
),resume:((kd_ignoredR)=>{
kd_paused=false;
return kd_schedule();
}
),isReducedMotion:((kd_ignoredRm)=>{
return kd_reduced;
}
),setReducedMotion:kd_setReducedMotion,trackCount:((kd_ignoredTc)=>{
return kd_tracks.size;
}
),destroy:kd_destroy,});
}
