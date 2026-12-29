// Compiled from web/runtime/browser/island.kd. Rebuild with kuda run cmd/browser.
export {kd_Signal as signal};
export {kd_Unmount as unmount};
export {kd_Mount as mount};
export {kd_Keyed as keyed};
const kd_g=globalThis;
const kd_m=new (kd_g.WeakMap)();
function kd_Signal(kd_i){
let kd_v=kd_i;
const kd_l=new (kd_g.Set)();
return ({get:((kd_a)=>{
return kd_v;
}
),set:((kd_x)=>{
if(kd_g.Object.is(kd_v,kd_x)){
return ;
}
kd_v=kd_x;
for(const kd_f of kd_g.Array.from(kd_l)){
kd_f(kd_x);
}
}
),subscribe:((kd_f)=>{
kd_f(kd_v);
kd_l.add(kd_f);
const kd_b=({f:((kd_c)=>{
return kd_l.delete(kd_f);
}
),});
return kd_b.f;
}
),});
}
function kd_Unmount(kd_r){
(kd_m.get(kd_r)?.["call"]?.((void 0)));
}
function kd_Mount(kd_r,kd_s){
kd_Unmount(kd_r);
const kd_c=new (kd_g.AbortController)();
const kd_sg=kd_c.signal;
const kd_k=[];
const kd_o=((kd_f)=>{
if(kd_sg.aborted){
kd_f();
}
else {
kd_k.push(kd_f);
}
}
);
const kd_l=((kd_t,kd_y,kd_f,kd_p)=>{
return kd_t.addEventListener(kd_y,kd_f,kd_g.Object.assign(({signal:kd_sg,}),(kd_p||({}))));
}
);
const kd_d=((kd_a)=>{
if(kd_sg.aborted){
return ;
}
kd_m.delete(kd_r);
kd_c.abort();
const kd_e=[];
for(const kd_f of kd_k.slice().reverse()){
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_q)=>{
return kd_f();
}
),((kd_w)=>{
return kd_e.push(kd_w);
}
));
}
if(kd_e.length){
((e)=>{throw e})(new (kd_g.AggregateError)(kd_e,"Island teardown"));
}
}
);
kd_m.set(kd_r,kd_d);
const kd_b=({f:kd_d,});
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_q)=>{
const kd_x=kd_s(({root:kd_r,listen:kd_l,own:kd_o,signal:kd_sg,}));
if(kd_x){
kd_o(kd_x);
}
return kd_b.f;
}
),((kd_w)=>{
kd_d();
return ((e)=>{throw e})(kd_w);
}
));
}
function kd_Keyed(kd_r,kd_cr,kd_up){
let kd_n=new (kd_g.Map)();
const kd_b=({f:((kd_xs,kd_gk)=>{
const kd_ids=kd_xs.map(((kd_gk===(void 0))?(((kd_e)=>{
return kd_e.id;
}
)):kd_gk));
if((new (kd_g.Set)(kd_ids).size!==kd_ids.length)){
((e)=>{throw e})(new (kd_g.Error)("Duplicate list key"));
}
const kd_nx=new (kd_g.Map)();
let kd_cu=kd_r.firstChild;
let kd_i=0;
while((kd_i<kd_xs.length)){
const kd_it=kd_xs[kd_i];
const kd_id=kd_ids[kd_i];
const kd_nd=(kd_n.get(kd_id)??kd_cr(kd_it));
kd_up(kd_nd,kd_it);
if((kd_cu!==kd_nd)){
kd_r.insertBefore(kd_nd,kd_cu);
}
kd_cu=kd_nd.nextSibling;
kd_nx.set(kd_id,kd_nd);
kd_i+=1;
}
while(kd_cu){
const kd_st=kd_cu;
kd_cu=kd_cu.nextSibling;
kd_st.remove();
}
kd_n=kd_nx;
}
),});
return kd_b.f;
}
