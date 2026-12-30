// Compiled from web/nav/browser/navigation.kd. Rebuild with kuda run cmd/browser.
export {kd_Navigation as navigation};
function kd_Navigation(kd_givenWin){
const kd_env=globalThis;
const kd_win=((kd_givenWin===(void 0))?kd_env.window:kd_givenWin);
const kd_doc=kd_win.document;
const kd_hist=kd_win.history;
const kd_loc=kd_win.location;
const kd_ctrl=new (kd_env.AbortController)();
const kd_sig=kd_ctrl.signal;
const kd_cache=new (kd_env.Map)();
const kd_scrollMap=new (kd_env.Map)();
const kd_prevRest=kd_hist.scrollRestoration;
let kd_gen=0;
let kd_req=(void 0);
let kd_entry=0;
let kd_serial=0;
let kd_epoch=0;
const kd_makeState=((kd_ignoredSt)=>{
return kd_env.Object.assign(({}),kd_hist.state,({shimuEntry:kd_entry,}));
}
);
kd_hist.replaceState(kd_makeState(),"",kd_loc.href);
kd_hist.scrollRestoration="manual";
const kd_protoRe=new (kd_env.RegExp)("^https?:$");
const kd_htmlRe=new (kd_env.RegExp)("^text\\/html(?:;|$)","i");
const kd_maxAgeRe=new (kd_env.RegExp)("\\bmax-age=(\\d+)","i");
const kd_publicRe=new (kd_env.RegExp)("\\bpublic\\b","i");
const kd_privateRe=new (kd_env.RegExp)("no-store|no-cache|private","i");
const kd_starRe=new (kd_env.RegExp)("\\*");
const kd_reduceStr="(prefers-reduced-motion: reduce)";
const kd_sameOrigin=((kd_u)=>{
return ((((kd_u.origin===kd_loc.origin)&&kd_protoRe.test(kd_u.protocol))&&(!kd_u.username))&&(!kd_u.password));
}
);
const kd_findTarget=((kd_ev)=>{
const kd_a=(kd_ev.target?.["closest"]?.("a[data-shimu-link][href]"));
if(((((!kd_a)||kd_a.hasAttribute("download"))||((kd_a.target&&(kd_a.target!=="_self"))))||(kd_a.relList?.["contains"]?.("external")))){
return (void 0);
}
const kd_u=new (kd_env.URL)(kd_a.href,kd_loc.href);
if(((!kd_sameOrigin(kd_u))||((kd_u.pathname+kd_u.search)===(kd_loc.pathname+kd_loc.search)))){
return (void 0);
}
return ({url:kd_u,prefetch:kd_a.hasAttribute("data-shimu-prefetch"),});
}
);
const kd_forget=((kd_ignoredFg)=>{
kd_epoch+=1;
const kd_vals=kd_env.Array.from(kd_cache.values());
for(const kd_item of kd_vals){
kd_item.abort.abort();
}
return kd_cache.clear();
}
);
const kd_readPage=((kd_u,kd_ab)=>{
const kd_p=(async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_runRead)=>{
const kd_reqHdrs=({Accept:"text/html",});
kd_reqHdrs["X-Shimu-Nav"]="1";
const kd_res=(await kd_win.fetch(kd_u.href,({signal:kd_ab.signal,credentials:"same-origin",mode:"same-origin",redirect:"error",headers:kd_reqHdrs,})));
const kd_hdrs=kd_res.headers;
if(((!kd_res.ok)||(kd_hdrs.get("X-Shimu-Nav")!=="1"))){
return (void 0);
}
const kd_redir=kd_hdrs.get("X-Shimu-Redirect");
if(kd_redir){
const kd_toUrl=new (kd_env.URL)(kd_redir,kd_u);
if(kd_sameOrigin(kd_toUrl)){
return ({redirect:kd_toUrl.href,});
}
return (void 0);
}
if((!kd_htmlRe.test(kd_hdrs.get("Content-Type")))){
return (void 0);
}
const kd_txt=(await kd_res.text());
const kd_parsed=new (kd_win.DOMParser)().parseFromString(kd_txt,"text/html");
const kd_mainEl=kd_parsed.querySelector("main");
if((((!kd_mainEl)||kd_parsed.querySelector("script"))||(kd_parsed.querySelectorAll("main").length!==1))){
return (void 0);
}
const kd_cc=(kd_hdrs.get("Cache-Control")??"");
const kd_maMatch=kd_maxAgeRe.exec(kd_cc);
const kd_maSec=(kd_maMatch?kd_env.Number(kd_maMatch[1]):0);
const kd_life=(kd_maSec-kd_env.Number((kd_hdrs.get("Age")||0)));
const kd_reuse=(((kd_publicRe.test(kd_cc)&&(!kd_privateRe.test(kd_cc)))&&(!kd_starRe.test((kd_hdrs.get("Vary")??""))))&&(kd_life>0));
const kd_exp=(kd_reuse?(kd_env.Date.now()+(kd_env.Math.min(kd_life,15)*1000)):0);
return ({main:kd_mainEl,title:kd_parsed.title,expires:kd_exp,});
}
),((kd_errRead)=>{
return (void 0);
}
));
return kd_p;
}
);
const kd_warm=((kd_evWarm)=>{
const kd_link=kd_findTarget(kd_evWarm);
if((((!kd_link)||(!kd_link.prefetch))||((kd_win.navigator?.["connection"])?.["saveData"]))){
return ;
}
const kd_key=kd_link.url.href;
const kd_old=kd_cache.get(kd_key);
if((kd_old&&(((!kd_old.page)||(kd_old.page.expires>kd_env.Date.now()))))){
return ;
}
if((kd_cache.size>=8)){
const kd_first=kd_cache.keys().next().value;
kd_cache.get(kd_first).abort.abort();
kd_cache.delete(kd_first);
}
const kd_item=({abort:new (kd_env.AbortController)(),page:(void 0),promise:(void 0),});
kd_cache.set(kd_key,kd_item);
kd_item.promise=kd_readPage(kd_link.url,kd_item.abort).then(((kd_pg)=>{
if((kd_cache.get(kd_key)!==kd_item)){
return (void 0);
}
if(((!kd_pg)||(!kd_pg.expires))){
kd_cache.delete(kd_key);
}
else {
kd_item.page=kd_pg;
}
return kd_item.page;
}
));
}
);
const kd_visit=((kd_u,kd_back)=>{
kd_gen+=1;
const kd_id=kd_gen;
(kd_req?.["abort"]?.());
const kd_ab=new (kd_env.AbortController)();
kd_req=kd_ab;
const kd_isCurrent=((kd_ignoredCur)=>{
return ((!kd_sig.aborted)&&(kd_id===kd_gen));
}
);
const kd_fresh=kd_epoch;
return (async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_runVisit)=>{
const kd_cached=kd_cache.get(kd_u.href);
let kd_pg=(kd_cached?(await kd_cached.promise):(void 0));
if((!kd_isCurrent())){
return ;
}
if((((!kd_pg)||(kd_pg.expires<=kd_env.Date.now()))||(kd_epoch!==kd_fresh))){
kd_pg=(await kd_readPage(kd_u,kd_ab));
}
if((!kd_isCurrent())){
return ;
}
const kd_oldMain=kd_doc.querySelector("main");
if(((((!kd_pg)||kd_pg.redirect)||(!kd_oldMain))||(kd_epoch!==kd_fresh))){
kd_loc.assign(((kd_pg&&kd_pg.redirect)?kd_pg.redirect:kd_u.href));
return ;
}
const kd_swap=((kd_ignoredSwap)=>{
if((!kd_isCurrent())){
return ;
}
if((kd_epoch!==kd_fresh)){
kd_loc.assign(kd_u.href);
return ;
}
if((kd_back===(void 0))){
kd_scrollMap.set(kd_entry,[kd_win.scrollX,kd_win.scrollY]);
if((kd_scrollMap.size>128)){
kd_scrollMap.delete(kd_scrollMap.keys().next().value);
}
kd_serial+=1;
kd_entry=kd_serial;
kd_hist.pushState(kd_makeState(),"",kd_u.href);
}
else {
kd_entry=kd_back;
}
kd_oldMain.replaceWith(kd_pg.main.cloneNode(true));
if(kd_pg.title){
kd_doc.title=kd_pg.title;
}
const kd_nextMain=kd_doc.querySelector("main");
if((!kd_nextMain.hasAttribute("tabindex"))){
kd_nextMain.setAttribute("tabindex","-1");
}
kd_nextMain.focus(({preventScroll:true,}));
const kd_anchor=(kd_u.hash?kd_doc.getElementById(kd_env.decodeURIComponent(kd_u.hash.slice(1))):null);
if(((kd_back===(void 0))&&kd_anchor)){
kd_anchor.scrollIntoView();
}
else {
const kd_pos=(kd_scrollMap.get(kd_entry)||[0,0]);
kd_win.scrollTo(kd_pos[0],kd_pos[1]);
}
return kd_doc.dispatchEvent(new (kd_env.CustomEvent)("shimu:navigated",({detail:({url:kd_u.href,}),})));
}
);
const kd_mm=(kd_win?.["matchMedia"]?.(kd_reduceStr));
const kd_reduced=(kd_mm&&kd_mm.matches);
if((kd_doc.startViewTransition&&(!kd_reduced))){
(await kd_doc.startViewTransition(kd_swap).updateCallbackDone);
}
else {
kd_swap();
}
}
),((kd_errVisit)=>{
if(kd_isCurrent()){
kd_loc.assign(kd_u.href);
}
}
));
}
);
const kd_opts=({signal:kd_sig,});
kd_doc.addEventListener("pointerover",kd_warm,kd_opts);
kd_doc.addEventListener("focusin",kd_warm,kd_opts);
kd_doc.addEventListener("shimu:invalidate",kd_forget,kd_opts);
kd_doc.addEventListener("submit",kd_forget,kd_opts);
kd_doc.addEventListener("click",((kd_evClk)=>{
if((((((kd_evClk.defaultPrevented||(kd_evClk.button!==0))||kd_evClk.metaKey)||kd_evClk.ctrlKey)||kd_evClk.altKey)||kd_evClk.shiftKey)){
return ;
}
const kd_link=kd_findTarget(kd_evClk);
if((!kd_link)){
return ;
}
kd_evClk.preventDefault();
return kd_visit(kd_link.url,(void 0));
}
),kd_opts);
kd_win.addEventListener("popstate",((kd_evPop)=>{
const kd_stEntry=(kd_evPop.state?.["shimuEntry"]);
if(kd_env.Number.isInteger(kd_stEntry)){
kd_scrollMap.set(kd_entry,[kd_win.scrollX,kd_win.scrollY]);
kd_visit(new (kd_env.URL)(kd_loc.href),kd_stEntry);
}
else {
kd_gen+=1;
(kd_req?.["abort"]?.());
}
}
),kd_opts);
const kd_box=({fn:((kd_ignoredDisp)=>{
kd_ctrl.abort();
(kd_req?.["abort"]?.());
kd_forget();
kd_hist.scrollRestoration=kd_prevRest;
}
),});
return kd_box.fn;
}
function kd_main(){
const kd_env=globalThis;
if((((typeof kd_env.document)!=="undefined")&&kd_env.document.querySelector("script[data-shimu-nav]"))){
kd_Navigation(kd_env.window);
}
}
kd_main();
