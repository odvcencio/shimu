// Compiled from ui/browser/ui.kd. Rebuild with kuda run cmd/browser.
export {kd_FuzzyMatch as fuzzyMatch};
export {kd_NextTheme as nextTheme};
export {kd_InitShimuUI as initShimuUI};
const kd_FOCUSABLE="a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex=\"-1\"])";
function kd_FuzzyMatch(kd_query,kd_text){
const kd_q=kd_query.trim().toLowerCase();
if((kd_q.length===0)){
return true;
}
const kd_t=kd_text.toLowerCase();
if((kd_t.indexOf(kd_q)>=0)){
return true;
}
let kd_qi=0;
{const $start=0,$end=kd_t.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_ti=$start;kd_ti<$end;kd_ti++){
if(((kd_qi<kd_q.length)&&(kd_t.charCodeAt(kd_ti)===kd_q.charCodeAt(kd_qi)))){
kd_qi+=1;
}
}
}
return (kd_qi===kd_q.length);
}
function kd_NextTheme(kd_current){
if((kd_current==="light")){
return "dark";
}
if((kd_current==="dark")){
return "system";
}
return "light";
}
function kd_isEditable(kd_el){
if(!(kd_el)){
return false;
}
const kd_tag=((kd_el?.["tagName"])??"");
const kd_upper=kd_tag.toUpperCase();
if((((kd_upper==="INPUT")||(kd_upper==="TEXTAREA"))||(kd_upper==="SELECT"))){
return true;
}
return ((kd_el?.["isContentEditable"])===true);
}
function kd_toArray(kd_list){
const kd_env=globalThis;
if(!(kd_list)){
return [];
}
return kd_env.Array.from(kd_list);
}
function kd_queryAll(kd_root,kd_sel){
const kd_fn=(kd_root?.["querySelectorAll"]);
if(((typeof kd_fn)!=="function")){
return [];
}
return kd_toArray(kd_root.querySelectorAll(kd_sel));
}
function kd_queryOne(kd_root,kd_sel){
const kd_fn=(kd_root?.["querySelector"]);
if(((typeof kd_fn)!=="function")){
return (void 0);
}
return kd_root.querySelector(kd_sel);
}
function kd_getAttr(kd_el,kd_name){
const kd_fn=(kd_el?.["getAttribute"]);
if(((typeof kd_fn)!=="function")){
return "";
}
return (kd_el.getAttribute(kd_name)??"");
}
function kd_setAttr(kd_el,kd_name,kd_val){
(kd_el?.["setAttribute"]?.(kd_name,kd_val));
}
function kd_removeAttr(kd_el,kd_name){
(kd_el?.["removeAttribute"]?.(kd_name));
}
function kd_trapFocus(kd_container,kd_ev,kd_doc){
const kd_items=kd_queryAll(kd_container,kd_FOCUSABLE);
if((kd_items.length===0)){
return ;
}
const kd_first=kd_items[0];
const kd_last=kd_items[(kd_items.length-1)];
const kd_active=(kd_doc?.["activeElement"]);
if((kd_ev.shiftKey&&(((kd_active===kd_first)||(kd_active===kd_container))))){
(kd_ev?.["preventDefault"]?.());
(kd_last?.["focus"]?.());
}
else if(((!kd_ev.shiftKey)&&(kd_active===kd_last))){
(kd_ev?.["preventDefault"]?.());
(kd_first?.["focus"]?.());
}
}
function kd_openDialog(kd_dlg,kd_doc){
if(!(kd_dlg)){
return ;
}
const kd_active=(kd_doc?.["activeElement"]);
if(kd_active){
kd_dlg._shimuPrevFocus=kd_active;
}
if((((typeof (kd_dlg?.["showModal"]))==="function")&&(!(kd_dlg?.["open"])))){
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
kd_dlg.showModal();
return true;
}
),((kd_err)=>{
kd_setAttr(kd_dlg,"open","");
return false;
}
));
}
else {
kd_setAttr(kd_dlg,"open","");
}
kd_setAttr(kd_dlg,"data-state","open");
const kd_input=kd_queryOne(kd_dlg,"input,button,[tabindex]");
if(kd_input){
(kd_input?.["focus"]?.());
}
}
function kd_closeDialog(kd_dlg){
if(!(kd_dlg)){
return ;
}
if((((typeof (kd_dlg?.["close"]))==="function")&&(kd_dlg?.["open"]))){
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
kd_dlg.close();
return true;
}
),((kd_err)=>{
kd_removeAttr(kd_dlg,"open");
return false;
}
));
}
else {
kd_removeAttr(kd_dlg,"open");
}
kd_setAttr(kd_dlg,"data-state","closed");
const kd_prev=(kd_dlg?.["_shimuPrevFocus"]);
if(kd_prev){
(kd_prev?.["focus"]?.());
kd_dlg._shimuPrevFocus=(void 0);
}
}
function kd_bindDialogs(kd_root,kd_doc){
const kd_openers=kd_queryAll(kd_root,"[data-shimu-open]");
for(const kd_opener of kd_openers){
const kd_targetId=kd_getAttr(kd_opener,"data-shimu-open");
kd_opener.addEventListener("click",((kd_ev)=>{
const kd_dlg=kd_doc.getElementById(kd_targetId);
return kd_openDialog(kd_dlg,kd_doc);
}
));
}
const kd_closers=kd_queryAll(kd_root,"[data-shimu-close]");
for(const kd_closer of kd_closers){
const kd_targetId=kd_getAttr(kd_closer,"data-shimu-close");
kd_closer.addEventListener("click",((kd_ev)=>{
const kd_el=kd_doc.getElementById(kd_targetId);
if(!(kd_el)){
return ;
}
const kd_tag=(((kd_el?.["tagName"])??"")).toUpperCase();
if((kd_tag==="DIALOG")){
kd_closeDialog(kd_el);
}
else {
kd_el.hidden=true;
}
}
));
}
const kd_dialogs=kd_queryAll(kd_root,"dialog[data-shimu-ui=\"dialog\"],dialog[data-shimu-ui=\"sheet\"],dialog[data-shimu-ui=\"command\"]");
for(const kd_dlg of kd_dialogs){
kd_dlg.addEventListener("click",((kd_ev)=>{
if((kd_ev.target===kd_dlg)){
kd_closeDialog(kd_dlg);
}
}
));
kd_dlg.addEventListener("keydown",((kd_ev)=>{
if((kd_ev.key==="Escape")){
(kd_ev?.["preventDefault"]?.());
kd_closeDialog(kd_dlg);
}
else if((kd_ev.key==="Tab")){
kd_trapFocus(kd_dlg,kd_ev,kd_doc);
}
}
));
}
}
function kd_bindRoving(kd_container,kd_itemSel,kd_horizontal,kd_vertical){
const kd_items=kd_queryAll(kd_container,kd_itemSel);
if((kd_items.length===0)){
return ;
}
kd_container.addEventListener("keydown",((kd_ev)=>{
const kd_activeItems=kd_queryAll(kd_container,kd_itemSel);
let kd_idx=(-1);
{const $start=0,$end=kd_activeItems.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if((kd_activeItems[kd_i]===kd_ev.target)){
kd_idx=kd_i;
break;
}
}
}
if((kd_idx<0)){
return ;
}
let kd_next=kd_idx;
if((((kd_horizontal&&(kd_ev.key==="ArrowRight")))||((kd_vertical&&(kd_ev.key==="ArrowDown"))))){
kd_next=(((kd_idx+1))%kd_activeItems.length);
}
else if((((kd_horizontal&&(kd_ev.key==="ArrowLeft")))||((kd_vertical&&(kd_ev.key==="ArrowUp"))))){
kd_next=((((kd_idx-1)+kd_activeItems.length))%kd_activeItems.length);
}
else if((kd_ev.key==="Home")){
kd_next=0;
}
else if((kd_ev.key==="End")){
kd_next=(kd_activeItems.length-1);
}
else {
return ;
}
(kd_ev?.["preventDefault"]?.());
{const $start=0,$end=kd_activeItems.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_setAttr(kd_activeItems[kd_i],"tabindex",((kd_i===kd_next)?"0":"-1"));
}
}
return (kd_activeItems[kd_next]?.["focus"]?.());
}
));
}
function kd_bindTabs(kd_root){
const kd_tabSets=kd_queryAll(kd_root,"[data-shimu-ui=\"tabs\"]");
for(const kd_group of kd_tabSets){
const kd_tabs=kd_queryAll(kd_group,"[role=\"tab\"]");
const kd_panels=kd_queryAll(kd_group,"[role=\"tabpanel\"]");
const kd_syncUrl=(kd_getAttr(kd_group,"data-sync-url")==="true");
const kd_activate=((kd_idx)=>{
const kd_target=kd_getAttr(kd_tabs[kd_idx],"data-tab-target");
{const $start=0,$end=kd_tabs.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_sel=(kd_i===kd_idx);
kd_setAttr(kd_tabs[kd_i],"aria-selected",(kd_sel?"true":"false"));
kd_setAttr(kd_tabs[kd_i],"tabindex",(kd_sel?"0":"-1"));
}
}
for(const kd_p of kd_panels){
const kd_pid=kd_getAttr(kd_p,"data-tab-panel");
kd_p.hidden=(kd_pid!==kd_target);
}
if(kd_syncUrl){
const kd_href=kd_getAttr(kd_tabs[kd_idx],"data-tab-href");
const kd_win=globalThis;
const kd_hist=(kd_win?.["history"]);
if(((kd_href.length>0)&&kd_hist)){
(kd_hist?.["replaceState"]?.((void 0),"",kd_href));
}
}
}
);
{const $start=0,$end=kd_tabs.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_tab=kd_tabs[kd_i];
kd_tab.addEventListener("click",((kd_ev)=>{
return kd_activate(kd_i);
}
));
}
}
const kd_tablist=kd_queryOne(kd_group,"[role=\"tablist\"]");
if(kd_tablist){
kd_bindRoving(kd_tablist,"[role=\"tab\"]:not([disabled])",true,false);
kd_tablist.addEventListener("keydown",((kd_ev)=>{
if(((((kd_ev.key==="ArrowRight")||(kd_ev.key==="ArrowLeft"))||(kd_ev.key==="Home"))||(kd_ev.key==="End"))){
const kd_focused=(globalThis.document?.["activeElement"]);
{const $start=0,$end=kd_tabs.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if((kd_tabs[kd_i]===kd_focused)){
kd_activate(kd_i);
break;
}
}
}
}
}
));
}
}
}
function kd_bindMenusAndPopovers(kd_root){
const kd_menus=kd_queryAll(kd_root,"[data-shimu-ui=\"menu\"]");
for(const kd_menu of kd_menus){
const kd_trigger=kd_queryOne(kd_menu,"[data-shimu-menu-trigger]");
const kd_list=kd_queryOne(kd_menu,"[role=\"menu\"]");
if(((!kd_trigger)||(!kd_list))){
continue;
}
kd_trigger.addEventListener("click",((kd_ev)=>{
const kd_willOpen=kd_list.hidden;
kd_list.hidden=(!kd_willOpen);
kd_setAttr(kd_trigger,"aria-expanded",(kd_willOpen?"true":"false"));
if(kd_willOpen){
const kd_first=kd_queryOne(kd_list,"[role=\"menuitem\"],[role=\"menuitemcheckbox\"],[role=\"menuitemradio\"]");
if(kd_first){
kd_setAttr(kd_first,"tabindex","0");
(kd_first?.["focus"]?.());
}
}
}
));
kd_bindRoving(kd_list,"[role=\"menuitem\"],[role=\"menuitemcheckbox\"],[role=\"menuitemradio\"]",false,true);
kd_list.addEventListener("keydown",((kd_ev)=>{
if((kd_ev.key==="Escape")){
kd_list.hidden=true;
kd_setAttr(kd_trigger,"aria-expanded","false");
(kd_trigger?.["focus"]?.());
}
}
));
const kd_items=kd_queryAll(kd_list,"[role=\"menuitemcheckbox\"],[role=\"menuitemradio\"]");
for(const kd_item of kd_items){
kd_item.addEventListener("click",((kd_ev)=>{
const kd_role=kd_getAttr(kd_item,"role");
if((kd_role==="menuitemcheckbox")){
const kd_next=(kd_getAttr(kd_item,"aria-checked")!=="true");
kd_setAttr(kd_item,"aria-checked",(kd_next?"true":"false"));
}
else {
const kd_radios=kd_queryAll(kd_list,"[role=\"menuitemradio\"]");
for(const kd_r of kd_radios){
kd_setAttr(kd_r,"aria-checked",((kd_r===kd_item)?"true":"false"));
}
}
}
));
}
}
const kd_popovers=kd_queryAll(kd_root,"[data-shimu-ui=\"popover\"]");
for(const kd_pop of kd_popovers){
const kd_trigger=kd_queryOne(kd_pop,"[data-shimu-popover-trigger]");
const kd_panel=kd_queryOne(kd_pop,".shimu-popover-panel");
if(((!kd_trigger)||(!kd_panel))){
continue;
}
kd_trigger.addEventListener("click",((kd_ev)=>{
const kd_willOpen=kd_panel.hidden;
kd_panel.hidden=(!kd_willOpen);
return kd_setAttr(kd_trigger,"aria-expanded",(kd_willOpen?"true":"false"));
}
));
}
const kd_menubars=kd_queryAll(kd_root,"[data-shimu-ui=\"menubar\"]");
for(const kd_bar of kd_menubars){
kd_bindRoving(kd_bar,"[role=\"menuitem\"]",true,false);
}
}
function kd_bindTreeViews(kd_root){
const kd_trees=kd_queryAll(kd_root,"[data-shimu-ui=\"treeview\"]");
for(const kd_tree of kd_trees){
kd_bindRoving(kd_tree,"[role=\"treeitem\"]",false,true);
kd_tree.addEventListener("keydown",((kd_ev)=>{
const kd_target=kd_ev.target;
if(((!kd_target)||(kd_getAttr(kd_target,"role")!=="treeitem"))){
return ;
}
const kd_exp=kd_getAttr(kd_target,"aria-expanded");
if(((kd_ev.key==="ArrowRight")&&(kd_exp==="false"))){
kd_setAttr(kd_target,"aria-expanded","true");
}
else if(((kd_ev.key==="ArrowLeft")&&(kd_exp==="true"))){
kd_setAttr(kd_target,"aria-expanded","false");
}
else if(((kd_ev.key==="Enter")||(kd_ev.key===" "))){
if(((kd_exp==="true")||(kd_exp==="false"))){
(kd_ev?.["preventDefault"]?.());
kd_setAttr(kd_target,"aria-expanded",((kd_exp==="true")?"false":"true"));
}
}
}
));
}
}
function kd_bindCommandPalettes(kd_root,kd_doc){
const kd_palettes=kd_queryAll(kd_root,"[data-shimu-command]");
for(const kd_pal of kd_palettes){
const kd_input=kd_queryOne(kd_pal,"[data-shimu-command-input]");
const kd_items=kd_queryAll(kd_pal,"[role=\"option\"]");
let kd_selectedIdx=0;
const kd_refresh=((kd_unused)=>{
const kd_q=(kd_input?(kd_input.value??""):"");
const kd_visible=[];
for(const kd_item of kd_items){
const kd_hay=(((((kd_item?.["textContent"])??""))+" ")+kd_getAttr(kd_item,"data-command-keywords"));
const kd_ok=kd_FuzzyMatch(kd_q,kd_hay);
kd_item.hidden=(!kd_ok);
kd_setAttr(kd_item,"aria-selected","false");
kd_item.classList.remove("is-selected");
if(kd_ok){
kd_visible.push(kd_item);
}
}
if((kd_visible.length>0)){
if((kd_selectedIdx>=kd_visible.length)){
kd_selectedIdx=0;
}
if((kd_selectedIdx<0)){
kd_selectedIdx=(kd_visible.length-1);
}
const kd_chosen=kd_visible[kd_selectedIdx];
kd_setAttr(kd_chosen,"aria-selected","true");
kd_chosen.classList.add("is-selected");
}
}
);
if(kd_input){
kd_input.addEventListener("input",((kd_ev)=>{
kd_selectedIdx=0;
return kd_refresh((void 0));
}
));
kd_input.addEventListener("keydown",((kd_ev)=>{
if((kd_ev.key==="ArrowDown")){
(kd_ev?.["preventDefault"]?.());
kd_selectedIdx+=1;
kd_refresh((void 0));
}
else if((kd_ev.key==="ArrowUp")){
(kd_ev?.["preventDefault"]?.());
kd_selectedIdx-=1;
kd_refresh((void 0));
}
else if((kd_ev.key==="Enter")){
const kd_chosen=kd_queryOne(kd_pal,"[role=\"option\"][aria-selected=\"true\"] a");
if(kd_chosen){
(kd_chosen?.["click"]?.());
}
kd_closeDialog(kd_pal);
}
}
));
}
kd_doc.addEventListener("keydown",((kd_ev)=>{
const kd_mod=(kd_ev.metaKey||kd_ev.ctrlKey);
if((kd_mod&&(((kd_ev.key==="k")||(kd_ev.key==="K"))))){
(kd_ev?.["preventDefault"]?.());
if((kd_pal?.["open"])){
kd_closeDialog(kd_pal);
}
else {
kd_openDialog(kd_pal,kd_doc);
kd_refresh((void 0));
}
}
}
));
}
}
function kd_bindComboboxes(kd_root){
const kd_boxes=kd_queryAll(kd_root,"[data-shimu-ui=\"combobox\"]");
for(const kd_box of kd_boxes){
const kd_input=kd_queryOne(kd_box,"input");
const kd_options=kd_queryAll(kd_box,"[role=\"option\"]");
if((!kd_input)){
continue;
}
let kd_idx=(-1);
kd_input.addEventListener("input",((kd_ev)=>{
const kd_q=(kd_input.value??"");
kd_idx=(-1);
for(const kd_opt of kd_options){
kd_opt.hidden=(!kd_FuzzyMatch(kd_q,((kd_opt?.["textContent"])??"")));
kd_setAttr(kd_opt,"aria-selected","false");
}
return kd_setAttr(kd_input,"aria-expanded","true");
}
));
kd_input.addEventListener("keydown",((kd_ev)=>{
const kd_visible=[];
for(const kd_opt of kd_options){
if((!kd_opt.hidden)){
kd_visible.push(kd_opt);
}
}
if(((kd_ev.key==="ArrowDown")&&(kd_visible.length>0))){
(kd_ev?.["preventDefault"]?.());
kd_idx=(((kd_idx+1))%kd_visible.length);
{const $start=0,$end=kd_visible.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_setAttr(kd_visible[kd_i],"aria-selected",((kd_i===kd_idx)?"true":"false"));
}
}
}
else if(((kd_ev.key==="ArrowUp")&&(kd_visible.length>0))){
(kd_ev?.["preventDefault"]?.());
kd_idx=((((kd_idx-1)+kd_visible.length))%kd_visible.length);
{const $start=0,$end=kd_visible.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_setAttr(kd_visible[kd_i],"aria-selected",((kd_i===kd_idx)?"true":"false"));
}
}
}
else if((((kd_ev.key==="Enter")&&(kd_idx>=0))&&(kd_idx<kd_visible.length))){
(kd_ev?.["preventDefault"]?.());
kd_input.value=((kd_visible[kd_idx]?.["textContent"])??"");
kd_setAttr(kd_input,"aria-expanded","false");
}
else if((kd_ev.key==="Escape")){
kd_setAttr(kd_input,"aria-expanded","false");
}
}
));
}
}
function kd_bindInputOTP(kd_root){
const kd_groups=kd_queryAll(kd_root,"[data-shimu-ui=\"otp\"]");
for(const kd_group of kd_groups){
const kd_inputs=kd_queryAll(kd_group,"input");
{const $start=0,$end=kd_inputs.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_inp=kd_inputs[kd_i];
kd_inp.addEventListener("input",((kd_ev)=>{
const kd_v=(kd_inp.value??"");
if((kd_v.length>1)){
kd_inp.value=kd_v.slice(0,1);
}
if(((((kd_inp.value??"")).length===1)&&((kd_i+1)<kd_inputs.length))){
(kd_inputs[(kd_i+1)]?.["focus"]?.());
}
}
));
kd_inp.addEventListener("keydown",((kd_ev)=>{
if((((kd_ev.key==="Backspace")&&(((kd_inp.value??"")).length===0))&&(kd_i>0))){
(kd_inputs[(kd_i-1)]?.["focus"]?.());
}
}
));
kd_inp.addEventListener("paste",((kd_ev)=>{
const kd_clip=(kd_ev?.["clipboardData"]);
if(!(kd_clip)){
return ;
}
const kd_data=((kd_clip.getData("text")??"")).trim();
if((kd_data.length===0)){
return ;
}
(kd_ev?.["preventDefault"]?.());
{const $start=0,$end=kd_data.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_k=$start;kd_k<$end;kd_k++){
if(((kd_i+kd_k)>=kd_inputs.length)){
break;
}
kd_inputs[(kd_i+kd_k)].value=kd_data.slice(kd_k,(kd_k+1));
}
}
const kd_env=globalThis;
const kd_focusIdx=kd_env.Math.min((kd_inputs.length-1),(kd_i+kd_data.length));
return (kd_inputs[kd_focusIdx]?.["focus"]?.());
}
));
}
}
}
}
function kd_bindSplitPanes(kd_root){
const kd_panes=kd_queryAll(kd_root,"[data-shimu-ui=\"split-pane\"]");
const kd_env=globalThis;
for(const kd_pane of kd_panes){
const kd_handle=kd_queryOne(kd_pane,"[role=\"separator\"]");
if((!kd_handle)){
continue;
}
const kd_clampPct=((kd_val)=>{
const kd_minS=kd_getAttr(kd_handle,"aria-valuemin");
const kd_maxS=kd_getAttr(kd_handle,"aria-valuemax");
const kd_minV=((kd_minS.length>0)?kd_env.Number(kd_minS):20);
const kd_maxV=((kd_maxS.length>0)?kd_env.Number(kd_maxS):80);
return kd_env.Math.max(kd_minV,kd_env.Math.min(kd_maxV,kd_val));
}
);
const kd_apply=((kd_pct)=>{
const kd_clamped=kd_clampPct(kd_pct);
kd_setAttr(kd_handle,"aria-valuenow",(""+kd_env.Math.round(kd_clamped)));
return (kd_pane.style?.["setProperty"]?.("--shimu-split-pct",((""+kd_clamped)+"%")));
}
);
kd_handle.addEventListener("keydown",((kd_ev)=>{
const kd_curS=kd_getAttr(kd_handle,"aria-valuenow");
const kd_cur=((kd_curS.length>0)?kd_env.Number(kd_curS):50);
const kd_step=(kd_ev.shiftKey?10:2);
if(((kd_ev.key==="ArrowLeft")||(kd_ev.key==="ArrowUp"))){
(kd_ev?.["preventDefault"]?.());
kd_apply((kd_cur-kd_step));
}
else if(((kd_ev.key==="ArrowRight")||(kd_ev.key==="ArrowDown"))){
(kd_ev?.["preventDefault"]?.());
kd_apply((kd_cur+kd_step));
}
}
));
}
}
function kd_bindToasts(kd_root,kd_doc){
const kd_hosts=kd_queryAll(kd_root,"[data-shimu-toast-host]");
for(const kd_host of kd_hosts){
kd_host.addEventListener("shimu:toast",((kd_ev)=>{
const kd_detail=((kd_ev?.["detail"])??({}));
const kd_message=((kd_detail?.["message"])??"");
const kd_title=((kd_detail?.["title"])??"");
const kd_tone=((kd_detail?.["tone"])??"info");
const kd_item=kd_doc.createElement("div");
kd_item.className=("shimu-toast shimu-toast--"+kd_tone);
kd_setAttr(kd_item,"role",((kd_tone==="error")?"alert":"status"));
const kd_body=kd_doc.createElement("div");
if((kd_title.length>0)){
const kd_st=kd_doc.createElement("strong");
kd_st.className="shimu-toast-title";
kd_st.textContent=kd_title;
(kd_body?.["appendChild"]?.(kd_st));
}
const kd_p=kd_doc.createElement("p");
kd_p.className="shimu-toast-message";
kd_p.textContent=kd_message;
(kd_body?.["appendChild"]?.(kd_p));
const kd_btn=kd_doc.createElement("button");
kd_btn.type="button";
kd_btn.className="shimu-overlay-close";
kd_setAttr(kd_btn,"aria-label","Dismiss notification");
kd_btn.textContent="×";
kd_btn.addEventListener("click",((kd_cev)=>{
return (kd_item?.["remove"]?.());
}
));
(kd_item?.["appendChild"]?.(kd_body));
(kd_item?.["appendChild"]?.(kd_btn));
(kd_host?.["appendChild"]?.(kd_item));
const kd_existing=kd_queryAll(kd_host,".shimu-toast");
if((kd_existing.length>3)){
(kd_existing[0]?.["remove"]?.());
}
}
));
const kd_existingBtns=kd_queryAll(kd_host,"[data-shimu-toast-dismiss]");
for(const kd_btn of kd_existingBtns){
kd_btn.addEventListener("click",((kd_ev)=>{
const kd_parent=(kd_btn?.["closest"]?.(".shimu-toast"));
if(kd_parent){
(kd_parent?.["remove"]?.());
}
}
));
}
}
}
function kd_bindCopyButtons(kd_root,kd_doc){
const kd_buttons=kd_queryAll(kd_root,"[data-shimu-copy]");
const kd_env=globalThis;
for(const kd_btn of kd_buttons){
kd_btn.addEventListener("click",((kd_ev)=>{
const kd_value=kd_getAttr(kd_btn,"data-shimu-copy");
const kd_nav=(kd_env?.["navigator"]);
const kd_clip=(kd_nav?.["clipboard"]);
if((kd_clip&&((typeof (kd_clip?.["writeText"]))==="function"))){
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
kd_clip.writeText(kd_value);
kd_setAttr(kd_btn,"data-copied","true");
return true;
}
),((kd_err)=>{
kd_setAttr(kd_btn,"data-copied","false");
return false;
}
));
}
else {
kd_setAttr(kd_btn,"data-copied","true");
}
}
));
}
}
function kd_bindThemeToggles(kd_root,kd_doc){
const kd_env=globalThis;
const kd_docEl=(kd_doc?.["documentElement"]);
const kd_toggles=kd_queryAll(kd_root,"[data-shimu-theme-toggle]");
for(const kd_btn of kd_toggles){
kd_btn.addEventListener("click",((kd_ev)=>{
const kd_docTheme=(kd_docEl?kd_getAttr(kd_docEl,"data-theme"):"");
const kd_btnState=kd_getAttr(kd_btn,"data-theme-state");
const kd_cur=((kd_docTheme.length>0)?kd_docTheme:((kd_btnState.length>0)?kd_btnState:"system"));
const kd_next=kd_NextTheme(kd_cur);
if(kd_docEl){
if((kd_next==="system")){
kd_removeAttr(kd_docEl,"data-theme");
}
else {
kd_setAttr(kd_docEl,"data-theme",kd_next);
}
}
for(const kd_t of kd_toggles){
kd_setAttr(kd_t,"data-theme-state",kd_next);
}
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
const kd_ls=(kd_env?.["localStorage"]);
if(kd_ls){
kd_ls.setItem("shimu-theme",kd_next);
}
return true;
}
),((kd_err)=>{
return false;
}
));
}
));
}
}
function kd_bindNavbarScroll(kd_root){
const kd_navs=kd_queryAll(kd_root,"[data-shimu-ui=\"navbar\"]");
if((kd_navs.length===0)){
return ;
}
const kd_env=globalThis;
if(((typeof (kd_env?.["addEventListener"]))!=="function")){
return ;
}
kd_env.addEventListener("scroll",((kd_ev)=>{
const kd_scrolled=((((kd_env?.["scrollY"])??0))>8);
for(const kd_nav of kd_navs){
if(kd_scrolled){
kd_nav.classList.add("is-scrolled");
kd_setAttr(kd_nav,"data-scrolled","true");
}
else {
kd_nav.classList.remove("is-scrolled");
kd_setAttr(kd_nav,"data-scrolled","false");
}
}
}
));
}
function kd_InitShimuUI(kd_givenRoot){
const kd_env=globalThis;
const kd_doc=(kd_env?.["document"]);
const kd_root=((kd_givenRoot===(void 0))?kd_doc:kd_givenRoot);
if(!((kd_root&&kd_doc))){
return false;
}
kd_bindDialogs(kd_root,kd_doc);
kd_bindTabs(kd_root);
kd_bindMenusAndPopovers(kd_root);
kd_bindTreeViews(kd_root);
kd_bindCommandPalettes(kd_root,kd_doc);
kd_bindComboboxes(kd_root);
kd_bindInputOTP(kd_root);
kd_bindSplitPanes(kd_root);
kd_bindToasts(kd_root,kd_doc);
kd_bindCopyButtons(kd_root,kd_doc);
kd_bindThemeToggles(kd_root,kd_doc);
kd_bindNavbarScroll(kd_root);
return true;
}
function kd_main(){
const kd_doc=(globalThis?.["document"]);
if(kd_doc){
kd_InitShimuUI(kd_doc);
}
}
kd_main();
