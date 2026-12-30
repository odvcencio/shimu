// Compiled from slides/browser/motion_studio.kd. Rebuild with kuda run cmd/browser.
export {kd_CreatePlayhead as createPlayhead};
function kd_CreatePlayhead(kd_root){
const kd_env=globalThis;
const kd_state=({slideId:"",cueIndex:0,playing:false,durationMs:380,reduced:false,});
if((kd_env?.["matchMedia"])){
const kd_mq=kd_env.matchMedia("(prefers-reduced-motion: reduce)");
if((kd_mq&&kd_mq.matches)){
kd_state.reduced=true;
}
}
const kd_applyVars=((kd_durationMs,kd_staggerMs)=>{
kd_state.durationMs=kd_durationMs;
if((kd_root&&(kd_root?.["style"]))){
if(kd_state.reduced){
kd_root.style.setProperty("--slides-transition-duration","0ms");
kd_root.style.setProperty("--kinetic-stagger","0ms");
}
else {
kd_root.style.setProperty("--slides-transition-duration",((""+kd_durationMs)+"ms"));
kd_root.style.setProperty("--kinetic-stagger",((""+kd_staggerMs)+"ms"));
}
}
}
);
const kd_seek=((kd_slideId,kd_cueIdx)=>{
kd_state.slideId=kd_slideId;
if((kd_cueIdx<0)){
kd_state.cueIndex=0;
}
else {
kd_state.cueIndex=kd_cueIdx;
}
if(kd_root){
const kd_active=kd_root.querySelector(".slide.deck-active");
if(kd_active){
const kd_steps=kd_active.querySelectorAll("[data-step]");
{const $start=0,$end=kd_steps.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_sAttr=kd_steps[kd_i].getAttribute("data-step");
if(((kd_state.cueIndex===0)||(kd_sAttr&&(kd_sAttr.indexOf((""+kd_state.cueIndex))>=0)))){
kd_steps[kd_i].classList.add("is-step-active");
}
else {
kd_steps[kd_i].classList.remove("is-step-active");
}
}
}
}
}
return kd_state;
}
);
return ({state:kd_state,applyVars:kd_applyVars,seek:kd_seek,});
}
