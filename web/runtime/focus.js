// Compiled from web/runtime/browser/focus.kd. Rebuild with kuda run cmd/browser.
export {kd_FocusRow as focusRow};
function kd_restoreAttr(kd_node,kd_key,kd_value){
if((kd_value===null)){
kd_node.removeAttribute(kd_key);
}
else {
kd_node.setAttribute(kd_key,kd_value);
}
}
async function kd_FocusRow(kd_ctx,kd_row,kd_givenUrl){
const kd_env=globalThis;
const kd_root=kd_ctx.root;
const kd_listen=kd_ctx.listen;
const kd_own=kd_ctx.own;
const kd_sig=kd_ctx.signal;
const kd_url=((kd_givenUrl===(void 0))?"/client.wasm":kd_givenUrl);
const kd_rules=(async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_run)=>{
const kd_res=(await kd_env.WebAssembly.instantiateStreaming(kd_env.fetch(kd_url,({signal:kd_sig,}))));
return kd_res.instance.exports;
}
),((kd_err)=>{
return null;
}
));
const kd_loaded=(await kd_rules);
if((((((!kd_loaded)||kd_sig.aborted)||(!kd_loaded.InRow))||(!kd_loaded.Walk))||(!kd_loaded.PadPress))){
return false;
}
const kd_doc=kd_root.ownerDocument;
const kd_win=kd_doc.defaultView;
const kd_buttons=kd_env.Array.from(kd_row.querySelectorAll("button"));
const kd_original=kd_buttons.map(((kd_btn)=>{
return kd_btn.getAttribute("tabindex");
}
));
const kd_role=kd_row.getAttribute("role");
const kd_visible=((kd_node)=>{
return ((((!kd_node.matches(":disabled, [aria-disabled=true]"))&&(!kd_node.closest("[inert], [hidden]")))&&(kd_node.getClientRects().length>0))&&(kd_win.getComputedStyle(kd_node).visibility==="visible"));
}
);
const kd_select=((kd_target)=>{
const kd_enabled=kd_buttons.filter(kd_visible);
const kd_stop=(kd_enabled.includes(kd_target)?kd_target:kd_enabled[0]);
for(const kd_button of kd_buttons){
kd_button.tabIndex=((kd_button===kd_stop)?0:(-1));
}
}
);
kd_row.setAttribute("role","toolbar");
kd_select(kd_doc.activeElement);
kd_own(((kd_ignored)=>{
kd_restoreAttr(kd_row,"role",kd_role);
{const $start=0,$end=kd_buttons.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_restoreAttr(kd_buttons[kd_i],"tabindex",kd_original[kd_i]);
}
}
}
));
kd_listen(kd_row,"focusin",((kd_ev)=>{
return kd_select(kd_ev.target);
}
));
const kd_observer=new (kd_win.MutationObserver)(((kd_ignoredRec)=>{
return kd_select(kd_doc.activeElement);
}
));
kd_observer.observe(kd_row,({subtree:true,attributeFilter:["disabled","hidden","inert","aria-disabled"],}));
kd_own(((kd_ignoredObs)=>{
return kd_observer.disconnect();
}
));
const kd_sideways=((kd_dir)=>{
const kd_enabled=kd_buttons.filter(kd_visible);
const kd_next=kd_loaded.InRow(kd_enabled.length,kd_enabled.indexOf(kd_doc.activeElement),kd_dir);
if((kd_next<0)){
return false;
}
kd_enabled[kd_next].focus();
return true;
}
);
kd_listen(kd_row,"keydown",((kd_ev)=>{
if(((((kd_ev.defaultPrevented||kd_ev.altKey)||kd_ev.ctrlKey)||kd_ev.metaKey)||kd_ev.shiftKey)){
return ;
}
let kd_dir=0;
if((kd_ev.key==="ArrowLeft")){
kd_dir=5;
}
else if((kd_ev.key==="ArrowRight")){
kd_dir=6;
}
if(((kd_dir>0)&&kd_sideways(kd_dir))){
kd_ev.preventDefault();
}
if(((kd_ev.key==="Home")||(kd_ev.key==="End"))){
const kd_enabled=kd_buttons.filter(kd_visible);
const kd_idx=((kd_ev.key==="Home")?0:(kd_enabled.length-1));
(kd_enabled[kd_idx]?.["focus"]?.());
kd_ev.preventDefault();
}
}
));
let kd_frame=(void 0);
let kd_previous=(void 0);
let kd_padIndex=(void 0);
const kd_pause=((kd_ignoredPause)=>{
kd_win.cancelAnimationFrame(kd_frame);
kd_frame=(void 0);
kd_previous=(void 0);
kd_padIndex=(void 0);
}
);
const kd_pollHolder=({fn:null,});
kd_pollHolder.fn=((kd_ignoredNow)=>{
kd_frame=(void 0);
if(((kd_sig.aborted||kd_doc.hidden)||(!kd_doc.hasFocus()))){
return ;
}
const kd_pad=((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_tryPad)=>{
const kd_list=kd_env.Array.from(kd_win.navigator.getGamepads());
return kd_list.find(((kd_p)=>{
return ((kd_p&&kd_p.connected)&&(kd_p.mapping==="standard"));
}
));
}
),((kd_padErr)=>{
return false;
}
));
if((kd_pad===false)){
return ;
}
if((!kd_pad)){
kd_pause();
return ;
}
let kd_mask=0;
const kd_watch=[0,12,13,14,15];
for(const kd_idx of kd_watch){
if((kd_pad.buttons[kd_idx]?.["pressed"])){
kd_mask|=(1<<kd_idx);
}
}
const kd_prevMask=((kd_padIndex===kd_pad.index)?kd_previous:kd_mask);
const kd_action=kd_loaded.PadPress(kd_prevMask,kd_mask);
kd_previous=kd_mask;
kd_padIndex=kd_pad.index;
kd_frame=kd_win.requestAnimationFrame(kd_pollHolder.fn);
if((!kd_action)){
return ;
}
const kd_active=kd_doc.activeElement;
if(((kd_active!==kd_doc.body)&&(!kd_root.contains(kd_active)))){
return ;
}
if(kd_sideways(kd_action)){
return ;
}
const kd_stops=kd_env.Array.from(kd_root.querySelectorAll("button, a[href]")).filter(((kd_el)=>{
return ((kd_el.tabIndex>=0)&&kd_visible(kd_el));
}
));
const kd_at=kd_stops.indexOf(kd_active);
if(((kd_active!==kd_doc.body)&&(kd_at<0))){
return ;
}
if((kd_action===7)){
(kd_stops[kd_at]?.["click"]?.());
}
else {
(kd_stops[kd_loaded.Walk(kd_stops.length,kd_at,kd_action,false)]?.["focus"]?.());
}
}
);
if(kd_win.navigator.getGamepads){
const kd_resume=((kd_ignoredRes)=>{
if((kd_frame===(void 0))){
kd_pollHolder.fn();
}
}
);
kd_listen(kd_win,"gamepadconnected",kd_resume);
kd_listen(kd_win,"blur",kd_pause);
kd_listen(kd_win,"focus",kd_resume);
kd_listen(kd_doc,"visibilitychange",((kd_ignoredVis)=>{
if(kd_doc.hidden){
kd_pause();
}
else {
kd_resume();
}
}
));
kd_own(kd_pause);
kd_resume();
}
return true;
}
