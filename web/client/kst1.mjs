// Compiled from web/client/browser/kst1.kd. Rebuild with kuda run cmd/browser.
import * as kd_st from "./stage.mjs";
export {kd_STAGE_MAGIC as STAGE_MAGIC};
export {kd_STAGE_VERSION as STAGE_VERSION};
export {kd_STAGE_HEADER_SIZE as STAGE_HEADER_SIZE};
export {kd_COMMAND_HEADER_SIZE as COMMAND_HEADER_SIZE};
export {kd_KIND_CAMERA as KIND_CAMERA};
export {kd_KIND_MODEL as KIND_MODEL};
export {kd_KIND_LIGHT as KIND_LIGHT};
export {kd_KIND_UNIFORMS as KIND_UNIFORMS};
export {kd_KIND_RIBBON as KIND_RIBBON};
export {kd_KIND_BURST as KIND_BURST};
export {kd_KIND_DECAL as KIND_DECAL};
export {kd_KIND_POSTFX as KIND_POSTFX};
export {kd_KIND_MORPH as KIND_MORPH};
export {kd_KIND_ATMOSPHERE as KIND_ATMOSPHERE};
export {kd_CAMERA_SIZE as CAMERA_SIZE};
export {kd_MODEL_SIZE as MODEL_SIZE};
export {kd_LIGHT_SIZE as LIGHT_SIZE};
export {kd_UNIFORMS_BASE as UNIFORMS_BASE};
export {kd_RIBBON_BASE as RIBBON_BASE};
export {kd_BURST_SIZE as BURST_SIZE};
export {kd_DECAL_SIZE as DECAL_SIZE};
export {kd_POSTFX_SIZE as POSTFX_SIZE};
export {kd_MORPH_BASE as MORPH_BASE};
export {kd_MORPH_MAX_WEIGHTS as MORPH_MAX_WEIGHTS};
export {kd_ATMOSPHERE_SIZE as ATMOSPHERE_SIZE};
export {kd_KST1Writer as KST1Writer};
export {kd_AppendModelKST1 as appendModelKST1};
export {kd_PatchPostFxKST1 as patchPostFxKST1};
export {kd_PatchAtmosphereKST1 as patchAtmosphereKST1};
const kd_lay=kd_st.layout();
const kd_STAGE_MAGIC=kd_lay.STAGE_MAGIC;
const kd_STAGE_VERSION=kd_lay.STAGE_VERSION;
const kd_STAGE_HEADER_SIZE=kd_lay.STAGE_HEADER_SIZE;
const kd_COMMAND_HEADER_SIZE=kd_lay.COMMAND_HEADER_SIZE;
const kd_KIND_CAMERA=kd_lay.KIND_CAMERA;
const kd_KIND_MODEL=kd_lay.KIND_MODEL;
const kd_KIND_LIGHT=kd_lay.KIND_LIGHT;
const kd_KIND_UNIFORMS=kd_lay.KIND_UNIFORMS;
const kd_KIND_RIBBON=kd_lay.KIND_RIBBON;
const kd_KIND_BURST=kd_lay.KIND_BURST;
const kd_KIND_DECAL=kd_lay.KIND_DECAL;
const kd_KIND_POSTFX=kd_lay.KIND_POSTFX;
const kd_KIND_MORPH=kd_lay.KIND_MORPH;
const kd_KIND_ATMOSPHERE=kd_lay.KIND_ATMOSPHERE;
const kd_CAMERA_SIZE=kd_lay.CAMERA_SIZE;
const kd_MODEL_SIZE=kd_lay.MODEL_SIZE;
const kd_LIGHT_SIZE=kd_lay.LIGHT_SIZE;
const kd_UNIFORMS_BASE=kd_lay.UNIFORMS_BASE;
const kd_RIBBON_BASE=kd_lay.RIBBON_BASE;
const kd_BURST_SIZE=kd_lay.BURST_SIZE;
const kd_DECAL_SIZE=kd_lay.DECAL_SIZE;
const kd_POSTFX_SIZE=kd_lay.POSTFX_SIZE;
const kd_MORPH_BASE=kd_lay.MORPH_BASE;
const kd_MORPH_MAX_WEIGHTS=kd_lay.MORPH_MAX_WEIGHTS;
const kd_ATMOSPHERE_SIZE=kd_lay.ATMOSPHERE_SIZE;
function kd_toBytesView(kd_src){
const kd_env=globalThis;
if((kd_src instanceof kd_env.Uint8Array)){
return kd_src;
}
if(kd_env.ArrayBuffer.isView(kd_src)){
return new (kd_env.Uint8Array)(kd_src.buffer,kd_src.byteOffset,kd_src.byteLength);
}
if((kd_src instanceof kd_env.ArrayBuffer)){
return new (kd_env.Uint8Array)(kd_src);
}
return ((e)=>{throw e})(new (kd_env.TypeError)("Expected Uint8Array, TypedArray, or ArrayBuffer"));
}
function kd_dataView(kd_buf,kd_cap){
const kd_env=globalThis;
const kd_bytes=kd_toBytesView(kd_buf);
const kd_limit=((kd_cap===(void 0))?kd_bytes.byteLength:kd_cap);
return new (kd_env.DataView)(kd_bytes.buffer,kd_bytes.byteOffset,kd_env.Math.min(kd_bytes.byteLength,kd_limit));
}
function kd_itemKey(kd_item){
return (kd_item.idHash??(kd_item.id_hash??kd_item.id));
}
function kd_KST1Writer(kd_buffer,kd_capacity){
const kd_env=globalThis;
const kd_self=kd_env.Object.create(kd_KST1Writer.prototype);
kd_self._u8=null;
kd_self._dv=null;
kd_self._cap=0;
kd_self._pos=0;
kd_self._tick=0;
kd_self._opCount=0;
kd_self._failed=true;
kd_env.Object.defineProperties(kd_self,({failed:({get:((kd_ignoredF)=>{
return kd_self._failed;
}
),enumerable:true,}),opCount:({get:((kd_ignoredO)=>{
return kd_self._opCount;
}
),enumerable:true,}),byteLength:({get:((kd_ignoredB)=>{
return kd_self._pos;
}
),enumerable:true,}),capacity:({get:((kd_ignoredC)=>{
return kd_self._cap;
}
),enumerable:true,}),tick:({get:((kd_ignoredT)=>{
return kd_self._tick;
}
),enumerable:true,}),}));
kd_self.reset=((kd_buf,kd_cap)=>{
const kd_u8=kd_toBytesView(kd_buf);
if(((kd_cap!==(void 0))&&(((!kd_env.Number.isSafeInteger(kd_cap))||(kd_cap<0))))){
((e)=>{throw e})(new (kd_env.RangeError)("invalid KST1 capacity"));
}
const kd_maxCap=((kd_cap===(void 0))?kd_u8.byteLength:kd_env.Math.min(kd_u8.byteLength,kd_cap));
kd_self._u8=kd_u8;
kd_self._dv=new (kd_env.DataView)(kd_u8.buffer,kd_u8.byteOffset,kd_maxCap);
kd_self._cap=kd_maxCap;
kd_self._pos=0;
kd_self._tick=0;
kd_self._opCount=0;
kd_self._failed=true;
return kd_self;
}
);
kd_self.subarray=((kd_ignoredSub)=>{
return kd_self._u8.subarray(0,kd_self._pos);
}
);
kd_self.begin=((kd_givenTick)=>{
const kd_t=((kd_givenTick===(void 0))?0:kd_givenTick);
return kd_st.begin(kd_self,(kd_t>>>0));
}
);
kd_self.camera=((kd_item)=>{
return kd_st.camera(kd_self,kd_item);
}
);
kd_self.model=((kd_item)=>{
return kd_st.model(kd_self,kd_item);
}
);
kd_self.light=((kd_item)=>{
return kd_st.light(kd_self,kd_item);
}
);
kd_self.burst=((kd_item)=>{
return kd_st.burst(kd_self,kd_item);
}
);
kd_self.decal=((kd_item)=>{
return kd_st.decal(kd_self,kd_item);
}
);
kd_self.postfx=((kd_item)=>{
return kd_st.postfx(kd_self,kd_item);
}
);
kd_self.atmosphere=((kd_item)=>{
return kd_st.atmosphere(kd_self,kd_item);
}
);
kd_self.uniforms=((kd_target,kd_id,kd_values)=>{
if(kd_self._failed){
return false;
}
if(((kd_target!==null)&&((typeof kd_target)==="object"))){
return kd_st.uniforms(kd_self,(kd_target.targetKind??(kd_target.target_kind??0)),kd_itemKey(kd_target),kd_target.values);
}
return kd_st.uniforms(kd_self,kd_target,kd_id,kd_values);
}
);
kd_self.ribbon=((kd_id,kd_width,kd_rgba,kd_pts)=>{
if(kd_self._failed){
return false;
}
if(((kd_id!==null)&&((typeof kd_id)==="object"))){
return kd_st.ribbon(kd_self,kd_itemKey(kd_id),kd_id.width,kd_id.rgba,kd_id.pts);
}
return kd_st.ribbon(kd_self,kd_id,kd_width,kd_rgba,kd_pts);
}
);
kd_self.morph=((kd_id,kd_dissolve,kd_weights)=>{
if(kd_self._failed){
return false;
}
if(((kd_id!==null)&&((typeof kd_id)==="object"))){
return kd_st.morph(kd_self,kd_itemKey(kd_id),(kd_id.dissolve??0),kd_id.weights);
}
return kd_st.morph(kd_self,kd_id,(kd_dissolve??0),kd_weights);
}
);
kd_self.finish=((kd_ignoredFin)=>{
return kd_st.finish(kd_self);
}
);
if(((kd_buffer!==(void 0))&&(kd_buffer!==null))){
kd_self.reset(kd_buffer,kd_capacity);
}
return kd_self;
}
function kd_AppendModelKST1(kd_buf,kd_frameLen,kd_modelDesc,kd_cap){
const kd_env=globalThis;
if(((kd_cap!==(void 0))&&(((!kd_env.Number.isSafeInteger(kd_cap))||(kd_cap<0))))){
return 0;
}
return kd_st.appendModel(kd_dataView(kd_buf,kd_cap),kd_frameLen,kd_modelDesc);
}
function kd_PatchPostFxKST1(kd_buf,kd_frameLen,kd_overrides){
if(((!kd_overrides)||((typeof kd_overrides)!=="object"))){
return false;
}
return kd_st.patchPostFx(kd_dataView(kd_buf,(void 0)),kd_frameLen,kd_overrides);
}
function kd_PatchAtmosphereKST1(kd_buf,kd_frameLen,kd_overrides){
if(((!kd_overrides)||((typeof kd_overrides)!=="object"))){
return false;
}
return kd_st.patchAtmosphere(kd_dataView(kd_buf,(void 0)),kd_frameLen,kd_overrides);
}
