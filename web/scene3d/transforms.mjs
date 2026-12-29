// Compiled from web/scene3d/browser/transforms.kd. Rebuild with kuda run cmd/browser.
export {kd_Identity as mat4Identity};
export {kd_Multiply as mat4Mul};
export {kd_Model as packModelTRS};
export {kd_LookAt as packLookAt};
export {kd_Perspective as packPerspectiveZO};
export {kd_Orthographic as packOrthoZO};
function kd_Identity(kd_out){
kd_out.fill(0);
{const $start=0,$end=4;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_out[(kd_i*5)]=1;
}
}
return kd_out;
}
function kd_Multiply(kd_a,kd_b,kd_out){
{const $start=0,$end=4;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_col=$start;kd_col<$end;kd_col++){
const kd_at=(kd_col*4);
const kd_x=kd_b[kd_at];
const kd_y=kd_b[(kd_at+1)];
const kd_z=kd_b[(kd_at+2)];
const kd_w=kd_b[(kd_at+3)];
{const $start=0,$end=4;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_row=$start;kd_row<$end;kd_row++){
kd_out[(kd_at+kd_row)]=((((kd_a[kd_row]*kd_x)+(kd_a[(kd_row+4)]*kd_y))+(kd_a[(kd_row+8)]*kd_z))+(kd_a[(kd_row+12)]*kd_w));
}
}
}
}
return kd_out;
}
function kd_Model(kd_pos,kd_rot,kd_scale,kd_out,kd_base){
let kd_offset=kd_base;
if(((typeof kd_base)==="undefined")){
kd_offset=0;
}
const kd_math=globalThis.Math;
const kd_sx=kd_scale[0];
const kd_sy=kd_scale[1];
const kd_sz=kd_scale[2];
const kd_cx=kd_math.cos(kd_rot[0]);
const kd_cy=kd_math.cos(kd_rot[1]);
const kd_cz=kd_math.cos(kd_rot[2]);
const kd_sxr=kd_math.sin(kd_rot[0]);
const kd_syr=kd_math.sin(kd_rot[1]);
const kd_szr=kd_math.sin(kd_rot[2]);
kd_out[kd_offset]=((((kd_cy*kd_cz)+((kd_syr*kd_sxr)*kd_szr)))*kd_sx);
kd_out[(kd_offset+1)]=(((kd_cx*kd_szr))*kd_sx);
kd_out[(kd_offset+2)]=(((((-kd_syr)*kd_cz)+((kd_cy*kd_sxr)*kd_szr)))*kd_sx);
kd_out[(kd_offset+3)]=0;
kd_out[(kd_offset+4)]=(((((kd_syr*kd_sxr)*kd_cz)-(kd_cy*kd_szr)))*kd_sy);
kd_out[(kd_offset+5)]=(((kd_cx*kd_cz))*kd_sy);
kd_out[(kd_offset+6)]=(((((kd_cy*kd_sxr)*kd_cz)+(kd_syr*kd_szr)))*kd_sy);
kd_out[(kd_offset+7)]=0;
kd_out[(kd_offset+8)]=(((kd_syr*kd_cx))*kd_sz);
kd_out[(kd_offset+9)]=(((-kd_sxr))*kd_sz);
kd_out[(kd_offset+10)]=(((kd_cy*kd_cx))*kd_sz);
kd_out[(kd_offset+11)]=0;
kd_out[(kd_offset+12)]=kd_pos[0];
kd_out[(kd_offset+13)]=kd_pos[1];
kd_out[(kd_offset+14)]=kd_pos[2];
kd_out[(kd_offset+15)]=1;
return kd_out;
}
function kd_LookAt(kd_eye,kd_target,kd_out){
const kd_env=globalThis;
const kd_math=kd_env.Math;
let kd_fx=(kd_target[0]-kd_eye[0]);
let kd_fy=(kd_target[1]-kd_eye[1]);
let kd_fz=(kd_target[2]-kd_eye[2]);
const kd_length=kd_math.hypot(kd_fx,kd_fy,kd_fz);
if(((!kd_env.Number.isFinite(kd_length))||(kd_length<0.000001))){
kd_fx=0;
kd_fy=0;
kd_fz=(-1);
}
else {
kd_fx/=kd_length;
kd_fy/=kd_length;
kd_fz/=kd_length;
}
let kd_upY=1;
let kd_upZ=0;
if((kd_math.abs(kd_fy)>0.98)){
kd_upY=0;
kd_upZ=1;
}
let kd_rx=((kd_fy*kd_upZ)-(kd_fz*kd_upY));
let kd_ry=((kd_fz*0)-(kd_fx*kd_upZ));
let kd_rz=((kd_fx*kd_upY)-(kd_fy*0));
const kd_rightLength=kd_math.hypot(kd_rx,kd_ry,kd_rz);
kd_rx/=kd_rightLength;
kd_ry/=kd_rightLength;
kd_rz/=kd_rightLength;
const kd_ux=((kd_ry*kd_fz)-(kd_rz*kd_fy));
const kd_uy=((kd_rz*kd_fx)-(kd_rx*kd_fz));
const kd_uz=((kd_rx*kd_fy)-(kd_ry*kd_fx));
kd_out[0]=kd_rx;
kd_out[1]=kd_ux;
kd_out[2]=(-kd_fx);
kd_out[3]=0;
kd_out[4]=kd_ry;
kd_out[5]=kd_uy;
kd_out[6]=(-kd_fy);
kd_out[7]=0;
kd_out[8]=kd_rz;
kd_out[9]=kd_uz;
kd_out[10]=(-kd_fz);
kd_out[11]=0;
kd_out[12]=(-((((kd_rx*kd_eye[0])+(kd_ry*kd_eye[1]))+(kd_rz*kd_eye[2]))));
kd_out[13]=(-((((kd_ux*kd_eye[0])+(kd_uy*kd_eye[1]))+(kd_uz*kd_eye[2]))));
kd_out[14]=(((kd_fx*kd_eye[0])+(kd_fy*kd_eye[1]))+(kd_fz*kd_eye[2]));
kd_out[15]=1;
return ({right:[kd_rx,kd_ry,kd_rz],up:[kd_ux,kd_uy,kd_uz],});
}
function kd_finiteF32(kd_value){
const kd_env=globalThis;
return kd_env.Number.isFinite(kd_env.Math.fround(kd_value));
}
function kd_Perspective(kd_fov,kd_aspect,kd_near,kd_far,kd_out){
const kd_env=globalThis;
const kd_math=kd_env.Math;
const kd_number=kd_env.Number;
if(!(((((((kd_number.isFinite(kd_fov)&&(kd_fov>=1))&&(kd_fov<179))&&kd_number.isFinite(kd_near))&&kd_number.isFinite(kd_far))&&(kd_near>=0.0001))&&(kd_far>kd_near)))){
((e)=>{throw e})(new (kd_env.RangeError)("Invalid perspective camera parameters"));
}
const kd_f=(1/kd_math.tan(((kd_fov*kd_math.PI)/360)));
const kd_nf=(1/((kd_near-kd_far)));
const kd_p0=(kd_f/kd_math.max(kd_aspect,0.01));
const kd_p10=(kd_far*kd_nf);
const kd_p14=((kd_far*kd_near)*kd_nf);
if(!((((kd_finiteF32(kd_p0)&&kd_finiteF32(kd_f))&&kd_finiteF32(kd_p10))&&kd_finiteF32(kd_p14)))){
((e)=>{throw e})(new (kd_env.RangeError)("Perspective camera projection overflow"));
}
kd_out.fill(0);
kd_out[0]=kd_p0;
kd_out[5]=kd_f;
kd_out[10]=kd_p10;
kd_out[11]=(-1);
kd_out[14]=kd_p14;
return kd_out;
}
function kd_Orthographic(kd_left,kd_right,kd_bottom,kd_top,kd_near,kd_far,kd_out){
kd_out.fill(0);
kd_out[0]=(2/((kd_right-kd_left)));
kd_out[5]=(2/((kd_top-kd_bottom)));
kd_out[10]=(1/((kd_near-kd_far)));
kd_out[12]=(((kd_left+kd_right))/((kd_left-kd_right)));
kd_out[13]=(((kd_bottom+kd_top))/((kd_bottom-kd_top)));
kd_out[14]=(kd_near/((kd_near-kd_far)));
kd_out[15]=1;
return kd_out;
}
