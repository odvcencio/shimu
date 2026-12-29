// Compiled from web/client/browser/stage.kd. Rebuild with kuda run cmd/browser.
import * as kd_arena from "./wasm_arena.mjs";
export {kd_Layout as layout};
export {kd_Begin as begin};
export {kd_Finish as finish};
export {kd_Camera as camera};
export {kd_Model as model};
export {kd_Uniforms as uniforms};
export {kd_Ribbon as ribbon};
export {kd_Morph as morph};
export {kd_Light as light};
export {kd_Burst as burst};
export {kd_Decal as decal};
export {kd_PostFx as postfx};
export {kd_Atmosphere as atmosphere};
export {kd_AppendModel as appendModel};
export {kd_PatchPostFx as patchPostFx};
export {kd_PatchAtmosphere as patchAtmosphere};
const kd_STAGE_MAGIC=827609931;
const kd_STAGE_VERSION=1;
const kd_STAGE_HEADER_SIZE=16;
const kd_COMMAND_HEADER_SIZE=4;
const kd_KIND_CAMERA=1;
const kd_KIND_MODEL=2;
const kd_KIND_LIGHT=3;
const kd_KIND_UNIFORMS=4;
const kd_KIND_RIBBON=5;
const kd_KIND_BURST=6;
const kd_KIND_DECAL=7;
const kd_KIND_POSTFX=8;
const kd_KIND_MORPH=9;
const kd_KIND_ATMOSPHERE=10;
const kd_CAMERA_SIZE=36;
const kd_MODEL_SIZE=84;
const kd_LIGHT_SIZE=56;
const kd_UNIFORMS_BASE=8;
const kd_RIBBON_BASE=28;
const kd_BURST_SIZE=88;
const kd_DECAL_SIZE=28;
const kd_POSTFX_SIZE=24;
const kd_MORPH_BASE=12;
const kd_MORPH_MAX_WEIGHTS=8;
const kd_ATMOSPHERE_SIZE=40;
const kd_MaxCount=65535;
const kd_MaxPayload=65535;
function kd_Layout(){
return ({STAGE_MAGIC:kd_STAGE_MAGIC,STAGE_VERSION:kd_STAGE_VERSION,STAGE_HEADER_SIZE:kd_STAGE_HEADER_SIZE,COMMAND_HEADER_SIZE:kd_COMMAND_HEADER_SIZE,KIND_CAMERA:kd_KIND_CAMERA,KIND_MODEL:kd_KIND_MODEL,KIND_LIGHT:kd_KIND_LIGHT,KIND_UNIFORMS:kd_KIND_UNIFORMS,KIND_RIBBON:kd_KIND_RIBBON,KIND_BURST:kd_KIND_BURST,KIND_DECAL:kd_KIND_DECAL,KIND_POSTFX:kd_KIND_POSTFX,KIND_MORPH:kd_KIND_MORPH,KIND_ATMOSPHERE:kd_KIND_ATMOSPHERE,CAMERA_SIZE:kd_CAMERA_SIZE,MODEL_SIZE:kd_MODEL_SIZE,LIGHT_SIZE:kd_LIGHT_SIZE,UNIFORMS_BASE:kd_UNIFORMS_BASE,RIBBON_BASE:kd_RIBBON_BASE,BURST_SIZE:kd_BURST_SIZE,DECAL_SIZE:kd_DECAL_SIZE,POSTFX_SIZE:kd_POSTFX_SIZE,MORPH_BASE:kd_MORPH_BASE,MORPH_MAX_WEIGHTS:kd_MORPH_MAX_WEIGHTS,ATMOSPHERE_SIZE:kd_ATMOSPHERE_SIZE,});
}
function kd_absent(kd_value){
return ((typeof kd_value)==="undefined");
}
function kd_fallback(kd_value,kd_other){
if((kd_absent(kd_value)||(kd_value===null))){
return kd_other;
}
return kd_value;
}
function kd_finite(kd_value){
const kd_env=globalThis;
return (kd_env.Number.isFinite(kd_value)&&kd_env.Number.isFinite(kd_env.Math.fround(kd_value)));
}
function kd_vector(kd_values,kd_count){
if(!((((kd_values&&globalThis.Number.isSafeInteger(kd_count))&&(kd_count>=0))&&(kd_values.length>=kd_count)))){
return false;
}
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if((!kd_finite(kd_values[kd_i]))){
return false;
}
}
}
return true;
}
function kd_put(kd_view,kd_at,kd_values,kd_count){
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_view.setFloat32((kd_at+(4*kd_i)),kd_values[kd_i],true);
}
}
}
function kd_hash(kd_key){
if((kd_absent(kd_key)||(kd_key===null))){
return 0;
}
if(((typeof kd_key)==="number")){
return kd_key;
}
if((((typeof kd_key)==="string")&&(kd_key.length>0))){
{const $start=0,$end=kd_key.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_digit=kd_key.charCodeAt(kd_i);
if(((kd_digit<48)||(kd_digit>57))){
return kd_arena.hashName(kd_key);
}
}
}
return globalThis.Number(kd_key);
}
return kd_arena.hashName(kd_key);
}
function kd_identifier(kd_item){
return kd_hash(kd_fallback(kd_item.idHash,kd_fallback(kd_item.id_hash,kd_item.id)));
}
function kd_flag(kd_value){
if(((kd_value===true)||(kd_value===1))){
return 1;
}
if(((((kd_value===false)||(kd_value===0))||(kd_value===null))||kd_absent(kd_value))){
return 0;
}
return (-1);
}
function kd_reject(kd_writer){
kd_writer._failed=true;
return false;
}
function kd_Begin(kd_writer,kd_tick){
kd_writer._tick=kd_tick;
kd_writer._opCount=0;
kd_writer._pos=0;
const kd_view=kd_writer._dv;
if(!((kd_view&&(kd_writer._cap>=kd_STAGE_HEADER_SIZE)))){
return kd_reject(kd_writer);
}
kd_view.setUint32(0,kd_STAGE_MAGIC,true);
kd_view.setUint16(4,kd_STAGE_VERSION,true);
kd_view.setUint16(6,0,true);
kd_view.setUint32(8,kd_tick,true);
kd_view.setUint32(12,0,true);
kd_writer._pos=kd_STAGE_HEADER_SIZE;
kd_writer._failed=false;
return true;
}
function kd_command(kd_view,kd_off,kd_kind,kd_size){
kd_view.setUint8(kd_off,kd_kind);
kd_view.setUint8((kd_off+1),0);
kd_view.setUint16((kd_off+2),kd_size,true);
}
function kd_reserve(kd_writer,kd_kind,kd_size){
const kd_at=kd_writer._pos;
const kd_end=((kd_at+kd_COMMAND_HEADER_SIZE)+kd_size);
if(!((((((((!kd_writer._failed)&&(kd_writer._opCount<kd_MaxCount))&&(kd_size>=0))&&(kd_size<=kd_MaxPayload))&&((kd_size%4)===0))&&(kd_at>=kd_STAGE_HEADER_SIZE))&&(kd_end<=kd_writer._cap)))){
kd_writer._failed=true;
return (-1);
}
kd_command(kd_writer._dv,kd_at,kd_kind,kd_size);
kd_writer._pos=kd_end;
kd_writer._opCount+=1;
return (kd_at+kd_COMMAND_HEADER_SIZE);
}
function kd_Finish(kd_writer){
if(!(((((!kd_writer._failed)&&kd_writer._dv)&&(kd_writer._pos>=kd_STAGE_HEADER_SIZE))&&(kd_writer._pos<=kd_writer._cap)))){
return 0;
}
kd_writer._dv.setUint32(8,kd_writer._tick,true);
kd_writer._dv.setUint16(12,kd_writer._opCount,true);
return kd_writer._pos;
}
function kd_Camera(kd_writer,kd_camera){
if(!(((((!kd_writer._failed)&&kd_camera)&&kd_vector(kd_camera.pos,3))&&kd_vector(kd_camera.target,3)))){
return kd_reject(kd_writer);
}
const kd_dx=(kd_camera.target[0]-kd_camera.pos[0]);
const kd_dy=(kd_camera.target[1]-kd_camera.pos[1]);
const kd_dz=(kd_camera.target[2]-kd_camera.pos[2]);
if(!((((((((kd_finite(kd_camera.fov)&&kd_finite(kd_camera.near))&&kd_finite(kd_camera.far))&&(kd_camera.fov>=1))&&(kd_camera.fov<179))&&(kd_camera.near>=0.0001))&&(kd_camera.far>kd_camera.near))&&(globalThis.Math.hypot(kd_dx,kd_dy,kd_dz)>0.000001)))){
return kd_reject(kd_writer);
}
const kd_p=kd_reserve(kd_writer,kd_KIND_CAMERA,kd_CAMERA_SIZE);
if(!((kd_p>=0))){
return false;
}
const kd_view=kd_writer._dv;
kd_put(kd_view,kd_p,kd_camera.pos,3);
kd_put(kd_view,(kd_p+12),kd_camera.target,3);
kd_view.setFloat32((kd_p+24),kd_camera.fov,true);
kd_view.setFloat32((kd_p+28),kd_camera.near,true);
kd_view.setFloat32((kd_p+32),kd_camera.far,true);
return true;
}
function kd_component(kd_values,kd_index,kd_defaultValue){
if((!kd_values)){
return kd_defaultValue;
}
return kd_values[kd_index];
}
function kd_writeModel(kd_view,kd_off,kd_model){
if(!(kd_model)){
return false;
}
let kd_visible=1;
if((!kd_absent(kd_model.visible))){
kd_visible=kd_flag(kd_model.visible);
}
const kd_loopA=kd_flag(kd_fallback(kd_model.loopA,kd_model.loop_a));
const kd_loopB=kd_flag(kd_fallback(kd_model.loopB,kd_model.loop_b));
if(!((((kd_visible>=0)&&(kd_loopA>=0))&&(kd_loopB>=0)))){
return false;
}
const kd_px=kd_component(kd_model.pos,0,0);
const kd_py=kd_component(kd_model.pos,1,0);
const kd_pz=kd_component(kd_model.pos,2,0);
const kd_rx=kd_component(kd_model.rot,0,0);
const kd_ry=kd_component(kd_model.rot,1,0);
const kd_rz=kd_component(kd_model.rot,2,0);
const kd_sx=kd_component(kd_model.scale,0,1);
const kd_sy=kd_component(kd_model.scale,1,1);
const kd_sz=kd_component(kd_model.scale,2,1);
let kd_opacity=1;
if((!kd_absent(kd_model.opacity))){
kd_opacity=kd_model.opacity;
}
const kd_clipA=kd_fallback(kd_model.clipA,kd_fallback(kd_model.clip_a,0));
const kd_clipB=kd_fallback(kd_model.clipB,kd_fallback(kd_model.clip_b,0));
const kd_timeA=kd_fallback(kd_model.timeA,kd_fallback(kd_model.time_a,0));
const kd_timeB=kd_fallback(kd_model.timeB,kd_fallback(kd_model.time_b,0));
const kd_blend=kd_fallback(kd_model.blend,0);
const kd_hitstopX=kd_fallback(kd_model.hitstopX,kd_fallback(kd_model.hitstop_x,0));
if(!(((((((((kd_finite(kd_px)&&kd_finite(kd_py))&&kd_finite(kd_pz))&&kd_finite(kd_rx))&&kd_finite(kd_ry))&&kd_finite(kd_rz))&&kd_finite(kd_sx))&&kd_finite(kd_sy))&&kd_finite(kd_sz)))){
return false;
}
if(!(((((kd_finite(kd_opacity)&&kd_finite(kd_timeA))&&kd_finite(kd_timeB))&&kd_finite(kd_blend))&&kd_finite(kd_hitstopX)))){
return false;
}
const kd_idHash=kd_identifier(kd_model);
kd_command(kd_view,kd_off,kd_KIND_MODEL,kd_MODEL_SIZE);
const kd_p=(kd_off+kd_COMMAND_HEADER_SIZE);
kd_view.setUint32(kd_p,kd_idHash,true);
kd_view.setUint32((kd_p+4),kd_visible,true);
kd_view.setFloat32((kd_p+8),kd_px,true);
kd_view.setFloat32((kd_p+12),kd_py,true);
kd_view.setFloat32((kd_p+16),kd_pz,true);
kd_view.setFloat32((kd_p+20),kd_rx,true);
kd_view.setFloat32((kd_p+24),kd_ry,true);
kd_view.setFloat32((kd_p+28),kd_rz,true);
kd_view.setFloat32((kd_p+32),kd_sx,true);
kd_view.setFloat32((kd_p+36),kd_sy,true);
kd_view.setFloat32((kd_p+40),kd_sz,true);
kd_view.setFloat32((kd_p+44),kd_opacity,true);
kd_view.setUint32((kd_p+48),kd_clipA,true);
kd_view.setFloat32((kd_p+52),kd_timeA,true);
kd_view.setUint32((kd_p+56),kd_loopA,true);
kd_view.setUint32((kd_p+60),kd_clipB,true);
kd_view.setFloat32((kd_p+64),kd_timeB,true);
kd_view.setUint32((kd_p+68),kd_loopB,true);
kd_view.setFloat32((kd_p+72),kd_blend,true);
kd_view.setFloat32((kd_p+76),kd_hitstopX,true);
kd_view.setUint32((kd_p+80),0,true);
return true;
}
function kd_Model(kd_writer,kd_item){
const kd_size=(kd_COMMAND_HEADER_SIZE+kd_MODEL_SIZE);
if(!(((((!kd_writer._failed)&&(kd_writer._opCount<kd_MaxCount))&&((kd_writer._cap-kd_writer._pos)>=kd_size))&&kd_writeModel(kd_writer._dv,kd_writer._pos,kd_item)))){
return kd_reject(kd_writer);
}
kd_writer._pos+=kd_size;
kd_writer._opCount+=1;
return true;
}
function kd_Uniforms(kd_writer,kd_kind,kd_id,kd_values){
if(!(((((((!kd_writer._failed)&&globalThis.Number.isInteger(kd_kind))&&(kd_kind>=0))&&(kd_kind<=1))&&kd_values)&&(kd_values.length>0)))){
return kd_reject(kd_writer);
}
const kd_size=(kd_UNIFORMS_BASE+(4*kd_values.length));
if(!(((kd_size<=kd_MaxPayload)&&kd_vector(kd_values,kd_values.length)))){
return kd_reject(kd_writer);
}
const kd_p=kd_reserve(kd_writer,kd_KIND_UNIFORMS,kd_size);
if(!((kd_p>=0))){
return false;
}
kd_writer._dv.setUint32(kd_p,kd_kind,true);
kd_writer._dv.setUint32((kd_p+4),kd_hash(kd_id),true);
kd_put(kd_writer._dv,(kd_p+kd_UNIFORMS_BASE),kd_values,kd_values.length);
return true;
}
function kd_Ribbon(kd_writer,kd_id,kd_width,kd_rgba,kd_points){
if(!((((((!kd_writer._failed)&&kd_points)&&((kd_points.length%3)===0))&&kd_finite(kd_width))&&kd_vector(kd_rgba,4)))){
return kd_reject(kd_writer);
}
const kd_size=(kd_RIBBON_BASE+(4*kd_points.length));
if(!(((kd_size<=kd_MaxPayload)&&kd_vector(kd_points,kd_points.length)))){
return kd_reject(kd_writer);
}
const kd_p=kd_reserve(kd_writer,kd_KIND_RIBBON,kd_size);
if(!((kd_p>=0))){
return false;
}
const kd_view=kd_writer._dv;
kd_view.setUint32(kd_p,kd_hash(kd_id),true);
kd_view.setFloat32((kd_p+4),kd_width,true);
kd_put(kd_view,(kd_p+8),kd_rgba,4);
kd_view.setUint32((kd_p+24),(kd_points.length/3),true);
kd_put(kd_view,(kd_p+kd_RIBBON_BASE),kd_points,kd_points.length);
return true;
}
function kd_Morph(kd_writer,kd_id,kd_dissolve,kd_weights){
if(!((((((!kd_writer._failed)&&kd_weights)&&(kd_weights.length<=kd_MORPH_MAX_WEIGHTS))&&kd_finite(kd_dissolve))&&kd_vector(kd_weights,kd_weights.length)))){
return kd_reject(kd_writer);
}
const kd_p=kd_reserve(kd_writer,kd_KIND_MORPH,(kd_MORPH_BASE+(4*kd_weights.length)));
if(!((kd_p>=0))){
return false;
}
const kd_view=kd_writer._dv;
kd_view.setUint32(kd_p,kd_hash(kd_id),true);
kd_view.setFloat32((kd_p+4),kd_dissolve,true);
kd_view.setUint32((kd_p+8),kd_weights.length,true);
kd_put(kd_view,(kd_p+kd_MORPH_BASE),kd_weights,kd_weights.length);
return true;
}
function kd_Light(kd_writer,kd_item){
if(!(((!kd_writer._failed)&&kd_item))){
return kd_reject(kd_writer);
}
const kd_kind=kd_fallback(kd_item.kind,0);
const kd_pos=kd_item.pos;
const kd_dir=kd_item.dir;
const kd_rgb=kd_item.rgb;
const kd_intensity=kd_fallback(kd_item.intensity,0);
const kd_range=kd_fallback(kd_item.range,0);
const kd_cone=kd_fallback(kd_item.cone,0);
if(!(((((globalThis.Number.isInteger(kd_kind)&&(kd_kind>=0))&&(kd_kind<=2))&&kd_vector(kd_pos,3))&&kd_vector(kd_dir,3)))){
return kd_reject(kd_writer);
}
if(!(((kd_vector(kd_rgb,3)&&kd_finite(kd_intensity))&&kd_finite(kd_range)))){
return kd_reject(kd_writer);
}
if(!(kd_finite(kd_cone))){
return kd_reject(kd_writer);
}
const kd_p=kd_reserve(kd_writer,kd_KIND_LIGHT,kd_LIGHT_SIZE);
if(!((kd_p>=0))){
return false;
}
const kd_view=kd_writer._dv;
kd_view.setUint32(kd_p,kd_identifier(kd_item),true);
kd_view.setUint32((kd_p+4),kd_kind,true);
kd_put(kd_view,(kd_p+8),kd_pos,3);
kd_put(kd_view,(kd_p+20),kd_dir,3);
kd_put(kd_view,(kd_p+32),kd_rgb,3);
kd_view.setFloat32((kd_p+44),kd_intensity,true);
kd_view.setFloat32((kd_p+48),kd_range,true);
kd_view.setFloat32((kd_p+52),kd_cone,true);
return true;
}
function kd_Burst(kd_writer,kd_item){
if(!(((!kd_writer._failed)&&kd_item))){
return kd_reject(kd_writer);
}
const kd_kind=kd_fallback(kd_item.kind,0);
const kd_count=kd_fallback(kd_item.count,0);
const kd_additive=kd_flag(kd_item.additive);
const kd_pos=kd_item.pos;
const kd_wind=kd_item.wind;
const kd_col0=kd_item.col0;
const kd_col1=kd_item.col1;
const kd_radius=kd_fallback(kd_item.radius,0);
const kd_life=kd_fallback(kd_item.life,0);
const kd_scatter=kd_fallback(kd_item.scatter,0);
const kd_gravity=kd_fallback(kd_item.gravity,0);
const kd_orbit=kd_fallback(kd_item.orbit,0);
const kd_size0=kd_fallback(kd_item.size0,0);
const kd_size1=kd_fallback(kd_item.size1,0);
if(!((((((globalThis.Number.isInteger(kd_kind)&&(kd_kind>=0))&&(kd_kind<=3))&&(kd_additive>=0))&&kd_vector(kd_pos,3))&&kd_vector(kd_wind,3)))){
return kd_reject(kd_writer);
}
if(!(((kd_vector(kd_col0,3)&&kd_vector(kd_col1,3))&&kd_finite(kd_radius)))){
return kd_reject(kd_writer);
}
if(!(((kd_finite(kd_life)&&kd_finite(kd_scatter))&&kd_finite(kd_gravity)))){
return kd_reject(kd_writer);
}
if(!(((kd_finite(kd_orbit)&&kd_finite(kd_size0))&&kd_finite(kd_size1)))){
return kd_reject(kd_writer);
}
const kd_p=kd_reserve(kd_writer,kd_KIND_BURST,kd_BURST_SIZE);
if(!((kd_p>=0))){
return false;
}
const kd_view=kd_writer._dv;
kd_view.setUint32(kd_p,kd_kind,true);
kd_view.setUint32((kd_p+4),kd_count,true);
kd_view.setUint32((kd_p+8),kd_additive,true);
kd_put(kd_view,(kd_p+12),kd_pos,3);
kd_view.setFloat32((kd_p+24),kd_radius,true);
kd_view.setFloat32((kd_p+28),kd_life,true);
kd_view.setFloat32((kd_p+32),kd_scatter,true);
kd_put(kd_view,(kd_p+36),kd_wind,3);
kd_view.setFloat32((kd_p+48),kd_gravity,true);
kd_view.setFloat32((kd_p+52),kd_orbit,true);
kd_view.setFloat32((kd_p+56),kd_size0,true);
kd_view.setFloat32((kd_p+60),kd_size1,true);
kd_put(kd_view,(kd_p+64),kd_col0,3);
kd_put(kd_view,(kd_p+76),kd_col1,3);
return true;
}
function kd_Decal(kd_writer,kd_item){
if(!(((!kd_writer._failed)&&kd_item))){
return kd_reject(kd_writer);
}
const kd_frame=kd_fallback(kd_item.frame,0);
const kd_x=kd_fallback(kd_item.x,0);
const kd_y=kd_fallback(kd_item.y,0);
const kd_z=kd_fallback(kd_item.z,0);
const kd_size=kd_fallback(kd_item.size,0);
const kd_rot=kd_fallback(kd_item.rot,0);
const kd_opacity=kd_fallback(kd_item.opacity,0);
if(!(((kd_finite(kd_x)&&kd_finite(kd_y))&&kd_finite(kd_z)))){
return kd_reject(kd_writer);
}
if(!(((kd_finite(kd_size)&&kd_finite(kd_rot))&&kd_finite(kd_opacity)))){
return kd_reject(kd_writer);
}
const kd_p=kd_reserve(kd_writer,kd_KIND_DECAL,kd_DECAL_SIZE);
if(!((kd_p>=0))){
return false;
}
const kd_view=kd_writer._dv;
kd_view.setUint32(kd_p,kd_frame,true);
kd_view.setFloat32((kd_p+4),kd_x,true);
kd_view.setFloat32((kd_p+8),kd_y,true);
kd_view.setFloat32((kd_p+12),kd_z,true);
kd_view.setFloat32((kd_p+16),kd_size,true);
kd_view.setFloat32((kd_p+20),kd_rot,true);
kd_view.setFloat32((kd_p+24),kd_opacity,true);
return true;
}
function kd_PostFx(kd_writer,kd_item){
if(!(((!kd_writer._failed)&&kd_item))){
return kd_reject(kd_writer);
}
const kd_bloomThresh=kd_fallback(kd_fallback(kd_item.bloomThresh,kd_item.bloom_thresh),0);
const kd_bloomStrength=kd_fallback(kd_fallback(kd_item.bloomStrength,kd_item.bloom_strength),0);
const kd_exposure=kd_fallback(kd_item.exposure,1);
const kd_contrast=kd_fallback(kd_item.contrast,1);
const kd_saturation=kd_fallback(kd_item.saturation,1);
const kd_vignette=kd_fallback(kd_item.vignette,0);
if(!(((kd_finite(kd_bloomThresh)&&kd_finite(kd_bloomStrength))&&kd_finite(kd_exposure)))){
return kd_reject(kd_writer);
}
if(!(((kd_finite(kd_contrast)&&kd_finite(kd_saturation))&&kd_finite(kd_vignette)))){
return kd_reject(kd_writer);
}
const kd_p=kd_reserve(kd_writer,kd_KIND_POSTFX,kd_POSTFX_SIZE);
if(!((kd_p>=0))){
return false;
}
const kd_view=kd_writer._dv;
kd_view.setFloat32(kd_p,kd_bloomThresh,true);
kd_view.setFloat32((kd_p+4),kd_bloomStrength,true);
kd_view.setFloat32((kd_p+8),kd_exposure,true);
kd_view.setFloat32((kd_p+12),kd_contrast,true);
kd_view.setFloat32((kd_p+16),kd_saturation,true);
kd_view.setFloat32((kd_p+20),kd_vignette,true);
return true;
}
function kd_Atmosphere(kd_writer,kd_item){
if(!(((!kd_writer._failed)&&kd_item))){
return kd_reject(kd_writer);
}
const kd_ambientRgb=kd_fallback(kd_item.ambientRgb,kd_item.ambient_rgb);
const kd_envIntensity=kd_fallback(kd_fallback(kd_item.envIntensity,kd_item.env_intensity),0);
const kd_fogRgb=kd_fallback(kd_item.fogRgb,kd_item.fog_rgb);
const kd_fogDensity=kd_fallback(kd_fallback(kd_item.fogDensity,kd_item.fog_density),0);
const kd_fogHeightFalloff=kd_fallback(kd_fallback(kd_item.fogHeightFalloff,kd_item.fog_height_falloff),0);
const kd_fogStart=kd_fallback(kd_fallback(kd_item.fogStart,kd_item.fog_start),0);
if(!((((kd_vector(kd_ambientRgb,3)&&kd_finite(kd_envIntensity))&&(kd_envIntensity>=0))&&kd_vector(kd_fogRgb,3)))){
return kd_reject(kd_writer);
}
if(!((((((kd_finite(kd_fogDensity)&&(kd_fogDensity>=0))&&kd_finite(kd_fogHeightFalloff))&&(kd_fogHeightFalloff>=0))&&kd_finite(kd_fogStart))&&(kd_fogStart>=0)))){
return kd_reject(kd_writer);
}
const kd_p=kd_reserve(kd_writer,kd_KIND_ATMOSPHERE,kd_ATMOSPHERE_SIZE);
if(!((kd_p>=0))){
return false;
}
const kd_view=kd_writer._dv;
kd_put(kd_view,kd_p,kd_ambientRgb,3);
kd_view.setFloat32((kd_p+12),kd_envIntensity,true);
kd_put(kd_view,(kd_p+16),kd_fogRgb,3);
kd_view.setFloat32((kd_p+28),kd_fogDensity,true);
kd_view.setFloat32((kd_p+32),kd_fogHeightFalloff,true);
kd_view.setFloat32((kd_p+36),kd_fogStart,true);
return true;
}
function kd_validPayload(kd_view,kd_kind,kd_at,kd_size){
if((kd_kind===kd_KIND_UNIFORMS)){
return (kd_size>kd_UNIFORMS_BASE);
}
if((kd_kind===kd_KIND_RIBBON)){
return ((kd_size>=kd_RIBBON_BASE)&&(kd_size===(kd_RIBBON_BASE+(12*kd_view.getUint32((kd_at+24),true)))));
}
if((kd_kind===kd_KIND_MORPH)){
return (((kd_size>=kd_MORPH_BASE)&&(kd_size<=(kd_MORPH_BASE+(4*kd_MORPH_MAX_WEIGHTS))))&&(kd_size===(kd_MORPH_BASE+(4*kd_view.getUint32((kd_at+8),true)))));
}
if((kd_kind===kd_KIND_CAMERA)){
return (kd_size===kd_CAMERA_SIZE);
}
if((kd_kind===kd_KIND_MODEL)){
return (kd_size===kd_MODEL_SIZE);
}
if((kd_kind===kd_KIND_LIGHT)){
return (kd_size===kd_LIGHT_SIZE);
}
if((kd_kind===kd_KIND_BURST)){
return (kd_size===kd_BURST_SIZE);
}
if((kd_kind===kd_KIND_DECAL)){
return (kd_size===kd_DECAL_SIZE);
}
if((kd_kind===kd_KIND_POSTFX)){
return (kd_size===kd_POSTFX_SIZE);
}
if((kd_kind===kd_KIND_ATMOSPHERE)){
return (kd_size===kd_ATMOSPHERE_SIZE);
}
return false;
}
function kd_validate(kd_view,kd_size){
if(!(((globalThis.Number.isSafeInteger(kd_size)&&(kd_size>=kd_STAGE_HEADER_SIZE))&&(kd_size<=kd_view.byteLength)))){
return (-1);
}
if(!(((((kd_view.getUint32(0,true)===kd_STAGE_MAGIC)&&(kd_view.getUint16(4,true)===kd_STAGE_VERSION))&&(kd_view.getUint16(6,true)===0))&&(kd_view.getUint16(14,true)===0)))){
return (-1);
}
const kd_count=kd_view.getUint16(12,true);
let kd_at=kd_STAGE_HEADER_SIZE;
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if(!((((kd_at+kd_COMMAND_HEADER_SIZE)<=kd_size)&&(kd_view.getUint8((kd_at+1))===0)))){
return (-1);
}
const kd_kind=kd_view.getUint8(kd_at);
const kd_bytes=kd_view.getUint16((kd_at+2),true);
kd_at+=kd_COMMAND_HEADER_SIZE;
if(!(((((kd_at+kd_bytes)<=kd_size)&&((kd_bytes%4)===0))&&kd_validPayload(kd_view,kd_kind,kd_at,kd_bytes)))){
return (-1);
}
kd_at+=kd_bytes;
}
}
if(!((kd_at===kd_size))){
return (-1);
}
return kd_count;
}
function kd_AppendModel(kd_view,kd_size,kd_model){
const kd_count=kd_validate(kd_view,kd_size);
if(!(((kd_count>=0)&&(kd_count<kd_MaxCount)))){
return 0;
}
const kd_end=((kd_size+kd_COMMAND_HEADER_SIZE)+kd_MODEL_SIZE);
if(!(((kd_end<=kd_view.byteLength)&&kd_writeModel(kd_view,kd_size,kd_model)))){
return 0;
}
kd_view.setUint16(12,(kd_count+1),true);
return kd_end;
}
function kd_optionalNumber(kd_value,kd_unsigned){
return (kd_absent(kd_value)||((kd_finite(kd_value)&&(((!kd_unsigned)||(kd_value>=0))))));
}
function kd_patchNumber(kd_view,kd_at,kd_value){
if((!kd_absent(kd_value))){
kd_view.setFloat32(kd_at,kd_value,true);
}
}
function kd_PatchPostFx(kd_view,kd_size,kd_item){
const kd_count=kd_validate(kd_view,kd_size);
if(!((((kd_count>=0)&&kd_item)&&((typeof kd_item)==="object")))){
return false;
}
const kd_bloomThresh=kd_fallback(kd_item.bloomThresh,kd_item.bloom_thresh);
const kd_bloomStrength=kd_fallback(kd_item.bloomStrength,kd_item.bloom_strength);
const kd_exposure=kd_item.exposure;
const kd_contrast=kd_item.contrast;
const kd_saturation=kd_item.saturation;
const kd_vignette=kd_item.vignette;
if(!(((kd_optionalNumber(kd_bloomThresh,false)&&kd_optionalNumber(kd_bloomStrength,false))&&kd_optionalNumber(kd_exposure,false)))){
return false;
}
if(!(((kd_optionalNumber(kd_contrast,false)&&kd_optionalNumber(kd_saturation,false))&&kd_optionalNumber(kd_vignette,false)))){
return false;
}
let kd_at=kd_STAGE_HEADER_SIZE;
let kd_patched=false;
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_p=(kd_at+kd_COMMAND_HEADER_SIZE);
if((kd_view.getUint8(kd_at)===kd_KIND_POSTFX)){
kd_patchNumber(kd_view,kd_p,kd_bloomThresh);
kd_patchNumber(kd_view,(kd_p+4),kd_bloomStrength);
kd_patchNumber(kd_view,(kd_p+8),kd_exposure);
kd_patchNumber(kd_view,(kd_p+12),kd_contrast);
kd_patchNumber(kd_view,(kd_p+16),kd_saturation);
kd_patchNumber(kd_view,(kd_p+20),kd_vignette);
kd_patched=true;
}
kd_at=(kd_p+kd_view.getUint16((kd_at+2),true));
}
}
return kd_patched;
}
function kd_PatchAtmosphere(kd_view,kd_size,kd_item){
const kd_count=kd_validate(kd_view,kd_size);
if(!((((kd_count>=0)&&kd_item)&&((typeof kd_item)==="object")))){
return false;
}
const kd_ambientRgb=kd_fallback(kd_item.ambientRgb,kd_item.ambient_rgb);
const kd_envIntensity=kd_fallback(kd_item.envIntensity,kd_item.env_intensity);
const kd_fogRgb=kd_fallback(kd_item.fogRgb,kd_item.fog_rgb);
const kd_fogDensity=kd_fallback(kd_item.fogDensity,kd_item.fog_density);
const kd_fogHeightFalloff=kd_fallback(kd_item.fogHeightFalloff,kd_item.fog_height_falloff);
const kd_fogStart=kd_fallback(kd_item.fogStart,kd_item.fog_start);
if(!(((((kd_absent(kd_ambientRgb)||kd_vector(kd_ambientRgb,3)))&&kd_optionalNumber(kd_envIntensity,true))&&((kd_absent(kd_fogRgb)||kd_vector(kd_fogRgb,3)))))){
return false;
}
if(!(((kd_optionalNumber(kd_fogDensity,true)&&kd_optionalNumber(kd_fogHeightFalloff,true))&&kd_optionalNumber(kd_fogStart,true)))){
return false;
}
let kd_at=kd_STAGE_HEADER_SIZE;
let kd_patched=false;
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_p=(kd_at+kd_COMMAND_HEADER_SIZE);
if((kd_view.getUint8(kd_at)===kd_KIND_ATMOSPHERE)){
if((!kd_absent(kd_ambientRgb))){
kd_put(kd_view,kd_p,kd_ambientRgb,3);
}
kd_patchNumber(kd_view,(kd_p+12),kd_envIntensity);
if((!kd_absent(kd_fogRgb))){
kd_put(kd_view,(kd_p+16),kd_fogRgb,3);
}
kd_patchNumber(kd_view,(kd_p+28),kd_fogDensity);
kd_patchNumber(kd_view,(kd_p+32),kd_fogHeightFalloff);
kd_patchNumber(kd_view,(kd_p+36),kd_fogStart);
kd_patched=true;
}
kd_at=(kd_p+kd_view.getUint16((kd_at+2),true));
}
}
return kd_patched;
}
