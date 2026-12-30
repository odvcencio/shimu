// Compiled from site/browser/ui_gallery.kd. Rebuild with kuda run cmd/browser.
import * as kd_ui from "./ui.js";
function kd_setActive(kd_doc,kd_groupSel,kd_attr,kd_val){
for(const kd_btn of kd_doc.querySelectorAll(kd_groupSel)){
const kd_on=(kd_btn.getAttribute(kd_attr)===kd_val);
kd_btn.setAttribute("aria-pressed",(kd_on?"true":"false"));
kd_btn.classList.toggle("is-active",kd_on);
}
}
function kd_main(){
const kd_env=globalThis;
const kd_doc=kd_env.document;
kd_ui.initShimuUI(kd_doc);
const kd_root=kd_doc.documentElement;
const kd_shell=kd_doc.querySelector(".ui-gallery-shell");
const kd_themeLabel=kd_doc.getElementById("ui-active-theme");
const kd_modeLabel=kd_doc.getElementById("ui-active-mode");
const kd_densityLabel=kd_doc.getElementById("ui-active-density");
for(const kd_btn of kd_doc.querySelectorAll("[data-ui-theme-pick]")){
kd_btn.addEventListener("click",((kd_ev)=>{
const kd_t=(kd_btn.getAttribute("data-ui-theme-pick")||"zinc");
kd_root.setAttribute("data-shimu-theme",kd_t);
if(kd_shell){
kd_shell.setAttribute("data-shimu-theme",kd_t);
}
kd_setActive(kd_doc,"[data-ui-theme-pick]","data-ui-theme-pick",kd_t);
if(kd_themeLabel){
kd_themeLabel.textContent=kd_t;
}
}
));
}
for(const kd_btn of kd_doc.querySelectorAll("[data-ui-mode-pick]")){
kd_btn.addEventListener("click",((kd_ev)=>{
const kd_m=(kd_btn.getAttribute("data-ui-mode-pick")||"dark");
kd_root.setAttribute("data-theme",kd_m);
kd_root.classList.toggle("dark",(kd_m==="dark"));
if(kd_shell){
kd_shell.setAttribute("data-theme",kd_m);
kd_shell.classList.toggle("dark",(kd_m==="dark"));
}
kd_setActive(kd_doc,"[data-ui-mode-pick]","data-ui-mode-pick",kd_m);
if(kd_modeLabel){
kd_modeLabel.textContent=kd_m;
}
}
));
}
for(const kd_btn of kd_doc.querySelectorAll("[data-ui-density-pick]")){
kd_btn.addEventListener("click",((kd_ev)=>{
const kd_d=(kd_btn.getAttribute("data-ui-density-pick")||"default");
kd_root.setAttribute("data-shimu-density",kd_d);
if(kd_shell){
kd_shell.setAttribute("data-shimu-density",kd_d);
}
kd_setActive(kd_doc,"[data-ui-density-pick]","data-ui-density-pick",kd_d);
if(kd_densityLabel){
kd_densityLabel.textContent=kd_d;
}
}
));
}
for(const kd_btn of kd_doc.querySelectorAll("[data-copy-cmd]")){
kd_btn.addEventListener("click",((kd_ev)=>{
const kd_cmd=(kd_btn.getAttribute("data-copy-cmd")||"");
const kd_orig=kd_btn.textContent;
const kd_nav=(kd_env?.["navigator"]);
const kd_clip=(kd_nav?.["clipboard"]);
if((kd_clip?.["writeText"])){
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_tryCopy)=>{
return kd_env.Promise.resolve(kd_clip.writeText(kd_cmd)).then(((kd_ok)=>{
kd_btn.textContent="Copied";
return kd_env.setTimeout(((kd_ignoredTm)=>{
kd_btn.textContent=kd_orig;
}
),1200);
}
),((kd_err)=>{
kd_btn.textContent=kd_cmd;
}
));
}
),((kd_errCopy)=>{
kd_btn.textContent=kd_cmd;
}
));
}
else {
kd_btn.textContent=kd_cmd;
}
}
));
}
}
kd_main();
