// Compiled from web/runtime/browser/islands.kd. Rebuild with kuda run cmd/browser.
import * as kd_isl from "./island.js";
import * as kd_kdb from "../kdb/kdb.js";
export {kd_L as loadIsland};
export {kd_H as hydrate};
export {kd_I as islands};
const kd_g=globalThis;
const kd_q="[data-shimu-island]";
const kd_m=new (kd_g.Map)();
const kd_N=kd_g.Number;
const kd_W=kd_g.WebAssembly;
const kd_A=kd_g.Array;
function kd_B(kd_s){
((e)=>{throw e})(new (kd_g.Error)(kd_s));
}
function kd_E(kd_r,kd_n,kd_d){
kd_r.dispatchEvent(new (kd_g.CustomEvent)(kd_n,kd_d));
}
function kd_u(kd_v){
const kd_n=kd_N(kd_v);
if(((((!kd_N.isInteger(kd_n))||(kd_n<0))||(kd_n>0xffffffff))||(kd_g.String(kd_n)!==kd_g.String(kd_v)))){
kd_B("u32");
}
return kd_n;
}
async function kd_C(kd_x){
const kd_r=(await kd_g.fetch(kd_x,({credentials:"same-origin",mode:"same-origin",})));
if((!kd_r.ok)){
kd_B(("Island "+kd_r.status));
}
const kd_d=(await kd_W.compile((await kd_r.arrayBuffer())));
if(kd_W.Module.imports(kd_d).length){
kd_B("Imports");
}
return kd_d;
}
function kd_L(kd_p){
const kd_x=new (kd_g.URL)((kd_p||"/client.wasm"),kd_g.location.href);
if(((kd_x.origin!==kd_g.location.origin)||(((kd_x.protocol!=="http:")&&(kd_x.protocol!=="https:"))))){
kd_B("Origin");
}
const kd_k=kd_x.href;
if((!kd_m.has(kd_k))){
kd_m.set(kd_k,kd_C(kd_k).catch(((kd_e)=>{
kd_m.delete(kd_k);
return ((e)=>{throw e})(kd_e);
}
)));
}
return kd_m.get(kd_k);
}
function kd_P(kd_r,kd_a,kd_z){
if((((!kd_N.isInteger(kd_z))||(kd_z<8))||(kd_z>16384))){
kd_B("Size");
}
let kd_f=null;
if(((typeof kd_a.shimu_frame)==="function")){
const kd_s=kd_a.shimu_frame();
if((((kd_s[1]!==kd_z)||(!kd_N.isInteger(kd_s[0])))||(kd_s[0]<0))){
kd_B("Invalid island slice");
}
kd_f=new (kd_g.Uint8Array)(kd_a.memory.buffer,kd_s[0],kd_z).slice();
}
else {
kd_f=new (kd_g.Uint8Array)(kd_z);
let kd_i=0;
while((kd_i<kd_z)){
kd_f[kd_i]=kd_a.shimu_byte(kd_i);
kd_i+=1;
}
}
const kd_v=new (kd_g.DataView)(kd_f.buffer);
if((((kd_v.getUint32(0,true)!==0x3142444b)||(kd_f[4]!==1))||((kd_f[5]&(~16))))){
kd_B("KDB1");
}
let kd_p=((kd_f[5]&16)?12:8);
let kd_n=kd_v.getUint16(6,true);
while((kd_n>0)){
if(((((kd_p+12)>kd_z)||(kd_f[(kd_p+10)]<1))||(kd_f[(kd_p+10)]>10))){
kd_B("Op");
}
kd_p+=((12+kd_v.getUint32((kd_p+4),true))+kd_v.getUint16((kd_p+8),true));
kd_n-=1;
}
if((kd_p!==kd_z)){
kd_B("Len");
}
return kd_kdb.applyKdb(kd_f,({querySelectorAll:((kd_y)=>{
return kd_A.from(kd_r.querySelectorAll(kd_y)).filter(((kd_e)=>{
return (kd_e.closest(kd_q)===kd_r);
}
));
}
),}));
}
function kd_H(kd_r,kd_gl){
const kd_lf=((kd_gl===(void 0))?kd_L:kd_gl);
return kd_isl.mount(kd_r,((kd_c)=>{
const kd_sg=kd_c.signal;
let kd_st=false;
const kd_rp=((kd_e)=>{
if((!kd_sg.aborted)){
kd_E(kd_r,"shimu:error",({detail:kd_e,bubbles:true,}));
}
}
);
const kd_go=((kd_z)=>{
if((kd_st||kd_sg.aborted)){
return ;
}
kd_st=true;
return (async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_w)=>{
const kd_d=(await kd_lf(kd_r.dataset.shimuIsland));
if(kd_sg.aborted){
return ;
}
const kd_a=new (kd_W.Instance)(kd_d,({})).exports;
if((((typeof kd_a.shimu_dispatch)!=="function")||((((typeof kd_a.shimu_frame)!=="function")&&((typeof kd_a.shimu_byte)!=="function"))))){
kd_B("Exports");
}
const kd_dp=((kd_ac,kd_vl)=>{
const kd_sz=kd_a.shimu_dispatch(kd_ac,kd_vl);
if(kd_sz){
kd_P(kd_r,kd_a,kd_sz);
}
}
);
kd_dp(0,kd_u((kd_r.dataset.shimuInitial??"0")));
if(kd_sg.aborted){
return ;
}
for(const kd_k of ["click","input","change","submit"]){
const kd_at=("data-shimu-"+kd_k);
kd_c.listen(kd_r,kd_k,((kd_ev)=>{
const kd_it=(kd_ev.target?.["closest"]?.((("["+kd_at)+"]")));
if((((!kd_it)||(!kd_r.contains(kd_it)))||(kd_it.closest(kd_q)!==kd_r))){
return ;
}
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_y)=>{
const kd_ac=kd_u(kd_it.getAttribute(kd_at));
if((!kd_ac)){
kd_B("Act 0");
}
const kd_vl=kd_u((((kd_it.dataset.shimuValue??(((kd_it.type==="checkbox")?kd_N(kd_it.checked):kd_it.value))))||"0"));
if((kd_k==="submit")){
kd_ev.preventDefault();
}
return kd_dp(kd_ac,kd_vl);
}
),kd_rp);
}
));
}
kd_r.setAttribute("data-shimu-ready","");
kd_c.own(((kd_t)=>{
return kd_r.removeAttribute("data-shimu-ready");
}
));
return kd_E(kd_r,"shimu:ready",({bubbles:true,}));
}
),kd_rp);
}
);
const kd_md=kd_r.dataset.shimuLoad;
if(((kd_md==="visible")&&kd_g.IntersectionObserver)){
const kd_bx=({v:null,});
const kd_ob=new (kd_g.IntersectionObserver)(((kd_es)=>{
if(kd_es.some(((kd_e)=>{
return kd_e.isIntersecting;
}
))){
kd_bx.v.disconnect();
kd_go();
}
}
));
kd_bx.v=kd_ob;
kd_c.own(((kd_t2)=>{
return kd_ob.disconnect();
}
));
kd_ob.observe(kd_r);
}
else if(((kd_md==="idle")&&kd_g.requestIdleCallback)){
const kd_id=kd_g.requestIdleCallback(kd_go,({timeout:1500,}));
kd_c.own(((kd_t3)=>{
return kd_g.cancelIdleCallback(kd_id);
}
));
}
else {
kd_go();
}
}
));
}
function kd_I(kd_gs,kd_gl){
const kd_sc=((kd_gs===(void 0))?kd_g.document:kd_gs);
const kd_lf=((kd_gl===(void 0))?kd_L:kd_gl);
const kd_lv=new (kd_g.Map)();
const kd_ad=((kd_nd)=>{
const kd_s1=((kd_rt)=>{
if((!kd_lv.has(kd_rt))){
kd_lv.set(kd_rt,kd_H(kd_rt,kd_lf));
}
}
);
if((kd_nd?.["matches"]?.(kd_q))){
kd_s1(kd_nd);
}
return ((kd_nd?.["querySelectorAll"]?.(kd_q))?.["forEach"]?.(kd_s1));
}
);
const kd_ob=new (kd_g.MutationObserver)(((kd_rs)=>{
for(const kd_pr of kd_A.from(kd_lv)){
if((!kd_sc.contains(kd_pr[0]))){
kd_pr[1]();
kd_lv.delete(kd_pr[0]);
}
}
for(const kd_rc of kd_rs){
for(const kd_nd of kd_rc.addedNodes){
if(((kd_nd.nodeType===1)&&kd_sc.contains(kd_nd))){
kd_ad(kd_nd);
}
}
}
}
));
kd_ob.observe(kd_sc,({childList:true,subtree:true,}));
kd_ad(kd_sc);
const kd_bx=({f:((kd_a)=>{
kd_ob.disconnect();
for(const kd_fn of kd_A.from(kd_lv.values())){
kd_fn();
}
return kd_lv.clear();
}
),});
return kd_bx.f;
}
