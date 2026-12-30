// Compiled from slides/browser/deck.kd. Rebuild with kuda run cmd/browser.
export {kd_MountDeck as mountDeck};
function kd_parseHash(kd_hash){
let kd_raw="";
if(((typeof kd_hash)==="string")){
kd_raw=kd_hash;
}
if(((kd_raw.length>0)&&(kd_raw.charCodeAt(0)===35))){
kd_raw=kd_raw.slice(1);
}
const kd_slash=kd_raw.indexOf("/");
if((kd_slash>=0)){
return ({slide:kd_raw.slice(0,kd_slash),cue:kd_raw.slice((kd_slash+1)),});
}
return ({slide:kd_raw,cue:"",});
}
function kd_updateProgress(kd_doc,kd_index,kd_total){
const kd_bar=kd_doc.querySelector(".slides-progress");
if(((!kd_bar)||(kd_total<=0))){
return ;
}
const kd_pct=(((((kd_index+1))/kd_total))*100);
kd_bar.style.width=((""+kd_pct)+"%");
}
function kd_applyFitScale(kd_deck,kd_win){
if(((!kd_deck)||(!kd_win))){
return ;
}
const kd_sx=(kd_win.innerWidth/1280);
const kd_sy=(kd_win.innerHeight/720);
let kd_scale=kd_sx;
if((kd_sy<kd_scale)){
kd_scale=kd_sy;
}
if((kd_scale>1.25)){
kd_scale=1.25;
}
if((kd_scale<0.4)){
kd_scale=0.4;
}
kd_deck.style.setProperty("--slide-fit-scale",(""+kd_scale));
}
function kd_setActiveSlide(kd_doc,kd_slides,kd_target){
const kd_total=kd_slides.length;
if((kd_total<=0)){
return ;
}
let kd_idx=kd_target;
if((kd_idx<0)){
kd_idx=0;
}
if((kd_idx>=kd_total)){
kd_idx=(kd_total-1);
}
{const $start=0,$end=kd_total;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if((kd_i===kd_idx)){
kd_slides[kd_i].classList.add("deck-active");
kd_slides[kd_i].setAttribute("aria-hidden","false");
}
else {
kd_slides[kd_i].classList.remove("deck-active");
kd_slides[kd_i].setAttribute("aria-hidden","true");
}
}
}
kd_updateProgress(kd_doc,kd_idx,kd_total);
}
function kd_MountDeck(kd_root){
const kd_env=globalThis;
const kd_doc=kd_env.document;
const kd_deck=kd_root;
if((!kd_deck)){
return ({ok:false,});
}
const kd_slides=kd_deck.querySelectorAll(".slide");
const kd_state=({index:0,total:kd_slides.length,cue:0,});
const kd_go=((kd_next)=>{
if((kd_slides.length<=0)){
return ;
}
let kd_clamped=kd_next;
if((kd_clamped<0)){
kd_clamped=0;
}
if((kd_clamped>=kd_slides.length)){
kd_clamped=(kd_slides.length-1);
}
kd_state.index=kd_clamped;
kd_setActiveSlide(kd_doc,kd_slides,kd_clamped);
const kd_sid=kd_slides[kd_clamped].getAttribute("data-slide-id");
if(((kd_sid&&(kd_sid.length>0))&&(kd_env?.["history"]))){
kd_env.history.replaceState(null,"",("#"+kd_sid));
}
}
);
const kd_sliders=kd_deck.querySelectorAll(".slides-compare-slider");
{const $start=0,$end=kd_sliders.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_host=kd_sliders[kd_i];
const kd_input=kd_host.querySelector("input[type='range']");
if(kd_input){
const kd_onInput=((kd_ignored)=>{
return kd_host.style.setProperty("--slides-compare-position",(kd_input.value+"%"));
}
);
kd_input.addEventListener("input",kd_onInput);
}
}
}
if((kd_doc&&(kd_doc?.["addEventListener"]))){
const kd_onKey=((kd_ev)=>{
const kd_key=kd_ev.key;
if((((kd_key==="ArrowRight")||(kd_key==="PageDown"))||(kd_key===" "))){
kd_ev.preventDefault();
kd_go((kd_state.index+1));
}
else if(((kd_key==="ArrowLeft")||(kd_key==="PageUp"))){
kd_ev.preventDefault();
kd_go((kd_state.index-1));
}
else if((kd_key==="Home")){
kd_ev.preventDefault();
kd_go(0);
}
else if((kd_key==="End")){
kd_ev.preventDefault();
kd_go((kd_state.total-1));
}
}
);
kd_doc.addEventListener("keydown",kd_onKey);
}
const kd_parsed=kd_parseHash(kd_env.location.hash);
let kd_initial=0;
if((kd_parsed.slide&&(kd_parsed.slide.length>0))){
{const $start=0,$end=kd_slides.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if((kd_slides[kd_i].getAttribute("data-slide-id")===kd_parsed.slide)){
kd_initial=kd_i;
}
}
}
}
kd_applyFitScale(kd_deck,kd_env);
kd_go(kd_initial);
return ({ok:true,go:kd_go,state:kd_state,parseHash:kd_parseHash,});
}
