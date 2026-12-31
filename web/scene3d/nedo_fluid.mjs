// Compiled from web/scene3d/browser/nedo_fluid.kd. Rebuild with kuda run cmd/browser.
import * as kd_nedo from "./nedo.mjs";
export {kd_createFluid as createFluid};
export {kd_stepFluid as stepFluid};
function kd_require(kd_ok,kd_message){
if((!kd_ok)){
((e)=>{throw e})(new (globalThis.Error)(kd_message));
}
}
function kd_scratch(kd_n){
return new (globalThis.Float64Array)(kd_n);
}
function kd_createFluid(kd_model,kd_width,kd_height,kd_depth,kd_blockSize){
const kd_env=globalThis;
const kd_m=kd_env.Math;
for(const kd_dim of [kd_width,kd_height,kd_depth]){
kd_require((kd_env.Number.isSafeInteger(kd_dim)&&(kd_dim>0)),"invalid grid extent");
}
const kd_n=((kd_width*kd_height)*kd_depth);
kd_require((((kd_width>=2)&&(kd_height>=2))&&(kd_n<=65536)),"unsupported grid size");
let kd_axes=3;
if((kd_depth===1)){
kd_axes=2;
}
const kd_offsets=new (kd_env.Uint32Array)((kd_n+1));
const kd_adj=new (kd_env.Uint32Array)(((kd_n*kd_axes)*2));
const kd_strides=[1,kd_width,(kd_width*kd_height)];
const kd_dims=[kd_width,kd_height,kd_depth];
{const $start=0,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_offsets[kd_i]=((kd_i*kd_axes)*2);
{const $start=0,$end=kd_axes;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_step=kd_strides[kd_j];
const kd_x=(kd_m.floor((kd_i/kd_step))%kd_dims[kd_j]);
const kd_p=(kd_offsets[kd_i]+(2*kd_j));
kd_adj[kd_p]=(kd_i-kd_step);
kd_adj[(kd_p+1)]=(kd_i+kd_step);
if((kd_x===0)){
kd_adj[kd_p]=(kd_i+(((kd_dims[kd_j]-1))*kd_step));
}
if((kd_x===(kd_dims[kd_j]-1))){
kd_adj[(kd_p+1)]=(kd_i-(((kd_dims[kd_j]-1))*kd_step));
}
}
}
}
}
kd_offsets[kd_n]=kd_adj.length;
let kd_graph=false;
let kd_coarse=false;
let kd_block=1;
if(((typeof kd_blockSize)!=="undefined")){
kd_block=kd_blockSize;
}
kd_require((kd_env.Number.isSafeInteger(kd_block)&&(kd_block>=1)),"invalid restriction block");
let kd_points=kd_n;
if((kd_model&&(kd_block>1))){
kd_require(((((kd_width%kd_block)===0)&&((kd_height%kd_block)===0))&&(((kd_depth===1)||((kd_depth%kd_block)===0)))),"block must tile the grid");
kd_coarse=kd_createFluid(kd_model,(kd_width/kd_block),(kd_height/kd_block),kd_m.max(1,(kd_depth/kd_block)),1);
kd_graph=kd_coarse.graph;
kd_points=kd_coarse.n;
}
else if(kd_model){
kd_graph=kd_nedo.createNedoGraph(kd_model,kd_offsets,kd_adj,new (kd_env.Uint8Array)(kd_n));
}
return ({coarse:kd_coarse,block:kd_block,n:kd_n,axes:kd_axes,dims:kd_dims,adj:kd_adj,graph:kd_graph,flow:kd_scratch((3*kd_n)),pressure:kd_scratch(kd_n),residual:kd_scratch(kd_n),gradient:new (kd_env.Float32Array)((3*kd_points)),d:kd_scratch(kd_n),ld:kd_scratch(kd_n),q:kd_scratch(kd_n),lq:kd_scratch(kd_n),sample:kd_scratch(3),});
}
function kd_laplace(kd_s,kd_x,kd_dst){
const kd_degree=(2*kd_s.axes);
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
let kd_r=(kd_degree*kd_x[kd_i]);
{const $start=0,$end=kd_degree;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_r-=kd_x[kd_s.adj[((kd_i*kd_degree)+kd_j)]];
}
}
kd_dst[kd_i]=kd_r;
}
}
}
function kd_dot(kd_x,kd_y){
let kd_sum=0.0;
{const $start=0,$end=kd_x.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_sum+=(kd_x[kd_i]*kd_y[kd_i]);
}
}
return kd_sum;
}
function kd_divergence(kd_s,kd_v){
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
let kd_r=0.0;
{const $start=0,$end=kd_s.axes;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_left=kd_s.adj[(2*(((kd_s.axes*kd_i)+kd_j)))];
kd_r+=(kd_v[((3*kd_i)+kd_j)]-kd_v[((3*kd_left)+kd_j)]);
}
}
kd_s.residual[kd_i]=kd_r;
}
}
return kd_dot(kd_s.residual,kd_s.residual);
}
function kd_minimize(kd_s,kd_d,kd_ld){
const kd_den=kd_dot(kd_ld,kd_ld);
if((kd_den<=0.000000000000000000000001)){
return false;
}
const kd_step=((-kd_dot(kd_s.residual,kd_ld))/kd_den);
const kd_before=kd_dot(kd_s.residual,kd_s.residual);
let kd_after=0.0;
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_r=(kd_s.residual[kd_i]+(kd_step*kd_ld[kd_i]));
kd_after+=(kd_r*kd_r);
}
}
if((!((kd_after<kd_before)))){
return false;
}
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_s.pressure[kd_i]+=(kd_step*kd_d[kd_i]);
kd_s.residual[kd_i]+=(kd_step*kd_ld[kd_i]);
}
}
return true;
}
function kd_pressureDirection(kd_s){
const kd_m=globalThis.Math;
const kd_b=kd_s.block;
const kd_w=kd_s.dims[0];
const kd_h=kd_s.dims[1];
kd_s.gradient.fill(0);
const kd_scale=(kd_s.graph.count/(((kd_s.n*2)*kd_s.axes)));
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
let kd_p=kd_i;
if(kd_s.coarse){
const kd_x=kd_m.floor((((kd_i%kd_w))/kd_b));
const kd_y=kd_m.floor((((kd_m.floor((kd_i/kd_w))%kd_h))/kd_b));
const kd_z=kd_m.floor((kd_i/(((kd_w*kd_h)*kd_b))));
kd_p=(kd_x+(kd_s.coarse.dims[0]*((kd_y+(kd_s.coarse.dims[1]*kd_z)))));
}
kd_s.gradient[(3*kd_p)]+=(kd_scale*kd_s.d[kd_i]);
}
}
const kd_dx=kd_nedo.predictNedo(kd_s.graph,kd_s.gradient);
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if(kd_s.coarse){
const kd_c=kd_s.coarse;
kd_c.sample[0]=((((((kd_i%kd_w))+0.5))/kd_b)-0.5);
kd_c.sample[1]=((((((kd_m.floor((kd_i/kd_w))%kd_h))+0.5))/kd_b)-0.5);
const kd_z=kd_wrap(((((kd_m.floor((kd_i/((kd_w*kd_h))))+0.5))/kd_b)-0.5),kd_c.dims[2]);
const kd_iz=kd_m.floor(kd_z);
const kd_lo=kd_bilinear(kd_c,kd_dx,0,kd_iz);
kd_s.q[kd_i]=(kd_lo+(((kd_z-kd_iz))*((kd_bilinear(kd_c,kd_dx,0,(((kd_iz+1))%kd_c.dims[2]))-kd_lo))));
}
else {
kd_s.q[kd_i]=kd_dx[(3*kd_i)];
}
}
}
}
function kd_project(kd_s,kd_iterations){
const kd_m=globalThis.Math;
const kd_before=kd_divergence(kd_s,kd_s.flow);
kd_s.pressure.fill(0);
let kd_gain=0.0;
{const $start=0,$end=kd_iterations;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_k=$start;kd_k<$end;kd_k++){
if((kd_dot(kd_s.residual,kd_s.residual)<=(kd_before*0.00000000000001))){
break;
}
kd_s.d.set(kd_s.residual);
kd_laplace(kd_s,kd_s.d,kd_s.ld);
kd_minimize(kd_s,kd_s.d,kd_s.ld);
if((((kd_k===(kd_iterations-1))&&kd_s.graph)&&(kd_dot(kd_s.residual,kd_s.residual)>(kd_before*0.00000000000001)))){
kd_pressureDirection(kd_s);
kd_laplace(kd_s,kd_s.q,kd_s.lq);
const kd_amount=(kd_dot(kd_s.lq,kd_s.ld)/kd_m.max(kd_dot(kd_s.ld,kd_s.ld),0.000000000000000000000001));
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_s.q[kd_i]-=(kd_amount*kd_s.d[kd_i]);
kd_s.lq[kd_i]-=(kd_amount*kd_s.ld[kd_i]);
}
}
const kd_base=kd_dot(kd_s.residual,kd_s.residual);
if(kd_minimize(kd_s,kd_s.q,kd_s.lq)){
kd_gain=(((kd_base-kd_dot(kd_s.residual,kd_s.residual)))/kd_base);
}
}
}
}
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
{const $start=0,$end=kd_s.axes;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_right=kd_s.adj[((2*(((kd_s.axes*kd_i)+kd_j)))+1)];
kd_s.flow[((3*kd_i)+kd_j)]-=(kd_s.pressure[kd_right]-kd_s.pressure[kd_i]);
}
}
}
}
const kd_after=kd_divergence(kd_s,kd_s.flow);
kd_require((kd_after<=((kd_before*1.000001)+0.00000000000000000001)),"projection failed");
return ({before:kd_m.sqrt((kd_before/kd_s.n)),after:kd_m.sqrt((kd_after/kd_s.n)),learnedReduction:kd_gain,});
}
function kd_wrap(kd_x,kd_n){
return (((((kd_x%kd_n))+kd_n))%kd_n);
}
function kd_bilinear(kd_s,kd_v,kd_j,kd_z){
const kd_m=globalThis.Math;
const kd_w=kd_s.dims[0];
const kd_h=kd_s.dims[1];
const kd_x=kd_wrap(kd_s.sample[0],kd_w);
const kd_y=kd_wrap(kd_s.sample[1],kd_h);
const kd_ix=kd_m.floor(kd_x);
const kd_iy=kd_m.floor(kd_y);
const kd_u=(kd_x-kd_ix);
const kd_t=(kd_y-kd_iy);
const kd_row=(kd_w*((kd_iy+(kd_z*kd_h))));
const kd_next=(kd_w*(((((kd_iy+1))%kd_h)+(kd_z*kd_h))));
const kd_nx=(((kd_ix+1))%kd_w);
const kd_a=((kd_v[((3*((kd_row+kd_ix)))+kd_j)]*((1-kd_u)))+(kd_v[((3*((kd_row+kd_nx)))+kd_j)]*kd_u));
const kd_b=((kd_v[((3*((kd_next+kd_ix)))+kd_j)]*((1-kd_u)))+(kd_v[((3*((kd_next+kd_nx)))+kd_j)]*kd_u));
return ((kd_a*((1-kd_t)))+(kd_b*kd_t));
}
function kd_advect(kd_s,kd_v,kd_dt){
const kd_m=globalThis.Math;
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
{const $start=0,$end=kd_s.axes;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_right=kd_s.adj[((2*(((kd_s.axes*kd_i)+kd_j)))+1)];
let kd_stride=1;
{const $start=0,$end=kd_s.axes;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_k=$start;kd_k<$end;kd_k++){
let kd_speed=kd_v[((3*kd_i)+kd_k)];
if((kd_j!==kd_k)){
const kd_lo=kd_s.adj[(2*(((kd_s.axes*kd_i)+kd_k)))];
const kd_hi=kd_s.adj[(2*(((kd_s.axes*kd_right)+kd_k)))];
kd_speed=(0.25*((((kd_speed+kd_v[((3*kd_right)+kd_k)])+kd_v[((3*kd_lo)+kd_k)])+kd_v[((3*kd_hi)+kd_k)])));
}
kd_s.sample[kd_k]=((kd_m.floor((kd_i/kd_stride))%kd_s.dims[kd_k])-(kd_speed*kd_dt));
kd_stride*=kd_s.dims[kd_k];
}
}
const kd_z=kd_wrap(kd_s.sample[2],kd_s.dims[2]);
const kd_iz=kd_m.floor(kd_z);
const kd_f=(kd_z-kd_iz);
let kd_value=kd_bilinear(kd_s,kd_v,kd_j,kd_iz);
if((kd_f>0)){
kd_value+=(kd_f*((kd_bilinear(kd_s,kd_v,kd_j,(((kd_iz+1))%kd_s.dims[2]))-kd_value)));
}
kd_s.flow[((3*kd_i)+kd_j)]=kd_value;
}
}
}
}
}
function kd_stepFluid(kd_s,kd_velocity,kd_dt,kd_iterations){
const kd_env=globalThis;
kd_require(((kd_velocity.constructor===kd_env.Float32Array)&&(kd_velocity.length===(3*kd_s.n))),"invalid face buffer");
kd_require(((((kd_env.Number.isFinite(kd_dt)&&(kd_dt>=0))&&kd_env.Number.isSafeInteger(kd_iterations))&&(kd_iterations>0))&&(kd_iterations<=1024)),"invalid fluid step");
for(const kd_x of kd_velocity){
kd_require(kd_env.Number.isFinite(kd_x),"invalid velocity");
}
kd_s.flow.set(kd_velocity);
if((kd_dt>0)){
kd_advect(kd_s,kd_velocity,kd_dt);
}
const kd_report=kd_project(kd_s,kd_iterations);
for(const kd_x of kd_s.flow){
kd_require(kd_env.Number.isFinite(kd_env.Math.fround(kd_x)),"fluid overflow");
}
kd_velocity.set(kd_s.flow);
kd_report.after=kd_env.Math.sqrt((kd_divergence(kd_s,kd_velocity)/kd_s.n));
return kd_report;
}
