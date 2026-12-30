// Compiled from slides/browser/overview.kd. Rebuild with kuda run cmd/browser.
export {kd_MountOverview as mountOverview};
function kd_MountOverview(kd_deck,kd_onSelect){
const kd_state=({open:false,});
const kd_env=globalThis;
const kd_doc=kd_env.document;
const kd_toggle=((kd_ignored)=>{
kd_state.open=(!kd_state.open);
if((kd_deck&&(kd_deck?.["classList"]))){
if(kd_state.open){
kd_deck.classList.add("is-overview");
}
else {
kd_deck.classList.remove("is-overview");
}
}
return kd_state.open;
}
);
if((kd_doc&&(kd_doc?.["addEventListener"]))){
const kd_onKey=((kd_ev)=>{
if(((kd_ev.key==="o")||(kd_ev.key==="O"))){
kd_toggle(null);
}
else if(((kd_ev.key==="Escape")&&kd_state.open)){
kd_toggle(null);
}
}
);
kd_doc.addEventListener("keydown",kd_onKey);
}
if((kd_deck&&(kd_deck?.["querySelectorAll"]))){
const kd_slides=kd_deck.querySelectorAll(".slide");
{const $start=0,$end=kd_slides.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_idx=kd_i;
const kd_onClick=((kd_ignored)=>{
if(kd_state.open){
kd_state.open=false;
kd_deck.classList.remove("is-overview");
if(kd_onSelect){
kd_onSelect(kd_idx);
}
}
}
);
kd_slides[kd_i].addEventListener("click",kd_onClick);
}
}
}
return ({ok:true,state:kd_state,toggle:kd_toggle,});
}
