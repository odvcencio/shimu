// Compiled from web/runtime/browser/engine.kd. Rebuild with kuda run cmd/browser.
export {kd_Engine as engine};
function kd_schedule(kd_clock){
const kd_env=globalThis;
if((kd_clock.id!==null)){
kd_env.cancelAnimationFrame(kd_clock.id);
kd_clock.id=null;
}
if((((kd_clock.paused||kd_clock.hidden)||kd_env.document.hidden)||kd_clock.signal.aborted)){
kd_clock.last=null;
return ;
}
kd_clock.id=kd_env.requestAnimationFrame(kd_clock.tick);
}
function kd_destroy(kd_clock){
if(kd_clock.signal.aborted){
return ;
}
kd_clock.life.abort();
kd_schedule(kd_clock);
if(kd_clock.worker){
kd_clock.worker.terminate();
}
const kd_dispose=kd_clock.dispose;
if(kd_dispose){
kd_dispose();
}
}
function kd_step(kd_clock,kd_now){
const kd_math=globalThis.Math;
kd_clock.id=null;
let kd_dt=0;
if((kd_clock.last!==null)){
kd_dt=(kd_math.min(kd_clock.limit,kd_math.max(0,(kd_now-kd_clock.last)))/1000);
}
kd_clock.last=kd_now;
kd_clock.elapsed+=kd_dt;
const kd_frame=kd_clock.frame;
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_ignored)=>{
return kd_frame(kd_now,kd_dt,kd_clock.elapsed);
}
),((kd_err)=>{
kd_destroy(kd_clock);
return ((e)=>{throw e})(kd_err);
}
));
kd_schedule(kd_clock);
}
function kd_Engine(kd_cfg){
const kd_env=globalThis;
const kd_life=new (kd_env.AbortController)();
let kd_limit=kd_cfg.maxDeltaMs;
if(((typeof kd_limit)==="undefined")){
kd_limit=50;
}
const kd_clock=({life:kd_life,frame:kd_cfg.frame,worker:kd_cfg.worker,dispose:kd_cfg.dispose,signal:kd_life.signal,limit:kd_limit,paused:kd_cfg.paused,hidden:false,id:null,last:null,elapsed:0,});
kd_clock.tick=((kd_now)=>{
return kd_step(kd_clock,kd_now);
}
);
const kd_opts=({signal:kd_life.signal,});
kd_env.window.addEventListener("visibilitychange",((kd_event)=>{
return kd_schedule(kd_clock);
}
),kd_opts);
kd_env.window.addEventListener("pagehide",((kd_event)=>{
kd_clock.hidden=true;
if(kd_event.persisted){
kd_schedule(kd_clock);
}
else {
kd_destroy(kd_clock);
}
}
),kd_opts);
kd_env.window.addEventListener("pageshow",((kd_event)=>{
kd_clock.hidden=false;
return kd_schedule(kd_clock);
}
),kd_opts);
kd_schedule(kd_clock);
return ({signal:kd_life.signal,pause:((kd_value)=>{
kd_clock.paused=(((typeof kd_value)==="undefined")||kd_value);
return kd_schedule(kd_clock);
}
),destroy:((kd_ignored)=>{
return kd_destroy(kd_clock);
}
),});
}
