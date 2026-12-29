// Compiled from web/runtime/browser/primitives.kd. Rebuild with kuda run cmd/browser.
import * as kd_kdb from "../kdb/kdb.js";
export {kd_ParseChord as parseChord};
export {kd_FormatAriaKeyshortcuts as formatAriaKeyshortcuts};
export {kd_CreateToastHost as createToastHost};
export {kd_CreateDisclosure as createDisclosure};
export {kd_CreateDraftGuard as createDraftGuard};
export {kd_CreateManagedForms as createManagedForms};
export {kd_CreateRegions as createRegions};
export {kd_CreateReorder as createReorder};
export {kd_CreateTransfer as createTransfer};
export {kd_CreateCountdowns as createCountdowns};
export {kd_CreateWatches as createWatches};
export {kd_CreateCommands as createCommands};
export {kd_CreateController as createController};
export {kd_InitPrimitives as initPrimitives};
const kd_KDB_MAGIC=0x3142444b;
function kd_isSameOrigin(kd_env,kd_win,kd_rawUrl){
const kd_loc=(kd_win?.["location"]);
if(((!kd_loc)||(!kd_rawUrl))){
return false;
}
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_run)=>{
const kd_u=new (kd_env.URL)(kd_rawUrl,kd_loc.href);
return ((kd_u.origin===kd_loc.origin)&&(((kd_u.protocol==="http:")||(kd_u.protocol==="https:"))));
}
),((kd_err)=>{
return false;
}
));
}
function kd_resolveUrl(kd_env,kd_win,kd_rawUrl){
const kd_loc=(kd_win?.["location"]);
if((!kd_loc)){
return kd_rawUrl;
}
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_run)=>{
return new (kd_env.URL)(kd_rawUrl,kd_loc.href).href;
}
),((kd_err)=>{
return kd_rawUrl;
}
));
}
function kd_csrfFrom(kd_doc,kd_el){
const kd_field=(kd_el?.["querySelector"]?.("input[name='_csrf'], input[name='csrf_token']"));
const kd_fval=(kd_field?.["value"]);
if(kd_fval){
return kd_fval;
}
const kd_meta=(kd_doc?.["querySelector"]?.("meta[name='shimu-csrf'], meta[name='csrf-token']"));
return ((kd_meta?.["getAttribute"]?.("content"))||"");
}
function kd_parseDurationMs(kd_env,kd_raw){
const kd_s=kd_env.String((kd_raw??"")).trim();
if((!kd_s)){
return 0;
}
const kd_digits=new (kd_env.RegExp)("^[0-9]+$");
if(kd_digits.test(kd_s)){
return (kd_env.Number(kd_s)*1000);
}
const kd_re=new (kd_env.RegExp)("^(?:([0-9]+)h)?(?:([0-9]+)m)?(?:([0-9]+)s)?$");
const kd_m=kd_re.exec(kd_s);
if(((!kd_m)||((((!kd_m[1])&&(!kd_m[2]))&&(!kd_m[3]))))){
return 0;
}
return (((((kd_env.Number((kd_m[1]||0))*3600)+(kd_env.Number((kd_m[2]||0))*60))+kd_env.Number((kd_m[3]||0))))*1000);
}
function kd_parseActionSpec(kd_raw,kd_fallbackMethod){
const kd_s=globalThis.String((kd_raw??"")).trim();
if((!kd_s)){
return ({method:kd_fallbackMethod,url:"",});
}
const kd_sp=kd_s.indexOf(" ");
if((kd_sp>0)){
return ({method:kd_s.slice(0,kd_sp).toUpperCase(),url:kd_s.slice((kd_sp+1)).trim(),});
}
return ({method:kd_fallbackMethod,url:kd_s,});
}
function kd_isKdbBytes(kd_env,kd_u8){
if(((!kd_u8)||(kd_u8.byteLength<8))){
return false;
}
const kd_dv=new (kd_env.DataView)(kd_u8.buffer,kd_u8.byteOffset,kd_u8.byteLength);
return (kd_dv.getUint32(0,true)===kd_KDB_MAGIC);
}
function kd_ParseChord(kd_raw,kd_givenPlatform){
const kd_env=globalThis;
const kd_parts=kd_env.String((kd_raw||"")).split("+").map(((kd_p)=>{
return kd_p.trim().toLowerCase();
}
));
const kd_token=kd_parts.pop();
if((!kd_token)){
return null;
}
const kd_named=({space:" ",plus:"+",minus:"-",enter:"Enter",escape:"Escape",esc:"Escape",tab:"Tab",delete:"Delete",del:"Delete",backspace:"Backspace",home:"Home",end:"End",pageup:"PageUp",pagedown:"PageDown",insert:"Insert",arrowup:"ArrowUp",up:"ArrowUp",arrowdown:"ArrowDown",down:"ArrowDown",arrowleft:"ArrowLeft",left:"ArrowLeft",arrowright:"ArrowRight",right:"ArrowRight",});
const kd_fkeyRe=new (kd_env.RegExp)("^f[0-9]+$");
let kd_key=kd_token;
if((kd_env.Array.from(kd_key).length!==1)){
if(kd_env.Object.hasOwn(kd_named,kd_key)){
kd_key=kd_named[kd_key];
}
else if(kd_fkeyRe.test(kd_key)){
kd_key=kd_key.toUpperCase();
}
else {
return null;
}
}
const kd_chord=({key:kd_key,ctrl:false,alt:false,meta:false,shift:false,});
let kd_useMod=false;
for(const kd_mod of kd_parts){
if((kd_mod==="mod")){
kd_useMod=true;
}
else if(((kd_mod==="ctrl")||(kd_mod==="control"))){
kd_chord.ctrl=true;
}
else if(((kd_mod==="alt")||(kd_mod==="option"))){
kd_chord.alt=true;
}
else if((kd_mod==="shift")){
kd_chord.shift=true;
}
else if(((((kd_mod==="meta")||(kd_mod==="cmd"))||(kd_mod==="command"))||(kd_mod==="super"))){
kd_chord.meta=true;
}
else {
return null;
}
}
if((kd_useMod&&((kd_chord.ctrl||kd_chord.meta)))){
return null;
}
if(kd_useMod){
const kd_plat=kd_env.String((kd_givenPlatform??(((kd_env.navigator?.["userAgentData"])?.["platform"])??((kd_env.navigator?.["platform"])??""))));
const kd_macRe=new (kd_env.RegExp)("mac|iphone|ipad|ipod","i");
if(kd_macRe.test(kd_plat)){
kd_chord.meta=true;
}
else {
kd_chord.ctrl=true;
}
}
return kd_chord;
}
function kd_FormatAriaKeyshortcuts(kd_chord){
if((!kd_chord)){
return "";
}
const kd_parts=[];
if(kd_chord.ctrl){
kd_parts.push("Control");
}
if(kd_chord.alt){
return kd_parts.push("Alt");
}
if(kd_chord.meta){
kd_parts.push("Meta");
}
if(kd_chord.shift){
kd_parts.push("Shift");
}
const kd_k=kd_chord.key;
if((kd_k===" ")){
kd_parts.push("Space");
}
else if((kd_k==="+")){
kd_parts.push("Plus");
}
else if((globalThis.Array.from(kd_k).length===1)){
kd_parts.push(kd_k.toUpperCase());
}
else {
kd_parts.push(kd_k);
}
return kd_parts.join("+");
}
function kd_chordMatches(kd_chord,kd_ev){
const kd_env=globalThis;
if(((!kd_chord)||(!kd_ev))){
return false;
}
const kd_alnumRe=new (kd_env.RegExp)("[a-z0-9 ]","i");
const kd_isSymbol=((kd_chord.key.length===1)&&(!kd_alnumRe.test(kd_chord.key)));
const kd_bCtrl=kd_env.Boolean(kd_ev.ctrlKey);
const kd_bAlt=kd_env.Boolean(kd_ev.altKey);
const kd_bMeta=kd_env.Boolean(kd_ev.metaKey);
const kd_bShift=kd_env.Boolean(kd_ev.shiftKey);
if(((((kd_chord.ctrl!==kd_bCtrl))||((kd_chord.alt!==kd_bAlt)))||((kd_chord.meta!==kd_bMeta)))){
return false;
}
if((((!kd_isSymbol))&&((kd_chord.shift!==kd_bShift)))){
return false;
}
if(((kd_isSymbol&&kd_chord.shift)&&((!kd_bShift)))){
return false;
}
const kd_key=kd_env.String((kd_ev.key||""));
if((kd_key.toLowerCase()===kd_chord.key.toLowerCase())){
return true;
}
const kd_code=kd_env.String((kd_ev.code||""));
if((kd_chord.key.length===1)){
const kd_letterRe=new (kd_env.RegExp)("^[a-z]$");
const kd_digitRe=new (kd_env.RegExp)("^[0-9]$");
if(kd_letterRe.test(kd_chord.key)){
return (kd_code===("Key"+kd_chord.key.toUpperCase()));
}
if(kd_digitRe.test(kd_chord.key)){
return (kd_code===("Digit"+kd_chord.key));
}
}
return false;
}
function kd_isEditable(kd_target){
if((!kd_target)){
return false;
}
const kd_tag=globalThis.String((kd_target.tagName||"")).toUpperCase();
if(((((kd_tag==="INPUT")||(kd_tag==="TEXTAREA"))||(kd_tag==="SELECT"))||kd_target.isContentEditable)){
return true;
}
return (!((!(kd_target?.["closest"]?.("[contenteditable=true],[contenteditable=''],[contenteditable=plaintext-only]")))));
}
function kd_createSignals(){
const kd_env=globalThis;
const kd_store=new (kd_env.Map)();
const kd_subs=new (kd_env.Map)();
const kd_get=((kd_name,kd_fallback)=>{
if(kd_store.has(kd_name)){
return kd_store.get(kd_name);
}
return kd_fallback;
}
);
const kd_set=((kd_name,kd_value)=>{
kd_store.set(kd_name,kd_value);
const kd_list=kd_subs.get(kd_name);
if(kd_list){
for(const kd_fn of kd_env.Array.from(kd_list)){
kd_fn(kd_value);
}
}
}
);
const kd_subscribe=((kd_name,kd_fn,kd_immediate)=>{
if((!kd_subs.has(kd_name))){
kd_subs.set(kd_name,new (kd_env.Set)());
}
kd_subs.get(kd_name).add(kd_fn);
if((kd_immediate&&kd_store.has(kd_name))){
kd_fn(kd_store.get(kd_name));
}
const kd_box=({fn:((kd_ignoredU)=>{
return (kd_subs.get(kd_name)?.["delete"]?.(kd_fn));
}
),});
return kd_box.fn;
}
);
return ({get:kd_get,set:kd_set,subscribe:kd_subscribe,});
}
function kd_CreateToastHost(kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_maxVisible=(kd_opts.maxVisible??5);
const kd_durationMs=(kd_opts.durationMs??5000);
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
const kd_entries=[];
const kd_ensureHost=((kd_ignoredEh)=>{
const kd_existing=(kd_doc?.["querySelector"]?.("[data-shimu-toast-host]"));
if(kd_existing){
return kd_existing;
}
const kd_body=(kd_doc?.["body"]);
if((!kd_body)){
return null;
}
const kd_host=kd_doc.createElement("div");
kd_host.setAttribute("data-shimu-toast-host","");
kd_host.setAttribute("role","region");
kd_host.setAttribute("aria-label",(kd_opts.label??"Notifications"));
kd_host.setAttribute("aria-live","polite");
kd_host.setAttribute("aria-relevant","additions text");
kd_host.className="shimu-toast-host";
kd_body.append(kd_host);
return kd_host;
}
);
const kd_closeEntry=((kd_entry)=>{
if(kd_entry.closed){
return ;
}
kd_entry.closed=true;
if((kd_entry.timer!==null)){
kd_env.clearTimeout(kd_entry.timer);
kd_entry.timer=null;
}
const kd_idx=kd_entries.indexOf(kd_entry);
if((kd_idx>=0)){
kd_entries.splice(kd_idx,1);
}
return (kd_entry.node?.["remove"]?.());
}
);
const kd_show=((kd_item)=>{
const kd_msg=(((typeof kd_item)==="string")?kd_item.trim():kd_env.String(((kd_item?.["message"])??"")).trim());
if((!kd_msg)){
return null;
}
const kd_tone=kd_env.String(((kd_item?.["tone"])??"info")).toLowerCase();
const kd_host=kd_ensureHost();
if((!kd_host)){
return null;
}
while((kd_entries.length>=kd_maxVisible)){
kd_closeEntry(kd_entries[0]);
}
const kd_el=kd_doc.createElement("div");
kd_el.className="shimu-toast";
kd_el.setAttribute("data-toast-tone",kd_tone);
kd_el.setAttribute("role",(((kd_tone==="error")||(kd_tone==="warning"))?"alert":"status"));
const kd_textEl=kd_doc.createElement("span");
kd_textEl.className="shimu-toast__message";
kd_textEl.textContent=kd_msg;
const kd_dismiss=kd_doc.createElement("button");
kd_dismiss.type="button";
kd_dismiss.className="shimu-toast__dismiss";
kd_dismiss.setAttribute("aria-label","Dismiss notification");
kd_dismiss.textContent="×";
kd_el.append(kd_textEl,kd_dismiss);
kd_host.append(kd_el);
const kd_entry=({node:kd_el,timer:null,closed:false,});
(kd_dismiss?.["addEventListener"]?.("click",((kd_ignoredCl)=>{
return kd_closeEntry(kd_entry);
}
),({signal:kd_sig,})));
if((kd_durationMs>0)){
kd_entry.timer=kd_env.setTimeout(((kd_ignoredTm)=>{
return kd_closeEntry(kd_entry);
}
),kd_durationMs);
}
kd_entries.push(kd_entry);
return kd_entry;
}
);
const kd_dismissLatest=((kd_ignoredDl)=>{
if((kd_entries.length===0)){
return false;
}
kd_closeEntry(kd_entries[(kd_entries.length-1)]);
return true;
}
);
const kd_dismissAll=((kd_ignoredDa)=>{
for(const kd_entry of kd_entries.slice()){
kd_closeEntry(kd_entry);
}
}
);
if((kd_doc?.["addEventListener"])){
const kd_evOpts=({signal:kd_sig,});
kd_doc.addEventListener("shimu:toast",((kd_ev)=>{
if((kd_ev?.["detail"])){
kd_show(kd_ev.detail);
}
}
),kd_evOpts);
kd_doc.addEventListener("keydown",((kd_evKey)=>{
if(((kd_evKey.key==="Escape")&&kd_dismissLatest())){
(kd_evKey?.["preventDefault"]?.());
}
}
),kd_evOpts);
}
return ({show:kd_show,dismissLatest:kd_dismissLatest,dismissAll:kd_dismissAll,count:((kd_ignoredCnt)=>{
return kd_entries.length;
}
),dispose:((kd_ignoredDisp)=>{
kd_abort.abort();
return kd_dismissAll();
}
),});
}
function kd_CreateDisclosure(kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_focusableSel="a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
const kd_stack=[];
const kd_records=new (kd_env.Map)();
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
const kd_targetFor=((kd_selector)=>{
if((!kd_selector)){
return null;
}
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_t)=>{
return ((kd_doc?.["querySelector"]?.(kd_selector))||null);
}
),((kd_e)=>{
return null;
}
));
}
);
const kd_panelFor=((kd_subject)=>{
if(((!kd_subject)||(!(kd_subject?.["getAttribute"])))){
return null;
}
const kd_sel=((kd_subject.getAttribute("data-shimu-disclosure-target")||kd_subject.getAttribute("data-shimu-disclosure-close"))||kd_subject.getAttribute("data-shimu-disclosure-backdrop"));
if(kd_sel){
return kd_targetFor(kd_sel);
}
if((kd_subject?.["hasAttribute"]?.("data-shimu-disclosure"))){
return kd_subject;
}
return null;
}
);
const kd_isConnected=((kd_node)=>{
if((!kd_node)){
return false;
}
if(((typeof kd_node.isConnected)==="boolean")){
return kd_node.isConnected;
}
return true;
}
);
const kd_setHidden=((kd_el,kd_hidden)=>{
if((!kd_el)){
return ;
}
kd_el.hidden=kd_hidden;
if(kd_hidden){
(kd_el?.["setAttribute"]?.("hidden",""));
}
else {
(kd_el?.["removeAttribute"]?.("hidden"));
}
}
);
const kd_focusables=((kd_panel)=>{
const kd_all=(kd_panel?.["querySelectorAll"]?.(kd_focusableSel));
if((!kd_all)){
return [];
}
return kd_env.Array.from(kd_all).filter(((kd_n)=>{
return ((kd_isConnected(kd_n)&&(!kd_n.disabled))&&(!kd_n.hidden));
}
));
}
);
const kd_focusInitial=((kd_panel,kd_rec)=>{
const kd_init=(kd_panel?.["querySelector"]?.("[data-shimu-disclosure-initial-focus]"));
if(((kd_init&&kd_isConnected(kd_init))&&((typeof kd_init.focus)==="function"))){
kd_init.focus();
return ;
}
const kd_list=kd_focusables(kd_panel);
if(((kd_list.length>0)&&((typeof kd_list[0].focus)==="function"))){
kd_list[0].focus();
return ;
}
if(((typeof kd_panel.focus)==="function")){
if((!(kd_panel?.["hasAttribute"]?.("tabindex")))){
(kd_panel?.["setAttribute"]?.("tabindex","-1"));
kd_rec.addedTabindex=true;
}
kd_panel.focus();
}
}
);
const kd_inertBox=({fn:null,});
kd_inertBox.fn=((kd_container,kd_allowed,kd_rec)=>{
const kd_kids=kd_env.Array.from(((kd_container?.["children"])||[]));
for(const kd_child of kd_kids){
if((kd_allowed.indexOf(kd_child)>=0)){
continue;
}
const kd_onPath=kd_allowed.some(((kd_node)=>{
return ((kd_node===kd_child)||(kd_child?.["contains"]?.(kd_node)));
}
));
if(kd_onPath){
kd_inertBox.fn(kd_child,kd_allowed,kd_rec);
continue;
}
const kd_hadAttr=(!((!(kd_child?.["hasAttribute"]?.("inert")))));
const kd_prevAttr=(kd_hadAttr?(kd_child?.["getAttribute"]?.("inert")):null);
kd_rec.inert.push(({el:kd_child,hadAttr:kd_hadAttr,prevAttr:kd_prevAttr,prevProp:kd_child.inert,}));
kd_child.inert=true;
(kd_child?.["setAttribute"]?.("inert",""));
}
}
);
const kd_restoreInert=((kd_rec)=>{
let kd_i=kd_rec.inert.length;
while((kd_i>0)){
kd_i-=1;
const kd_saved=kd_rec.inert[kd_i];
kd_saved.el.inert=(!((!kd_saved.prevProp)));
if(kd_saved.hadAttr){
(kd_saved.el?.["setAttribute"]?.("inert",(kd_saved.prevAttr??"")));
}
else {
(kd_saved.el?.["removeAttribute"]?.("inert"));
}
}
kd_rec.inert.length=0;
}
);
const kd_setBackdrops=((kd_panel,kd_hidden)=>{
const kd_id=(kd_panel?.["getAttribute"]?.("id"));
if((!kd_id)){
return [];
}
const kd_bds=(kd_doc?.["querySelectorAll"]?.((("[data-shimu-disclosure-backdrop='#"+kd_id)+"']")));
const kd_arr=(kd_bds?kd_env.Array.from(kd_bds):[]);
for(const kd_bd of kd_arr){
kd_setHidden(kd_bd,kd_hidden);
}
return kd_arr;
}
);
const kd_topmost=((kd_ignoredTop)=>{
while((kd_stack.length>0)){
const kd_p=kd_stack[(kd_stack.length-1)];
if((kd_records.has(kd_p)&&kd_isConnected(kd_p))){
return kd_p;
}
kd_stack.pop();
const kd_r=kd_records.get(kd_p);
if(kd_r){
kd_restoreInert(kd_r);
kd_records.delete(kd_p);
}
}
return null;
}
);
const kd_open=((kd_subject)=>{
const kd_panel=kd_panelFor(kd_subject);
if((!kd_panel)){
return false;
}
const kd_existing=kd_records.get(kd_panel);
if(kd_existing){
const kd_idx=kd_stack.indexOf(kd_panel);
if((kd_idx>=0)){
kd_stack.splice(kd_idx,1);
}
kd_stack.push(kd_panel);
kd_focusInitial(kd_panel,kd_existing);
return true;
}
const kd_trigger=((kd_subject?.["getAttribute"]?.("data-shimu-disclosure-target"))?kd_subject:null);
const kd_rec=({panel:kd_panel,trigger:kd_trigger,previousFocus:((kd_doc?.["activeElement"])||kd_trigger),inert:[],addedTabindex:false,});
kd_records.set(kd_panel,kd_rec);
kd_stack.push(kd_panel);
kd_setHidden(kd_panel,false);
const kd_bds=kd_setBackdrops(kd_panel,false);
if(kd_trigger){
(kd_trigger?.["setAttribute"]?.("aria-expanded","true"));
}
const kd_isModal=(((kd_panel?.["getAttribute"]?.("aria-modal"))==="true")||(kd_panel?.["hasAttribute"]?.("data-shimu-disclosure-modal")));
if((kd_isModal&&(kd_doc?.["body"]))){
kd_inertBox.fn(kd_doc.body,[kd_panel].concat(kd_bds),kd_rec);
}
kd_focusInitial(kd_panel,kd_rec);
return true;
}
);
const kd_close=((kd_subject,kd_givenCloseOpts)=>{
const kd_panel=(kd_panelFor(kd_subject)||kd_subject);
const kd_rec=kd_records.get(kd_panel);
if(((!kd_panel)||(!kd_rec))){
return false;
}
const kd_restoreFocus=((kd_givenCloseOpts?.["restoreFocus"])!==false);
kd_setHidden(kd_panel,true);
kd_setBackdrops(kd_panel,true);
kd_restoreInert(kd_rec);
if(kd_rec.addedTabindex){
(kd_panel?.["removeAttribute"]?.("tabindex"));
}
if(kd_rec.trigger){
(kd_rec.trigger?.["setAttribute"]?.("aria-expanded","false"));
}
const kd_idx=kd_stack.indexOf(kd_panel);
if((kd_idx>=0)){
kd_stack.splice(kd_idx,1);
}
kd_records.delete(kd_panel);
const kd_prev=(kd_rec.previousFocus||kd_rec.trigger);
if(((kd_restoreFocus&&kd_isConnected(kd_prev))&&((typeof kd_prev.focus)==="function"))){
kd_prev.focus();
}
return true;
}
);
const kd_closeAll=((kd_restoreFocus)=>{
for(const kd_p of kd_stack.slice().reverse()){
kd_close(kd_p,({restoreFocus:kd_restoreFocus,}));
}
}
);
if((kd_doc?.["addEventListener"])){
const kd_capOpts=({capture:true,signal:kd_sig,});
kd_doc.addEventListener("click",((kd_ev)=>{
const kd_closer=(kd_ev.target?.["closest"]?.("[data-shimu-disclosure-close], [data-shimu-disclosure-backdrop]"));
if(kd_closer){
(kd_ev?.["preventDefault"]?.());
kd_close(kd_panelFor(kd_closer),(void 0));
return ;
}
const kd_trig=(kd_ev.target?.["closest"]?.("[data-shimu-disclosure-target]"));
if(kd_trig){
(kd_ev?.["preventDefault"]?.());
kd_open(kd_trig);
}
}
),kd_capOpts);
kd_doc.addEventListener("keydown",((kd_evKey)=>{
const kd_panel=kd_topmost();
if((!kd_panel)){
return ;
}
if((kd_evKey.key==="Escape")){
(kd_evKey?.["preventDefault"]?.());
kd_close(kd_panel,(void 0));
return ;
}
if((kd_evKey.key!=="Tab")){
return ;
}
const kd_items=kd_focusables(kd_panel);
if((kd_items.length===0)){
(kd_evKey?.["preventDefault"]?.());
(kd_panel?.["focus"]?.());
return ;
}
const kd_first=kd_items[0];
const kd_last=kd_items[(kd_items.length-1)];
const kd_active=(kd_doc?.["activeElement"]);
const kd_inside=((kd_active===kd_panel)||(kd_panel?.["contains"]?.(kd_active)));
if((!kd_inside)){
(kd_evKey?.["preventDefault"]?.());
if(kd_evKey.shiftKey){
kd_last.focus();
}
else {
kd_first.focus();
}
}
else if((kd_evKey.shiftKey&&(kd_active===kd_first))){
(kd_evKey?.["preventDefault"]?.());
kd_last.focus();
}
else if(((!kd_evKey.shiftKey)&&(kd_active===kd_last))){
(kd_evKey?.["preventDefault"]?.());
kd_first.focus();
}
}
),kd_capOpts);
kd_doc.addEventListener("shimu:navigated",((kd_ignoredNav)=>{
return kd_closeAll(false);
}
),({signal:kd_sig,}));
}
return ({open:kd_open,close:kd_close,closeAll:((kd_ignoredCa)=>{
return kd_closeAll(false);
}
),top:kd_topmost,size:((kd_ignoredSz)=>{
return kd_stack.length;
}
),dispose:((kd_ignoredDisp)=>{
kd_abort.abort();
return kd_closeAll(false);
}
),});
}
function kd_CreateDraftGuard(kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_win=((kd_opts.win===(void 0))?kd_env.window:kd_opts.win);
const kd_confirmFn=((kd_opts.confirm===(void 0))?(((kd_msg)=>{
const kd_cf=(kd_win?.["confirm"]);
if(((typeof kd_cf)==="function")){
return kd_cf(kd_msg);
}
return true;
}
)):kd_opts.confirm);
const kd_otherMsg=(kd_opts.otherFormConfirmMsg??"Other forms have unsaved changes. Continue and discard those edits?");
const kd_leaveMsg=(kd_opts.leaveViewConfirmMsg??"Discard unsaved edits and leave this view?");
const kd_dirtyText=(kd_opts.dirtyStatusText??"Unsaved changes");
const kd_dirtyForms=new (kd_env.Set)();
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
const kd_updateStatus=((kd_form,kd_isDirty)=>{
if(kd_opts.statusId){
const kd_el=(kd_doc?.["getElementById"]?.(kd_opts.statusId));
if(kd_el){
kd_el.textContent=(kd_isDirty?kd_dirtyText:"");
}
}
if(kd_isDirty){
(kd_form?.["setAttribute"]?.("data-dirty","true"));
}
else {
(kd_form?.["removeAttribute"]?.("data-dirty"));
}
}
);
const kd_markDirty=((kd_form)=>{
if((!kd_form)){
return ;
}
kd_dirtyForms.add(kd_form);
return kd_updateStatus(kd_form,true);
}
);
const kd_clearForm=((kd_form)=>{
kd_dirtyForms.delete(kd_form);
return kd_updateStatus(kd_form,false);
}
);
const kd_clear=((kd_ignoredClr)=>{
for(const kd_f of kd_env.Array.from(kd_dirtyForms)){
kd_updateStatus(kd_f,false);
}
return kd_dirtyForms.clear();
}
);
const kd_hasOtherDirty=((kd_form)=>{
for(const kd_f of kd_dirtyForms){
if((kd_f!==kd_form)){
return true;
}
}
return false;
}
);
const kd_protects=((kd_root)=>{
for(const kd_f of kd_dirtyForms){
if(((kd_f===kd_root)||(kd_root?.["contains"]?.(kd_f)))){
return true;
}
}
return false;
}
);
if((kd_doc?.["addEventListener"])){
const kd_evOpts=({signal:kd_sig,});
const kd_onEdit=((kd_ev)=>{
const kd_form=(kd_ev.target?.["closest"]?.("form[data-shimu-draftguard]"));
if(kd_form){
kd_markDirty(kd_form);
}
}
);
kd_doc.addEventListener("input",kd_onEdit,kd_evOpts);
kd_doc.addEventListener("change",kd_onEdit,kd_evOpts);
kd_doc.addEventListener("submit",((kd_evSub)=>{
const kd_target=kd_evSub.target;
if((kd_hasOtherDirty(kd_target)&&(!kd_confirmFn(kd_otherMsg)))){
(kd_evSub?.["preventDefault"]?.());
return ;
}
if(kd_dirtyForms.has(kd_target)){
kd_clearForm(kd_target);
}
}
),kd_evOpts);
kd_doc.addEventListener("click",((kd_evClk)=>{
if(((kd_dirtyForms.size===0)||kd_evClk.defaultPrevented)){
return ;
}
const kd_a=(kd_evClk.target?.["closest"]?.("a[href]"));
if(((!kd_a)||(kd_a?.["hasAttribute"]?.("download")))){
return ;
}
const kd_tgt=kd_env.String(((kd_a?.["getAttribute"]?.("target"))||"")).trim().toLowerCase();
if((((kd_tgt&&(kd_tgt!=="_self"))&&(kd_tgt!=="_parent"))&&(kd_tgt!=="_top"))){
return ;
}
if((!kd_confirmFn(kd_leaveMsg))){
(kd_evClk?.["preventDefault"]?.());
}
}
),kd_evOpts);
}
if((kd_win?.["addEventListener"])){
kd_win.addEventListener("beforeunload",((kd_evBu)=>{
if((kd_dirtyForms.size>0)){
(kd_evBu?.["preventDefault"]?.());
kd_evBu.returnValue=kd_leaveMsg;
}
}
),({signal:kd_sig,}));
}
const kd_existing=(kd_doc?.["querySelectorAll"]?.("form[data-shimu-draftguard][data-dirty]"));
if(kd_existing){
for(const kd_f of kd_env.Array.from(kd_existing)){
kd_dirtyForms.add(kd_f);
}
}
return ({markDirty:kd_markDirty,clearForm:kd_clearForm,clear:kd_clear,protects:kd_protects,dirtyCount:((kd_ignoredDc)=>{
return kd_dirtyForms.size;
}
),dispose:((kd_ignoredDisp)=>{
return kd_abort.abort();
}
),});
}
function kd_CreateManagedForms(kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_win=((kd_opts.win===(void 0))?kd_env.window:kd_opts.win);
const kd_fetchFn=((kd_opts.fetch===(void 0))?((kd_win?.["fetch"])||kd_env.fetch):kd_opts.fetch);
const kd_toast=(kd_opts.toast??null);
const kd_draftGuard=(kd_opts.draftGuard??null);
const kd_kdbFn=((kd_opts.kdbFn===(void 0))?kd_kdb.applyKdb:kd_opts.kdbFn);
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
const kd_emit=((kd_target,kd_name,kd_detail)=>{
return (kd_target?.["dispatchEvent"]?.(new (kd_env.CustomEvent)(kd_name,({bubbles:true,detail:kd_detail,}))));
}
);
const kd_clearErrors=((kd_form)=>{
const kd_errs=(kd_form?.["querySelectorAll"]?.("[data-shimu-field-error]"));
if(kd_errs){
for(const kd_e of kd_env.Array.from(kd_errs)){
kd_e.textContent="";
}
}
const kd_invs=(kd_form?.["querySelectorAll"]?.("[aria-invalid='true']"));
if(kd_invs){
for(const kd_el of kd_env.Array.from(kd_invs)){
(kd_el?.["removeAttribute"]?.("aria-invalid"));
}
}
}
);
const kd_applyFieldErrors=((kd_form,kd_fieldErrors)=>{
if((!kd_fieldErrors)){
return ;
}
const kd_keys=kd_env.Object.keys(kd_fieldErrors);
for(const kd_k of kd_keys){
const kd_msg=kd_env.String((kd_fieldErrors[kd_k]??""));
const kd_input=(kd_form?.["querySelector"]?.((("[name='"+kd_k)+"']")));
if(kd_input){
(kd_input?.["setAttribute"]?.("aria-invalid","true"));
}
const kd_errEl=(kd_form?.["querySelector"]?.((("[data-shimu-field-error='"+kd_k)+"']")));
if(kd_errEl){
kd_errEl.textContent=kd_msg;
}
}
}
);
const kd_submitForm=((kd_form)=>{
const kd_p=(async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_runSub)=>{
const kd_action=(((kd_form?.["getAttribute"]?.("action"))||((kd_win?.["location"])?.["href"]))||"");
const kd_method=kd_env.String(((kd_form?.["getAttribute"]?.("method"))||"POST")).toUpperCase();
if((!kd_isSameOrigin(kd_env,kd_win,kd_action))){
(kd_form?.["setAttribute"]?.("data-shimu-form-state","error"));
return ({ok:false,error:"cross-origin blocked",});
}
kd_clearErrors(kd_form);
(kd_form?.["setAttribute"]?.("data-shimu-form-state","pending"));
(kd_form?.["setAttribute"]?.("aria-busy","true"));
try{
const kd_hdrs=({Accept:"application/vnd.shimu.kdb1, application/json",});
kd_hdrs["X-Requested-With"]="XMLHttpRequest";
const kd_token=kd_csrfFrom(kd_doc,kd_form);
if((kd_token!=="")){
kd_hdrs["X-CSRF-Token"]=kd_token;
}
const kd_body=(((kd_method==="GET")||(kd_method==="HEAD"))?(void 0):new (kd_env.FormData)(kd_form));
const kd_resp=(await kd_fetchFn(kd_resolveUrl(kd_env,kd_win,kd_action),({method:kd_method,headers:kd_hdrs,body:kd_body,credentials:"same-origin",})));
const kd_ct=kd_env.String(((kd_resp.headers?.["get"]?.("content-type"))||"")).toLowerCase();
if(kd_ct.includes("kdb")){
const kd_buf=(await kd_resp.arrayBuffer());
const kd_u8=new (kd_env.Uint8Array)(kd_buf);
if(kd_isKdbBytes(kd_env,kd_u8)){
kd_kdbFn(kd_u8,kd_doc);
}
(kd_form?.["setAttribute"]?.("data-shimu-form-state",(kd_resp.ok?"success":"error")));
if((kd_resp.ok&&kd_draftGuard)){
kd_draftGuard.clearForm(kd_form);
}
kd_emit(kd_form,"shimu:managed:result",({ok:kd_resp.ok,status:kd_resp.status,kdb:true,}));
return ({ok:kd_resp.ok,status:kd_resp.status,kdb:true,});
}
const kd_result=(await (async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_pj)=>{
return (await kd_resp.json());
}
),((kd_ej)=>{
return null;
}
)));
const kd_failed=((!kd_resp.ok)||((kd_result?.["ok"])===false));
if(kd_failed){
(kd_form?.["setAttribute"]?.("data-shimu-form-state","error"));
kd_applyFieldErrors(kd_form,(kd_result?.["fieldErrors"]));
const kd_errMsg=(kd_result?.["message"]);
if((kd_errMsg&&kd_toast)){
kd_toast.show(({message:kd_errMsg,tone:"error",}));
}
kd_emit(kd_form,"shimu:managed:error",({status:kd_resp.status,result:kd_result,}));
return ({ok:false,status:kd_resp.status,result:kd_result,});
}
(kd_form?.["setAttribute"]?.("data-shimu-form-state","success"));
if(kd_draftGuard){
kd_draftGuard.clearForm(kd_form);
}
const kd_okMsg=(kd_result?.["message"]);
if((kd_okMsg&&kd_toast)){
kd_toast.show(({message:kd_okMsg,tone:"success",}));
}
const kd_redir=(kd_result?.["redirect"]);
if((kd_redir&&kd_isSameOrigin(kd_env,kd_win,kd_redir))){
((kd_win?.["location"])?.["assign"]?.(kd_resolveUrl(kd_env,kd_win,kd_redir)));
}
kd_emit(kd_form,"shimu:managed:result",({ok:true,status:kd_resp.status,result:kd_result,}));
return ({ok:true,status:kd_resp.status,result:kd_result,});
}finally{
(kd_form?.["removeAttribute"]?.("aria-busy"));
}
}
),((kd_errSub)=>{
(kd_form?.["setAttribute"]?.("data-shimu-form-state","error"));
if(kd_toast){
kd_toast.show(({message:"Request failed. Please try again.",tone:"error",}));
}
kd_emit(kd_form,"shimu:managed:error",({error:kd_errSub,}));
return ({ok:false,error:kd_errSub,});
}
));
return kd_p;
}
);
if((kd_doc?.["addEventListener"])){
kd_doc.addEventListener("submit",((kd_ev)=>{
const kd_form=(kd_ev.target?.["closest"]?.("form[data-shimu-managed]"));
if(((!kd_form)||kd_ev.defaultPrevented)){
return ;
}
(kd_ev?.["preventDefault"]?.());
return kd_submitForm(kd_form);
}
),({signal:kd_sig,}));
}
return ({submit:kd_submitForm,dispose:((kd_ignoredDisp)=>{
return kd_abort.abort();
}
),});
}
function kd_CreateRegions(kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_win=((kd_opts.win===(void 0))?kd_env.window:kd_opts.win);
const kd_fetchFn=((kd_opts.fetch===(void 0))?((kd_win?.["fetch"])||kd_env.fetch):kd_opts.fetch);
const kd_signals=(kd_opts.signals??kd_createSignals());
const kd_kdbFn=((kd_opts.kdbFn===(void 0))?kd_kdb.applyKdb:kd_opts.kdbFn);
const kd_bindings=new (kd_env.Map)();
const kd_attrNameRe=new (kd_env.RegExp)("^[A-Za-z_][-A-Za-z0-9_.]*$");
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
const kd_activePointer=({target:null,});
if((kd_doc?.["addEventListener"])){
const kd_evOpts=({passive:true,signal:kd_sig,});
kd_doc.addEventListener("pointerdown",((kd_ev)=>{
kd_activePointer.target=kd_ev.target;
}
),kd_evOpts);
kd_doc.addEventListener("pointerup",((kd_ignoredPu)=>{
kd_activePointer.target=null;
}
),kd_evOpts);
kd_doc.addEventListener("pointercancel",((kd_ignoredPc)=>{
kd_activePointer.target=null;
}
),kd_evOpts);
}
const kd_isPollBlocked=((kd_el)=>{
if((kd_doc?.["hidden"])){
return true;
}
const kd_active=(kd_doc?.["activeElement"]);
if(((kd_active&&(kd_active!==(kd_doc?.["body"])))&&(((kd_active===kd_el)||(kd_el?.["contains"]?.(kd_active)))))){
return true;
}
if((kd_activePointer.target&&(((kd_activePointer.target===kd_el)||(kd_el?.["contains"]?.(kd_activePointer.target)))))){
return true;
}
return false;
}
);
const kd_applyHtml=((kd_el,kd_html,kd_mode,kd_keyAttr)=>{
const kd_prevTop=(kd_el.scrollTop??0);
const kd_prevLeft=(kd_el.scrollLeft??0);
if(((kd_mode==="append")||(kd_mode==="prepend"))){
const kd_tpl=kd_doc.createElement("template");
kd_tpl.innerHTML=kd_html;
const kd_existingKeys=new (kd_env.Set)();
if((kd_keyAttr&&kd_attrNameRe.test(kd_keyAttr))){
const kd_kids=(kd_el?.["querySelectorAll"]?.((("["+kd_keyAttr)+"]")));
if(kd_kids){
for(const kd_k of kd_env.Array.from(kd_kids)){
const kd_kv=(kd_k?.["getAttribute"]?.(kd_keyAttr));
if(kd_kv){
kd_existingKeys.add(kd_kv);
}
}
}
}
const kd_incoming=kd_env.Array.from((((kd_tpl?.["content"])?.["childNodes"])||[]));
const kd_kept=kd_incoming.filter(((kd_n)=>{
if(((!kd_keyAttr)||(kd_n.nodeType!==1))){
return true;
}
const kd_kv=(kd_n?.["getAttribute"]?.(kd_keyAttr));
if((kd_kv&&kd_existingKeys.has(kd_kv))){
return false;
}
if(kd_kv){
kd_existingKeys.add(kd_kv);
}
return true;
}
));
if((kd_mode==="prepend")){
const kd_first=kd_el.firstChild;
for(const kd_n of kd_kept){
kd_el.insertBefore(kd_n,kd_first);
}
}
else {
for(const kd_n of kd_kept){
kd_el.append(kd_n);
}
}
}
else {
kd_el.innerHTML=kd_html;
}
kd_el.scrollTop=kd_prevTop;
kd_el.scrollLeft=kd_prevLeft;
}
);
const kd_refresh=((kd_el)=>{
const kd_rec=kd_bindings.get(kd_el);
if((!kd_rec)){
return kd_env.Promise.resolve(false);
}
const kd_p=(async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_runRf)=>{
let kd_rawUrl=kd_rec.url;
if(kd_rawUrl.includes(((kd_env.String.fromCharCode(123)+"value")+kd_env.String.fromCharCode(125)))){
const kd_sv=kd_env.String((kd_signals.get(kd_rec.signalName,"")??""));
if((!kd_sv)){
return false;
}
kd_rawUrl=kd_rawUrl.replace(((kd_env.String.fromCharCode(123)+"value")+kd_env.String.fromCharCode(125)),kd_env.encodeURIComponent(kd_sv));
}
if((kd_rec.cursor&&kd_rec.cursorAttr)){
const kd_sep=(kd_rawUrl.includes("?")?"&":"?");
kd_rawUrl=(((kd_rawUrl+kd_sep)+"cursor=")+kd_env.encodeURIComponent(kd_rec.cursor));
}
if((!kd_isSameOrigin(kd_env,kd_win,kd_rawUrl))){
return false;
}
(kd_rec.reqAbort?.["abort"]?.());
const kd_ab=new (kd_env.AbortController)();
kd_rec.reqAbort=kd_ab;
const kd_hdrs=({Accept:"application/vnd.shimu.kdb1, text/html, application/json",});
if(kd_rec.etag){
kd_hdrs["If-None-Match"]=kd_rec.etag;
}
const kd_resp=(await kd_fetchFn(kd_resolveUrl(kd_env,kd_win,kd_rawUrl),({headers:kd_hdrs,signal:kd_ab.signal,credentials:"same-origin",})));
if((kd_resp.status===304)){
return false;
}
if((!kd_resp.ok)){
return false;
}
const kd_nextEtag=(kd_resp.headers?.["get"]?.("ETag"));
if(kd_nextEtag){
kd_rec.etag=kd_nextEtag;
}
const kd_nextCursor=(kd_resp.headers?.["get"]?.("X-Shimu-Cursor"));
if(kd_nextCursor){
kd_rec.cursor=kd_nextCursor;
}
const kd_ct=kd_env.String(((kd_resp.headers?.["get"]?.("content-type"))||"")).toLowerCase();
if(kd_ct.includes("kdb")){
const kd_u8=new (kd_env.Uint8Array)((await kd_resp.arrayBuffer()));
if(kd_isKdbBytes(kd_env,kd_u8)){
kd_kdbFn(kd_u8,kd_el);
}
}
else {
let kd_html="";
if(kd_rec.field){
const kd_data=(await kd_resp.json());
kd_html=kd_env.String(((kd_data?.[kd_rec.field])??""));
}
else {
kd_html=(await kd_resp.text());
}
kd_applyHtml(kd_el,kd_html,kd_rec.mode,kd_rec.keyAttr);
}
(kd_el?.["dispatchEvent"]?.(new (kd_env.CustomEvent)("shimu:region:after",({bubbles:true,detail:({url:kd_rawUrl,etag:kd_rec.etag,cursor:kd_rec.cursor,}),}))));
return true;
}
),((kd_errRf)=>{
return false;
}
));
return kd_p;
}
);
const kd_bindOne=((kd_el)=>{
if(kd_bindings.has(kd_el)){
return ;
}
const kd_url=((kd_el?.["getAttribute"]?.("data-shimu-region-url"))||"");
const kd_signalName=((kd_el?.["getAttribute"]?.("data-shimu-region-signal"))||"");
const kd_mode=((kd_el?.["getAttribute"]?.("data-shimu-region-mode"))||"swap");
const kd_field=((kd_el?.["getAttribute"]?.("data-shimu-region-field"))||"");
const kd_rawKey=((kd_el?.["getAttribute"]?.("data-shimu-region-key"))||"");
const kd_keyAttr=(kd_attrNameRe.test(kd_rawKey)?kd_rawKey:"");
const kd_cursorAttr=((kd_el?.["getAttribute"]?.("data-shimu-region-cursor"))||"");
const kd_intervalMs=kd_parseDurationMs(kd_env,(kd_el?.["getAttribute"]?.("data-shimu-region-interval")));
const kd_sseUrl=((kd_el?.["getAttribute"]?.("data-shimu-region-sse"))||"");
const kd_rec=({url:kd_url,signalName:kd_signalName,mode:kd_mode,field:kd_field,keyAttr:kd_keyAttr,cursorAttr:kd_cursorAttr,cursor:kd_cursorAttr,etag:"",reqAbort:null,timer:null,unsub:null,es:null,});
kd_bindings.set(kd_el,kd_rec);
if(kd_signalName){
kd_rec.unsub=kd_signals.subscribe(kd_signalName,((kd_ignoredSv)=>{
return kd_refresh(kd_el);
}
),false);
}
if((kd_intervalMs>=1000)){
kd_rec.timer=kd_env.setInterval(((kd_ignoredTick)=>{
if((!kd_isPollBlocked(kd_el))){
kd_refresh(kd_el);
}
}
),kd_intervalMs);
}
if(((kd_sseUrl&&kd_isSameOrigin(kd_env,kd_win,kd_sseUrl))&&((typeof kd_env.EventSource)==="function"))){
const kd_es=new (kd_env.EventSource)(kd_resolveUrl(kd_env,kd_win,kd_sseUrl));
kd_rec.es=kd_es;
kd_es.addEventListener("message",((kd_ignoredMsg)=>{
return kd_refresh(kd_el);
}
));
}
}
);
const kd_scan=((kd_ignoredSc)=>{
const kd_els=(kd_doc?.["querySelectorAll"]?.("[data-shimu-region]"));
if(kd_els){
for(const kd_el of kd_env.Array.from(kd_els)){
kd_bindOne(kd_el);
}
}
}
);
const kd_dispose=((kd_ignoredDisp)=>{
kd_abort.abort();
for(const kd_rec of kd_bindings.values()){
(kd_rec.reqAbort?.["abort"]?.());
if((kd_rec.timer!==null)){
kd_env.clearInterval(kd_rec.timer);
}
if(kd_rec.unsub){
kd_rec.unsub();
}
(kd_rec.es?.["close"]?.());
}
return kd_bindings.clear();
}
);
kd_scan();
return ({scan:kd_scan,refresh:kd_refresh,dispose:kd_dispose,});
}
function kd_CreateReorder(kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_win=((kd_opts.win===(void 0))?kd_env.window:kd_opts.win);
const kd_fetchFn=((kd_opts.fetch===(void 0))?((kd_win?.["fetch"])||kd_env.fetch):kd_opts.fetch);
const kd_toast=(kd_opts.toast??null);
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
const kd_active=({item:null,container:null,handle:null,origParent:null,origIdx:(-1),});
const kd_itemsOf=((kd_container)=>{
const kd_list=(kd_container?.["querySelectorAll"]?.("[data-shimu-reorder-item]"));
if((!kd_list)){
return [];
}
return kd_env.Array.from(kd_list).filter(((kd_it)=>{
return (kd_it.parentNode===kd_container);
}
));
}
);
const kd_prepareHandles=((kd_ignoredPh)=>{
const kd_containers=(kd_doc?.["querySelectorAll"]?.("[data-shimu-reorder]"));
if((!kd_containers)){
return ;
}
for(const kd_c of kd_env.Array.from(kd_containers)){
for(const kd_it of kd_itemsOf(kd_c)){
const kd_h=((kd_it?.["querySelector"]?.("[data-shimu-reorder-handle]"))||kd_it);
if((!(kd_h?.["hasAttribute"]?.("tabindex")))){
kd_h.setAttribute("tabindex","0");
}
if((!(kd_h?.["hasAttribute"]?.("role")))){
kd_h.setAttribute("role","button");
}
kd_h.setAttribute("aria-roledescription","Sortable item");
kd_h.setAttribute("aria-grabbed","false");
}
}
}
);
const kd_restorePosition=((kd_item,kd_parent,kd_idx)=>{
if(((!kd_item)||(!kd_parent))){
return ;
}
const kd_sibs=kd_env.Array.from((kd_parent.childNodes||[])).filter(((kd_n)=>{
return (kd_n!==kd_item);
}
));
if(((kd_idx>=0)&&(kd_idx<kd_sibs.length))){
kd_parent.insertBefore(kd_item,kd_sibs[kd_idx]);
}
else {
kd_parent.appendChild(kd_item);
}
}
);
const kd_commit=((kd_container,kd_item,kd_origParent,kd_origIdx)=>{
const kd_spec=kd_parseActionSpec((kd_container?.["getAttribute"]?.("data-shimu-reorder-action")),"POST");
if(((!kd_spec.url)||(!kd_isSameOrigin(kd_env,kd_win,kd_spec.url)))){
kd_restorePosition(kd_item,kd_origParent,kd_origIdx);
return kd_env.Promise.resolve(false);
}
const kd_items=kd_itemsOf(kd_container);
const kd_newIdx=kd_items.indexOf(kd_item);
const kd_itemId=((kd_item?.["getAttribute"]?.("data-shimu-reorder-item"))||"");
const kd_itemField=((kd_container?.["getAttribute"]?.("data-shimu-reorder-item-field"))||"item_id");
const kd_indexField=((kd_container?.["getAttribute"]?.("data-shimu-reorder-index-field"))||"index");
const kd_body=new (kd_env.URLSearchParams)();
kd_body.append(kd_itemField,kd_itemId);
kd_body.append(kd_indexField,kd_env.String(kd_newIdx));
const kd_hdrs=({Accept:"application/json",});
kd_hdrs["X-Requested-With"]="XMLHttpRequest";
const kd_token=kd_csrfFrom(kd_doc,kd_container);
if((kd_token!=="")){
kd_hdrs["X-CSRF-Token"]=kd_token;
}
(kd_container?.["setAttribute"]?.("data-shimu-pending","true"));
const kd_p=(async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_runCm)=>{
try{
const kd_resp=(await kd_fetchFn(kd_resolveUrl(kd_env,kd_win,kd_spec.url),({method:kd_spec.method,headers:kd_hdrs,body:kd_body,credentials:"same-origin",})));
if((!kd_resp.ok)){
kd_restorePosition(kd_item,kd_origParent,kd_origIdx);
(kd_container?.["setAttribute"]?.("data-shimu-form-state","error"));
if(kd_toast){
kd_toast.show(({message:"Reorder failed. Order restored.",tone:"error",}));
}
(kd_container?.["dispatchEvent"]?.(new (kd_env.CustomEvent)("shimu:reorder:error",({bubbles:true,detail:({itemId:kd_itemId,index:kd_newIdx,status:kd_resp.status,}),}))));
return false;
}
(kd_container?.["setAttribute"]?.("data-shimu-form-state","success"));
(kd_container?.["dispatchEvent"]?.(new (kd_env.CustomEvent)("shimu:reorder:result",({bubbles:true,detail:({itemId:kd_itemId,index:kd_newIdx,}),}))));
return true;
}finally{
(kd_container?.["removeAttribute"]?.("data-shimu-pending"));
}
}
),((kd_errCm)=>{
kd_restorePosition(kd_item,kd_origParent,kd_origIdx);
(kd_container?.["setAttribute"]?.("data-shimu-form-state","error"));
if(kd_toast){
kd_toast.show(({message:"Reorder failed. Order restored.",tone:"error",}));
}
return false;
}
));
return kd_p;
}
);
const kd_finishGrab=((kd_shouldCommit)=>{
if((!kd_active.item)){
return kd_env.Promise.resolve(false);
}
const kd_item=kd_active.item;
const kd_container=kd_active.container;
const kd_handle=kd_active.handle;
const kd_origParent=kd_active.origParent;
const kd_origIdx=kd_active.origIdx;
kd_active.item=null;
kd_active.container=null;
kd_active.handle=null;
kd_active.origParent=null;
kd_active.origIdx=(-1);
(kd_handle?.["setAttribute"]?.("aria-grabbed","false"));
if((!kd_shouldCommit)){
kd_restorePosition(kd_item,kd_origParent,kd_origIdx);
return kd_env.Promise.resolve(false);
}
return kd_commit(kd_container,kd_item,kd_origParent,kd_origIdx);
}
);
if((kd_doc?.["addEventListener"])){
const kd_evOpts=({signal:kd_sig,});
kd_doc.addEventListener("keydown",((kd_ev)=>{
const kd_key=kd_ev.key;
if(kd_active.item){
if((kd_key==="Escape")){
(kd_ev?.["preventDefault"]?.());
kd_finishGrab(false);
}
else if(((kd_key===" ")||(kd_key==="Enter"))){
(kd_ev?.["preventDefault"]?.());
kd_finishGrab(true);
}
else if(((kd_key==="ArrowUp")||(kd_key==="ArrowDown"))){
(kd_ev?.["preventDefault"]?.());
const kd_items=kd_itemsOf(kd_active.container);
const kd_idx=kd_items.indexOf(kd_active.item);
const kd_step=((kd_key==="ArrowUp")?(-1):1);
const kd_target=(kd_idx+kd_step);
if(((kd_target>=0)&&(kd_target<kd_items.length))){
if((kd_step<0)){
kd_active.container.insertBefore(kd_active.item,kd_items[kd_target]);
}
else if(((kd_target+1)<kd_items.length)){
kd_active.container.insertBefore(kd_active.item,kd_items[(kd_target+1)]);
}
else {
kd_active.container.appendChild(kd_active.item);
}
}
}
return ;
}
if(((kd_key!==" ")&&(kd_key!=="Enter"))){
return ;
}
const kd_item=(kd_ev.target?.["closest"]?.("[data-shimu-reorder-item]"));
const kd_container=(kd_item?.["closest"]?.("[data-shimu-reorder]"));
if((((!kd_item)||(!kd_container))||((kd_container?.["getAttribute"]?.("data-shimu-pending"))==="true"))){
return ;
}
(kd_ev?.["preventDefault"]?.());
const kd_h=((kd_ev.target?.["closest"]?.("[data-shimu-reorder-handle]"))||kd_item);
const kd_parent=kd_item.parentNode;
kd_active.item=kd_item;
kd_active.container=kd_container;
kd_active.handle=kd_h;
kd_active.origParent=kd_parent;
kd_active.origIdx=kd_env.Array.from(((kd_parent?.["childNodes"])||[])).indexOf(kd_item);
return (kd_h?.["setAttribute"]?.("aria-grabbed","true"));
}
),kd_evOpts);
}
kd_prepareHandles();
return ({scan:kd_prepareHandles,commit:kd_commit,active:((kd_ignoredAct)=>{
return (kd_active.item!==null);
}
),cancel:((kd_ignoredCan)=>{
return kd_finishGrab(false);
}
),dispose:((kd_ignoredDisp)=>{
kd_abort.abort();
return kd_finishGrab(false);
}
),});
}
function kd_CreateTransfer(kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_win=((kd_opts.win===(void 0))?kd_env.window:kd_opts.win);
const kd_fetchFn=((kd_opts.fetch===(void 0))?((kd_win?.["fetch"])||kd_env.fetch):kd_opts.fetch);
const kd_toast=(kd_opts.toast??null);
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
const kd_active=({root:null,source:null,target:null,handle:null,});
const kd_submit=((kd_root,kd_source,kd_target)=>{
const kd_spec=kd_parseActionSpec((kd_root?.["getAttribute"]?.("data-shimu-transfer-action")),"POST");
if((((!kd_spec.url)||(kd_spec.method!=="POST"))||(!kd_isSameOrigin(kd_env,kd_win,kd_spec.url)))){
(kd_root?.["setAttribute"]?.("data-shimu-form-state","error"));
return kd_env.Promise.resolve(false);
}
const kd_srcField=((kd_root?.["getAttribute"]?.("data-shimu-transfer-source-field"))||"source_id");
const kd_dstField=((kd_root?.["getAttribute"]?.("data-shimu-transfer-target-field"))||"target_id");
const kd_srcId=((kd_source?.["getAttribute"]?.("data-shimu-transfer-source"))||"");
const kd_dstId=((kd_target?.["getAttribute"]?.("data-shimu-transfer-target"))||"");
const kd_body=new (kd_env.URLSearchParams)();
kd_body.append(kd_srcField,kd_srcId);
kd_body.append(kd_dstField,kd_dstId);
const kd_hdrs=({Accept:"application/json",});
kd_hdrs["X-Requested-With"]="XMLHttpRequest";
const kd_token=kd_csrfFrom(kd_doc,kd_root);
if((kd_token!=="")){
kd_hdrs["X-CSRF-Token"]=kd_token;
}
const kd_p=(async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_runTr)=>{
const kd_resp=(await kd_fetchFn(kd_resolveUrl(kd_env,kd_win,kd_spec.url),({method:"POST",headers:kd_hdrs,body:kd_body,credentials:"same-origin",})));
if((!kd_resp.ok)){
(kd_root?.["setAttribute"]?.("data-shimu-form-state","error"));
if(kd_toast){
kd_toast.show(({message:"Transfer failed. Nothing changed.",tone:"error",}));
}
(kd_root?.["dispatchEvent"]?.(new (kd_env.CustomEvent)("shimu:transfer:error",({bubbles:true,detail:({sourceId:kd_srcId,targetId:kd_dstId,status:kd_resp.status,}),}))));
return false;
}
(kd_root?.["setAttribute"]?.("data-shimu-form-state","success"));
(kd_root?.["dispatchEvent"]?.(new (kd_env.CustomEvent)("shimu:transfer:result",({bubbles:true,detail:({sourceId:kd_srcId,targetId:kd_dstId,}),}))));
return true;
}
),((kd_errTr)=>{
(kd_root?.["setAttribute"]?.("data-shimu-form-state","error"));
if(kd_toast){
kd_toast.show(({message:"Transfer failed. Nothing changed.",tone:"error",}));
}
return false;
}
));
return kd_p;
}
);
const kd_clear=((kd_ignoredClr)=>{
if(kd_active.handle){
(kd_active.handle?.["setAttribute"]?.("aria-grabbed","false"));
}
kd_active.root=null;
kd_active.source=null;
kd_active.target=null;
kd_active.handle=null;
}
);
if((kd_doc?.["addEventListener"])){
kd_doc.addEventListener("keydown",((kd_ev)=>{
if(kd_active.source){
if((kd_ev.key==="Escape")){
(kd_ev?.["preventDefault"]?.());
kd_clear();
return ;
}
if(((((kd_ev.key==="ArrowDown")||(kd_ev.key==="ArrowRight"))||(kd_ev.key==="ArrowUp"))||(kd_ev.key==="ArrowLeft"))){
const kd_targets=kd_env.Array.from(((kd_active.root?.["querySelectorAll"]?.("[data-shimu-transfer-target]"))||[]));
if((kd_targets.length===0)){
return ;
}
(kd_ev?.["preventDefault"]?.());
const kd_step=(((kd_ev.key==="ArrowUp")||(kd_ev.key==="ArrowLeft"))?(-1):1);
let kd_idx=kd_targets.indexOf(kd_active.target);
if((kd_idx<0)){
kd_idx=((kd_step>0)?(-1):0);
}
kd_idx=((((kd_idx+kd_step)+kd_targets.length))%kd_targets.length);
kd_active.target=kd_targets[kd_idx];
(kd_active.target?.["focus"]?.());
return ;
}
if(((kd_ev.key===" ")||(kd_ev.key==="Enter"))){
(kd_ev?.["preventDefault"]?.());
const kd_r=kd_active.root;
const kd_s=kd_active.source;
const kd_t=kd_active.target;
kd_clear();
if(kd_t){
kd_submit(kd_r,kd_s,kd_t);
}
}
return ;
}
if(((kd_ev.key!==" ")&&(kd_ev.key!=="Enter"))){
return ;
}
const kd_src=(kd_ev.target?.["closest"]?.("[data-shimu-transfer-source]"));
const kd_root=(kd_src?.["closest"]?.("[data-shimu-transfer]"));
if(((!kd_src)||(!kd_root))){
return ;
}
(kd_ev?.["preventDefault"]?.());
const kd_targets=kd_env.Array.from(((kd_root?.["querySelectorAll"]?.("[data-shimu-transfer-target]"))||[]));
kd_active.root=kd_root;
kd_active.source=kd_src;
kd_active.handle=kd_ev.target;
kd_active.target=(kd_targets[0]||null);
(kd_ev.target?.["setAttribute"]?.("aria-grabbed","true"));
return (kd_active.target?.["focus"]?.());
}
),({signal:kd_sig,}));
}
return ({submit:kd_submit,active:((kd_ignoredAct)=>{
return (kd_active.source!==null);
}
),cancel:kd_clear,dispose:((kd_ignoredDisp)=>{
kd_abort.abort();
return kd_clear();
}
),});
}
function kd_CreateCountdowns(kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_nowFn=((kd_opts.now===(void 0))?(((kd_ignoredNow)=>{
return kd_env.Date.now();
}
)):kd_opts.now);
const kd_firedTargets=new (kd_env.Set)();
const kd_firedCues=new (kd_env.Set)();
let kd_states=[];
let kd_timer=null;
const kd_pad2=((kd_n)=>{
return kd_env.String(kd_n).padStart(2,"0");
}
);
const kd_parseTiers=((kd_raw)=>{
const kd_s=kd_env.String((kd_raw??"")).trim();
if((!kd_s)){
return [];
}
const kd_out=[];
for(const kd_pair of kd_s.split(",")){
const kd_trimmed=kd_pair.trim();
const kd_idx=kd_trimmed.indexOf(":");
if(((kd_idx<=0)||(kd_idx===(kd_trimmed.length-1)))){
return [];
}
const kd_ms=kd_parseDurationMs(kd_env,kd_trimmed.slice(0,kd_idx));
const kd_token=kd_trimmed.slice((kd_idx+1)).trim();
if(((kd_ms<=0)||(!kd_token))){
return [];
}
kd_out.push(({seconds:(kd_ms/1000),token:kd_token,}));
}
return kd_out;
}
);
const kd_parseTarget=((kd_raw)=>{
const kd_s=kd_env.String((kd_raw??"")).trim();
if((!kd_s)){
return null;
}
const kd_numRe=new (kd_env.RegExp)("^[0-9]+$");
if(kd_numRe.test(kd_s)){
return kd_env.Number(kd_s);
}
const kd_ms=kd_env.Date.parse(kd_s);
if(kd_env.Number.isFinite(kd_ms)){
return kd_ms;
}
return null;
}
);
const kd_render=((kd_st,kd_remSec)=>{
const kd_clamped=kd_env.Math.max(0,kd_env.Math.floor(kd_remSec));
const kd_days=kd_env.Math.floor((kd_clamped/86400));
const kd_hours=kd_env.Math.floor((((kd_clamped%86400))/3600));
const kd_mins=kd_env.Math.floor((((kd_clamped%3600))/60));
const kd_secs=kd_env.Math.floor((kd_clamped%60));
if((kd_st.segments.length>0)){
for(const kd_seg of kd_st.segments){
const kd_kind=kd_seg.kind;
kd_seg.el.textContent=kd_pad2(((kd_kind==="days")?kd_days:((kd_kind==="hours")?kd_hours:((kd_kind==="minutes")?kd_mins:kd_secs))));
}
}
else if((kd_st.format==="dhms")){
kd_st.root.textContent=((((((kd_days+"d ")+kd_pad2(kd_hours))+":")+kd_pad2(kd_mins))+":")+kd_pad2(kd_secs));
}
else if((kd_st.format==="mm:ss")){
kd_st.root.textContent=((kd_env.Math.floor((kd_clamped/60))+":")+kd_pad2(kd_secs));
}
}
);
const kd_tick=((kd_ignoredTk)=>{
const kd_now=kd_nowFn();
let kd_allDone=true;
for(const kd_st of kd_states){
const kd_remMs=kd_env.Math.max(0,(kd_st.targetMs-kd_now));
const kd_remSec=kd_env.Math.floor((kd_remMs/1000));
kd_render(kd_st,kd_remSec);
for(const kd_tier of kd_st.warnTiers){
const kd_cl=(kd_st.root?.["classList"]);
if(kd_cl){
if((kd_remSec<=kd_tier.seconds)){
kd_cl.add(kd_tier.token);
}
else {
kd_cl.remove(kd_tier.token);
}
}
}
for(const kd_cue of kd_st.cueTiers){
if((kd_remSec<=kd_cue.seconds)){
const kd_ck=((((kd_st.targetMs+"|")+kd_cue.seconds)+"|")+kd_cue.token);
if((!kd_firedCues.has(kd_ck))){
kd_firedCues.add(kd_ck);
(kd_st.root?.["dispatchEvent"]?.(new (kd_env.CustomEvent)("shimu:cue",({bubbles:true,detail:({cue:kd_cue.token,targetMs:kd_st.targetMs,}),}))));
}
}
}
if(((kd_st.thenReval&&(kd_remMs<=0))&&(!kd_firedTargets.has(kd_st.targetMs)))){
kd_firedTargets.add(kd_st.targetMs);
(kd_doc?.["dispatchEvent"]?.(new (kd_env.CustomEvent)("shimu:revalidate",({bubbles:true,detail:({targetMs:kd_st.targetMs,}),}))));
}
if((kd_remMs>0)){
kd_allDone=false;
}
}
if((kd_allDone&&(kd_timer!==null))){
kd_env.clearInterval(kd_timer);
kd_timer=null;
}
}
);
const kd_scan=((kd_ignoredSc)=>{
const kd_next=[];
const kd_roots=(kd_doc?.["querySelectorAll"]?.("[data-shimu-countdown]"));
if(kd_roots){
for(const kd_r of kd_env.Array.from(kd_roots)){
const kd_targetMs=kd_parseTarget((kd_r?.["getAttribute"]?.("data-shimu-countdown")));
if((kd_targetMs===null)){
continue;
}
const kd_segEls=(kd_r?.["querySelectorAll"]?.("[data-shimu-countdown-segment]"));
const kd_segs=(kd_segEls?kd_env.Array.from(kd_segEls).map(((kd_el)=>{
return ({el:kd_el,kind:(kd_el?.["getAttribute"]?.("data-shimu-countdown-segment")),});
}
)):[]);
kd_next.push(({root:kd_r,targetMs:kd_targetMs,format:((kd_r?.["getAttribute"]?.("data-shimu-countdown-format"))||""),segments:kd_segs,warnTiers:kd_parseTiers((kd_r?.["getAttribute"]?.("data-shimu-countdown-warn"))),cueTiers:kd_parseTiers((kd_r?.["getAttribute"]?.("data-shimu-countdown-cue"))),thenReval:((kd_r?.["getAttribute"]?.("data-shimu-countdown-then"))==="revalidate"),}));
}
}
kd_states=kd_next;
if(((kd_states.length>0)&&(kd_timer===null))){
kd_timer=kd_env.setInterval(kd_tick,1000);
}
else if(((kd_states.length===0)&&(kd_timer!==null))){
kd_env.clearInterval(kd_timer);
kd_timer=null;
}
}
);
kd_scan();
return ({scan:kd_scan,tick:kd_tick,count:((kd_ignoredCnt)=>{
return kd_states.length;
}
),dispose:((kd_ignoredDisp)=>{
if((kd_timer!==null)){
kd_env.clearInterval(kd_timer);
kd_timer=null;
}
kd_states=[];
}
),});
}
function kd_CreateWatches(kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_signals=(kd_opts.signals??kd_createSignals());
const kd_cleanups=[];
const kd_scan=((kd_ignoredSc)=>{
const kd_els=(kd_doc?.["querySelectorAll"]?.("[data-shimu-watch]"));
if((!kd_els)){
return ;
}
for(const kd_el of kd_env.Array.from(kd_els)){
const kd_sigName=((kd_el?.["getAttribute"]?.("data-shimu-watch"))||"");
const kd_once=(kd_el?.["hasAttribute"]?.("data-shimu-watch-once"));
if(((typeof kd_env.IntersectionObserver)==="function")){
const kd_obsBox=({o:null,});
const kd_obs=new (kd_env.IntersectionObserver)(((kd_entries)=>{
for(const kd_entry of kd_entries){
const kd_visible=(!((!kd_entry.isIntersecting)));
if(kd_sigName){
kd_signals.set(kd_sigName,kd_visible);
}
(kd_el?.["dispatchEvent"]?.(new (kd_env.CustomEvent)("shimu:watch",({bubbles:true,detail:({visible:kd_visible,signal:kd_sigName,}),}))));
if((kd_once&&kd_visible)){
(kd_obsBox.o?.["disconnect"]?.());
}
}
}
));
kd_obsBox.o=kd_obs;
kd_obs.observe(kd_el);
kd_cleanups.push(((kd_ignoredDc)=>{
return kd_obs.disconnect();
}
));
}
}
}
);
kd_scan();
return ({scan:kd_scan,dispose:((kd_ignoredDisp)=>{
for(const kd_fn of kd_cleanups){
kd_fn();
}
kd_cleanups.length=0;
}
),});
}
function kd_CreateCommands(kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_signals=(kd_opts.signals??kd_createSignals());
const kd_disclosure=(kd_opts.disclosure??null);
const kd_platform=(kd_opts.platform??(void 0));
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
let kd_entries=[];
const kd_isAvailable=((kd_cmd)=>{
if(((!kd_cmd)||kd_cmd.reserved)){
return false;
}
const kd_conds=kd_cmd.when;
if((!kd_conds)){
return true;
}
for(const kd_k of kd_env.Object.keys(kd_conds)){
if((kd_env.JSON.stringify(kd_signals.get(kd_k,(void 0)))!==kd_env.JSON.stringify(kd_conds[kd_k]))){
return false;
}
}
return true;
}
);
const kd_runCmd=((kd_cmd)=>{
if((!kd_isAvailable(kd_cmd))){
return false;
}
const kd_detail=({id:kd_cmd.id,at:kd_env.Date.now(),});
(kd_doc?.["dispatchEvent"]?.(new (kd_env.CustomEvent)("shimu:command",({detail:kd_detail,}))));
const kd_act=(kd_cmd.action??({}));
if(kd_act.signal){
kd_signals.set(kd_act.signal,(kd_act.value??kd_detail));
}
if((kd_act.open&&kd_disclosure)){
const kd_openEl=(kd_doc?.["querySelector"]?.(kd_act.open));
if(kd_openEl){
kd_disclosure.open(kd_openEl);
}
}
if((kd_act.close&&kd_disclosure)){
const kd_closeEl=(kd_doc?.["querySelector"]?.(kd_act.close));
if(kd_closeEl){
kd_disclosure.close(kd_closeEl,(void 0));
}
}
if(kd_act.submit){
const kd_subEl=(kd_doc?.["querySelector"]?.(kd_act.submit));
const kd_form=(((kd_subEl?.["tagName"])==="FORM")?kd_subEl:(kd_subEl?.["form"]));
if(((typeof (kd_form?.["requestSubmit"]))==="function")){
if((kd_subEl!==kd_form)){
kd_form.requestSubmit(kd_subEl);
}
else {
kd_form.requestSubmit();
}
}
}
return true;
}
);
const kd_decorate=((kd_ignoredDec)=>{
const kd_els=(kd_doc?.["querySelectorAll"]?.("[data-shimu-command]"));
if((!kd_els)){
return ;
}
for(const kd_el of kd_env.Array.from(kd_els)){
const kd_id=(kd_el?.["getAttribute"]?.("data-shimu-command"));
const kd_entry=kd_entries.find(((kd_e)=>{
return (kd_e.command.id===kd_id);
}
));
if((!kd_entry)){
continue;
}
const kd_shortcuts=kd_entry.chords.map(kd_FormatAriaKeyshortcuts).join(" ");
if(kd_shortcuts){
(kd_el?.["setAttribute"]?.("aria-keyshortcuts",kd_shortcuts));
}
else {
(kd_el?.["removeAttribute"]?.("aria-keyshortcuts"));
}
if(kd_entry.command.reserved){
(kd_el?.["setAttribute"]?.("aria-disabled","true"));
}
else {
(kd_el?.["removeAttribute"]?.("aria-disabled"));
}
}
}
);
const kd_bind=((kd_list)=>{
kd_entries=kd_list.map(((kd_cmd)=>{
const kd_chords=((kd_cmd.keys||[])).map(((kd_k)=>{
return kd_ParseChord(kd_k,kd_platform);
}
)).filter(((kd_ch)=>{
return (kd_ch!==null);
}
));
return ({command:kd_cmd,chords:kd_chords,});
}
));
return kd_decorate();
}
);
if((kd_doc?.["addEventListener"])){
const kd_evOpts=({signal:kd_sig,});
kd_doc.addEventListener("keydown",((kd_ev)=>{
if(kd_ev.defaultPrevented){
return ;
}
for(const kd_entry of kd_entries){
const kd_cmd=kd_entry.command;
if((kd_isEditable(kd_ev.target)&&(!kd_cmd.allowEditable))){
continue;
}
const kd_hit=kd_entry.chords.some(((kd_ch)=>{
return kd_chordMatches(kd_ch,kd_ev);
}
));
if((!kd_hit)){
continue;
}
if(kd_cmd.reserved){
(kd_ev?.["preventDefault"]?.());
(kd_doc?.["dispatchEvent"]?.(new (kd_env.CustomEvent)("shimu:command:unavailable",({detail:({id:kd_cmd.id,at:kd_env.Date.now(),}),}))));
return ;
}
if((!kd_isAvailable(kd_cmd))){
continue;
}
(kd_ev?.["preventDefault"]?.());
kd_runCmd(kd_cmd);
return ;
}
}
),kd_evOpts);
kd_doc.addEventListener("click",((kd_evClk)=>{
if(kd_evClk.defaultPrevented){
return ;
}
const kd_el=(kd_evClk.target?.["closest"]?.("[data-shimu-command]"));
if((!kd_el)){
return ;
}
const kd_id=(kd_el?.["getAttribute"]?.("data-shimu-command"));
const kd_entry=kd_entries.find(((kd_e)=>{
return (kd_e.command.id===kd_id);
}
));
if(kd_entry){
(kd_evClk?.["preventDefault"]?.());
kd_runCmd(kd_entry.command);
}
}
),kd_evOpts);
}
return ({bind:kd_bind,decorate:kd_decorate,list:((kd_ignoredLs)=>{
return kd_entries.map(((kd_e)=>{
const kd_c=kd_e.command;
return ({id:kd_c.id,title:kd_c.title,keys:(kd_c.keys||[]),group:kd_c.group,reserved:(!((!kd_c.reserved))),available:kd_isAvailable(kd_c),});
}
));
}
),run:((kd_id)=>{
const kd_entry=kd_entries.find(((kd_e)=>{
return (kd_e.command.id===kd_id);
}
));
return (kd_entry?kd_runCmd(kd_entry.command):false);
}
),available:((kd_id)=>{
const kd_entry=kd_entries.find(((kd_e)=>{
return (kd_e.command.id===kd_id);
}
));
return (kd_entry?kd_isAvailable(kd_entry.command):false);
}
),dispose:((kd_ignoredDisp)=>{
kd_abort.abort();
kd_entries=[];
}
),});
}
function kd_CreateController(kd_cfg,kd_givenOpts){
const kd_env=globalThis;
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_win=((kd_opts.win===(void 0))?kd_env.window:kd_opts.win);
const kd_fetchFn=((kd_opts.fetch===(void 0))?((kd_win?.["fetch"])||kd_env.fetch):kd_opts.fetch);
const kd_signals=(kd_opts.signals??kd_createSignals());
const kd_root=(kd_cfg.root?((kd_doc?.["querySelector"]?.(kd_cfg.root))||kd_doc):kd_doc);
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
const kd_timers=[];
const kd_unsubs=[];
const kd_emitOutput=((kd_name,kd_payload)=>{
const kd_outputs=(kd_cfg.outputs||[]);
const kd_out=kd_outputs.find(((kd_o)=>{
return (((kd_o.name===kd_name)||(kd_o.signal===kd_name))||(kd_o.event===kd_name));
}
));
if(kd_out){
if(kd_out.signal){
kd_signals.set(kd_out.signal,kd_payload);
}
if(kd_out.event){
(kd_root?.["dispatchEvent"]?.(new (kd_env.CustomEvent)(kd_out.event,({bubbles:true,detail:kd_payload,}))));
}
}
else {
kd_signals.set(kd_name,kd_payload);
}
}
);
for(const kd_inp of (kd_cfg.inputs||[])){
const kd_u=kd_signals.subscribe(kd_inp.signal,((kd_val)=>{
if(kd_inp.output){
kd_emitOutput(kd_inp.output,kd_val);
}
}
),(kd_inp.immediate!==false));
kd_unsubs.push(kd_u);
}
for(const kd_evSpec of (kd_cfg.events||[])){
if((kd_root?.["addEventListener"])){
kd_root.addEventListener(kd_evSpec.type,((kd_ev)=>{
if((kd_evSpec.target&&(!(kd_ev.target?.["closest"]?.(kd_evSpec.target))))){
return ;
}
if(kd_evSpec.preventDefault){
(kd_ev?.["preventDefault"]?.());
}
if(kd_evSpec.stopPropagation){
(kd_ev?.["stopPropagation"]?.());
}
return kd_emitOutput(kd_evSpec.output,({type:kd_evSpec.type,value:(kd_ev.target?.["value"]),}));
}
),({capture:(!((!kd_evSpec.capture))),signal:kd_sig,}));
}
}
for(const kd_tm of (kd_cfg.timers||[])){
if((kd_tm.everyMs>0)){
const kd_fire=((kd_ignoredFire)=>{
return kd_emitOutput(kd_tm.output,(kd_tm.payload??({at:kd_env.Date.now(),})));
}
);
if(kd_tm.immediate){
kd_fire();
}
kd_timers.push(kd_env.setInterval(kd_fire,kd_tm.everyMs));
}
}
for(const kd_resSpec of (kd_cfg.resources||[])){
if(kd_isSameOrigin(kd_env,kd_win,kd_resSpec.url)){
const kd_loadRes=((kd_ignoredLr)=>{
return (async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_runLr)=>{
const kd_resp=(await kd_fetchFn(kd_resolveUrl(kd_env,kd_win,kd_resSpec.url),({method:(kd_resSpec.method||"GET"),signal:kd_sig,credentials:"same-origin",})));
if(kd_resp.ok){
const kd_data=(await kd_resp.json());
kd_emitOutput(kd_resSpec.output,kd_data);
}
else if(kd_resSpec.errorOutput){
kd_emitOutput(kd_resSpec.errorOutput,({status:kd_resp.status,}));
}
}
),((kd_errLr)=>{
if(kd_resSpec.errorOutput){
kd_emitOutput(kd_resSpec.errorOutput,kd_errLr);
}
}
));
}
);
if((kd_resSpec.immediate!==false)){
kd_loadRes();
}
if(kd_resSpec.refreshSignal){
kd_unsubs.push(kd_signals.subscribe(kd_resSpec.refreshSignal,kd_loadRes,false));
}
if((kd_resSpec.pollMs>=1000)){
kd_timers.push(kd_env.setInterval(kd_loadRes,kd_resSpec.pollMs));
}
}
}
return ({emit:kd_emitOutput,signals:kd_signals,dispose:((kd_ignoredDisp)=>{
kd_abort.abort();
for(const kd_tid of kd_timers){
kd_env.clearInterval(kd_tid);
}
kd_timers.length=0;
for(const kd_fn of kd_unsubs){
kd_fn();
}
kd_unsubs.length=0;
}
),});
}
function kd_InitPrimitives(kd_givenOpts){
const kd_opts=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_env=globalThis;
const kd_doc=((kd_opts.doc===(void 0))?kd_env.document:kd_opts.doc);
const kd_win=((kd_opts.win===(void 0))?kd_env.window:kd_opts.win);
const kd_signals=(kd_opts.signals??kd_createSignals());
const kd_toast=kd_CreateToastHost(({doc:kd_doc,maxVisible:kd_opts.maxToasts,durationMs:kd_opts.toastDurationMs,}));
const kd_disclosure=kd_CreateDisclosure(({doc:kd_doc,}));
const kd_draftGuard=kd_CreateDraftGuard(({doc:kd_doc,win:kd_win,confirm:kd_opts.confirm,}));
const kd_forms=kd_CreateManagedForms(({doc:kd_doc,win:kd_win,fetch:kd_opts.fetch,toast:kd_toast,draftGuard:kd_draftGuard,kdbFn:kd_opts.kdbFn,}));
const kd_regions=kd_CreateRegions(({doc:kd_doc,win:kd_win,fetch:kd_opts.fetch,signals:kd_signals,kdbFn:kd_opts.kdbFn,}));
const kd_reorder=kd_CreateReorder(({doc:kd_doc,win:kd_win,fetch:kd_opts.fetch,toast:kd_toast,}));
const kd_transfer=kd_CreateTransfer(({doc:kd_doc,win:kd_win,fetch:kd_opts.fetch,toast:kd_toast,}));
const kd_countdowns=kd_CreateCountdowns(({doc:kd_doc,now:kd_opts.now,}));
const kd_watches=kd_CreateWatches(({doc:kd_doc,signals:kd_signals,}));
const kd_commands=kd_CreateCommands(({doc:kd_doc,signals:kd_signals,disclosure:kd_disclosure,platform:kd_opts.platform,}));
return ({signals:kd_signals,toast:kd_toast,disclosure:kd_disclosure,draftGuard:kd_draftGuard,forms:kd_forms,regions:kd_regions,reorder:kd_reorder,transfer:kd_transfer,countdowns:kd_countdowns,watches:kd_watches,commands:kd_commands,dispose:((kd_ignoredDisp)=>{
kd_commands.dispose();
kd_watches.dispose();
kd_countdowns.dispose();
kd_transfer.dispose();
kd_reorder.dispose();
kd_regions.dispose();
kd_forms.dispose();
kd_draftGuard.dispose();
kd_disclosure.dispose();
return kd_toast.dispose();
}
),});
}
