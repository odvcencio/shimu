// Compiled from web/scene3d/browser/environment.kd. Rebuild with kuda run cmd/browser.
export {kd_BrdfLut as generateProceduralBrdfLut};
export {kd_StageCubeMip as generateProceduralStageCubeMip};
const kd_Samples=32;
const kd_MaxHalf=31743;
const kd_Mantissa=8388608;
function kd_half(kd_view,kd_value){
const kd_math=globalThis.Math;
kd_view.setFloat32(0,kd_value,true);
const kd_bits=kd_view.getUint32(0,true);
const kd_sign=(kd_math.floor((kd_bits/2147483648))*32768);
const kd_exponent=((kd_math.floor((kd_bits/kd_Mantissa))%256)-112);
const kd_fraction=(kd_bits%kd_Mantissa);
if((kd_exponent<=0)){
if((kd_exponent<(-10))){
return kd_sign;
}
const kd_shifted=kd_math.floor((((kd_fraction+kd_Mantissa))/kd_math.pow(2,(1-kd_exponent))));
return (kd_sign+kd_math.floor((((kd_shifted+4096))/8192)));
}
if((kd_exponent>=31)){
return (kd_sign+kd_MaxHalf);
}
const kd_lowBit=(kd_math.floor((kd_fraction/8192))%2);
const kd_rounded=kd_math.floor(((((kd_fraction+4095)+kd_lowBit))/8192));
return (kd_sign+kd_math.min(kd_MaxHalf,((kd_exponent*1024)+kd_rounded)));
}
function kd_radicalInverse(kd_index){
const kd_math=globalThis.Math;
let kd_remaining=kd_index;
let kd_weight=0.5;
let kd_result=0;
while((kd_remaining>0)){
kd_result+=((kd_remaining%2)*kd_weight);
kd_weight*=0.5;
kd_remaining=kd_math.floor((kd_remaining/2));
}
return kd_result;
}
function kd_BrdfLut(kd_side){
const kd_env=globalThis;
const kd_math=kd_env.Math;
let kd_size=kd_side;
if(((typeof kd_size)==="undefined")){
kd_size=32;
}
const kd_view=new (kd_env.DataView)(new (kd_env.ArrayBuffer)(4));
const kd_data=new (kd_env.Uint16Array)(((kd_size*kd_size)*2));
const kd_samples=new (kd_env.Float64Array)(kd_Samples);
{const $start=0,$end=kd_Samples;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_index=$start;kd_index<$end;kd_index++){
kd_samples[kd_index]=kd_radicalInverse(kd_index);
}
}
{const $start=0,$end=kd_size;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_y=$start;kd_y<$end;kd_y++){
const kd_rough=kd_math.max((((kd_y+0.5))/kd_size),0.04);
const kd_a=(kd_rough*kd_rough);
const kd_k=(kd_a*0.5);
{const $start=0,$end=kd_size;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_x=$start;kd_x<$end;kd_x++){
const kd_ndv=kd_math.max((((kd_x+0.5))/kd_size),0.001);
const kd_vx=kd_math.sqrt(kd_math.max((1-(kd_ndv*kd_ndv)),0));
let kd_scale=0;
let kd_bias=0;
{const $start=0,$end=kd_Samples;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_xi1=(((kd_i+0.5))/kd_Samples);
const kd_xi2=kd_samples[kd_i];
const kd_phi=((2*kd_math.PI)*kd_xi1);
const kd_hz=kd_math.sqrt((((1-kd_xi2))/((1+((((kd_a*kd_a)-1))*kd_xi2)))));
const kd_hx=(kd_math.cos(kd_phi)*kd_math.sqrt(kd_math.max((1-(kd_hz*kd_hz)),0)));
const kd_vdh=kd_math.max(((kd_vx*kd_hx)+(kd_ndv*kd_hz)),0);
const kd_lz=(((2*kd_vdh)*kd_hz)-kd_ndv);
if((kd_lz>0)){
const kd_g1=(kd_ndv/(((kd_ndv*((1-kd_k)))+kd_k)));
const kd_g2=(kd_lz/(((kd_lz*((1-kd_k)))+kd_k)));
const kd_visibility=(((kd_g1*kd_g2)*kd_vdh)/kd_math.max((kd_hz*kd_ndv),0.00001));
const kd_fresnel=kd_math.pow((1-kd_vdh),5);
kd_scale+=(((1-kd_fresnel))*kd_visibility);
kd_bias+=(kd_fresnel*kd_visibility);
}
}
}
const kd_at=((((kd_y*kd_size)+kd_x))*2);
kd_data[kd_at]=kd_half(kd_view,kd_math.min(kd_math.max((kd_scale/kd_Samples),0),1));
kd_data[(kd_at+1)]=kd_half(kd_view,kd_math.min(kd_math.max((kd_bias/kd_Samples),0),1));
}
}
}
}
return new (kd_env.Uint8Array)(kd_data.buffer);
}
function kd_radiance(kd_dx,kd_dy,kd_dz,kd_blur){
const kd_math=globalThis.Math;
const kd_length=kd_math.hypot(kd_dx,kd_dy,kd_dz);
const kd_x=(kd_dx/kd_length);
const kd_y=(kd_dy/kd_length);
const kd_z=(kd_dz/kd_length);
const kd_skyT=kd_math.max(0,kd_math.min(1,((kd_y*0.5)+0.5)));
const kd_floorGlow=kd_math.pow(kd_math.max(0,(-kd_y)),1.4);
let kd_r=(((0.08*((1-kd_skyT)))+(0.14*kd_skyT))+(0.85*kd_floorGlow));
let kd_g=(((0.06*((1-kd_skyT)))+(0.22*kd_skyT))+(0.26*kd_floorGlow));
let kd_b=(((0.10*((1-kd_skyT)))+(0.42*kd_skyT))+(0.06*kd_floorGlow));
const kd_keyDot=kd_math.max(0,(((kd_x*0.36)+(kd_y*0.58))+(kd_z*0.73)));
const kd_keyExp=((18*((1-(kd_blur*0.82))))+2);
const kd_keyLobe=(kd_math.pow(kd_keyDot,kd_keyExp)*((1.85-(kd_blur*0.85))));
kd_r+=kd_keyLobe;
kd_g+=(kd_keyLobe*0.74);
kd_b+=(kd_keyLobe*0.46);
const kd_rimDot=kd_math.max(0,((((-kd_x)*0.74)+(kd_y*0.38))-(kd_z*0.55)));
const kd_rimExp=((12*((1-(kd_blur*0.78))))+2);
const kd_rimLobe=(kd_math.pow(kd_rimDot,kd_rimExp)*((0.95-(kd_blur*0.4))));
kd_r+=(kd_rimLobe*0.26);
kd_g+=(kd_rimLobe*0.58);
kd_b+=(kd_rimLobe*0.96);
const kd_arch=(kd_math.pow(kd_math.max(0,(-kd_z)),3)*kd_math.exp((((-kd_y)*kd_y)*6)));
kd_r+=(kd_arch*1.15);
kd_g+=(kd_arch*0.34);
kd_b+=(kd_arch*0.08);
return [kd_r,kd_g,kd_b];
}
function kd_sample(kd_face,kd_u,kd_v,kd_blur){
if((kd_face===0)){
return kd_radiance(1,(-kd_v),(-kd_u),kd_blur);
}
if((kd_face===1)){
return kd_radiance((-1),(-kd_v),kd_u,kd_blur);
}
if((kd_face===2)){
return kd_radiance(kd_u,1,kd_v,kd_blur);
}
if((kd_face===3)){
return kd_radiance(kd_u,(-1),(-kd_v),kd_blur);
}
if((kd_face===4)){
return kd_radiance(kd_u,(-kd_v),1,kd_blur);
}
return kd_radiance((-kd_u),(-kd_v),(-1),kd_blur);
}
function kd_StageCubeMip(kd_side,kd_amount){
const kd_env=globalThis;
let kd_size=kd_side;
let kd_blur=kd_amount;
if(((typeof kd_size)==="undefined")){
kd_size=16;
}
if(((typeof kd_blur)==="undefined")){
kd_blur=0;
}
const kd_view=new (kd_env.DataView)(new (kd_env.ArrayBuffer)(4));
const kd_data=new (kd_env.Uint16Array)((((kd_size*kd_size)*6)*4));
const kd_opaque=kd_half(kd_view,1);
let kd_at=0;
{const $start=0,$end=6;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_face=$start;kd_face<$end;kd_face++){
{const $start=0,$end=kd_size;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_y=$start;kd_y<$end;kd_y++){
const kd_v=(((2*((kd_y+0.5)))/kd_size)-1);
{const $start=0,$end=kd_size;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_x=$start;kd_x<$end;kd_x++){
const kd_u=(((2*((kd_x+0.5)))/kd_size)-1);
const kd_color=kd_sample(kd_face,kd_u,kd_v,kd_blur);
kd_data[kd_at]=kd_half(kd_view,kd_color[0]);
kd_data[(kd_at+1)]=kd_half(kd_view,kd_color[1]);
kd_data[(kd_at+2)]=kd_half(kd_view,kd_color[2]);
kd_data[(kd_at+3)]=kd_opaque;
kd_at+=4;
}
}
}
}
}
}
return new (kd_env.Uint8Array)(kd_data.buffer);
}
