// Compiled from web/scene3d/browser/nedo_contacts.kd. Rebuild with kuda run cmd/browser.
import * as kd_nedo from "./nedo.mjs";
export {kd_createContacts as createContacts};
export {kd_solveContacts as solveContacts};
function kd_require(kd_ok,kd_message){
if((!kd_ok)){
((e)=>{throw e})(new (globalThis.Error)(kd_message));
}
}
function kd_vector(kd_n){
return new (globalThis.Float64Array)(kd_n);
}
function kd_finite(kd_data){
const kd_env=globalThis;
for(const kd_value of kd_data){
kd_require(kd_env.Number.isFinite(kd_value),"nonfinite contact data");
}
}
function kd_body(kd_s,kd_i,kd_side,kd_rows){
const kd_row=(kd_i*11);
const kd_id=kd_rows[(kd_row+kd_side)];
kd_require(((globalThis.Number.isSafeInteger(kd_id)&&(kd_id>=0))&&((2*kd_id)<kd_s.mass.length)),"invalid body");
kd_s.ids[((2*kd_i)+kd_side)]=kd_id;
const kd_at=((12*kd_i)+(6*kd_side));
const kd_arm=((kd_row+5)+(3*kd_side));
const kd_sign=((2*kd_side)-1);
let kd_diagonal=0.0;
{const $start=0,$end=3;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_k=$start;kd_k<$end;kd_k++){
const kd_y=(((kd_k+1))%3);
const kd_z=(((kd_k+2))%3);
const kd_n=(kd_sign*kd_rows[((kd_row+2)+kd_k)]);
const kd_torque=(kd_sign*(((kd_rows[(kd_arm+kd_y)]*kd_rows[((kd_row+2)+kd_z)])-(kd_rows[(kd_arm+kd_z)]*kd_rows[((kd_row+2)+kd_y)]))));
kd_s.j[(kd_at+kd_k)]=kd_n;
kd_s.j[((kd_at+kd_k)+3)]=kd_torque;
kd_s.response[(kd_at+kd_k)]=(kd_n*kd_s.mass[(2*kd_id)]);
kd_s.response[((kd_at+kd_k)+3)]=(kd_torque*kd_s.mass[((2*kd_id)+1)]);
kd_diagonal+=((kd_n*kd_s.response[(kd_at+kd_k)])+(kd_torque*kd_s.response[((kd_at+kd_k)+3)]));
}
}
return kd_diagonal;
}
function kd_coupled(kd_s,kd_i,kd_j){
{const $start=0,$end=2;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_side=$start;kd_side<$end;kd_side++){
const kd_id=kd_s.ids[((2*kd_i)+kd_side)];
if(((((kd_s.mass[(2*kd_id)]>0)||(kd_s.mass[((2*kd_id)+1)]>0)))&&(((kd_s.ids[(2*kd_j)]===kd_id)||(kd_s.ids[((2*kd_j)+1)]===kd_id))))){
return true;
}
}
}
return false;
}
function kd_createContacts(kd_model,kd_inverse,kd_contacts){
const kd_env=globalThis;
const kd_m=kd_env.Math;
kd_finite(kd_inverse);
kd_finite(kd_contacts);
const kd_n=(kd_contacts.length/11);
kd_require((((((kd_inverse.length%2)===0)&&kd_env.Number.isSafeInteger(kd_n))&&(kd_n>0))&&(kd_n<=512)),"invalid contact dimensions");
for(const kd_x of kd_inverse){
kd_require((kd_x>=0),"negative inverse mass or inertia");
}
const kd_size=(kd_inverse.length*3);
const kd_s=({n:kd_n,mass:new (kd_env.Float64Array)(kd_inverse),ids:kd_vector((2*kd_n)),j:kd_vector((12*kd_n)),response:kd_vector((12*kd_n)),diag:kd_vector(kd_n),v:kd_vector(kd_size),impulse:kd_vector(kd_n),trial:kd_vector(kd_size),direction:kd_vector(kd_n),gradient:new (kd_env.Float32Array)((3*kd_n)),});
{const $start=0,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_p=(11*kd_i);
kd_require(((kd_contacts[kd_p]!==kd_contacts[(kd_p+1)])&&(kd_m.abs((kd_m.hypot(kd_contacts[(kd_p+2)],kd_contacts[(kd_p+3)],kd_contacts[(kd_p+4)])-1))<0.00001)),"invalid contact normal or pair");
kd_s.diag[kd_i]=(kd_body(kd_s,kd_i,0,kd_contacts)+kd_body(kd_s,kd_i,1,kd_contacts));
kd_require((kd_env.Number.isFinite(kd_s.diag[kd_i])&&(kd_s.diag[kd_i]>0)),"contact has no finite response");
}
}
if(kd_model){
const kd_offsets=[0];
const kd_neighbors=[];
{const $start=0,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
{const $start=0,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
if(((kd_i!==kd_j)&&kd_coupled(kd_s,kd_i,kd_j))){
kd_neighbors.push(kd_j);
}
}
}
kd_offsets.push(kd_neighbors.length);
}
}
kd_s.graph=kd_nedo.createNedoGraph(kd_model,kd_offsets,kd_neighbors,new (kd_env.Uint8Array)(kd_n));
}
return kd_s;
}
function kd_speed(kd_s,kd_v,kd_i){
let kd_total=0.0;
{const $start=0,$end=2;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_side=$start;kd_side<$end;kd_side++){
const kd_p=(kd_s.ids[((2*kd_i)+kd_side)]*6);
const kd_row=((12*kd_i)+(6*kd_side));
{const $start=0,$end=6;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_k=$start;kd_k<$end;kd_k++){
kd_total+=(kd_s.j[(kd_row+kd_k)]*kd_v[(kd_p+kd_k)]);
}
}
}
}
return kd_total;
}
function kd_apply(kd_s,kd_v,kd_i,kd_delta){
{const $start=0,$end=2;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_side=$start;kd_side<$end;kd_side++){
const kd_p=(kd_s.ids[((2*kd_i)+kd_side)]*6);
const kd_row=((12*kd_i)+(6*kd_side));
{const $start=0,$end=6;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_k=$start;kd_k<$end;kd_k++){
kd_v[(kd_p+kd_k)]+=(kd_delta*kd_s.response[(kd_row+kd_k)]);
}
}
}
}
}
function kd_errorSquared(kd_s,kd_v,kd_rate){
const kd_m=globalThis.Math;
let kd_norm=0.0;
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_impulse=(kd_s.impulse[kd_i]+(kd_rate*kd_s.direction[kd_i]));
const kd_r=kd_m.min(kd_impulse,(kd_speed(kd_s,kd_v,kd_i)/kd_s.diag[kd_i]));
kd_norm+=(kd_r*kd_r);
{const $start=0,$end=3;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_s.gradient[((3*kd_i)+kd_j)]=(kd_r*kd_s.j[(((12*kd_i)+6)+kd_j)]);
}
}
}
}
return kd_norm;
}
function kd_refine(kd_s,kd_base){
const kd_m=globalThis.Math;
const kd_step=kd_nedo.predictNedo(kd_s.graph,kd_s.gradient);
kd_s.trial.fill(0);
let kd_slope=0.0;
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
let kd_d=0.0;
{const $start=0,$end=3;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_d+=(kd_step[((3*kd_i)+kd_j)]*kd_s.j[(((12*kd_i)+6)+kd_j)]);
}
}
kd_d=kd_m.max((-kd_s.impulse[kd_i]),kd_d);
kd_s.direction[kd_i]=kd_d;
kd_slope+=(kd_speed(kd_s,kd_s.v,kd_i)*kd_d);
kd_apply(kd_s,kd_s.trial,kd_i,kd_d);
}
}
let kd_curvature=0.0;
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_curvature+=(kd_speed(kd_s,kd_s.trial,kd_i)*kd_s.direction[kd_i]);
}
}
if(((kd_slope<0)&&(kd_curvature>0))){
const kd_rate=kd_m.min(1,((-kd_slope)/kd_curvature));
{const $start=0,$end=kd_s.v.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_s.trial[kd_i]=(kd_s.v[kd_i]+(kd_rate*kd_s.trial[kd_i]));
}
}
const kd_err=kd_errorSquared(kd_s,kd_s.trial,kd_rate);
if((kd_err<kd_base)){
kd_s.v.set(kd_s.trial);
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_s.impulse[kd_i]+=(kd_rate*kd_s.direction[kd_i]);
}
}
return kd_err;
}
}
return kd_base;
}
function kd_solveContacts(kd_s,kd_velocity,kd_iterations){
const kd_env=globalThis;
const kd_m=kd_env.Math;
kd_require(((kd_velocity.constructor===kd_env.Float32Array)&&(kd_velocity.length===kd_s.v.length)),"expected linear and angular velocities");
kd_require(((kd_env.Number.isSafeInteger(kd_iterations)&&(kd_iterations>0))&&(kd_iterations<=1024)),"invalid contact iterations");
kd_finite(kd_velocity);
kd_s.v.set(kd_velocity);
kd_s.impulse.fill(0);
kd_s.direction.fill(0);
{const $start=0,$end=kd_iterations;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_pass=$start;kd_pass<$end;kd_pass++){
{const $start=0,$end=kd_s.n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_delta=kd_m.max((-kd_s.impulse[kd_i]),((-kd_speed(kd_s,kd_s.v,kd_i))/kd_s.diag[kd_i]));
kd_s.impulse[kd_i]+=kd_delta;
kd_apply(kd_s,kd_s.v,kd_i,kd_delta);
}
}
}
}
const kd_base=kd_errorSquared(kd_s,kd_s.v,0);
let kd_residual=kd_base;
if((kd_s.graph&&(kd_base>0.0000000000000001))){
kd_residual=kd_refine(kd_s,kd_base);
}
for(const kd_x of kd_s.v){
kd_require(kd_env.Number.isFinite(kd_m.fround(kd_x)),"contact overflow");
}
kd_velocity.set(kd_s.v);
return ({baseline:kd_m.sqrt(kd_base),residual:kd_m.sqrt(kd_residual),learned:(kd_residual<kd_base),});
}
