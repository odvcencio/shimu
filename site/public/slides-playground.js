// Compiled from site/browser/slides_playground.kd. Rebuild with kuda run cmd/browser.
import * as kd_deck from "./deck.mjs";
function kd_main(){
const kd_env=globalThis;
const kd_doc=kd_env.document;
const kd_deckEl=kd_doc.querySelector(".deck");
if((!kd_deckEl)){
return ;
}
kd_deck.mountDeck(kd_deckEl);
const kd_slides=kd_env.Array.from(kd_deckEl.querySelectorAll(".slide"));
const kd_counter=kd_doc.getElementById("slides-counter");
const kd_prevBtn=kd_doc.getElementById("slides-prev");
const kd_nextBtn=kd_doc.getElementById("slides-next");
const kd_progress=kd_deckEl.querySelector(".slides-progress");
let kd_idx=kd_slides.findIndex(((kd_s)=>{
return kd_s.classList.contains("deck-active");
}
));
if((kd_idx<0)){
kd_idx=0;
}
const kd_show=((kd_next)=>{
if((kd_slides.length===0)){
return ;
}
let kd_target=kd_next;
if((kd_target<0)){
kd_target=0;
}
if((kd_target>(kd_slides.length-1))){
kd_target=(kd_slides.length-1);
}
kd_idx=kd_target;
kd_slides.forEach(((kd_s,kd_i)=>{
const kd_active=(kd_i===kd_idx);
kd_s.classList.toggle("deck-active",kd_active);
return kd_s.setAttribute("aria-hidden",(kd_active?"false":"true"));
}
));
if(kd_counter){
kd_counter.textContent=(((""+((kd_idx+1)))+" / ")+kd_slides.length);
}
if(kd_progress){
kd_progress.style.width=((""+((((((kd_idx+1))/kd_slides.length))*100)))+"%");
}
}
);
if(kd_prevBtn){
kd_prevBtn.addEventListener("click",((kd_ev)=>{
return kd_show((kd_idx-1));
}
));
}
if(kd_nextBtn){
kd_nextBtn.addEventListener("click",((kd_ev)=>{
return kd_show((kd_idx+1));
}
));
}
for(const kd_btn of kd_doc.querySelectorAll("[data-slides-theme]")){
kd_btn.addEventListener("click",((kd_ev)=>{
const kd_t=(kd_btn.getAttribute("data-slides-theme")||"aurora");
kd_deckEl.setAttribute("data-theme",kd_t);
for(const kd_b of kd_doc.querySelectorAll("[data-slides-theme]")){
kd_b.classList.toggle("is-active",(kd_b===kd_btn));
}
}
));
}
kd_show(kd_idx);
}
kd_main();
