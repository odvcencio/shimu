// Compiled from web/scene3d/browser/gpu.kd. Rebuild with kuda run cmd/browser.
import * as kd_frames from "./frame.mjs";
import * as kd_shadersApi from "./shaders.mjs";
import * as kd_textureApi from "./texture.mjs";
import * as kd_transformsApi from "./transforms.mjs";
import * as kd_environmentApi from "./environment.mjs";
export {kd_SHADERS as SHADERS};
export {kd_SHADER_STRIDES as SHADER_STRIDES};
export {kd_VkFormatToWebGPU as vkFormatToWebGPU};
export {kd_PackModelTRS as packModelTRS};
export {kd_PackLookAt as packLookAt};
export {kd_GenerateProceduralBrdfLut as generateProceduralBrdfLut};
export {kd_GenerateProceduralFoundryCubeMip as generateProceduralFoundryCubeMip};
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
export {kd_MORPH_MAX_WEIGHTS as MORPH_MAX_WEIGHTS};
export {kd_KIND_ATMOSPHERE as KIND_ATMOSPHERE};
export {kd_ATMOSPHERE_SIZE as ATMOSPHERE_SIZE};
export {kd_COMMAND_PAYLOAD_SIZES as COMMAND_PAYLOAD_SIZES};
export {kd_HashName as hashName};
export {kd_DecodeStageFrame as decodeStageFrame};
export {kd_ParseKtx2Header as parseKtx2Header};
export {kd_DecodeKtx2 as decodeKtx2};
export {kd_CreateStageRenderer as createStageRenderer};
const kd_SHADERS=kd_shadersApi.SHADERS;
const kd_SHADER_STRIDES=kd_shadersApi.SHADER_STRIDES;
const kd_VkFormatToWebGPU=kd_textureApi.vkFormatToWebGPU;
const kd_PackModelTRS=kd_transformsApi.packModelTRS;
const kd_PackLookAt=kd_transformsApi.packLookAt;
const kd_GenerateProceduralBrdfLut=kd_environmentApi.generateProceduralBrdfLut;
const kd_GenerateProceduralFoundryCubeMip=kd_environmentApi.generateProceduralFoundryCubeMip;
const kd_STAGE_MAGIC=kd_frames.STAGE_MAGIC;
const kd_STAGE_VERSION=kd_frames.STAGE_VERSION;
const kd_STAGE_HEADER_SIZE=kd_frames.STAGE_HEADER_SIZE;
const kd_COMMAND_HEADER_SIZE=kd_frames.COMMAND_HEADER_SIZE;
const kd_KIND_CAMERA=kd_frames.KIND_CAMERA;
const kd_KIND_MODEL=kd_frames.KIND_MODEL;
const kd_KIND_LIGHT=kd_frames.KIND_LIGHT;
const kd_KIND_UNIFORMS=kd_frames.KIND_UNIFORMS;
const kd_KIND_RIBBON=kd_frames.KIND_RIBBON;
const kd_KIND_BURST=kd_frames.KIND_BURST;
const kd_KIND_DECAL=kd_frames.KIND_DECAL;
const kd_KIND_POSTFX=kd_frames.KIND_POSTFX;
const kd_KIND_MORPH=kd_frames.KIND_MORPH;
const kd_MORPH_MAX_WEIGHTS=kd_frames.MORPH_MAX_WEIGHTS;
const kd_KIND_ATMOSPHERE=kd_frames.KIND_ATMOSPHERE;
const kd_ATMOSPHERE_SIZE=kd_frames.ATMOSPHERE_SIZE;
const kd_COMMAND_PAYLOAD_SIZES=kd_frames.COMMAND_PAYLOAD_SIZES;
const kd_HashName=kd_frames.hashName;
const kd_DecodeStageFrame=kd_frames.decodeStageFrame;
const kd_NO_SHADOW_INDEX=0xffffffff;
const kd_MAX_OBJECT_UNIFORMS=128;
const kd_BUF_USAGE=({VERTEX:((globalThis.GPUBufferUsage?.["VERTEX"])??0x20),INDEX:((globalThis.GPUBufferUsage?.["INDEX"])??0x10),UNIFORM:((globalThis.GPUBufferUsage?.["UNIFORM"])??0x40),STORAGE:((globalThis.GPUBufferUsage?.["STORAGE"])??0x80),COPY_DST:((globalThis.GPUBufferUsage?.["COPY_DST"])??0x08),});
const kd_TEX_USAGE=({COPY_DST:((globalThis.GPUTextureUsage?.["COPY_DST"])??0x02),TEXTURE_BINDING:((globalThis.GPUTextureUsage?.["TEXTURE_BINDING"])??0x04),RENDER_ATTACHMENT:((globalThis.GPUTextureUsage?.["RENDER_ATTACHMENT"])??0x10),});
const kd_SHADER_STAGE=({VERTEX:((globalThis.GPUShaderStage?.["VERTEX"])??0x1),FRAGMENT:((globalThis.GPUShaderStage?.["FRAGMENT"])??0x2),COMPUTE:((globalThis.GPUShaderStage?.["COMPUTE"])??0x4),});
function kd_toF32Slice(kd_arr,kd_count,kd_staging){
const kd_env=globalThis;
if((kd_arr instanceof kd_env.Float32Array)){
return kd_arr.subarray(0,kd_count);
}
if((kd_staging&&(kd_count<=kd_staging.length))){
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_staging[kd_i]=kd_env.Math.fround(kd_arr[kd_i]);
}
}
return kd_staging.subarray(0,kd_count);
}
const kd_out=new (kd_env.Float32Array)(kd_count);
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_out[kd_i]=kd_env.Math.fround(kd_arr[kd_i]);
}
}
return kd_out;
}
function kd_clampRowCount(kd_arr,kd_floatsPerRow,kd_requested,kd_capacity){
const kd_env=globalThis;
if(((!kd_arr)||(!kd_arr.length))){
return 0;
}
const kd_available=kd_env.Math.floor((kd_arr.length/kd_floatsPerRow));
const kd_maxRows=kd_env.Math.min(kd_available,kd_capacity);
if(((kd_requested===(void 0))||(kd_requested===null))){
return kd_maxRows;
}
if(((!kd_env.Number.isFinite(kd_requested))||(kd_requested<=0))){
return 0;
}
return kd_env.Math.min(kd_env.Math.floor(kd_requested),kd_maxRows);
}
function kd_bufferBinding(kd_binding,kd_visibility,kd_kind){
return ({binding:kd_binding,visibility:kd_visibility,buffer:({type:kd_kind,}),});
}
function kd_samplerBinding(kd_binding,kd_visibility,kd_kind){
return ({binding:kd_binding,visibility:kd_visibility,sampler:({type:kd_kind,}),});
}
function kd_textureBinding(kd_binding,kd_visibility,kd_sampleType,kd_dimension){
return ({binding:kd_binding,visibility:kd_visibility,texture:({sampleType:kd_sampleType,viewDimension:kd_dimension,}),});
}
function kd_bindBuffer(kd_binding,kd_buffer){
return ({binding:kd_binding,resource:({buffer:kd_buffer,}),});
}
function kd_attribute(kd_location,kd_offset,kd_format){
return ({shaderLocation:kd_location,offset:kd_offset,format:kd_format,});
}
function kd_textureKey(kd_value){
return (((typeof kd_value)==="string")?kd_value:null);
}
function kd_ParseKtx2Header(kd_input){
return kd_textureApi.parseHeader(kd_frames.toBytesView(kd_input));
}
async function kd_DecodeKtx2(kd_input){
return (await kd_textureApi.decode(kd_frames.toBytesView(kd_input)));
}
function kd_makeEmptyDiagnostics(kd_width,kd_height){
return ({ready:false,frameCount:0,tick:0,drawCalls:0,activeModels:0,activeLights:0,activeParticles:0,activeRibbonVerts:0,activeDecals:0,activeContactInks:0,activeMorphs:0,fxaaEnabled:true,computeEmbers:kd_SHADER_STRIDES.EMBER_COUNT,width:kd_width,height:kd_height,lastError:null,});
}
async function kd_CreateStageRenderer(kd_givenOptions){
const kd_env=globalThis;
const kd_options=((kd_givenOptions===(void 0))?({}):kd_givenOptions);
const kd_canvas=(kd_options.canvas??null);
const kd_targetWindow=((kd_options.targetWindow===(void 0))?(kd_env.window??null):kd_options.targetWindow);
const kd_shadowSize=((kd_options.shadowSize===(void 0))?1024:kd_options.shadowSize);
const kd_maxJoints=((kd_options.maxJoints===(void 0))?kd_SHADER_STRIDES.MAX_JOINTS:kd_options.maxJoints);
const kd_maxParticles=((kd_options.maxParticles===(void 0))?kd_SHADER_STRIDES.MAX_PARTICLES:kd_options.maxParticles);
const kd_maxRibbonVerts=((kd_options.maxRibbonVerts===(void 0))?kd_SHADER_STRIDES.MAX_RIBBON_VERTS:kd_options.maxRibbonVerts);
const kd_maxDecals=((kd_options.maxDecals===(void 0))?kd_SHADER_STRIDES.MAX_DECALS:kd_options.maxDecals);
let kd_width=kd_env.Math.max(1,(((kd_options.width??(kd_canvas?.["width"])))??1280));
let kd_height=kd_env.Math.max(1,(((kd_options.height??(kd_canvas?.["height"])))??720));
let kd_fxaaEnabled=(kd_options.fxaa??true);
const kd_diag=kd_makeEmptyDiagnostics(kd_width,kd_height);
kd_diag.fxaaEnabled=kd_env.Boolean(kd_fxaaEnabled);
const kd_publishDiag=((kd_ignored)=>{
if(kd_targetWindow){
kd_targetWindow.__shimuStage=kd_env.Object.assign(({}),kd_diag);
}
if((kd_canvas?.["dataset"])){
kd_canvas.dataset.shimuReady=kd_env.String(kd_env.Boolean(kd_diag.ready));
kd_canvas.dataset.shimuFrameCount=kd_env.String(kd_diag.frameCount);
kd_canvas.dataset.shimuDrawCalls=kd_env.String(kd_diag.drawCalls);
kd_canvas.dataset.shimuActiveModels=kd_env.String(kd_diag.activeModels);
kd_canvas.dataset.shimuActiveLights=kd_env.String(kd_diag.activeLights);
kd_canvas.dataset.shimuActiveParticles=kd_env.String(kd_diag.activeParticles);
kd_canvas.dataset.shimuActiveContactInks=kd_env.String(kd_diag.activeContactInks);
kd_canvas.dataset.shimuActiveMorphs=kd_env.String(kd_diag.activeMorphs);
kd_canvas.dataset.shimuFxaa=kd_env.String(kd_env.Boolean(kd_diag.fxaaEnabled));
kd_canvas.dataset.shimuComputeEmbers=kd_env.String(kd_diag.computeEmbers);
kd_canvas.dataset.shimuLastError=(kd_diag.lastError?kd_env.String(kd_diag.lastError):"");
}
}
);
kd_publishDiag();
let kd_adapter=(kd_options.adapter??null);
let kd_device=(kd_options.device??null);
let kd_context=(kd_options.context??null);
let kd_format=(kd_options.format??null);
if((!kd_device)){
if((!(kd_env.navigator?.["gpu"]))){
kd_diag.lastError="WebGPU is not supported in this browser";
kd_publishDiag();
((e)=>{throw e})(new (kd_env.Error)(kd_diag.lastError));
}
kd_adapter=(kd_adapter||(await kd_env.navigator.gpu.requestAdapter(({powerPreference:"high-performance",}))));
if((!kd_adapter)){
kd_diag.lastError="Failed to acquire WebGPU adapter";
kd_publishDiag();
((e)=>{throw e})(new (kd_env.Error)(kd_diag.lastError));
}
kd_device=(await kd_adapter.requestDevice());
}
if(((!kd_context)&&kd_canvas)){
kd_context=kd_canvas.getContext("webgpu");
}
if((!kd_format)){
kd_format=(((kd_env.navigator?.["gpu"])?.["getPreferredCanvasFormat"]?.())||"bgra8unorm");
}
if((kd_context?.["configure"])){
kd_context.configure(({device:kd_device,format:kd_format,alphaMode:"opaque",}));
}
const kd_onUncapturedError=((kd_ev)=>{
kd_diag.lastError=(((kd_ev?.["error"])?.["message"])||kd_env.String(((kd_ev?.["error"])||"WebGPU uncaptured error")));
kd_env.console.error("[shimu-gpu]",kd_diag.lastError);
return kd_publishDiag();
}
);
if(((typeof kd_device.addEventListener)==="function")){
kd_device.addEventListener("uncapturederror",kd_onUncapturedError);
}
let kd_disposed=false;
const kd_meshes=new (kd_env.Map)();
const kd_textures=new (kd_env.Map)();
const kd_dynamicBuffers=new (kd_env.Set)();
const kd_ownedTextures=new (kd_env.Set)();
const kd_fallbackTextures=new (kd_env.Set)();
const kd_createBuf=((kd_size,kd_usage,kd_label)=>{
const kd_aligned=kd_env.Math.max(16,(kd_env.Math.ceil((kd_size/4))*4));
const kd_buf=kd_device.createBuffer(({label:kd_label,size:kd_aligned,usage:kd_usage,}));
kd_dynamicBuffers.add(kd_buf);
return kd_buf;
}
);
const kd_destroyBuf=((kd_buf)=>{
if(!(kd_buf)){
return ;
}
if(kd_dynamicBuffers.delete(kd_buf)){
(kd_buf?.["destroy"]?.());
}
}
);
const kd_trackTex=((kd_tex,kd_givenIsFallback)=>{
const kd_isFallback=((kd_givenIsFallback===(void 0))?false:kd_givenIsFallback);
if(!(kd_tex)){
return kd_tex;
}
kd_ownedTextures.add(kd_tex);
if(kd_isFallback){
kd_fallbackTextures.add(kd_tex);
}
return kd_tex;
}
);
const kd_destroyTex=((kd_tex)=>{
if(((!kd_tex)||kd_fallbackTextures.has(kd_tex))){
return ;
}
if(kd_ownedTextures.delete(kd_tex)){
(kd_tex?.["destroy"]?.());
}
}
);
const kd_destroyMeshEntry=((kd_entry)=>{
if(!(kd_entry)){
return ;
}
kd_destroyBuf(kd_entry.posBuf);
kd_destroyBuf(kd_entry.nrmBuf);
kd_destroyBuf(kd_entry.uvBuf);
kd_destroyBuf(kd_entry.jointAttrBuf);
kd_destroyBuf(kd_entry.weightAttrBuf);
kd_destroyBuf(kd_entry.idxBuf);
return kd_destroyBuf(kd_entry.uBuf);
}
);
const kd_uploadBuf=((kd_buf,kd_data,kd_givenOffset)=>{
const kd_offset=((kd_givenOffset===(void 0))?0:kd_givenOffset);
const kd_byteLength=kd_data.byteLength;
const kd_aligned=((((kd_byteLength&3))===0)?kd_byteLength:(kd_env.Math.ceil((kd_byteLength/4))*4));
if(((kd_offset<0)||(kd_aligned>(kd_buf.size-kd_offset)))){
((e)=>{throw e})(new (kd_env.RangeError)(((((((("GPU buffer write overflow label="+kd_env.String(kd_buf.label))+" offset=")+kd_env.String(kd_offset))+" size=")+kd_env.String(kd_aligned))+" cap=")+kd_env.String(kd_buf.size))));
}
if((((kd_byteLength&3))===0)){
kd_device.queue.writeBuffer(kd_buf,kd_offset,(kd_data.buffer||kd_data),(kd_data.byteOffset||0),kd_byteLength);
return ;
}
const kd_padded=new (kd_env.Uint8Array)(kd_aligned);
kd_padded.set(new (kd_env.Uint8Array)((kd_data.buffer||kd_data),(kd_data.byteOffset||0),kd_byteLength));
return kd_device.queue.writeBuffer(kd_buf,kd_offset,kd_padded.buffer,0,kd_aligned);
}
);
const kd_createSolidTex=((kd_rgba,kd_givenTexFormat,kd_givenLabel)=>{
const kd_texFormat=((kd_givenTexFormat===(void 0))?"rgba8unorm":kd_givenTexFormat);
const kd_label=((kd_givenLabel===(void 0))?"fallback":kd_givenLabel);
const kd_tex=kd_trackTex(kd_device.createTexture(({label:kd_label,size:[1,1,1],format:kd_texFormat,usage:(kd_TEX_USAGE.TEXTURE_BINDING|kd_TEX_USAGE.COPY_DST),})),true);
kd_device.queue.writeTexture(({texture:kd_tex,}),kd_rgba,({bytesPerRow:kd_rgba.byteLength,rowsPerImage:1,}),[1,1,1]);
return ({tex:kd_tex,view:kd_tex.createView(),});
}
);
const kd_createProceduralBrdf=((kd_ignored)=>{
const kd_sz=32;
const kd_bytes=kd_environmentApi.generateProceduralBrdfLut(kd_sz);
const kd_tex=kd_trackTex(kd_device.createTexture(({label:"brdf-procedural",size:[kd_sz,kd_sz,1],format:"rg16float",usage:(kd_TEX_USAGE.TEXTURE_BINDING|kd_TEX_USAGE.COPY_DST),})),true);
kd_device.queue.writeTexture(({texture:kd_tex,}),kd_bytes,({bytesPerRow:(kd_sz*4),rowsPerImage:kd_sz,}),[kd_sz,kd_sz,1]);
return ({tex:kd_tex,view:kd_tex.createView(),});
}
);
const kd_createProceduralCube=((kd_label,kd_baseSize,kd_mipCount)=>{
const kd_tex=kd_trackTex(kd_device.createTexture(({label:kd_label,size:[kd_baseSize,kd_baseSize,6],mipLevelCount:kd_mipCount,format:"rgba16float",usage:(kd_TEX_USAGE.TEXTURE_BINDING|kd_TEX_USAGE.COPY_DST),})),true);
{const $start=0,$end=kd_mipCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_lv=$start;kd_lv<$end;kd_lv++){
const kd_sz=kd_env.Math.max(1,(kd_baseSize>>kd_lv));
const kd_blur=((kd_mipCount>1)?(kd_lv/((kd_mipCount-1))):1);
const kd_bytes=kd_environmentApi.generateProceduralFoundryCubeMip(kd_sz,kd_blur);
kd_device.queue.writeTexture(({texture:kd_tex,mipLevel:kd_lv,}),kd_bytes,({bytesPerRow:(kd_sz*8),rowsPerImage:kd_sz,}),[kd_sz,kd_sz,6]);
}
}
return ({tex:kd_tex,view:kd_tex.createView(({dimension:"cube",})),});
}
);
const kd_fallbackWhite=kd_createSolidTex(new (kd_env.Uint8Array)([255,255,255,255]),"rgba8unorm","white");
const kd_fallbackBlack=kd_createSolidTex(new (kd_env.Uint8Array)([0,0,0,255]),"rgba8unorm","black");
const kd_fallbackNormal=kd_createSolidTex(new (kd_env.Uint8Array)([128,128,255,255]),"rgba8unorm","flat-normal");
const kd_fallbackClear=kd_createSolidTex(new (kd_env.Uint8Array)([0,0,0,0]),"rgba8unorm","clear");
const kd_fallbackBrdf=kd_createProceduralBrdf();
const kd_fallbackIrr=kd_createProceduralCube("irr-procedural",16,1);
const kd_fallbackRad=kd_createProceduralCube("rad-procedural",16,5);
let kd_iblBrdf=kd_fallbackBrdf;
let kd_iblIrr=kd_fallbackIrr;
let kd_iblRad=kd_fallbackRad;
let kd_decalAlbedo=kd_fallbackClear;
let kd_decalEmissive=kd_fallbackBlack;
const kd_linearSampler=kd_device.createSampler(({magFilter:"linear",minFilter:"linear",mipmapFilter:"linear",addressModeU:"repeat",addressModeV:"repeat",}));
const kd_clampSampler=kd_device.createSampler(({magFilter:"linear",minFilter:"linear",mipmapFilter:"linear",addressModeU:"clamp-to-edge",addressModeV:"clamp-to-edge",}));
const kd_shadowSampler=kd_device.createSampler(({compare:"less-equal",magFilter:"linear",minFilter:"linear",}));
const kd_makeShadowTarget=((kd_label)=>{
const kd_tex=kd_device.createTexture(({label:kd_label,size:[kd_shadowSize,kd_shadowSize,1],format:"depth32float",usage:(kd_TEX_USAGE.RENDER_ATTACHMENT|kd_TEX_USAGE.TEXTURE_BINDING),}));
return ({tex:kd_tex,view:kd_tex.createView(),});
}
);
const kd_shadow0=kd_makeShadowTarget("shadow-map-0");
const kd_shadow1=kd_makeShadowTarget("shadow-map-1");
let kd_hdrTarget=null;
let kd_depthTarget=null;
let kd_bloomA=null;
let kd_bloomB=null;
let kd_ldrTarget=null;
let kd_bloomW=1;
let kd_bloomH=1;
const kd_createRenderTargets=((kd_w,kd_h)=>{
((kd_hdrTarget?.["tex"])?.["destroy"]?.());
((kd_depthTarget?.["tex"])?.["destroy"]?.());
((kd_bloomA?.["tex"])?.["destroy"]?.());
((kd_bloomB?.["tex"])?.["destroy"]?.());
((kd_ldrTarget?.["tex"])?.["destroy"]?.());
const kd_hdrTex=kd_device.createTexture(({label:"hdr-color",size:[kd_w,kd_h,1],format:"rgba16float",usage:(kd_TEX_USAGE.RENDER_ATTACHMENT|kd_TEX_USAGE.TEXTURE_BINDING),}));
kd_hdrTarget=({tex:kd_hdrTex,view:kd_hdrTex.createView(),});
const kd_dTex=kd_device.createTexture(({label:"main-depth",size:[kd_w,kd_h,1],format:"depth24plus",usage:kd_TEX_USAGE.RENDER_ATTACHMENT,}));
kd_depthTarget=({tex:kd_dTex,view:kd_dTex.createView(),});
kd_bloomW=kd_env.Math.max(1,kd_env.Math.floor((kd_w/2)));
kd_bloomH=kd_env.Math.max(1,kd_env.Math.floor((kd_h/2)));
const kd_bATex=kd_device.createTexture(({label:"bloom-a",size:[kd_bloomW,kd_bloomH,1],format:"rgba16float",usage:(kd_TEX_USAGE.RENDER_ATTACHMENT|kd_TEX_USAGE.TEXTURE_BINDING),}));
const kd_bBTex=kd_device.createTexture(({label:"bloom-b",size:[kd_bloomW,kd_bloomH,1],format:"rgba16float",usage:(kd_TEX_USAGE.RENDER_ATTACHMENT|kd_TEX_USAGE.TEXTURE_BINDING),}));
kd_bloomA=({tex:kd_bATex,view:kd_bATex.createView(),});
kd_bloomB=({tex:kd_bBTex,view:kd_bBTex.createView(),});
const kd_ldrTex=kd_device.createTexture(({label:"ldr-color",size:[kd_w,kd_h,1],format:"rgba8unorm",usage:(kd_TEX_USAGE.RENDER_ATTACHMENT|kd_TEX_USAGE.TEXTURE_BINDING),}));
kd_ldrTarget=({tex:kd_ldrTex,view:kd_ldrTex.createView(),});
}
);
kd_createRenderTargets(kd_width,kd_height);
const kd_compileMod=((kd_label,kd_code)=>{
const kd_mod=kd_device.createShaderModule(({label:kd_label,code:kd_code,}));
if(((typeof kd_mod.getCompilationInfo)==="function")){
kd_mod.getCompilationInfo().then(((kd_info)=>{
for(const kd_msg of ((kd_info?.["messages"])||[])){
if((kd_msg["type"]==="error")){
kd_diag.lastError=((((((("WGSL "+kd_env.String(kd_label))+":")+kd_env.String(kd_msg.lineNum))+":")+kd_env.String(kd_msg.linePos))+": ")+kd_env.String(kd_msg.message));
kd_env.console.error("[shimu-gpu]",kd_diag.lastError);
kd_publishDiag();
}
else if((kd_msg["type"]==="warning")){
kd_env.console.warn("[shimu-gpu]",((((("WGSL "+kd_env.String(kd_label))+":")+kd_env.String(kd_msg.lineNum))+": ")+kd_env.String(kd_msg.message)));
}
}
}
)).catch(((kd_ignored)=>{
}
));
}
return kd_mod;
}
);
const kd_modShadow=kd_compileMod("shimu-shadow",kd_SHADERS.shadow);
const kd_modPbr=kd_compileMod("shimu-pbr",kd_SHADERS.pbr);
const kd_modSteel=kd_compileMod("shimu-steel",kd_SHADERS.foundrySteel);
const kd_modArenaFloor=kd_compileMod("shimu-arena-floor",kd_SHADERS.arenaFloor);
const kd_modSurge=kd_compileMod("shimu-surge",kd_SHADERS.surgeVfx);
const kd_modContactShadow=kd_compileMod("shimu-contact-shadow",kd_SHADERS.contactShadow);
const kd_modContactInk=kd_compileMod("shimu-contact-ink",kd_SHADERS.contactInk);
const kd_modEmberCompute=(((typeof kd_device.createComputePipeline)==="function")?kd_compileMod("shimu-ember-compute",kd_SHADERS.emberCompute):null);
const kd_modEmberRender=kd_compileMod("shimu-ember-render",kd_SHADERS.emberRender);
const kd_modRibbon=kd_compileMod("shimu-ribbon",kd_SHADERS.ribbon);
const kd_modParticle=kd_compileMod("shimu-particle",kd_SHADERS.particle);
const kd_modDecal=kd_compileMod("shimu-decal",kd_SHADERS.decal);
const kd_modBloom=kd_compileMod("shimu-bloom",kd_SHADERS.bloom);
const kd_modPost=kd_compileMod("shimu-post",kd_SHADERS.post);
const kd_modFxaa=kd_compileMod("shimu-fxaa",kd_SHADERS.fxaaPost);
const kd_addBlend=({color:({srcFactor:"one",dstFactor:"one",operation:"add",}),alpha:({srcFactor:"one",dstFactor:"one",operation:"add",}),});
const kd_alphaBlend=({color:({srcFactor:"src-alpha",dstFactor:"one-minus-src-alpha",operation:"add",}),alpha:({srcFactor:"one",dstFactor:"one-minus-src-alpha",operation:"add",}),});
const kd_staticAttrs=[kd_attribute(0,0,"float32x3")];
const kd_pbrStaticBuffers=[({arrayStride:12,attributes:[kd_attribute(0,0,"float32x3")],}),({arrayStride:12,attributes:[kd_attribute(1,0,"float32x3")],}),({arrayStride:8,attributes:[kd_attribute(2,0,"float32x2")],})];
const kd_pbrSkinnedU16Buffers=[].concat(kd_pbrStaticBuffers,[({arrayStride:8,attributes:[kd_attribute(3,0,"uint16x4")],})],[({arrayStride:16,attributes:[kd_attribute(4,0,"float32x4")],})]);
const kd_pbrSkinnedU8Buffers=[].concat(kd_pbrStaticBuffers,[({arrayStride:4,attributes:[kd_attribute(3,0,"uint8x4")],})],[({arrayStride:16,attributes:[kd_attribute(4,0,"float32x4")],})]);
const kd_bglShadowFrame=kd_device.createBindGroupLayout(({label:"bgl-shadow-frame",entries:[kd_bufferBinding(0,kd_SHADER_STAGE.VERTEX,"uniform")],}));
const kd_bglShadowModelStatic=kd_device.createBindGroupLayout(({label:"bgl-shadow-model-static",entries:[kd_bufferBinding(0,kd_SHADER_STAGE.VERTEX,"uniform")],}));
const kd_bglShadowModelSkinned=kd_device.createBindGroupLayout(({label:"bgl-shadow-model-skinned",entries:[kd_bufferBinding(0,kd_SHADER_STAGE.VERTEX,"uniform"),kd_bufferBinding(1,kd_SHADER_STAGE.VERTEX,"read-only-storage")],}));
const kd_bglPbrFrame=kd_device.createBindGroupLayout(({label:"bgl-pbr-frame",entries:[kd_bufferBinding(0,(kd_SHADER_STAGE.VERTEX|kd_SHADER_STAGE.FRAGMENT),"uniform"),kd_samplerBinding(1,kd_SHADER_STAGE.FRAGMENT,"filtering"),kd_samplerBinding(2,kd_SHADER_STAGE.FRAGMENT,"comparison"),kd_textureBinding(3,kd_SHADER_STAGE.FRAGMENT,"depth","2d"),kd_textureBinding(4,kd_SHADER_STAGE.FRAGMENT,"depth","2d"),kd_textureBinding(5,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_textureBinding(6,kd_SHADER_STAGE.FRAGMENT,"float","cube"),kd_textureBinding(7,kd_SHADER_STAGE.FRAGMENT,"float","cube")],}));
const kd_bglPbrModelStatic=kd_device.createBindGroupLayout(({label:"bgl-pbr-model-static",entries:[kd_bufferBinding(0,(kd_SHADER_STAGE.VERTEX|kd_SHADER_STAGE.FRAGMENT),"uniform"),kd_textureBinding(2,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_textureBinding(3,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_textureBinding(4,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_textureBinding(5,kd_SHADER_STAGE.FRAGMENT,"float","2d")],}));
const kd_bglPbrModelSkinned=kd_device.createBindGroupLayout(({label:"bgl-pbr-model-skinned",entries:[kd_bufferBinding(0,(kd_SHADER_STAGE.VERTEX|kd_SHADER_STAGE.FRAGMENT),"uniform"),kd_bufferBinding(1,kd_SHADER_STAGE.VERTEX,"read-only-storage"),kd_textureBinding(2,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_textureBinding(3,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_textureBinding(4,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_textureBinding(5,kd_SHADER_STAGE.FRAGMENT,"float","2d")],}));
const kd_bglSteelFrame=kd_device.createBindGroupLayout(({label:"bgl-steel-frame",entries:[kd_bufferBinding(0,(kd_SHADER_STAGE.VERTEX|kd_SHADER_STAGE.FRAGMENT),"uniform"),kd_samplerBinding(2,kd_SHADER_STAGE.FRAGMENT,"comparison"),kd_textureBinding(3,kd_SHADER_STAGE.FRAGMENT,"depth","2d"),kd_textureBinding(4,kd_SHADER_STAGE.FRAGMENT,"depth","2d")],}));
const kd_bglSteelModel=kd_device.createBindGroupLayout(({label:"bgl-steel-model",entries:[kd_bufferBinding(0,(kd_SHADER_STAGE.VERTEX|kd_SHADER_STAGE.FRAGMENT),"uniform")],}));
const kd_bglArenaFloorModel=kd_device.createBindGroupLayout(({label:"bgl-arena-floor-model",entries:[kd_bufferBinding(0,(kd_SHADER_STAGE.VERTEX|kd_SHADER_STAGE.FRAGMENT),"uniform")],}));
const kd_bglSurge=kd_device.createBindGroupLayout(({label:"bgl-surge",entries:[kd_bufferBinding(0,(kd_SHADER_STAGE.VERTEX|kd_SHADER_STAGE.FRAGMENT),"uniform")],}));
const kd_bglContactInk=kd_device.createBindGroupLayout(({label:"bgl-contact-ink",entries:[kd_bufferBinding(0,kd_SHADER_STAGE.VERTEX,"uniform")],}));
const kd_bglEmberCompute=(((typeof kd_device.createComputePipeline)==="function")?kd_device.createBindGroupLayout(({label:"bgl-ember-compute",entries:[kd_bufferBinding(0,kd_SHADER_STAGE.COMPUTE,"uniform"),kd_bufferBinding(1,kd_SHADER_STAGE.COMPUTE,"storage")],})):null);
const kd_bglEmberRender=kd_device.createBindGroupLayout(({label:"bgl-ember-render",entries:[kd_bufferBinding(0,kd_SHADER_STAGE.VERTEX,"uniform"),kd_bufferBinding(1,kd_SHADER_STAGE.VERTEX,"read-only-storage")],}));
const kd_bglRibbon=kd_device.createBindGroupLayout(({label:"bgl-ribbon",entries:[kd_bufferBinding(0,kd_SHADER_STAGE.VERTEX,"uniform")],}));
const kd_bglParticle=kd_device.createBindGroupLayout(({label:"bgl-particle",entries:[kd_bufferBinding(0,kd_SHADER_STAGE.VERTEX,"uniform")],}));
const kd_bglDecal=kd_device.createBindGroupLayout(({label:"bgl-decal",entries:[kd_bufferBinding(0,(kd_SHADER_STAGE.VERTEX|kd_SHADER_STAGE.FRAGMENT),"uniform"),kd_samplerBinding(1,kd_SHADER_STAGE.FRAGMENT,"filtering"),kd_textureBinding(2,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_textureBinding(3,kd_SHADER_STAGE.FRAGMENT,"float","2d")],}));
const kd_bglBloom=kd_device.createBindGroupLayout(({label:"bgl-bloom",entries:[kd_textureBinding(0,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_samplerBinding(1,kd_SHADER_STAGE.FRAGMENT,"filtering"),kd_bufferBinding(2,kd_SHADER_STAGE.FRAGMENT,"uniform")],}));
const kd_bglPost=kd_device.createBindGroupLayout(({label:"bgl-post",entries:[kd_textureBinding(0,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_textureBinding(1,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_samplerBinding(2,kd_SHADER_STAGE.FRAGMENT,"filtering"),kd_bufferBinding(3,kd_SHADER_STAGE.FRAGMENT,"uniform")],}));
const kd_bglFxaa=kd_device.createBindGroupLayout(({label:"bgl-fxaa",entries:[kd_textureBinding(0,kd_SHADER_STAGE.FRAGMENT,"float","2d"),kd_samplerBinding(1,kd_SHADER_STAGE.FRAGMENT,"filtering"),kd_bufferBinding(2,kd_SHADER_STAGE.FRAGMENT,"uniform")],}));
const kd_plShadowStatic=kd_device.createPipelineLayout(({label:"pl-shadow-static",bindGroupLayouts:[kd_bglShadowFrame,kd_bglShadowModelStatic],}));
const kd_plShadowSkinned=kd_device.createPipelineLayout(({label:"pl-shadow-skinned",bindGroupLayouts:[kd_bglShadowFrame,kd_bglShadowModelSkinned],}));
const kd_plPbrStatic=kd_device.createPipelineLayout(({label:"pl-pbr-static",bindGroupLayouts:[kd_bglPbrFrame,kd_bglPbrModelStatic],}));
const kd_plPbrSkinned=kd_device.createPipelineLayout(({label:"pl-pbr-skinned",bindGroupLayouts:[kd_bglPbrFrame,kd_bglPbrModelSkinned],}));
const kd_plSteel=kd_device.createPipelineLayout(({label:"pl-steel",bindGroupLayouts:[kd_bglSteelFrame,kd_bglSteelModel],}));
const kd_plArenaFloor=kd_device.createPipelineLayout(({label:"pl-arena-floor",bindGroupLayouts:[kd_bglSteelFrame,kd_bglArenaFloorModel],}));
const kd_plSurge=kd_device.createPipelineLayout(({label:"pl-surge",bindGroupLayouts:[kd_bglSurge],}));
const kd_plContactInk=kd_device.createPipelineLayout(({label:"pl-contact-ink",bindGroupLayouts:[kd_bglContactInk],}));
const kd_plEmberCompute=(kd_bglEmberCompute?kd_device.createPipelineLayout(({label:"pl-ember-compute",bindGroupLayouts:[kd_bglEmberCompute],})):null);
const kd_plEmberRender=kd_device.createPipelineLayout(({label:"pl-ember-render",bindGroupLayouts:[kd_bglEmberRender],}));
const kd_plRibbon=kd_device.createPipelineLayout(({label:"pl-ribbon",bindGroupLayouts:[kd_bglRibbon],}));
const kd_plParticle=kd_device.createPipelineLayout(({label:"pl-particle",bindGroupLayouts:[kd_bglParticle],}));
const kd_plDecal=kd_device.createPipelineLayout(({label:"pl-decal",bindGroupLayouts:[kd_bglDecal],}));
const kd_plBloom=kd_device.createPipelineLayout(({label:"pl-bloom",bindGroupLayouts:[kd_bglBloom],}));
const kd_plPost=kd_device.createPipelineLayout(({label:"pl-post",bindGroupLayouts:[kd_bglPost],}));
const kd_plFxaa=kd_device.createPipelineLayout(({label:"pl-fxaa",bindGroupLayouts:[kd_bglFxaa],}));
const kd_pipeShadowStatic=kd_device.createRenderPipeline(({label:"pipe-shadow-static",layout:kd_plShadowStatic,vertex:({module:kd_modShadow,entryPoint:"vs_static",buffers:[({arrayStride:12,attributes:kd_staticAttrs,})],}),primitive:({topology:"triangle-list",cullMode:"back",}),depthStencil:({format:"depth32float",depthWriteEnabled:true,depthCompare:"less",}),}));
const kd_pipeShadowSkinned=kd_device.createRenderPipeline(({label:"pipe-shadow-skinned",layout:kd_plShadowSkinned,vertex:({module:kd_modShadow,entryPoint:"vs_skinned",buffers:[({arrayStride:12,attributes:kd_staticAttrs,}),({arrayStride:8,attributes:[kd_attribute(3,0,"uint16x4")],}),({arrayStride:16,attributes:[kd_attribute(4,0,"float32x4")],})],}),primitive:({topology:"triangle-list",cullMode:"back",}),depthStencil:({format:"depth32float",depthWriteEnabled:true,depthCompare:"less",}),}));
const kd_pipeShadowSkinnedU8=kd_device.createRenderPipeline(({label:"pipe-shadow-skinned-u8",layout:kd_plShadowSkinned,vertex:({module:kd_modShadow,entryPoint:"vs_skinned",buffers:[({arrayStride:12,attributes:kd_staticAttrs,}),({arrayStride:4,attributes:[kd_attribute(3,0,"uint8x4")],}),({arrayStride:16,attributes:[kd_attribute(4,0,"float32x4")],})],}),primitive:({topology:"triangle-list",cullMode:"back",}),depthStencil:({format:"depth32float",depthWriteEnabled:true,depthCompare:"less",}),}));
const kd_pipePbrStatic=kd_device.createRenderPipeline(({label:"pipe-pbr-static",layout:kd_plPbrStatic,vertex:({module:kd_modPbr,entryPoint:"vs_static",buffers:kd_pbrStaticBuffers,}),fragment:({module:kd_modPbr,entryPoint:"fs_main",targets:[({format:"rgba16float",})],}),primitive:({topology:"triangle-list",cullMode:"back",}),depthStencil:({format:"depth24plus",depthWriteEnabled:true,depthCompare:"less",}),}));
const kd_pipePbrSkinned=kd_device.createRenderPipeline(({label:"pipe-pbr-skinned",layout:kd_plPbrSkinned,vertex:({module:kd_modPbr,entryPoint:"vs_skinned",buffers:kd_pbrSkinnedU16Buffers,}),fragment:({module:kd_modPbr,entryPoint:"fs_main",targets:[({format:"rgba16float",})],}),primitive:({topology:"triangle-list",cullMode:"back",}),depthStencil:({format:"depth24plus",depthWriteEnabled:true,depthCompare:"less",}),}));
const kd_pipePbrSkinnedU8=kd_device.createRenderPipeline(({label:"pipe-pbr-skinned-u8",layout:kd_plPbrSkinned,vertex:({module:kd_modPbr,entryPoint:"vs_skinned",buffers:kd_pbrSkinnedU8Buffers,}),fragment:({module:kd_modPbr,entryPoint:"fs_main",targets:[({format:"rgba16float",})],}),primitive:({topology:"triangle-list",cullMode:"back",}),depthStencil:({format:"depth24plus",depthWriteEnabled:true,depthCompare:"less",}),}));
const kd_pipePbrStaticDouble=kd_device.createRenderPipeline(({label:"pipe-pbr-static-double",layout:kd_plPbrStatic,vertex:({module:kd_modPbr,entryPoint:"vs_static",buffers:kd_pbrStaticBuffers,}),fragment:({module:kd_modPbr,entryPoint:"fs_main",targets:[({format:"rgba16float",})],}),primitive:({topology:"triangle-list",cullMode:"none",}),depthStencil:({format:"depth24plus",depthWriteEnabled:true,depthCompare:"less",}),}));
const kd_pipePbrSkinnedDouble=kd_device.createRenderPipeline(({label:"pipe-pbr-skinned-double",layout:kd_plPbrSkinned,vertex:({module:kd_modPbr,entryPoint:"vs_skinned",buffers:kd_pbrSkinnedU16Buffers,}),fragment:({module:kd_modPbr,entryPoint:"fs_main",targets:[({format:"rgba16float",})],}),primitive:({topology:"triangle-list",cullMode:"none",}),depthStencil:({format:"depth24plus",depthWriteEnabled:true,depthCompare:"less",}),}));
const kd_pipePbrSkinnedU8Double=kd_device.createRenderPipeline(({label:"pipe-pbr-skinned-u8-double",layout:kd_plPbrSkinned,vertex:({module:kd_modPbr,entryPoint:"vs_skinned",buffers:kd_pbrSkinnedU8Buffers,}),fragment:({module:kd_modPbr,entryPoint:"fs_main",targets:[({format:"rgba16float",})],}),primitive:({topology:"triangle-list",cullMode:"none",}),depthStencil:({format:"depth24plus",depthWriteEnabled:true,depthCompare:"less",}),}));
const kd_pipeSteel=kd_device.createRenderPipeline(({label:"pipe-steel",layout:kd_plSteel,vertex:({module:kd_modSteel,entryPoint:"vs_steel",buffers:kd_pbrStaticBuffers,}),fragment:({module:kd_modSteel,entryPoint:"fs_steel",targets:[({format:"rgba16float",})],}),primitive:({topology:"triangle-list",cullMode:"back",}),depthStencil:({format:"depth24plus",depthWriteEnabled:true,depthCompare:"less",}),}));
const kd_pipeArenaFloor=kd_device.createRenderPipeline(({label:"pipe-arena-floor",layout:kd_plArenaFloor,vertex:({module:kd_modArenaFloor,entryPoint:"vs_arena_floor",buffers:kd_pbrStaticBuffers,}),fragment:({module:kd_modArenaFloor,entryPoint:"fs_arena_floor",targets:[({format:"rgba16float",})],}),primitive:({topology:"triangle-list",cullMode:"back",}),depthStencil:({format:"depth24plus",depthWriteEnabled:true,depthCompare:"less",}),}));
const kd_makeSurgePipe=((kd_label,kd_entry)=>{
return kd_device.createRenderPipeline(({label:kd_label,layout:kd_plSurge,vertex:({module:kd_modSurge,entryPoint:"vs_vfx",buffers:kd_pbrStaticBuffers,}),fragment:({module:kd_modSurge,entryPoint:kd_entry,targets:[({format:"rgba16float",blend:kd_addBlend,})],}),primitive:({topology:"triangle-list",cullMode:"none",}),depthStencil:({format:"depth24plus",depthWriteEnabled:false,depthCompare:"less",}),}));
}
);
const kd_pipeSurgeVortex=kd_makeSurgePipe("pipe-surge-vortex","fs_surge_vortex");
const kd_pipeSurgeRing=kd_makeSurgePipe("pipe-surge-ring","fs_surge_ring");
const kd_pipeFurnaceShaft=kd_makeSurgePipe("pipe-furnace-shaft","fs_furnace_shaft");
const kd_pipeContactShadow=kd_device.createRenderPipeline(({label:"pipe-contact-shadow",layout:kd_plSurge,vertex:({module:kd_modContactShadow,entryPoint:"vs_contact_shadow",buffers:kd_pbrStaticBuffers,}),fragment:({module:kd_modContactShadow,entryPoint:"fs_contact_shadow",targets:[({format:"rgba16float",blend:kd_alphaBlend,})],}),primitive:({topology:"triangle-list",cullMode:"none",}),depthStencil:({format:"depth24plus",depthWriteEnabled:false,depthCompare:"less-equal",}),}));
const kd_pipeContactInk=kd_device.createRenderPipeline(({label:"pipe-contact-ink",layout:kd_plContactInk,vertex:({module:kd_modContactInk,entryPoint:"vs_contact_ink",buffers:[({arrayStride:kd_SHADER_STRIDES.CONTACT_INK_BYTES,stepMode:"instance",attributes:[kd_attribute(0,0,"float32x4"),kd_attribute(1,16,"float32x4"),kd_attribute(2,32,"float32x4")],})],}),fragment:({module:kd_modContactInk,entryPoint:"fs_contact_ink",targets:[({format:"rgba16float",blend:kd_addBlend,})],}),primitive:({topology:"triangle-list",cullMode:"none",}),depthStencil:({format:"depth24plus",depthWriteEnabled:false,depthCompare:"always",}),}));
const kd_pipeEmberCompute=(((((typeof kd_device.createComputePipeline)==="function")&&kd_modEmberCompute)&&kd_plEmberCompute)?kd_device.createComputePipeline(({label:"pipe-ember-compute",layout:kd_plEmberCompute,compute:({module:kd_modEmberCompute,entryPoint:"simulateEmbers",}),})):null);
const kd_pipeEmberRender=kd_device.createRenderPipeline(({label:"pipe-ember-render",layout:kd_plEmberRender,vertex:({module:kd_modEmberRender,entryPoint:"vs_ember",}),fragment:({module:kd_modEmberRender,entryPoint:"fs_ember",targets:[({format:"rgba16float",blend:kd_addBlend,})],}),primitive:({topology:"triangle-list",cullMode:"none",}),depthStencil:({format:"depth24plus",depthWriteEnabled:false,depthCompare:"less",}),}));
const kd_pipeRibbon=kd_device.createRenderPipeline(({label:"pipe-ribbon",layout:kd_plRibbon,vertex:({module:kd_modRibbon,entryPoint:"vs_ribbon",buffers:[({arrayStride:kd_SHADER_STRIDES.RIBBON_VERT_BYTES,attributes:[kd_attribute(0,0,"float32x3"),kd_attribute(1,12,"float32x2"),kd_attribute(2,20,"float32x4")],})],}),fragment:({module:kd_modRibbon,entryPoint:"fs_ribbon",targets:[({format:"rgba16float",blend:kd_addBlend,})],}),primitive:({topology:"triangle-list",cullMode:"none",}),depthStencil:({format:"depth24plus",depthWriteEnabled:false,depthCompare:"less",}),}));
const kd_makeParticlePipe=((kd_label,kd_blend)=>{
return kd_device.createRenderPipeline(({label:kd_label,layout:kd_plParticle,vertex:({module:kd_modParticle,entryPoint:"vs_particle",buffers:[({arrayStride:kd_SHADER_STRIDES.PARTICLE_BYTES,stepMode:"instance",attributes:[kd_attribute(0,0,"float32x4"),kd_attribute(1,16,"float32x4"),kd_attribute(2,32,"float32x4")],})],}),fragment:({module:kd_modParticle,entryPoint:"fs_particle",targets:[({format:"rgba16float",blend:kd_blend,})],}),primitive:({topology:"triangle-list",cullMode:"none",}),depthStencil:({format:"depth24plus",depthWriteEnabled:false,depthCompare:"less",}),}));
}
);
const kd_pipeParticleAlpha=kd_makeParticlePipe("pipe-particle-alpha",kd_alphaBlend);
const kd_pipeParticleAdd=kd_makeParticlePipe("pipe-particle-add",kd_addBlend);
const kd_pipeDecal=kd_device.createRenderPipeline(({label:"pipe-decal",layout:kd_plDecal,vertex:({module:kd_modDecal,entryPoint:"vs_decal",buffers:[({arrayStride:kd_SHADER_STRIDES.DECAL_BYTES,stepMode:"instance",attributes:[kd_attribute(0,0,"float32x4"),kd_attribute(1,16,"float32x4")],})],}),fragment:({module:kd_modDecal,entryPoint:"fs_decal",targets:[({format:"rgba16float",blend:kd_alphaBlend,})],}),primitive:({topology:"triangle-list",cullMode:"none",}),depthStencil:({format:"depth24plus",depthWriteEnabled:false,depthCompare:"less-equal",}),}));
const kd_pipeBloomThresh=kd_device.createRenderPipeline(({label:"pipe-bloom-thresh",layout:kd_plBloom,vertex:({module:kd_modBloom,entryPoint:"vs_full",}),fragment:({module:kd_modBloom,entryPoint:"fs_threshold",targets:[({format:"rgba16float",})],}),primitive:({topology:"triangle-list",}),}));
const kd_pipeBloomBlur=kd_device.createRenderPipeline(({label:"pipe-bloom-blur",layout:kd_plBloom,vertex:({module:kd_modBloom,entryPoint:"vs_full",}),fragment:({module:kd_modBloom,entryPoint:"fs_blur",targets:[({format:"rgba16float",})],}),primitive:({topology:"triangle-list",}),}));
const kd_pipePost=kd_device.createRenderPipeline(({label:"pipe-post",layout:kd_plPost,vertex:({module:kd_modPost,entryPoint:"vs_full",}),fragment:({module:kd_modPost,entryPoint:"fs_post",targets:[({format:kd_format,})],}),primitive:({topology:"triangle-list",}),}));
const kd_pipePostLdr=kd_device.createRenderPipeline(({label:"pipe-post-ldr",layout:kd_plPost,vertex:({module:kd_modPost,entryPoint:"vs_full",}),fragment:({module:kd_modPost,entryPoint:"fs_post",targets:[({format:"rgba8unorm",})],}),primitive:({topology:"triangle-list",}),}));
const kd_pipeFxaa=kd_device.createRenderPipeline(({label:"pipe-fxaa",layout:kd_plFxaa,vertex:({module:kd_modFxaa,entryPoint:"vs_fxaa",}),fragment:({module:kd_modFxaa,entryPoint:"fs_fxaa",targets:[({format:kd_format,})],}),primitive:({topology:"triangle-list",}),}));
const kd_shadowFrameBuf0=kd_createBuf(64,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"shadow-vp-0");
const kd_shadowFrameBuf1=kd_createBuf(64,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"shadow-vp-1");
const kd_frameBuf=kd_createBuf(kd_SHADER_STRIDES.FRAME_UNIFORM_BYTES,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"frame-uniforms");
const kd_jointBuf=kd_createBuf(((kd_maxJoints*4)*kd_SHADER_STRIDES.JOINT_BYTES),(kd_BUF_USAGE.STORAGE|kd_BUF_USAGE.COPY_DST),"joint-palettes");
const kd_ribbonBuf=kd_createBuf((kd_maxRibbonVerts*kd_SHADER_STRIDES.RIBBON_VERT_BYTES),(kd_BUF_USAGE.VERTEX|kd_BUF_USAGE.COPY_DST),"ribbons");
const kd_ribbonFrameBuf=kd_createBuf(64,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"ribbon-frame");
const kd_particleBuf=kd_createBuf((kd_maxParticles*kd_SHADER_STRIDES.PARTICLE_BYTES),(kd_BUF_USAGE.VERTEX|kd_BUF_USAGE.COPY_DST),"particles");
const kd_particleFrameAlphaBuf=kd_createBuf(96,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"particle-frame-alpha");
const kd_particleFrameAddBuf=kd_createBuf(96,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"particle-frame-add");
const kd_decalBuf=kd_createBuf((kd_maxDecals*kd_SHADER_STRIDES.DECAL_BYTES),(kd_BUF_USAGE.VERTEX|kd_BUF_USAGE.COPY_DST),"decals");
const kd_decalFrameBuf=kd_createBuf(80,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"decal-frame");
const kd_contactInkBuf=kd_createBuf((kd_SHADER_STRIDES.MAX_CONTACT_INKS*kd_SHADER_STRIDES.CONTACT_INK_BYTES),(kd_BUF_USAGE.VERTEX|kd_BUF_USAGE.COPY_DST),"contact-inks");
const kd_contactInkFrameBuf=kd_createBuf(kd_SHADER_STRIDES.CONTACT_INK_FRAME_BYTES,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"contact-ink-frame");
const kd_emberUniformBuf=kd_createBuf(kd_SHADER_STRIDES.EMBER_UNIFORM_BYTES,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"ember-uniforms");
const kd_emberBuf=kd_createBuf((kd_SHADER_STRIDES.EMBER_COUNT*kd_SHADER_STRIDES.EMBER_BYTES),(kd_BUF_USAGE.STORAGE|kd_BUF_USAGE.COPY_DST),"ember-storage");
const kd_emberRenderFrameBuf=kd_createBuf(96,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"ember-render-frame");
const kd_bloomThreshBuf=kd_createBuf(kd_SHADER_STRIDES.BLOOM_UNIFORM_BYTES,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"bloom-thresh-u");
const kd_bloomBlurHBuf=kd_createBuf(kd_SHADER_STRIDES.BLOOM_UNIFORM_BYTES,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"bloom-h-u");
const kd_bloomBlurVBuf=kd_createBuf(kd_SHADER_STRIDES.BLOOM_UNIFORM_BYTES,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"bloom-v-u");
const kd_postBuf=kd_createBuf(kd_SHADER_STRIDES.POST_UNIFORM_BYTES,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"post-u");
const kd_fxaaBuf=kd_createBuf(kd_SHADER_STRIDES.FXAA_UNIFORM_BYTES,(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),"fxaa-u");
const kd_seed=new (kd_env.Float32Array)((kd_SHADER_STRIDES.EMBER_COUNT*8));
const kd_phi=0.61803398875;
{const $start=0,$end=kd_SHADER_STRIDES.EMBER_COUNT;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_f1=((kd_i*kd_phi)%1);
const kd_f2=((((kd_i*0.38196601125)+0.173))%1);
const kd_f3=((((kd_i*0.75487766625)+0.419))%1);
const kd_b=(kd_i*8);
kd_seed[(kd_b+0)]=((-6)+(kd_f1*12));
kd_seed[(kd_b+1)]=(0.1+(kd_f2*4.7));
kd_seed[(kd_b+2)]=((-3.5)+(kd_f3*5));
kd_seed[(kd_b+3)]=kd_f3;
kd_seed[(kd_b+4)]=(((kd_f2-0.5))*0.18);
kd_seed[(kd_b+5)]=(0.12+(kd_f1*0.28));
kd_seed[(kd_b+6)]=(((kd_f1-0.5))*0.1);
kd_seed[(kd_b+7)]=(0.6+(kd_f2*0.8));
}
}
kd_uploadBuf(kd_emberBuf,kd_seed);
const kd_identityJoints=new (kd_env.Float32Array)(((kd_maxJoints*4)*16));
{const $start=0,$end=(kd_maxJoints*4);if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_transformsApi.mat4Identity(kd_identityJoints.subarray((kd_i*16),((kd_i*16)+16)));
}
}
kd_uploadBuf(kd_jointBuf,kd_identityJoints);
const kd_viewMat=new (kd_env.Float32Array)(16);
const kd_projMat=new (kd_env.Float32Array)(16);
const kd_viewProj=new (kd_env.Float32Array)(16);
const kd_shadowVP0=new (kd_env.Float32Array)(16);
const kd_shadowVP1=new (kd_env.Float32Array)(16);
const kd_lightView=new (kd_env.Float32Array)(16);
const kd_lightProj=new (kd_env.Float32Array)(16);
const kd_frameData=new (kd_env.Float32Array)((kd_SHADER_STRIDES.FRAME_UNIFORM_BYTES/4));
const kd_frameDataU32=new (kd_env.Uint32Array)(kd_frameData.buffer);
const kd_modelUniformScratch=new (kd_env.Float32Array)((kd_SHADER_STRIDES.MODEL_UNIFORM_BYTES/4));
const kd_modelUniformU32=new (kd_env.Uint32Array)(kd_modelUniformScratch.buffer);
const kd_surgeScratch=new (kd_env.Float32Array)((kd_SHADER_STRIDES.SURGE_UNIFORM_BYTES/4));
const kd_particleFrameData=new (kd_env.Float32Array)(24);
const kd_contactInkFrameData=new (kd_env.Float32Array)(24);
const kd_emberUniformData=new (kd_env.Float32Array)((kd_SHADER_STRIDES.EMBER_UNIFORM_BYTES/4));
const kd_emberUniformU32=new (kd_env.Uint32Array)(kd_emberUniformData.buffer);
const kd_emberRenderFrameData=new (kd_env.Float32Array)(24);
const kd_decalFrameData=new (kd_env.Float32Array)(20);
let kd_emberTime=0;
const kd_bloomData=new (kd_env.Float32Array)(4);
const kd_postData=new (kd_env.Float32Array)((kd_SHADER_STRIDES.POST_UNIFORM_BYTES/4));
const kd_fxaaData=new (kd_env.Float32Array)((kd_SHADER_STRIDES.FXAA_UNIFORM_BYTES/4));
const kd_filmState=new (kd_env.Float32Array)([0.62,0.5,0.5,0,0,0,1,0.65,0.2,0,0,0]);
const kd_particleStaging=new (kd_env.Float32Array)((kd_maxParticles*kd_SHADER_STRIDES.PARTICLE_FLOATS));
const kd_ribbonStaging=new (kd_env.Float32Array)((kd_maxRibbonVerts*kd_SHADER_STRIDES.RIBBON_VERT_FLOATS));
const kd_decalStaging=new (kd_env.Float32Array)((kd_maxDecals*kd_SHADER_STRIDES.DECAL_FLOATS));
const kd_contactInkStaging=new (kd_env.Float32Array)((kd_SHADER_STRIDES.MAX_CONTACT_INKS*kd_SHADER_STRIDES.CONTACT_INK_FLOATS));
const kd_objectUniforms=new (kd_env.Map)();
const kd_jointOffsets=new (kd_env.Map)();
const kd_morphState=new (kd_env.Map)();
const kd_morphSlotPool=[];
const kd_visibleModels=[];
const kd_tmpPos=[0,0,0];
const kd_tmpZeroPos=[0,0,0];
const kd_tmpUnitScale=[1,1,1];
const kd_tmpLightEye=[0,0,0];
const kd_tmpLightTarget=[0,0.8,0];
const kd_defaultCam=({pos:[0,1.8,7.2],target:[0,1,0],fov:38,near:0.1,far:120,});
const kd_defaultKeyDir=[(-0.36),(-0.86),(-0.35)];
const kd_defaultSpotPos=[(-3.5),5,2];
const kd_defaultFx=({bloomThresh:0.92,bloomStrength:0.42,exposure:1.08,contrast:1.04,saturation:1.03,vignette:0.24,});
const kd_decodedFrame=kd_DecodeStageFrame(new (kd_env.Uint8Array)([0x4b,0x53,0x54,0x31,1,0,0,0,0,0,0,0,0,0,0,0]),(void 0));
const kd_makeFrameBG=((kd_ignored)=>{
return kd_device.createBindGroup(({layout:kd_bglPbrFrame,entries:[kd_bindBuffer(0,kd_frameBuf),({binding:1,resource:kd_linearSampler,}),({binding:2,resource:kd_shadowSampler,}),({binding:3,resource:kd_shadow0.view,}),({binding:4,resource:kd_shadow1.view,}),({binding:5,resource:kd_iblBrdf.view,}),({binding:6,resource:kd_iblIrr.view,}),({binding:7,resource:kd_iblRad.view,})],}));
}
);
const kd_makeSteelFrameBG=((kd_ignored)=>{
return kd_device.createBindGroup(({layout:kd_bglSteelFrame,entries:[kd_bindBuffer(0,kd_frameBuf),({binding:2,resource:kd_shadowSampler,}),({binding:3,resource:kd_shadow0.view,}),({binding:4,resource:kd_shadow1.view,})],}));
}
);
let kd_bgPbrFrame=kd_makeFrameBG();
let kd_bgSteelFrame=kd_makeSteelFrameBG();
const kd_rebuildIblBindGroups=((kd_ignored)=>{
kd_bgPbrFrame=kd_makeFrameBG();
kd_bgSteelFrame=kd_makeSteelFrameBG();
}
);
const kd_bgShadow0=kd_device.createBindGroup(({layout:kd_bglShadowFrame,entries:[kd_bindBuffer(0,kd_shadowFrameBuf0)],}));
const kd_bgShadow1=kd_device.createBindGroup(({layout:kd_bglShadowFrame,entries:[kd_bindBuffer(0,kd_shadowFrameBuf1)],}));
const kd_bgRibbon=kd_device.createBindGroup(({layout:kd_bglRibbon,entries:[kd_bindBuffer(0,kd_ribbonFrameBuf)],}));
const kd_bgParticleAlpha=kd_device.createBindGroup(({layout:kd_bglParticle,entries:[kd_bindBuffer(0,kd_particleFrameAlphaBuf)],}));
const kd_bgParticleAdd=kd_device.createBindGroup(({layout:kd_bglParticle,entries:[kd_bindBuffer(0,kd_particleFrameAddBuf)],}));
const kd_bgContactInk=kd_device.createBindGroup(({layout:kd_bglContactInk,entries:[kd_bindBuffer(0,kd_contactInkFrameBuf)],}));
const kd_bgEmberCompute=((kd_bglEmberCompute&&kd_pipeEmberCompute)?kd_device.createBindGroup(({layout:kd_bglEmberCompute,entries:[kd_bindBuffer(0,kd_emberUniformBuf),kd_bindBuffer(1,kd_emberBuf)],})):null);
const kd_bgEmberRender=kd_device.createBindGroup(({layout:kd_bglEmberRender,entries:[kd_bindBuffer(0,kd_emberRenderFrameBuf),kd_bindBuffer(1,kd_emberBuf)],}));
const kd_makeDecalBG=((kd_ignored)=>{
return kd_device.createBindGroup(({layout:kd_bglDecal,entries:[kd_bindBuffer(0,kd_decalFrameBuf),({binding:1,resource:kd_clampSampler,}),({binding:2,resource:kd_decalAlbedo.view,}),({binding:3,resource:kd_decalEmissive.view,})],}));
}
);
let kd_bgDecal=kd_makeDecalBG();
let kd_bgBloomThresh=null;
let kd_bgBloomH=null;
let kd_bgBloomV=null;
let kd_bgPost=null;
let kd_bgFxaa=null;
const kd_rebuildPostBindGroups=((kd_ignored)=>{
kd_bgBloomThresh=kd_device.createBindGroup(({layout:kd_bglBloom,entries:[({binding:0,resource:kd_hdrTarget.view,}),({binding:1,resource:kd_clampSampler,}),kd_bindBuffer(2,kd_bloomThreshBuf)],}));
kd_bgBloomH=kd_device.createBindGroup(({layout:kd_bglBloom,entries:[({binding:0,resource:kd_bloomA.view,}),({binding:1,resource:kd_clampSampler,}),kd_bindBuffer(2,kd_bloomBlurHBuf)],}));
kd_bgBloomV=kd_device.createBindGroup(({layout:kd_bglBloom,entries:[({binding:0,resource:kd_bloomB.view,}),({binding:1,resource:kd_clampSampler,}),kd_bindBuffer(2,kd_bloomBlurVBuf)],}));
kd_bgPost=kd_device.createBindGroup(({layout:kd_bglPost,entries:[({binding:0,resource:kd_hdrTarget.view,}),({binding:1,resource:kd_bloomA.view,}),({binding:2,resource:kd_clampSampler,}),kd_bindBuffer(3,kd_postBuf)],}));
kd_bgFxaa=kd_device.createBindGroup(({layout:kd_bglFxaa,entries:[({binding:0,resource:kd_ldrTarget.view,}),({binding:1,resource:kd_clampSampler,}),kd_bindBuffer(2,kd_fxaaBuf)],}));
}
);
kd_rebuildPostBindGroups();
const kd_resolveTex=((kd_ref,kd_fallback)=>{
if(!(kd_ref)){
return kd_fallback;
}
if(((typeof kd_ref)==="string")){
return (kd_textures.get(kd_ref)||kd_fallback);
}
if(kd_ref.view){
return kd_ref;
}
return kd_fallback;
}
);
const kd_createMeshEntry=((kd_idHash,kd_desc,kd_givenIdxSuffix)=>{
const kd_idxSuffix=((kd_givenIdxSuffix===(void 0))?0:kd_givenIdxSuffix);
const kd_skinned=kd_env.Boolean(kd_desc.skinned);
const kd_jointsU8=(kd_skinned&&((((kd_desc.jointsFormat==="uint8x4")||(kd_desc.jointsComponentType===5121))||(((!kd_desc.jointsFormat)&&(!kd_desc.jointsComponentType))&&(kd_desc.joints instanceof kd_env.Uint8Array)))));
const kd_mat=(kd_desc.material||({}));
const kd_kind=(kd_mat.kind||"pbr");
const kd_makeAttrBuf=((kd_src,kd_label)=>{
const kd_view=kd_frames.toBytesView(kd_src);
const kd_buf=kd_createBuf(kd_view.byteLength,(kd_BUF_USAGE.VERTEX|kd_BUF_USAGE.COPY_DST),kd_label);
kd_uploadBuf(kd_buf,kd_view);
return kd_buf;
}
);
const kd_posBuf=kd_makeAttrBuf(kd_desc.positions,(((("mesh-"+kd_env.String(kd_idHash))+"-")+kd_env.String(kd_idxSuffix))+"-pos"));
const kd_nrmBuf=(kd_desc.normals?kd_makeAttrBuf(kd_desc.normals,(((("mesh-"+kd_env.String(kd_idHash))+"-")+kd_env.String(kd_idxSuffix))+"-nrm")):kd_makeAttrBuf(new (kd_env.Float32Array)((kd_desc.vertexCount*3)),(((("mesh-"+kd_env.String(kd_idHash))+"-")+kd_env.String(kd_idxSuffix))+"-nrm-zero")));
const kd_uvBuf=(kd_desc.uvs?kd_makeAttrBuf(kd_desc.uvs,(((("mesh-"+kd_env.String(kd_idHash))+"-")+kd_env.String(kd_idxSuffix))+"-uv")):kd_makeAttrBuf(new (kd_env.Float32Array)((kd_desc.vertexCount*2)),(((("mesh-"+kd_env.String(kd_idHash))+"-")+kd_env.String(kd_idxSuffix))+"-uv-zero")));
const kd_jointAttrBuf=((kd_skinned&&kd_desc.joints)?kd_makeAttrBuf(kd_desc.joints,(((("mesh-"+kd_env.String(kd_idHash))+"-")+kd_env.String(kd_idxSuffix))+"-joints")):null);
const kd_weightAttrBuf=((kd_skinned&&kd_desc.weights)?kd_makeAttrBuf(kd_desc.weights,(((("mesh-"+kd_env.String(kd_idHash))+"-")+kd_env.String(kd_idxSuffix))+"-weights")):null);
let kd_idxBuf=null;
let kd_idxFormat=(kd_desc.indexFormat||"uint16");
let kd_idxCount=(kd_desc.indexCount||0);
if(kd_desc.indices){
const kd_idxView=kd_frames.toBytesView(kd_desc.indices);
if(((!kd_desc.indexFormat)&&(kd_desc.indices instanceof kd_env.Uint32Array))){
kd_idxFormat="uint32";
}
if((!kd_idxCount)){
kd_idxCount=(kd_idxView.byteLength/(((kd_idxFormat==="uint32")?4:2)));
}
kd_idxBuf=kd_createBuf(kd_idxView.byteLength,(kd_BUF_USAGE.INDEX|kd_BUF_USAGE.COPY_DST),(((("mesh-"+kd_env.String(kd_idHash))+"-")+kd_env.String(kd_idxSuffix))+"-idx"));
kd_uploadBuf(kd_idxBuf,kd_idxView);
}
const kd_uBuf=kd_createBuf((((((kd_kind==="surgeVortex")||(kd_kind==="surgeRing"))||(kd_kind==="furnaceShaft"))||(kd_kind==="contactShadow"))?kd_SHADER_STRIDES.SURGE_UNIFORM_BYTES:kd_SHADER_STRIDES.MODEL_UNIFORM_BYTES),(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),(((("mesh-"+kd_env.String(kd_idHash))+"-")+kd_env.String(kd_idxSuffix))+"-u"));
const kd_baseTex=kd_resolveTex(kd_mat.baseTex,kd_fallbackWhite);
const kd_mrTex=kd_resolveTex(kd_mat.mrTex,kd_fallbackWhite);
const kd_nrmTex=kd_resolveTex(kd_mat.normalTex,kd_fallbackNormal);
const kd_emisTex=kd_resolveTex(kd_mat.emissiveTex,kd_fallbackBlack);
let kd_texFlags=0;
if(kd_mat.baseTex){
kd_texFlags|=1;
}
if(kd_mat.mrTex){
kd_texFlags|=2;
}
if(kd_mat.normalTex){
kd_texFlags|=4;
}
if(kd_mat.emissiveTex){
kd_texFlags|=8;
}
const kd_material=({baseColor:(kd_mat.baseColor||(((kd_kind==="arenaFloor")?[]:[1,1,1,1]))),coreColor:(kd_mat.coreColor||[1,0.95,0.8]),emissive:(kd_mat.emissive||[0,0,0]),metallic:(kd_mat.metallic??0.2),roughness:(kd_mat.roughness??(((kd_kind==="arenaFloor")?(void 0):0.65))),rimColor:(kd_mat.rimColor||(((kd_kind==="arenaFloor")?[]:[0.4,0.85,1]))),rimGain:(kd_mat.rimGain??0.28),texFlags:kd_texFlags,extra:(kd_mat.extra??0),});
const kd_references=({baseTex:kd_textureKey(kd_mat.baseTex),mrTex:kd_textureKey(kd_mat.mrTex),normalTex:kd_textureKey(kd_mat.normalTex),emissiveTex:kd_textureKey(kd_mat.emissiveTex),rawBase:(kd_mat.baseTex||null),rawMr:(kd_mat.mrTex||null),rawNormal:(kd_mat.normalTex||null),rawEmis:(kd_mat.emissiveTex||null),});
const kd_shadowGroup=kd_device.createBindGroup(({layout:(kd_skinned?kd_bglShadowModelSkinned:kd_bglShadowModelStatic),entries:(kd_skinned?[kd_bindBuffer(0,kd_uBuf),kd_bindBuffer(1,kd_jointBuf)]:[kd_bindBuffer(0,kd_uBuf)]),}));
const kd_entry=({idHash:kd_idHash,kind:kd_kind,skinned:kd_skinned,jointsU8:kd_jointsU8,doubleSided:kd_env.Boolean((kd_desc.doubleSided||kd_mat.doubleSided)),castShadow:(kd_desc.castShadow??(kd_kind==="pbr")),posBuf:kd_posBuf,nrmBuf:kd_nrmBuf,uvBuf:kd_uvBuf,jointAttrBuf:kd_jointAttrBuf,weightAttrBuf:kd_weightAttrBuf,idxBuf:kd_idxBuf,idxFormat:kd_idxFormat,idxCount:kd_idxCount,vertexCount:(kd_desc.vertexCount||0),uBuf:kd_uBuf,mat:kd_material,matRefs:kd_references,shadowBG:kd_shadowGroup,mainBG:null,});
const kd_buildMainBG=((kd_ignored)=>{
if(((((kd_kind==="surgeVortex")||(kd_kind==="surgeRing"))||(kd_kind==="furnaceShaft"))||(kd_kind==="contactShadow"))){
kd_entry.mainBG=kd_device.createBindGroup(({layout:kd_bglSurge,entries:[kd_bindBuffer(0,kd_uBuf)],}));
}
else if((kd_kind==="steel")){
kd_entry.mainBG=kd_device.createBindGroup(({layout:kd_bglSteelModel,entries:[kd_bindBuffer(0,kd_uBuf)],}));
}
else if((kd_kind==="arenaFloor")){
kd_entry.mainBG=kd_device.createBindGroup(({layout:kd_bglArenaFloorModel,entries:[kd_bindBuffer(0,kd_uBuf)],}));
}
else {
const kd_bT=kd_resolveTex(kd_entry.matRefs.rawBase,kd_fallbackWhite);
const kd_mT=kd_resolveTex(kd_entry.matRefs.rawMr,kd_fallbackWhite);
const kd_nT=kd_resolveTex(kd_entry.matRefs.rawNormal,kd_fallbackNormal);
const kd_eT=kd_resolveTex(kd_entry.matRefs.rawEmis,kd_fallbackBlack);
const kd_pbrEntries=[kd_bindBuffer(0,kd_uBuf),({binding:2,resource:kd_bT.view,}),({binding:3,resource:kd_mT.view,}),({binding:4,resource:kd_nT.view,}),({binding:5,resource:kd_eT.view,})];
if(kd_skinned){
kd_pbrEntries.splice(1,0,kd_bindBuffer(1,kd_jointBuf));
}
kd_entry.mainBG=kd_device.createBindGroup(({layout:(kd_skinned?kd_bglPbrModelSkinned:kd_bglPbrModelStatic),entries:kd_pbrEntries,}));
}
}
);
kd_entry.rebuildMainBG=kd_buildMainBG;
kd_buildMainBG();
return kd_entry;
}
);
const kd_registerMesh=((kd_idOrHash,kd_desc)=>{
const kd_idHash=kd_HashName(kd_idOrHash);
if(kd_env.Array.isArray(kd_desc.submeshes)){
const kd_prev=kd_meshes.get(kd_idHash);
if(kd_prev){
for(const kd_e of kd_prev){
kd_destroyMeshEntry(kd_e);
}
}
kd_meshes.set(kd_idHash,kd_desc.submeshes.map(((kd_sub,kd_i)=>{
return kd_createMeshEntry(kd_idHash,kd_sub,kd_i);
}
)));
}
else if((kd_desc.append&&kd_meshes.has(kd_idHash))){
const kd_list=kd_meshes.get(kd_idHash);
kd_list.push(kd_createMeshEntry(kd_idHash,kd_desc,kd_list.length));
}
else {
const kd_prev=kd_meshes.get(kd_idHash);
if(kd_prev){
for(const kd_e of kd_prev){
kd_destroyMeshEntry(kd_e);
}
}
kd_meshes.set(kd_idHash,[kd_createMeshEntry(kd_idHash,kd_desc,0)]);
}
return kd_idHash;
}
);
const kd_unregisterMesh=((kd_idOrHash)=>{
const kd_idHash=kd_HashName(kd_idOrHash);
const kd_prev=kd_meshes.get(kd_idHash);
if(kd_prev){
for(const kd_e of kd_prev){
kd_destroyMeshEntry(kd_e);
}
kd_meshes.delete(kd_idHash);
}
}
);
const kd_rebuildMeshesForTexture=((kd_key,kd_prevRecord,kd_nextRecord)=>{
const kd_matchesPrev=((kd_raw)=>{
return ((kd_prevRecord&&kd_raw)&&(((kd_raw===kd_prevRecord)||(kd_raw.tex===kd_prevRecord.tex))));
}
);
for(const kd_list of kd_meshes.values()){
for(const kd_entry of kd_list){
const kd_r=kd_entry.matRefs;
if((!kd_r)){
continue;
}
let kd_touched=((((kd_r.baseTex===kd_key)||(kd_r.mrTex===kd_key))||(kd_r.normalTex===kd_key))||(kd_r.emissiveTex===kd_key));
if(kd_matchesPrev(kd_r.rawBase)){
kd_r.rawBase=kd_nextRecord;
kd_touched=true;
}
if(kd_matchesPrev(kd_r.rawMr)){
kd_r.rawMr=kd_nextRecord;
kd_touched=true;
}
if(kd_matchesPrev(kd_r.rawNormal)){
kd_r.rawNormal=kd_nextRecord;
kd_touched=true;
}
if(kd_matchesPrev(kd_r.rawEmis)){
kd_r.rawEmis=kd_nextRecord;
kd_touched=true;
}
if(kd_touched){
(kd_entry?.["rebuildMainBG"]?.());
}
}
}
}
);
const kd_uploadTexture=(async(kd_key,kd_source)=>{
if(kd_disposed){
return null;
}
let kd_record=(void 0);
if((((kd_source&&kd_source.data)&&kd_source.width)&&kd_source.height)){
const kd_fmt=(kd_source.format||"rgba8unorm");
const kd_bytes=kd_frames.toBytesView(kd_source.data);
const kd_bpp=((kd_fmt==="rgba16float")?8:((kd_fmt==="rgba32float")?16:4));
const kd_tex=kd_trackTex(kd_device.createTexture(({label:("tex-"+kd_env.String(kd_key)),size:[kd_source.width,kd_source.height,1],format:kd_fmt,usage:(kd_TEX_USAGE.TEXTURE_BINDING|kd_TEX_USAGE.COPY_DST),})));
kd_device.queue.writeTexture(({texture:kd_tex,}),kd_bytes,({bytesPerRow:(kd_source.width*kd_bpp),rowsPerImage:kd_source.height,}),[kd_source.width,kd_source.height,1]);
kd_record=({tex:kd_tex,view:kd_tex.createView(),});
}
else {
let kd_bitmap=kd_source;
if(((kd_source instanceof kd_env.Uint8Array)||(kd_source instanceof kd_env.ArrayBuffer))){
const kd_blob=new (kd_env.Blob)([kd_source],({type:"image/png",}));
kd_bitmap=(await kd_env.createImageBitmap(kd_blob,({premultiplyAlpha:"none",colorSpaceConversion:"none",})));
}
if(kd_disposed){
return null;
}
const kd_w=(kd_bitmap.width||1);
const kd_h=(kd_bitmap.height||1);
const kd_tex=kd_trackTex(kd_device.createTexture(({label:("tex-"+kd_env.String(kd_key)),size:[kd_w,kd_h,1],format:"rgba8unorm",usage:((kd_TEX_USAGE.TEXTURE_BINDING|kd_TEX_USAGE.COPY_DST)|kd_TEX_USAGE.RENDER_ATTACHMENT),})));
kd_device.queue.copyExternalImageToTexture(({source:kd_bitmap,}),({texture:kd_tex,}),[kd_w,kd_h]);
kd_record=({tex:kd_tex,view:kd_tex.createView(),});
}
const kd_prev=kd_textures.get(kd_key);
kd_textures.set(kd_key,kd_record);
kd_rebuildMeshesForTexture(kd_key,kd_prev,kd_record);
if((kd_key==="decal-albedo")){
kd_decalAlbedo=kd_record;
kd_bgDecal=kd_makeDecalBG();
}
if((kd_key==="decal-emissive")){
kd_decalEmissive=kd_record;
kd_bgDecal=kd_makeDecalBG();
}
if((kd_prev&&(kd_prev!==kd_record))){
kd_destroyTex(kd_prev.tex);
}
return kd_record;
}
);
const kd_uploadKtx2=(async(kd_slot,kd_bytes)=>{
if(kd_disposed){
return null;
}
if((((kd_slot!=="brdf")&&(kd_slot!=="irradiance"))&&(kd_slot!=="radiance"))){
((e)=>{throw e})(new (kd_env.Error)(("Unknown KTX2 IBL slot="+kd_env.String(kd_slot))));
}
const kd_decoded=(await kd_DecodeKtx2(kd_bytes));
if(kd_disposed){
return null;
}
const kd_isCube=(kd_decoded.faces===6);
const kd_depthOrLayers=(kd_isCube?6:1);
const kd_tex=kd_trackTex(kd_device.createTexture(({label:("ibl-"+kd_env.String(kd_slot)),size:[kd_decoded.width,kd_decoded.height,kd_depthOrLayers],mipLevelCount:kd_decoded.mips.length,format:kd_decoded.format,usage:(kd_TEX_USAGE.TEXTURE_BINDING|kd_TEX_USAGE.COPY_DST),})));
{const $start=0,$end=kd_decoded.mips.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_lv=$start;kd_lv<$end;kd_lv++){
const kd_scale=kd_env.Math.pow(2,kd_lv);
const kd_mw=kd_env.Math.max(1,kd_env.Math.floor((kd_decoded.width/kd_scale)));
const kd_mh=kd_env.Math.max(1,kd_env.Math.floor((kd_decoded.height/kd_scale)));
const kd_bpr=(kd_mw*kd_decoded.bytesPerPixel);
kd_device.queue.writeTexture(({texture:kd_tex,mipLevel:kd_lv,}),kd_decoded.mips[kd_lv],({bytesPerRow:kd_bpr,rowsPerImage:kd_mh,}),[kd_mw,kd_mh,kd_depthOrLayers]);
}
}
const kd_record=({tex:kd_tex,view:kd_tex.createView((kd_isCube?({dimension:"cube",}):(void 0))),});
let kd_prevTex=null;
if((kd_slot==="brdf")){
kd_prevTex=(kd_iblBrdf?.["tex"]);
kd_iblBrdf=kd_record;
}
else if((kd_slot==="irradiance")){
kd_prevTex=(kd_iblIrr?.["tex"]);
kd_iblIrr=kd_record;
}
else {
kd_prevTex=(kd_iblRad?.["tex"]);
kd_iblRad=kd_record;
}
kd_rebuildIblBindGroups();
kd_destroyTex(kd_prevTex);
return kd_record;
}
);
const kd_setIBL=(async(kd_givenBundle)=>{
const kd_bundle=((kd_givenBundle===(void 0))?({}):kd_givenBundle);
if(kd_bundle.brdf){
(await kd_uploadKtx2("brdf",kd_bundle.brdf));
}
if(kd_bundle.irradiance){
(await kd_uploadKtx2("irradiance",kd_bundle.irradiance));
}
if(kd_bundle.radiance){
(await kd_uploadKtx2("radiance",kd_bundle.radiance));
}
}
);
const kd_uploadDecalAtlas=(async(kd_albedoSource,kd_emissiveSource)=>{
if(kd_disposed){
return ;
}
if(kd_albedoSource){
(await kd_uploadTexture("decal-albedo",kd_albedoSource));
}
if(kd_disposed){
return ;
}
if(kd_emissiveSource){
(await kd_uploadTexture("decal-emissive",kd_emissiveSource));
}
}
);
const kd_setFxaa=((kd_enabled)=>{
kd_fxaaEnabled=kd_env.Boolean(kd_enabled);
kd_diag.fxaaEnabled=kd_fxaaEnabled;
return kd_publishDiag();
}
);
const kd_resize=((kd_w,kd_h)=>{
const kd_nw=kd_env.Math.max(1,(kd_w|0));
const kd_nh=kd_env.Math.max(1,(kd_h|0));
if(((kd_nw===kd_width)&&(kd_nh===kd_height))){
return ;
}
kd_width=kd_nw;
kd_height=kd_nh;
if(kd_canvas){
kd_canvas.width=kd_width;
kd_canvas.height=kd_height;
}
kd_createRenderTargets(kd_width,kd_height);
kd_rebuildPostBindGroups();
kd_diag.width=kd_width;
kd_diag.height=kd_height;
return kd_publishDiag();
}
);
const kd_drawMeshGeom=((kd_pass,kd_mesh)=>{
kd_pass.setVertexBuffer(0,kd_mesh.posBuf);
kd_pass.setVertexBuffer(1,kd_mesh.nrmBuf);
kd_pass.setVertexBuffer(2,kd_mesh.uvBuf);
if(((kd_mesh.skinned&&kd_mesh.jointAttrBuf)&&kd_mesh.weightAttrBuf)){
kd_pass.setVertexBuffer(3,kd_mesh.jointAttrBuf);
kd_pass.setVertexBuffer(4,kd_mesh.weightAttrBuf);
}
if(kd_mesh.idxBuf){
kd_pass.setIndexBuffer(kd_mesh.idxBuf,kd_mesh.idxFormat);
kd_pass.drawIndexed(kd_mesh.idxCount);
}
else {
kd_pass.draw(kd_mesh.vertexCount);
}
}
);
const kd_render=((kd_givenInput)=>{
const kd_input=((kd_givenInput===(void 0))?({}):kd_givenInput);
let kd_drawCalls=0;
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
const kd_stageBytes=kd_input.stageBytes;
if((!kd_stageBytes)){
((e)=>{throw e})(new (kd_env.Error)("render() requires stageBytes (KST1 frame)"));
}
kd_DecodeStageFrame(kd_stageBytes,kd_decodedFrame);
if(kd_decodedFrame.error){
((e)=>{throw e})(new (kd_env.Error)(kd_decodedFrame.error));
}
const kd_validateObjectUniformLength=((kd_key,kd_vals)=>{
const kd_list=kd_meshes.get(kd_key);
if(!(kd_list)){
return ;
}
{const $start=0,$end=kd_list.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_s=$start;kd_s<$end;kd_s++){
const kd_kind=kd_list[kd_s].kind;
if((((((kd_kind==="surgeVortex")||(kd_kind==="surgeRing"))||(kd_kind==="furnaceShaft")))&&(kd_vals.length<3))){
((e)=>{throw e})(new (kd_env.Error)((((("Invalid "+kd_env.String(kd_kind))+" uniform length=")+kd_env.String(kd_vals.length))+" (need >= 3)")));
}
}
}
}
);
const kd_setObjectUniform=((kd_key,kd_vals)=>{
if((((!kd_vals)||(kd_vals.length===0))||(!kd_frames.allFiniteF32(kd_vals)))){
((e)=>{throw e})(new (kd_env.Error)(("Invalid object uniform override for key="+kd_env.String(kd_key))));
}
kd_validateObjectUniformLength(kd_key,kd_vals);
let kd_owned=kd_objectUniforms.get(kd_key);
if((!kd_owned)){
if((kd_objectUniforms.size>=kd_MAX_OBJECT_UNIFORMS)){
kd_objectUniforms.delete(kd_objectUniforms.keys().next().value);
}
kd_owned=new (kd_env.Float32Array)(kd_vals.length);
kd_objectUniforms.set(kd_key,kd_owned);
}
else if((kd_owned.length!==kd_vals.length)){
kd_owned=new (kd_env.Float32Array)(kd_vals.length);
kd_objectUniforms.set(kd_key,kd_owned);
}
{const $start=0,$end=kd_vals.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_owned[kd_j]=kd_env.Math.fround(kd_vals[kd_j]);
}
}
}
);
{const $start=0,$end=kd_decodedFrame.uniforms.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_u=kd_decodedFrame.uniforms[kd_i];
if((kd_u.targetKind===0)){
kd_validateObjectUniformLength(kd_u.idHash,kd_u.values);
}
}
}
if(kd_input.uniformOverrides){
for(const kd_row of kd_env.Object.entries(kd_input.uniformOverrides)){
const kd_k=kd_row[0];
const kd_v=kd_row[1];
if((((!kd_v)||(kd_v.length===0))||(!kd_frames.allFiniteF32(kd_v)))){
((e)=>{throw e})(new (kd_env.Error)(("Invalid uniform override for key="+kd_env.String(kd_k))));
}
kd_validateObjectUniformLength(kd_frames.toIdHash(kd_k),kd_v);
}
}
{const $start=0,$end=kd_decodedFrame.uniforms.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_u=kd_decodedFrame.uniforms[kd_i];
if((kd_u.targetKind===1)){
const kd_n=kd_env.Math.min(kd_u.values.length,kd_filmState.length);
{const $start=0,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
kd_filmState[kd_j]=kd_u.values[kd_j];
}
}
}
else {
kd_setObjectUniform(kd_u.idHash,kd_u.values);
}
}
}
if(kd_input.uniformOverrides){
for(const kd_row of kd_env.Object.entries(kd_input.uniformOverrides)){
const kd_k=kd_row[0];
const kd_v=kd_row[1];
kd_setObjectUniform(kd_frames.toIdHash(kd_k),kd_v);
}
}
kd_morphState.clear();
{const $start=0,$end=kd_decodedFrame.morphs.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_mp=kd_decodedFrame.morphs[kd_i];
let kd_slot=kd_morphSlotPool[kd_i];
if((!kd_slot)){
kd_slot=({dissolve:0,pulse:0,});
kd_morphSlotPool[kd_i]=kd_slot;
}
let kd_pulse=0;
{const $start=0,$end=kd_mp.weightCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_w=$start;kd_w<$end;kd_w++){
if((kd_mp.weights[kd_w]>kd_pulse)){
kd_pulse=kd_mp.weights[kd_w];
}
}
}
kd_slot.dissolve=kd_mp.dissolve;
kd_slot.pulse=kd_pulse;
kd_morphState.set(kd_mp.idHash,kd_slot);
}
}
kd_jointOffsets.clear();
if(kd_input.jointPalettes){
if((kd_input.jointPalettes.data&&kd_input.jointPalettes.offsets)){
kd_uploadBuf(kd_jointBuf,kd_input.jointPalettes.data);
for(const kd_row of kd_env.Object.entries(kd_input.jointPalettes.offsets)){
const kd_k=kd_row[0];
const kd_off=kd_row[1];
kd_jointOffsets.set(kd_frames.toIdHash(kd_k),(kd_off|0));
}
}
else {
let kd_cursor=0;
const kd_entries=((kd_input.jointPalettes instanceof kd_env.Map)?kd_input.jointPalettes.entries():kd_env.Object.entries(kd_input.jointPalettes));
for(const kd_row of kd_entries){
const kd_k=kd_row[0];
const kd_matPalette=kd_row[1];
if(((!kd_matPalette)||(!kd_matPalette.byteLength))){
continue;
}
const kd_matCount=kd_env.Math.floor((kd_matPalette.byteLength/kd_SHADER_STRIDES.JOINT_BYTES));
if(((kd_cursor+kd_matCount)>(kd_maxJoints*4))){
break;
}
kd_uploadBuf(kd_jointBuf,kd_matPalette,(kd_cursor*kd_SHADER_STRIDES.JOINT_BYTES));
kd_jointOffsets.set(kd_frames.toIdHash(kd_k),kd_cursor);
kd_cursor+=kd_matCount;
}
}
}
const kd_cam=(kd_decodedFrame.camera||kd_defaultCam);
const kd_basis=kd_transformsApi.packLookAt(kd_cam.pos,kd_cam.target,kd_viewMat);
kd_transformsApi.packPerspectiveZO(kd_cam.fov,(kd_width/kd_height),kd_cam.near,kd_cam.far,kd_projMat);
kd_transformsApi.mat4Mul(kd_projMat,kd_viewMat,kd_viewProj);
const kd_lightCount=kd_env.Math.min(kd_decodedFrame.lights.length,kd_SHADER_STRIDES.MAX_DYNAMIC_LIGHTS);
let kd_keyLight=null;
let kd_spotLight=null;
let kd_shadowIdx0=kd_NO_SHADOW_INDEX;
let kd_shadowIdx1=kd_NO_SHADOW_INDEX;
{const $start=0,$end=kd_lightCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_L=kd_decodedFrame.lights[kd_i];
if(((!kd_keyLight)&&(kd_L.kind===0))){
kd_keyLight=kd_L;
kd_shadowIdx0=kd_i;
}
else if(((!kd_spotLight)&&(kd_L.kind===2))){
kd_spotLight=kd_L;
kd_shadowIdx1=kd_i;
}
}
}
const kd_l0Dir=(kd_keyLight?kd_keyLight.dir:kd_defaultKeyDir);
kd_tmpLightEye[0]=((-kd_l0Dir[0])*12);
kd_tmpLightEye[1]=((-kd_l0Dir[1])*12);
kd_tmpLightEye[2]=((-kd_l0Dir[2])*12);
kd_transformsApi.packLookAt(kd_tmpLightEye,kd_tmpLightTarget,kd_lightView);
kd_transformsApi.packOrthoZO((-5.5),5.5,(-3.5),5.5,1,24,kd_lightProj);
kd_transformsApi.mat4Mul(kd_lightProj,kd_lightView,kd_shadowVP0);
const kd_l1Pos=(kd_spotLight?kd_spotLight.pos:kd_defaultSpotPos);
kd_transformsApi.packLookAt(kd_l1Pos,kd_tmpLightTarget,kd_lightView);
kd_transformsApi.packPerspectiveZO(55,1,0.5,24,kd_lightProj);
kd_transformsApi.mat4Mul(kd_lightProj,kd_lightView,kd_shadowVP1);
kd_uploadBuf(kd_shadowFrameBuf0,kd_shadowVP0);
kd_uploadBuf(kd_shadowFrameBuf1,kd_shadowVP1);
kd_frameData.fill(0);
kd_frameData.set(kd_viewProj,0);
kd_frameData.set(kd_shadowVP0,16);
kd_frameData.set(kd_shadowVP1,32);
kd_frameData[48]=kd_cam.pos[0];
kd_frameData[49]=kd_cam.pos[1];
kd_frameData[50]=kd_cam.pos[2];
kd_frameData[51]=kd_filmState[11];
const kd_atm=kd_decodedFrame.atmosphere;
if(kd_atm){
kd_frameData[52]=kd_atm.ambientRgb[0];
kd_frameData[53]=kd_atm.ambientRgb[1];
kd_frameData[54]=kd_atm.ambientRgb[2];
kd_frameData[55]=kd_atm.envIntensity;
kd_frameData[56]=kd_atm.fogRgb[0];
kd_frameData[57]=kd_atm.fogRgb[1];
kd_frameData[58]=kd_atm.fogRgb[2];
kd_frameData[59]=kd_atm.fogDensity;
kd_frameData[77]=kd_atm.fogHeightFalloff;
kd_frameData[78]=kd_atm.fogStart;
}
else {
kd_frameData[52]=0.14;
kd_frameData[53]=0.17;
kd_frameData[54]=0.24;
kd_frameData[55]=0.78;
kd_frameData[56]=0.027;
kd_frameData[57]=0.047;
kd_frameData[58]=0.086;
kd_frameData[59]=0.038;
kd_frameData[77]=0;
kd_frameData[78]=0;
}
kd_frameDataU32[60]=kd_lightCount;
kd_frameDataU32[61]=((((kd_shadowIdx0!==kd_NO_SHADOW_INDEX)?1:0))+(((kd_shadowIdx1!==kd_NO_SHADOW_INDEX)?1:0)));
kd_frameDataU32[62]=kd_shadowIdx0;
kd_frameDataU32[63]=kd_shadowIdx1;
{const $start=0,$end=kd_lightCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_L=kd_decodedFrame.lights[kd_i];
const kd_base=(64+(kd_i*16));
if(((kd_base+16)>kd_frameData.length)){
break;
}
kd_frameData[(kd_base+0)]=kd_L.pos[0];
kd_frameData[(kd_base+1)]=kd_L.pos[1];
kd_frameData[(kd_base+2)]=kd_L.pos[2];
kd_frameData[(kd_base+3)]=kd_L.kind;
kd_frameData[(kd_base+4)]=kd_L.dir[0];
kd_frameData[(kd_base+5)]=kd_L.dir[1];
kd_frameData[(kd_base+6)]=kd_L.dir[2];
kd_frameData[(kd_base+7)]=kd_L.range;
kd_frameData[(kd_base+8)]=kd_L.rgb[0];
kd_frameData[(kd_base+9)]=kd_L.rgb[1];
kd_frameData[(kd_base+10)]=kd_L.rgb[2];
kd_frameData[(kd_base+11)]=kd_L.intensity;
kd_frameData[(kd_base+12)]=kd_env.Math.cos((((kd_L.cone?kd_L.cone:0.75))*0.5));
}
}
kd_uploadBuf(kd_frameBuf,kd_frameData);
const kd_particleFloats=(kd_input.particles||null);
const kd_particleCount=kd_clampRowCount(kd_particleFloats,kd_SHADER_STRIDES.PARTICLE_FLOATS,kd_input.particleCount,kd_maxParticles);
if((kd_particleCount>0)){
const kd_pSlice=kd_toF32Slice(kd_particleFloats,(kd_particleCount*kd_SHADER_STRIDES.PARTICLE_FLOATS),kd_particleStaging);
if((!kd_frames.allFiniteF32(kd_pSlice))){
((e)=>{throw e})(new (kd_env.Error)("Invalid non-finite particle data"));
}
kd_uploadBuf(kd_particleBuf,kd_pSlice);
}
const kd_ribbonFloats=(kd_input.ribbons||null);
const kd_ribbonVertCount=kd_clampRowCount(kd_ribbonFloats,kd_SHADER_STRIDES.RIBBON_VERT_FLOATS,kd_input.ribbonVertexCount,kd_maxRibbonVerts);
if((kd_ribbonVertCount>0)){
const kd_rSlice=kd_toF32Slice(kd_ribbonFloats,(kd_ribbonVertCount*kd_SHADER_STRIDES.RIBBON_VERT_FLOATS),kd_ribbonStaging);
if((!kd_frames.allFiniteF32(kd_rSlice))){
((e)=>{throw e})(new (kd_env.Error)("Invalid non-finite ribbon data"));
}
kd_uploadBuf(kd_ribbonBuf,kd_rSlice);
}
const kd_decalFloats=(kd_input.decals||null);
const kd_decalCount=kd_clampRowCount(kd_decalFloats,kd_SHADER_STRIDES.DECAL_FLOATS,kd_input.decalCount,kd_maxDecals);
if((kd_decalCount>0)){
const kd_dSlice=kd_toF32Slice(kd_decalFloats,(kd_decalCount*kd_SHADER_STRIDES.DECAL_FLOATS),kd_decalStaging);
if((!kd_frames.allFiniteF32(kd_dSlice))){
((e)=>{throw e})(new (kd_env.Error)("Invalid non-finite decal data"));
}
kd_uploadBuf(kd_decalBuf,kd_dSlice);
}
const kd_contactInkFloats=(kd_input.contactInks||null);
const kd_contactInkCount=kd_clampRowCount(kd_contactInkFloats,kd_SHADER_STRIDES.CONTACT_INK_FLOATS,kd_input.contactInkCount,kd_SHADER_STRIDES.MAX_CONTACT_INKS);
if((kd_contactInkCount>0)){
const kd_cSlice=kd_toF32Slice(kd_contactInkFloats,(kd_contactInkCount*kd_SHADER_STRIDES.CONTACT_INK_FLOATS),kd_contactInkStaging);
if((!kd_frames.allFiniteF32(kd_cSlice))){
((e)=>{throw e})(new (kd_env.Error)("Invalid non-finite contactInk data"));
}
kd_uploadBuf(kd_contactInkBuf,kd_cSlice);
}
const kd_rawDt=(kd_input.dt??(1/60));
const kd_rawHeat=(kd_input.emberHeat??0.35);
if(((!kd_env.Number.isFinite(kd_rawDt))||(!kd_env.Number.isFinite(kd_rawHeat)))){
((e)=>{throw e})(new (kd_env.Error)("Invalid non-finite ember dt or emberHeat"));
}
const kd_emberDt=kd_env.Math.min(kd_env.Math.max(kd_rawDt,0.001),0.05);
kd_emberTime+=kd_emberDt;
const kd_emberHeat=kd_env.Math.min(kd_env.Math.max(kd_rawHeat,0),1);
const kd_surgeBoost=kd_env.Math.min(kd_env.Math.max(kd_filmState[5],0),1);
kd_emberUniformData[0]=kd_emberDt;
kd_emberUniformData[1]=kd_emberTime;
kd_emberUniformData[2]=kd_emberHeat;
kd_emberUniformData[3]=kd_surgeBoost;
kd_emberUniformU32[4]=kd_SHADER_STRIDES.EMBER_COUNT;
kd_emberUniformU32[5]=0;
kd_emberUniformU32[6]=0;
kd_emberUniformU32[7]=0;
kd_uploadBuf(kd_emberUniformBuf,kd_emberUniformData);
let kd_visibleCount=0;
let kd_activeModelCount=0;
{const $start=0,$end=kd_decodedFrame.models.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_m=kd_decodedFrame.models[kd_i];
if((!kd_m.visible)){
continue;
}
const kd_meshList=kd_meshes.get(kd_m.idHash);
if(((!kd_meshList)||(kd_meshList.length===0))){
continue;
}
kd_activeModelCount+=1;
kd_tmpPos[0]=(kd_m.pos[0]+kd_m.hitstopX);
kd_tmpPos[1]=kd_m.pos[1];
kd_tmpPos[2]=kd_m.pos[2];
{const $start=0,$end=kd_meshList.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_sm=$start;kd_sm<$end;kd_sm++){
const kd_mesh=kd_meshList[kd_sm];
let kd_slot=kd_visibleModels[kd_visibleCount];
if((!kd_slot)){
kd_slot=({m:null,mesh:null,});
kd_visibleModels[kd_visibleCount]=kd_slot;
}
kd_slot.m=kd_m;
kd_slot.mesh=kd_mesh;
kd_visibleCount+=1;
if((kd_mesh.kind==="arenaFloor")){
const kd_ov=kd_objectUniforms.get(kd_m.idHash);
kd_modelUniformScratch.fill(0);
kd_transformsApi.packModelTRS(kd_tmpPos,kd_m.rot,kd_m.scale,kd_modelUniformScratch,0);
kd_transformsApi.packModelTRS(kd_tmpZeroPos,kd_m.rot,kd_tmpUnitScale,kd_modelUniformScratch,16);
kd_modelUniformScratch[32]=((kd_ov&&(kd_ov.length>=1))?kd_ov[0]:(kd_mesh.mat.extra||9));
kd_modelUniformScratch[33]=((kd_ov&&(kd_ov.length>=2))?kd_ov[1]:(kd_mesh.mat.roughness??0.42));
kd_modelUniformScratch[34]=((kd_ov&&(kd_ov.length>=3))?kd_ov[2]:0.55);
kd_modelUniformScratch[35]=((kd_ov&&(kd_ov.length>=4))?kd_ov[3]:0.35);
kd_modelUniformScratch[36]=((kd_ov&&(kd_ov.length>=8))?kd_ov[5]:1);
kd_modelUniformScratch[37]=((kd_ov&&(kd_ov.length>=8))?kd_ov[6]:0.38);
kd_modelUniformScratch[38]=((kd_ov&&(kd_ov.length>=8))?kd_ov[7]:0.08);
kd_modelUniformScratch[39]=((kd_ov&&(kd_ov.length>=5))?kd_ov[4]:kd_filmState[11]);
kd_modelUniformScratch[40]=((kd_ov&&(kd_ov.length>=11))?kd_ov[8]:1);
kd_modelUniformScratch[41]=((kd_ov&&(kd_ov.length>=11))?kd_ov[9]:0.28);
kd_modelUniformScratch[42]=((kd_ov&&(kd_ov.length>=11))?kd_ov[10]:0.06);
kd_modelUniformScratch[43]=0;
kd_modelUniformScratch[44]=(kd_mesh.mat.baseColor[0]??0.085);
kd_modelUniformScratch[45]=(kd_mesh.mat.baseColor[1]??0.105);
kd_modelUniformScratch[46]=(kd_mesh.mat.baseColor[2]??0.12);
kd_modelUniformScratch[48]=0.048;
kd_modelUniformScratch[49]=0.056;
kd_modelUniformScratch[50]=0.068;
kd_modelUniformScratch[52]=(kd_mesh.mat.rimColor[0]??0.32);
kd_modelUniformScratch[53]=(kd_mesh.mat.rimColor[1]??0.66);
kd_modelUniformScratch[54]=(kd_mesh.mat.rimColor[2]??1);
kd_uploadBuf(kd_mesh.uBuf,kd_modelUniformScratch);
}
else if(((((kd_mesh.kind==="surgeVortex")||(kd_mesh.kind==="surgeRing"))||(kd_mesh.kind==="furnaceShaft"))||(kd_mesh.kind==="contactShadow"))){
const kd_ov=(kd_objectUniforms.get(kd_m.idHash)||(((kd_mesh.kind==="furnaceShaft")?kd_objectUniforms.get(0x249c8dea):null)));
kd_surgeScratch.fill(0);
kd_surgeScratch.set(kd_viewProj,0);
kd_transformsApi.packModelTRS(kd_tmpPos,kd_m.rot,kd_m.scale,kd_surgeScratch,16);
kd_transformsApi.packModelTRS(kd_tmpZeroPos,kd_m.rot,kd_tmpUnitScale,kd_surgeScratch,32);
kd_surgeScratch[48]=kd_cam.pos[0];
kd_surgeScratch[49]=kd_cam.pos[1];
kd_surgeScratch[50]=kd_cam.pos[2];
kd_surgeScratch[51]=0;
if((kd_mesh.kind==="contactShadow")){
kd_surgeScratch[55]=((kd_ov&&(kd_ov.length>=1))?kd_ov[0]:kd_m.opacity);
kd_surgeScratch[59]=kd_m.opacity;
kd_surgeScratch[60]=((kd_ov&&(kd_ov.length>=2))?kd_ov[1]:(kd_mesh.mat.extra||0.62));
}
else if((((kd_mesh.kind==="furnaceShaft")&&kd_ov)&&(kd_ov.length===6))){
kd_surgeScratch[52]=kd_ov[3];
kd_surgeScratch[53]=kd_ov[4];
kd_surgeScratch[54]=kd_ov[5];
kd_surgeScratch[55]=kd_ov[2];
kd_surgeScratch[56]=kd_mesh.mat.coreColor[0];
kd_surgeScratch[57]=kd_mesh.mat.coreColor[1];
kd_surgeScratch[58]=kd_mesh.mat.coreColor[2];
kd_surgeScratch[59]=((kd_mesh.mat.extra>0.2)?kd_ov[1]:kd_ov[0]);
kd_surgeScratch[60]=kd_mesh.mat.extra;
}
else {
if((kd_ov&&(kd_ov.length<3))){
((e)=>{throw e})(new (kd_env.Error)((((("Invalid "+kd_env.String(kd_mesh.kind))+" uniform length=")+kd_env.String(kd_ov.length))+" (need >= 3)")));
}
kd_surgeScratch[52]=(kd_ov?kd_ov[0]:kd_mesh.mat.baseColor[0]);
kd_surgeScratch[53]=(kd_ov?kd_ov[1]:kd_mesh.mat.baseColor[1]);
kd_surgeScratch[54]=(kd_ov?kd_ov[2]:kd_mesh.mat.baseColor[2]);
kd_surgeScratch[55]=((kd_ov&&(kd_ov.length>6))?kd_ov[6]:((kd_ov&&(kd_ov.length>3))?kd_ov[3]:0));
kd_surgeScratch[56]=((kd_ov&&(kd_ov.length>5))?kd_ov[3]:kd_mesh.mat.coreColor[0]);
kd_surgeScratch[57]=((kd_ov&&(kd_ov.length>5))?kd_ov[4]:kd_mesh.mat.coreColor[1]);
kd_surgeScratch[58]=((kd_ov&&(kd_ov.length>5))?kd_ov[5]:kd_mesh.mat.coreColor[2]);
kd_surgeScratch[59]=((kd_ov&&(kd_ov.length>7))?kd_ov[7]:((kd_ov&&(kd_ov.length>4))?kd_ov[4]:kd_m.opacity));
kd_surgeScratch[60]=((kd_ov&&(kd_ov.length>8))?kd_ov[8]:kd_mesh.mat.extra);
}
kd_uploadBuf(kd_mesh.uBuf,kd_surgeScratch);
}
else {
kd_modelUniformScratch.fill(0);
kd_transformsApi.packModelTRS(kd_tmpPos,kd_m.rot,kd_m.scale,kd_modelUniformScratch,0);
kd_transformsApi.packModelTRS(kd_tmpZeroPos,kd_m.rot,kd_tmpUnitScale,kd_modelUniformScratch,16);
kd_modelUniformScratch[32]=kd_mesh.mat.baseColor[0];
kd_modelUniformScratch[33]=kd_mesh.mat.baseColor[1];
kd_modelUniformScratch[34]=kd_mesh.mat.baseColor[2];
kd_modelUniformScratch[35]=(kd_mesh.mat.baseColor[3]??1);
kd_modelUniformScratch[36]=kd_mesh.mat.emissive[0];
kd_modelUniformScratch[37]=kd_mesh.mat.emissive[1];
kd_modelUniformScratch[38]=kd_mesh.mat.emissive[2];
kd_modelUniformScratch[39]=kd_m.hitstopX;
kd_modelUniformScratch[40]=kd_mesh.mat.metallic;
kd_modelUniformScratch[41]=kd_mesh.mat.roughness;
kd_modelUniformScratch[42]=kd_m.opacity;
kd_modelUniformScratch[43]=kd_mesh.mat.rimGain;
kd_modelUniformScratch[44]=kd_mesh.mat.rimColor[0];
kd_modelUniformScratch[45]=kd_mesh.mat.rimColor[1];
kd_modelUniformScratch[46]=kd_mesh.mat.rimColor[2];
kd_modelUniformScratch[47]=kd_mesh.mat.texFlags;
const kd_mp=kd_morphState.get(kd_m.idHash);
kd_modelUniformU32[48]=(kd_jointOffsets.get(kd_m.idHash)??0);
kd_modelUniformU32[49]=(kd_mesh.skinned?1:0);
kd_modelUniformScratch[50]=(kd_mp?kd_mp.dissolve:0);
kd_modelUniformScratch[51]=(kd_mp?kd_mp.pulse:0);
kd_uploadBuf(kd_mesh.uBuf,kd_modelUniformScratch);
}
}
}
}
}
kd_uploadBuf(kd_ribbonFrameBuf,kd_viewProj);
kd_particleFrameData.set(kd_viewProj,0);
kd_particleFrameData[16]=kd_basis.right[0];
kd_particleFrameData[17]=kd_basis.right[1];
kd_particleFrameData[18]=kd_basis.right[2];
kd_particleFrameData[19]=0;
kd_particleFrameData[20]=kd_basis.up[0];
kd_particleFrameData[21]=kd_basis.up[1];
kd_particleFrameData[22]=kd_basis.up[2];
kd_uploadBuf(kd_particleFrameAlphaBuf,kd_particleFrameData);
kd_particleFrameData[19]=1;
kd_uploadBuf(kd_particleFrameAddBuf,kd_particleFrameData);
kd_decalFrameData.set(kd_viewProj,0);
kd_decalFrameData[16]=2;
kd_decalFrameData[17]=2;
kd_decalFrameData[18]=2.8;
kd_decalFrameData[19]=0;
kd_uploadBuf(kd_decalFrameBuf,kd_decalFrameData);
kd_contactInkFrameData.set(kd_viewProj,0);
kd_contactInkFrameData[16]=kd_basis.right[0];
kd_contactInkFrameData[17]=kd_basis.right[1];
kd_contactInkFrameData[18]=kd_basis.right[2];
kd_contactInkFrameData[19]=kd_width;
kd_contactInkFrameData[20]=kd_basis.up[0];
kd_contactInkFrameData[21]=kd_basis.up[1];
kd_contactInkFrameData[22]=kd_basis.up[2];
kd_contactInkFrameData[23]=kd_height;
kd_uploadBuf(kd_contactInkFrameBuf,kd_contactInkFrameData);
kd_emberRenderFrameData.set(kd_viewProj,0);
kd_emberRenderFrameData[16]=kd_basis.right[0];
kd_emberRenderFrameData[17]=kd_basis.right[1];
kd_emberRenderFrameData[18]=kd_basis.right[2];
kd_emberRenderFrameData[19]=0;
kd_emberRenderFrameData[20]=kd_basis.up[0];
kd_emberRenderFrameData[21]=kd_basis.up[1];
kd_emberRenderFrameData[22]=kd_basis.up[2];
kd_emberRenderFrameData[23]=0;
kd_uploadBuf(kd_emberRenderFrameBuf,kd_emberRenderFrameData);
const kd_fx=(kd_decodedFrame.postfx||kd_defaultFx);
kd_bloomData[0]=(1/kd_bloomW);
kd_bloomData[1]=(1/kd_bloomH);
kd_bloomData[2]=kd_fx.bloomThresh;
kd_bloomData[3]=0.22;
kd_uploadBuf(kd_bloomThreshBuf,kd_bloomData);
kd_bloomData[0]=(1/kd_bloomW);
kd_bloomData[1]=0;
kd_bloomData[2]=0;
kd_bloomData[3]=0;
kd_uploadBuf(kd_bloomBlurHBuf,kd_bloomData);
kd_bloomData[0]=0;
kd_bloomData[1]=(1/kd_bloomH);
kd_uploadBuf(kd_bloomBlurVBuf,kd_bloomData);
kd_postData[0]=kd_fx.bloomStrength;
kd_postData[1]=kd_fx.exposure;
kd_postData[2]=kd_fx.contrast;
kd_postData[3]=kd_fx.saturation;
kd_postData[4]=kd_fx.vignette;
kd_postData[5]=kd_filmState[0];
kd_postData[6]=kd_filmState[3];
kd_postData[7]=kd_filmState[4];
kd_postData[8]=kd_filmState[1];
kd_postData[9]=kd_filmState[2];
kd_postData[10]=kd_filmState[5];
kd_postData[11]=kd_filmState[9];
kd_postData[12]=kd_filmState[6];
kd_postData[13]=kd_filmState[7];
kd_postData[14]=kd_filmState[8];
kd_postData[15]=kd_filmState[10];
kd_postData[16]=kd_filmState[11];
kd_postData[17]=kd_width;
kd_postData[18]=kd_height;
kd_postData[19]=kd_fx.bloomThresh;
kd_uploadBuf(kd_postBuf,kd_postData);
kd_fxaaData[0]=(1/kd_width);
kd_fxaaData[1]=(1/kd_height);
kd_fxaaData[2]=0.75;
kd_fxaaData[3]=0.125;
kd_fxaaData[4]=0.0625;
kd_fxaaData[5]=0.008;
kd_fxaaData[6]=0;
kd_fxaaData[7]=0;
kd_uploadBuf(kd_fxaaBuf,kd_fxaaData);
const kd_encoder=kd_device.createCommandEncoder(({label:("shimu-frame-"+kd_env.String(kd_decodedFrame.tick)),}));
if(((kd_pipeEmberCompute&&kd_bgEmberCompute)&&((typeof kd_encoder.beginComputePass)==="function"))){
const kd_cPass=kd_encoder.beginComputePass(({label:"ember-compute",}));
kd_cPass.setPipeline(kd_pipeEmberCompute);
kd_cPass.setBindGroup(0,kd_bgEmberCompute);
kd_cPass.dispatchWorkgroups((kd_SHADER_STRIDES.EMBER_COUNT/kd_SHADER_STRIDES.EMBER_WORKGROUP_SIZE));
kd_cPass.end();
}
const kd_runShadowPass=((kd_label,kd_view,kd_bgFrame)=>{
const kd_pass=kd_encoder.beginRenderPass(({label:kd_label,colorAttachments:[],depthStencilAttachment:({view:kd_view,depthClearValue:1,depthLoadOp:"clear",depthStoreOp:"store",}),}));
{const $start=0,$end=kd_visibleCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_fields=kd_visibleModels[kd_i];
const kd_mesh=kd_fields.mesh;
if((!kd_mesh.castShadow)){
continue;
}
const kd_sp=(kd_mesh.skinned?((kd_mesh.jointsU8?kd_pipeShadowSkinnedU8:kd_pipeShadowSkinned)):kd_pipeShadowStatic);
kd_pass.setPipeline(kd_sp);
kd_pass.setBindGroup(0,kd_bgFrame);
kd_pass.setBindGroup(1,kd_mesh.shadowBG);
kd_pass.setVertexBuffer(0,kd_mesh.posBuf);
if(((kd_mesh.skinned&&kd_mesh.jointAttrBuf)&&kd_mesh.weightAttrBuf)){
kd_pass.setVertexBuffer(1,kd_mesh.jointAttrBuf);
kd_pass.setVertexBuffer(2,kd_mesh.weightAttrBuf);
}
if(kd_mesh.idxBuf){
kd_pass.setIndexBuffer(kd_mesh.idxBuf,kd_mesh.idxFormat);
kd_pass.drawIndexed(kd_mesh.idxCount);
}
else {
kd_pass.draw(kd_mesh.vertexCount);
}
kd_drawCalls+=1;
}
}
return kd_pass.end();
}
);
kd_runShadowPass("shadow-0",kd_shadow0.view,kd_bgShadow0);
kd_runShadowPass("shadow-1",kd_shadow1.view,kd_bgShadow1);
const kd_mainPass=kd_encoder.beginRenderPass(({label:"main-hdr",colorAttachments:[({view:kd_hdrTarget.view,clearValue:({r:0.02,g:0.03,b:0.055,a:1,}),loadOp:"clear",storeOp:"store",})],depthStencilAttachment:({view:kd_depthTarget.view,depthClearValue:1,depthLoadOp:"clear",depthStoreOp:"store",}),}));
{const $start=0,$end=kd_visibleCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_fields=kd_visibleModels[kd_i];
const kd_mesh=kd_fields.mesh;
if(((((kd_mesh.kind==="surgeVortex")||(kd_mesh.kind==="surgeRing"))||(kd_mesh.kind==="furnaceShaft"))||(kd_mesh.kind==="contactShadow"))){
continue;
}
if((kd_mesh.kind==="steel")){
kd_mainPass.setPipeline(kd_pipeSteel);
kd_mainPass.setBindGroup(0,kd_bgSteelFrame);
}
else if((kd_mesh.kind==="arenaFloor")){
kd_mainPass.setPipeline(kd_pipeArenaFloor);
kd_mainPass.setBindGroup(0,kd_bgSteelFrame);
}
else if(kd_mesh.skinned){
if(kd_mesh.doubleSided){
kd_mainPass.setPipeline((kd_mesh.jointsU8?kd_pipePbrSkinnedU8Double:kd_pipePbrSkinnedDouble));
}
else {
kd_mainPass.setPipeline((kd_mesh.jointsU8?kd_pipePbrSkinnedU8:kd_pipePbrSkinned));
}
kd_mainPass.setBindGroup(0,kd_bgPbrFrame);
}
else {
kd_mainPass.setPipeline((kd_mesh.doubleSided?kd_pipePbrStaticDouble:kd_pipePbrStatic));
kd_mainPass.setBindGroup(0,kd_bgPbrFrame);
}
kd_mainPass.setBindGroup(1,kd_mesh.mainBG);
kd_drawMeshGeom(kd_mainPass,kd_mesh);
kd_drawCalls+=1;
}
}
if((kd_decalCount>0)){
kd_mainPass.setPipeline(kd_pipeDecal);
kd_mainPass.setBindGroup(0,kd_bgDecal);
kd_mainPass.setVertexBuffer(0,kd_decalBuf);
kd_mainPass.draw(6,kd_decalCount);
kd_drawCalls+=1;
}
{const $start=0,$end=kd_visibleCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_fields=kd_visibleModels[kd_i];
const kd_mesh=kd_fields.mesh;
if((kd_mesh.kind!=="contactShadow")){
continue;
}
kd_mainPass.setPipeline(kd_pipeContactShadow);
kd_mainPass.setBindGroup(0,kd_mesh.mainBG);
kd_drawMeshGeom(kd_mainPass,kd_mesh);
kd_drawCalls+=1;
}
}
{const $start=0,$end=kd_visibleCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_fields=kd_visibleModels[kd_i];
const kd_mesh=kd_fields.mesh;
if((((kd_mesh.kind!=="surgeVortex")&&(kd_mesh.kind!=="surgeRing"))&&(kd_mesh.kind!=="furnaceShaft"))){
continue;
}
const kd_pipe=((kd_mesh.kind==="surgeVortex")?kd_pipeSurgeVortex:((kd_mesh.kind==="surgeRing")?kd_pipeSurgeRing:kd_pipeFurnaceShaft));
kd_mainPass.setPipeline(kd_pipe);
kd_mainPass.setBindGroup(0,kd_mesh.mainBG);
kd_drawMeshGeom(kd_mainPass,kd_mesh);
kd_drawCalls+=1;
}
}
kd_mainPass.setPipeline(kd_pipeEmberRender);
kd_mainPass.setBindGroup(0,kd_bgEmberRender);
kd_mainPass.draw(6,kd_SHADER_STRIDES.EMBER_COUNT);
kd_drawCalls+=1;
if((kd_ribbonVertCount>=3)){
kd_mainPass.setPipeline(kd_pipeRibbon);
kd_mainPass.setBindGroup(0,kd_bgRibbon);
kd_mainPass.setVertexBuffer(0,kd_ribbonBuf);
kd_mainPass.draw(kd_ribbonVertCount);
kd_drawCalls+=1;
}
if((kd_particleCount>0)){
kd_mainPass.setVertexBuffer(0,kd_particleBuf);
kd_mainPass.setPipeline(kd_pipeParticleAlpha);
kd_mainPass.setBindGroup(0,kd_bgParticleAlpha);
kd_mainPass.draw(6,kd_particleCount);
kd_drawCalls+=1;
kd_mainPass.setPipeline(kd_pipeParticleAdd);
kd_mainPass.setBindGroup(0,kd_bgParticleAdd);
kd_mainPass.draw(6,kd_particleCount);
kd_drawCalls+=1;
}
if((kd_contactInkCount>0)){
kd_mainPass.setPipeline(kd_pipeContactInk);
kd_mainPass.setBindGroup(0,kd_bgContactInk);
kd_mainPass.setVertexBuffer(0,kd_contactInkBuf);
kd_mainPass.draw(6,kd_contactInkCount);
kd_drawCalls+=1;
}
kd_mainPass.end();
const kd_bloomPassT=kd_encoder.beginRenderPass(({label:"bloom-thresh",colorAttachments:[({view:kd_bloomA.view,clearValue:({r:0,g:0,b:0,a:1,}),loadOp:"clear",storeOp:"store",})],}));
kd_bloomPassT.setPipeline(kd_pipeBloomThresh);
kd_bloomPassT.setBindGroup(0,kd_bgBloomThresh);
kd_bloomPassT.draw(3);
kd_bloomPassT.end();
kd_drawCalls+=1;
const kd_bloomPassH=kd_encoder.beginRenderPass(({label:"bloom-h",colorAttachments:[({view:kd_bloomB.view,clearValue:({r:0,g:0,b:0,a:1,}),loadOp:"clear",storeOp:"store",})],}));
kd_bloomPassH.setPipeline(kd_pipeBloomBlur);
kd_bloomPassH.setBindGroup(0,kd_bgBloomH);
kd_bloomPassH.draw(3);
kd_bloomPassH.end();
kd_drawCalls+=1;
const kd_bloomPassV=kd_encoder.beginRenderPass(({label:"bloom-v",colorAttachments:[({view:kd_bloomA.view,clearValue:({r:0,g:0,b:0,a:1,}),loadOp:"clear",storeOp:"store",})],}));
kd_bloomPassV.setPipeline(kd_pipeBloomBlur);
kd_bloomPassV.setBindGroup(0,kd_bgBloomV);
kd_bloomPassV.draw(3);
kd_bloomPassV.end();
kd_drawCalls+=1;
const kd_swapTex=(kd_context?kd_context.getCurrentTexture():null);
if(kd_swapTex){
if(kd_fxaaEnabled){
const kd_postPass=kd_encoder.beginRenderPass(({label:"post-composite",colorAttachments:[({view:kd_ldrTarget.view,clearValue:({r:0,g:0,b:0,a:1,}),loadOp:"clear",storeOp:"store",})],}));
kd_postPass.setPipeline(kd_pipePostLdr);
kd_postPass.setBindGroup(0,kd_bgPost);
kd_postPass.draw(3);
kd_postPass.end();
kd_drawCalls+=1;
const kd_fxaaPass=kd_encoder.beginRenderPass(({label:"fxaa-post",colorAttachments:[({view:kd_swapTex.createView(),clearValue:({r:0,g:0,b:0,a:1,}),loadOp:"clear",storeOp:"store",})],}));
kd_fxaaPass.setPipeline(kd_pipeFxaa);
kd_fxaaPass.setBindGroup(0,kd_bgFxaa);
kd_fxaaPass.draw(3);
kd_fxaaPass.end();
kd_drawCalls+=1;
}
else {
const kd_postPass=kd_encoder.beginRenderPass(({label:"post-composite",colorAttachments:[({view:kd_swapTex.createView(),clearValue:({r:0,g:0,b:0,a:1,}),loadOp:"clear",storeOp:"store",})],}));
kd_postPass.setPipeline(kd_pipePost);
kd_postPass.setBindGroup(0,kd_bgPost);
kd_postPass.draw(3);
kd_postPass.end();
kd_drawCalls+=1;
}
}
kd_device.queue.submit([kd_encoder.finish()]);
kd_diag.ready=true;
kd_diag.frameCount+=1;
kd_diag.tick=kd_decodedFrame.tick;
kd_diag.drawCalls=kd_drawCalls;
kd_diag.activeModels=kd_activeModelCount;
kd_diag.activeLights=kd_lightCount;
kd_diag.activeParticles=kd_particleCount;
kd_diag.activeRibbonVerts=kd_ribbonVertCount;
kd_diag.activeDecals=kd_decalCount;
kd_diag.activeContactInks=kd_contactInkCount;
kd_diag.activeMorphs=kd_morphState.size;
kd_diag.computeEmbers=kd_SHADER_STRIDES.EMBER_COUNT;
kd_diag.lastError=null;
kd_publishDiag();
return kd_diag;
}
),((kd_err)=>{
kd_diag.lastError=((kd_err?.["message"])||kd_env.String(kd_err));
kd_env.console.error("[shimu-gpu]",kd_diag.lastError);
kd_publishDiag();
return ((e)=>{throw e})(kd_err);
}
));
}
);
const kd_destroy=((kd_ignored)=>{
kd_disposed=true;
if(((typeof kd_device.removeEventListener)==="function")){
kd_device.removeEventListener("uncapturederror",kd_onUncapturedError);
}
for(const kd_buf of kd_dynamicBuffers){
(kd_buf?.["destroy"]?.());
}
kd_dynamicBuffers.clear();
((kd_hdrTarget?.["tex"])?.["destroy"]?.());
((kd_depthTarget?.["tex"])?.["destroy"]?.());
((kd_bloomA?.["tex"])?.["destroy"]?.());
((kd_bloomB?.["tex"])?.["destroy"]?.());
((kd_ldrTarget?.["tex"])?.["destroy"]?.());
((kd_shadow0?.["tex"])?.["destroy"]?.());
((kd_shadow1?.["tex"])?.["destroy"]?.());
for(const kd_tex of kd_ownedTextures){
(kd_tex?.["destroy"]?.());
}
kd_ownedTextures.clear();
kd_fallbackTextures.clear();
kd_meshes.clear();
kd_textures.clear();
kd_objectUniforms.clear();
kd_jointOffsets.clear();
kd_morphState.clear();
kd_visibleModels.length=0;
kd_diag.ready=false;
return kd_publishDiag();
}
);
kd_diag.ready=true;
kd_publishDiag();
return ({device:kd_device,format:kd_format,resize:kd_resize,setFxaa:kd_setFxaa,registerMesh:kd_registerMesh,unregisterMesh:kd_unregisterMesh,uploadTexture:kd_uploadTexture,uploadKtx2:kd_uploadKtx2,setIBL:kd_setIBL,uploadDecalAtlas:kd_uploadDecalAtlas,render:kd_render,getDiagnostics:((kd_ignored)=>{
return kd_env.Object.assign(({}),kd_diag);
}
),destroy:kd_destroy,dispose:kd_destroy,});
}
