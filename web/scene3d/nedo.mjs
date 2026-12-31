// Compiled from web/scene3d/browser/nedo.kd. Rebuild with kuda run cmd/browser.
export {kd_loadNedo as loadNedo};
export {kd_graph as createNedoGraph};
export {kd_predict as predictNedo};
export {kd_offsetInstances as offsetInstances};
function kd_floats(kd_n){
return new (globalThis.Float32Array)(kd_n);
}
function kd_require(kd_ok,kd_message){
if((!kd_ok)){
((e)=>{throw e})(new (globalThis.Error)(kd_message));
}
}
function kd_decode(kd_data){
const kd_env=globalThis;
const kd_utf=new (kd_env.TextDecoder)();
const kd_view=new (kd_env.DataView)(kd_data);
const kd_blocks=({});
{const $start=0,$end=7;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_p=(24+(64*kd_i));
const kd_key=kd_utf.decode(new (kd_env.Uint8Array)(kd_data,kd_p,4));
kd_blocks[kd_key]=new (kd_env.Uint8Array)(kd_data,kd_view.getUint32((kd_p+4),true),kd_view.getUint32((kd_p+12),true));
}
}
const kd_meta=kd_env.JSON.parse(kd_utf.decode(kd_blocks.XWGT));
const kd_names=[];
const kd_table=kd_blocks.STRG.byteOffset;
let kd_p=(kd_table+4);
const kd_count=kd_view.getUint32(kd_table,true);
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_n=kd_view.getUint32(kd_p,true);
kd_names.push(kd_utf.decode(new (kd_env.Uint8Array)(kd_data,(kd_p+4),kd_n)));
kd_p+=(4+kd_n);
}
}
const kd_tensors=({});
const kd_base=kd_blocks.TNSR.byteOffset;
kd_p=(kd_base+4);
const kd_total=kd_view.getUint32(kd_base,true);
{const $start=0,$end=kd_total;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_name=kd_names[kd_view.getUint32(kd_p,true)];
const kd_kind=kd_view.getUint8((kd_p+4));
const kd_rank=kd_view.getUint32((kd_p+5),true);
const kd_rows=kd_view.getUint32((kd_p+9),true);
kd_p+=(9+(kd_rank*8));
const kd_start=(kd_base+kd_view.getUint32(kd_p,true));
const kd_bytes=kd_view.getUint32((kd_p+8),true);
kd_p+=20;
if((kd_kind===10)){
kd_tensors[kd_name]=new (kd_env.Float32Array)(kd_data,kd_start,(kd_bytes/4));
}
else {
const kd_raw=new (kd_env.Int8Array)(kd_data,kd_start,kd_bytes);
const kd_a=kd_floats(kd_bytes);
const kd_scales=kd_meta.tensor_row_scales[kd_name];
const kd_width=(kd_bytes/kd_rows);
{const $start=0,$end=kd_rows;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_r=$start;kd_r<$end;kd_r++){
let kd_scale=kd_meta.tensor_scales[kd_name];
if(kd_scales){
kd_scale=kd_scales[kd_r];
}
{const $start=0,$end=kd_width;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_c=$start;kd_c<$end;kd_c++){
const kd_j=((kd_r*kd_width)+kd_c);
kd_a[kd_j]=(kd_scale*kd_raw[kd_j]);
}
}
}
}
kd_tensors[kd_name]=kd_a;
}
}
}
return kd_tensors;
}
function kd_interleave(kd_w,kd_rows){
if(((kd_rows%8)!==0)){
return kd_w;
}
const kd_width=(kd_w.length/kd_rows);
const kd_packed=kd_floats(kd_w.length);
const kd_groups=(kd_rows/8);
{const $start=0,$end=kd_groups;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_b=$start;kd_b<$end;kd_b++){
{const $start=0,$end=kd_width;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_k=$start;kd_k<$end;kd_k++){
{const $start=0,$end=8;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_packed[(((((kd_b*kd_width)+kd_k))*8)+kd_j)]=kd_w[(((((kd_b*8)+kd_j))*kd_width)+kd_k)];
}
}
}
}
}
}
return kd_packed;
}
function kd_linear(kd_w,kd_bias,kd_x,kd_width,kd_dst,kd_at){
if(((kd_bias.length%8)!==0)){
{const $start=0,$end=kd_bias.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_dst[(kd_at+kd_j)]=(kd_bias[kd_j]+kd_dot(kd_w,(kd_j*kd_width),kd_x,kd_width));
}
}
return ;
}
const kd_groups=(kd_bias.length/8);
let kd_p=0;
{const $start=0,$end=kd_groups;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_b=$start;kd_b<$end;kd_b++){
const kd_r=(kd_b*8);
let kd_s0=0.0;
let kd_s1=0.0;
let kd_s2=0.0;
let kd_s3=0.0;
let kd_s4=0.0;
let kd_s5=0.0;
let kd_s6=0.0;
let kd_s7=0.0;
{const $start=0,$end=kd_width;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_k=$start;kd_k<$end;kd_k++){
const kd_v=kd_x[kd_k];
kd_s0+=(kd_w[(kd_p+0)]*kd_v);
kd_s1+=(kd_w[(kd_p+1)]*kd_v);
kd_s2+=(kd_w[(kd_p+2)]*kd_v);
kd_s3+=(kd_w[(kd_p+3)]*kd_v);
kd_s4+=(kd_w[(kd_p+4)]*kd_v);
kd_s5+=(kd_w[(kd_p+5)]*kd_v);
kd_s6+=(kd_w[(kd_p+6)]*kd_v);
kd_s7+=(kd_w[(kd_p+7)]*kd_v);
kd_p+=8;
}
}
kd_dst[((kd_at+kd_r)+0)]=(kd_bias[(kd_r+0)]+kd_s0);
kd_dst[((kd_at+kd_r)+1)]=(kd_bias[(kd_r+1)]+kd_s1);
kd_dst[((kd_at+kd_r)+2)]=(kd_bias[(kd_r+2)]+kd_s2);
kd_dst[((kd_at+kd_r)+3)]=(kd_bias[(kd_r+3)]+kd_s3);
kd_dst[((kd_at+kd_r)+4)]=(kd_bias[(kd_r+4)]+kd_s4);
kd_dst[((kd_at+kd_r)+5)]=(kd_bias[(kd_r+5)]+kd_s5);
kd_dst[((kd_at+kd_r)+6)]=(kd_bias[(kd_r+6)]+kd_s6);
kd_dst[((kd_at+kd_r)+7)]=(kd_bias[(kd_r+7)]+kd_s7);
}
}
}
function kd_network(kd_t,kd_prefix){
return ({w:kd_interleave(kd_t[(kd_prefix+".w1")],kd_t[(kd_prefix+".b1")].length),b:kd_t[(kd_prefix+".b1")],out:kd_interleave(kd_t[(kd_prefix+".w2")],kd_t[(kd_prefix+".b2")].length),bias:kd_t[(kd_prefix+".b2")],gain:kd_t[(kd_prefix+".ln.weight")],shift:kd_t[(kd_prefix+".ln.bias")],});
}
async function kd_loadNedo(kd_buffer){
const kd_env=globalThis;
kd_require(((kd_buffer.constructor===kd_env.ArrayBuffer)&&(((kd_buffer.byteLength===93056)||(kd_buffer.byteLength===677206)))),"expected Eos NeDO v4 Q8 ArrayBuffer");
const kd_data=kd_buffer.slice(0);
const kd_sha=(await kd_env.crypto.subtle.digest("SHA-256",kd_data));
let kd_hash="";
for(const kd_byte of new (kd_env.Uint8Array)(kd_sha)){
kd_hash+=kd_byte.toString(16).padStart(2,"0");
}
const kd_wide=(kd_hash==="5dfb863e8c37a0fa7d52403764869925dcbd4333c03f169b6f88b28f550ff189");
kd_require((kd_wide||(kd_hash==="3434c7a7f01e6bb87ba499ed09a5ba8169afc10fcf6ddb18b840ab32bd84f74e")),"unexpected NeDO checkpoint");
const kd_t=kd_decode(kd_data);
const kd_layers=[];
for(const kd_prefix of ["agg","agg.1","agg.2","agg.3"]){
kd_layers.push(kd_network(kd_t,kd_prefix));
}
const kd_enc=kd_network(kd_t,"enc");
let kd_limit=2;
if(kd_wide){
kd_limit=4;
}
return ({width:kd_enc.b.length,limit:kd_limit,encoder:kd_enc,layers:kd_layers,direction:kd_network(kd_t,"dir"),scale:kd_network(kd_t,"scale"),});
}
function kd_dot(kd_w,kd_p,kd_x,kd_n){
let kd_v=0.0;
const kd_groups=globalThis.Math.floor((kd_n/4));
{const $start=0,$end=kd_groups;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_group=$start;kd_group<$end;kd_group++){
const kd_j=(kd_group*4);
kd_v+=((((kd_w[(kd_p+kd_j)]*kd_x[kd_j])+(kd_w[((kd_p+kd_j)+1)]*kd_x[(kd_j+1)]))+(kd_w[((kd_p+kd_j)+2)]*kd_x[(kd_j+2)]))+(kd_w[((kd_p+kd_j)+3)]*kd_x[(kd_j+3)]));
}
}
const kd_tail=(kd_groups*4);
{const $start=kd_tail,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_v+=(kd_w[(kd_p+kd_j)]*kd_x[kd_j]);
}
}
return kd_v;
}
function kd_forward(kd_net,kd_x,kd_width,kd_hidden,kd_dst,kd_offset){
const kd_m=globalThis.Math;
if(kd_net.gain){
let kd_mean=0.0;
{const $start=0,$end=kd_width;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_mean+=kd_x[kd_j];
}
}
kd_mean/=kd_width;
let kd_variance=0.0;
{const $start=0,$end=kd_width;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_d=(kd_x[kd_j]-kd_mean);
kd_variance+=(kd_d*kd_d);
}
}
const kd_inv=(1/kd_m.sqrt(((kd_variance/kd_width)+0.00001)));
{const $start=0,$end=kd_width;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_x[kd_j]=(((((kd_x[kd_j]-kd_mean))*kd_inv)*kd_net.gain[kd_j])+kd_net.shift[kd_j]);
}
}
}
const kd_n=kd_net.b.length;
kd_linear(kd_net.w,kd_net.b,kd_x,kd_width,kd_hidden,0);
{const $start=0,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_v=kd_hidden[kd_j];
kd_hidden[kd_j]=((0.5*kd_v)*((1+kd_m.tanh((0.79788456*((kd_v+(((0.044715*kd_v)*kd_v)*kd_v))))))));
}
}
kd_linear(kd_net.out,kd_net.bias,kd_hidden,kd_n,kd_dst,kd_offset);
}
function kd_graph(kd_model,kd_rows,kd_neighbors,kd_pinned){
const kd_env=globalThis;
const kd_count=(kd_rows.length-1);
kd_require((((((kd_count>0)&&(kd_count<=65536))&&(kd_rows[0]===0))&&(kd_rows[kd_count]===kd_neighbors.length))&&(kd_pinned.length===kd_count)),"invalid graph dimensions");
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_require((kd_env.Number.isSafeInteger(kd_rows[kd_i])&&(kd_rows[kd_i]<=kd_rows[(kd_i+1)])),"invalid adjacency offsets");
kd_require(((kd_pinned[kd_i]===0)||(kd_pinned[kd_i]===1)),"invalid pin");
}
}
for(const kd_v of kd_neighbors){
kd_require(((kd_env.Number.isSafeInteger(kd_v)&&(kd_v>=0))&&(kd_v<kd_count)),"invalid neighbor");
}
const kd_h=kd_model.width;
return ({model:kd_model,count:kd_count,rows:new (kd_env.Uint32Array)(kd_rows),neighbors:new (kd_env.Uint32Array)(kd_neighbors),fixed:new (kd_env.Uint8Array)(kd_pinned),hidden:new (kd_env.Float64Array)((4*kd_h)),features:kd_floats(31),message:kd_floats((3*kd_h)),avg:kd_floats(kd_h),a:kd_floats((kd_h*kd_count)),b:kd_floats((kd_h*kd_count)),head:kd_floats(5),step:kd_floats((3*kd_count)),});
}
function kd_pool(kd_s,kd_a){
const kd_h=kd_s.model.width;
kd_s.avg.fill(0);
{const $start=0,$end=kd_s.count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
{const $start=0,$end=kd_h;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_s.avg[kd_j]+=(kd_a[((kd_h*kd_i)+kd_j)]/kd_s.count);
}
}
}
}
}
function kd_aggregate(kd_s,kd_layer,kd_a,kd_b){
const kd_h=kd_s.model.width;
kd_pool(kd_s,kd_a);
{const $start=0,$end=kd_s.count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_first=kd_s.rows[kd_i];
const kd_end=kd_s.rows[(kd_i+1)];
{const $start=0,$end=kd_h;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_center=kd_a[((kd_h*kd_i)+kd_j)];
let kd_mean=kd_center;
if((kd_first<kd_end)){
let kd_sum=0.0;
{const $start=kd_first,$end=kd_end;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_e=$start;kd_e<$end;kd_e++){
kd_sum+=kd_a[((kd_h*kd_s.neighbors[kd_e])+kd_j)];
}
}
kd_mean=(kd_sum/((kd_end-kd_first)));
}
kd_s.message[kd_j]=kd_mean;
kd_s.message[(kd_h+kd_j)]=(kd_center-kd_mean);
kd_s.message[((2*kd_h)+kd_j)]=kd_s.avg[kd_j];
}
}
kd_forward(kd_layer,kd_s.message,(3*kd_h),kd_s.hidden,kd_b,(kd_h*kd_i));
{const $start=0,$end=kd_h;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_b[((kd_h*kd_i)+kd_j)]+=kd_a[((kd_h*kd_i)+kd_j)];
}
}
}
}
}
function kd_predict(kd_s,kd_gradient){
const kd_env=globalThis;
const kd_m=kd_env.Math;
const kd_model=kd_s.model;
const kd_h=kd_model.width;
kd_require((((kd_gradient.constructor===kd_env.Float32Array)&&(kd_gradient.length===(3*kd_s.count)))&&(kd_gradient.buffer!==kd_s.step.buffer)),"expected separate XYZ Float32Array");
const kd_rms=(kd_m.sqrt((kd_dot(kd_gradient,0,kd_gradient,kd_gradient.length)/kd_gradient.length))+0.00000001);
kd_require(kd_env.Number.isFinite(kd_rms),"invalid gradient");
kd_s.step.fill(0);
if((kd_rms===0.00000001)){
return kd_s.step;
}
let kd_a=kd_s.a;
let kd_b=kd_s.b;
{const $start=0,$end=kd_s.count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
{const $start=0,$end=3;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_v=(kd_gradient[((3*kd_i)+kd_j)]/kd_rms);
kd_s.features[kd_j]=kd_v;
kd_s.features[(27+kd_j)]=kd_v;
}
}
kd_forward(kd_model.encoder,kd_s.features,31,kd_s.hidden,kd_a,(kd_h*kd_i));
}
}
for(const kd_layer of kd_model.layers){
kd_aggregate(kd_s,kd_layer,kd_a,kd_b);
const kd_prev=kd_a;
kd_a=kd_b;
kd_b=kd_prev;
}
kd_pool(kd_s,kd_a);
kd_forward(kd_model.scale,kd_s.avg,kd_h,kd_s.hidden,kd_s.head,0);
const kd_scale=(0.25*kd_m.exp(kd_m.max((-0.5),kd_m.min(0.5,kd_s.head[0]))));
{const $start=0,$end=kd_s.count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if((kd_s.fixed[kd_i]===0)){
{const $start=0,$end=kd_h;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_s.message[kd_j]=kd_a[((kd_h*kd_i)+kd_j)];
}
}
kd_forward(kd_model.direction,kd_s.message,kd_h,kd_s.hidden,kd_s.head,0);
const kd_local=((kd_scale*kd_rms)*kd_m.exp(kd_m.max((-kd_model.limit),kd_m.min(kd_model.limit,kd_s.head[3]))));
const kd_alpha=(0.5/((1+kd_m.exp((-kd_m.max((-12),kd_m.min(12,kd_s.head[4])))))));
{const $start=0,$end=3;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_k=((3*kd_i)+kd_j);
kd_s.step[kd_k]=((kd_local*kd_s.head[kd_j])-(kd_alpha*kd_gradient[kd_k]));
kd_require(kd_env.Number.isFinite(kd_s.step[kd_k]),"invalid NeDO step");
}
}
}
}
}
return kd_s.step;
}
function kd_offsetInstances(kd_rows,kd_delta,kd_amount){
const kd_env=globalThis;
kd_require(((((((kd_rows.constructor===kd_env.Float32Array)&&(kd_delta.constructor===kd_env.Float32Array))&&(kd_rows.buffer!==kd_delta.buffer))&&((kd_rows.length%20)===0))&&(kd_delta.length===((kd_rows.length/20)*3)))&&kd_env.Number.isFinite(kd_amount)),"invalid instance rows");
const kd_count=(kd_rows.length/20);
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
{const $start=0,$end=3;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_require(kd_env.Number.isFinite(kd_env.Math.fround((kd_rows[(((20*kd_i)+12)+kd_j)]+(kd_amount*kd_delta[((3*kd_i)+kd_j)])))),"invalid displacement");
}
}
}
}
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
{const $start=0,$end=3;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_rows[(((20*kd_i)+12)+kd_j)]+=(kd_amount*kd_delta[((3*kd_i)+kd_j)]);
}
}
}
}
}
