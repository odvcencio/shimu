// Compiled from web/scene3d/browser/selena_graph.kd. Rebuild with kuda run cmd/browser.
import * as kd_dispatchApi from "./dispatch.mjs";
import * as kd_graphApi from "./graph.mjs";
export {kd_ComputeGraphDispatch as computeGraphDispatch};
export {kd_ValidateSelenaGraphPlan as validateSelenaGraphPlan};
export {kd_CreateSelenaGraphExecutor as createSelenaGraphExecutor};
const kd_ComputeGraphDispatch=kd_dispatchApi.computeGraphDispatch;
const kd_ValidateSelenaGraphPlan=kd_graphApi.validateSelenaGraphPlan;
const kd_BUF_USAGE=({COPY_DST:((globalThis.GPUBufferUsage?.["COPY_DST"])??0x08),VERTEX:((globalThis.GPUBufferUsage?.["VERTEX"])??0x20),UNIFORM:((globalThis.GPUBufferUsage?.["UNIFORM"])??0x40),STORAGE:((globalThis.GPUBufferUsage?.["STORAGE"])??0x80),INDIRECT:((globalThis.GPUBufferUsage?.["INDIRECT"])??0x100),});
const kd_TEX_USAGE=({COPY_DST:((globalThis.GPUTextureUsage?.["COPY_DST"])??0x02),TEXTURE_BINDING:((globalThis.GPUTextureUsage?.["TEXTURE_BINDING"])??0x04),RENDER_ATTACHMENT:((globalThis.GPUTextureUsage?.["RENDER_ATTACHMENT"])??0x10),});
const kd_STAGE=({VERTEX:((globalThis.GPUShaderStage?.["VERTEX"])??0x1),FRAGMENT:((globalThis.GPUShaderStage?.["FRAGMENT"])??0x2),COMPUTE:((globalThis.GPUShaderStage?.["COMPUTE"])??0x4),});
function kd_resolveSurfaceFormat(kd_fmt,kd_swapFormat){
if(((kd_fmt==="surface")||(kd_fmt==="swapchain"))){
return kd_swapFormat;
}
return kd_fmt;
}
function kd_CreateSelenaGraphExecutor(kd_device,kd_rawPlan,kd_givenShaderBundles,kd_givenOptions){
const kd_env=globalThis;
const kd_shaderBundles=((kd_givenShaderBundles===(void 0))?({}):kd_givenShaderBundles);
const kd_options=((kd_givenOptions===(void 0))?({}):kd_givenOptions);
const kd_plan=kd_graphApi.validateSelenaGraphPlan(kd_rawPlan);
const kd_swapFormat=(kd_options.swapFormat||"bgra8unorm");
const kd_maxSide=kd_plan.maxSide;
let kd_width=kd_env.Math.min(kd_maxSide,kd_env.Math.max(1,((kd_options.width??kd_maxSide)|0)));
let kd_height=kd_env.Math.min(kd_maxSide,kd_env.Math.max(1,((kd_options.height??kd_maxSide)|0)));
const kd_texMetaByName=new (kd_env.Map)();
const kd_physicalSpecs=new (kd_env.Map)();
const kd_ownedTextures=new (kd_env.Set)();
const kd_externalTextures=new (kd_env.Map)(kd_env.Object.entries((kd_options.externalTextures||({}))));
for(const kd_meta of kd_plan.textures){
kd_texMetaByName.set(kd_meta.name,kd_meta);
if(((((kd_meta.name==="swapchain")||kd_meta.external)||(kd_meta.physical===(void 0)))||(kd_meta.physical===null))){
continue;
}
const kd_slot=kd_meta.physical;
const kd_isDepth=kd_env.String(kd_meta.format).startsWith("depth");
const kd_existing=kd_physicalSpecs.get(kd_slot);
if(kd_existing){
kd_existing.sampled=(kd_existing.sampled||kd_env.Boolean(kd_meta.sampled));
kd_existing.isDepth=(kd_existing.isDepth||kd_isDepth);
if(((!kd_existing.fixedW)&&kd_meta.width)){
kd_existing.fixedW=kd_env.Math.min(kd_maxSide,kd_meta.width);
}
if(((!kd_existing.fixedH)&&kd_meta.height)){
kd_existing.fixedH=kd_env.Math.min(kd_maxSide,kd_meta.height);
}
}
else {
kd_physicalSpecs.set(kd_slot,({slot:kd_slot,format:kd_resolveSurfaceFormat(kd_meta.format,kd_swapFormat),fixedW:(kd_meta.width?kd_env.Math.min(kd_maxSide,kd_meta.width):0),fixedH:(kd_meta.height?kd_env.Math.min(kd_maxSide,kd_meta.height):0),sampled:kd_env.Boolean(kd_meta.sampled),isDepth:kd_isDepth,tex:null,view:null,}));
}
}
const kd_createPhysicalTexture=((kd_spec,kd_w,kd_h,kd_givenForce)=>{
const kd_force=((kd_givenForce===(void 0))?false:kd_givenForce);
const kd_tw=(kd_spec.fixedW||kd_env.Math.min(kd_maxSide,kd_env.Math.max(1,kd_w)));
const kd_th=(kd_spec.fixedH||kd_env.Math.min(kd_maxSide,kd_env.Math.max(1,kd_h)));
if(((((!kd_force)&&kd_spec.tex)&&kd_spec.fixedW)&&kd_spec.fixedH)){
return false;
}
if(kd_spec.tex){
(kd_spec.tex?.["destroy"]?.());
kd_ownedTextures.delete(kd_spec.tex);
}
const kd_tex=kd_device.createTexture(({label:("selena-phys-"+kd_env.String(kd_spec.slot)),size:[kd_tw,kd_th,1],format:kd_spec.format,usage:(kd_TEX_USAGE.RENDER_ATTACHMENT|((kd_spec.sampled?kd_TEX_USAGE.TEXTURE_BINDING:0))),}));
kd_spec.tex=kd_tex;
kd_spec.view=kd_tex.createView();
kd_spec.w=kd_tw;
kd_spec.h=kd_th;
kd_ownedTextures.add(kd_tex);
return true;
}
);
for(const kd_spec of kd_physicalSpecs.values()){
kd_createPhysicalTexture(kd_spec,kd_width,kd_height,true);
}
const kd_buffers=new (kd_env.Map)();
const kd_ownedBuffers=[];
for(const kd_bMeta of kd_plan.buffers){
let kd_usage=kd_BUF_USAGE.COPY_DST;
if((kd_bMeta.mode==="storage")){
kd_usage|=kd_BUF_USAGE.STORAGE;
}
if((kd_bMeta.mode==="upload")){
kd_usage|=(kd_BUF_USAGE.STORAGE|kd_BUF_USAGE.UNIFORM);
}
if(kd_bMeta.instance){
kd_usage|=kd_BUF_USAGE.VERTEX;
}
if(kd_bMeta.indirect){
kd_usage|=kd_BUF_USAGE.INDIRECT;
}
const kd_aligned=kd_env.Math.max(16,(kd_env.Math.ceil((kd_bMeta.bytes/4))*4));
const kd_buf=kd_device.createBuffer(({label:("selena-buf-"+kd_env.String(kd_bMeta.name)),size:kd_aligned,usage:kd_usage,}));
kd_buffers.set(kd_bMeta.name,({meta:kd_bMeta,buffer:kd_buf,}));
kd_ownedBuffers.push(kd_buf);
}
const kd_uniformBuffers=new (kd_env.Map)();
for(const kd_uMeta of (kd_plan.uniforms||[])){
const kd_reflectedBytes=((((kd_shaderBundles[kd_uMeta.shader]?.["plan"])?.["layout"])?.["uniformBlock"])?.["size"]);
const kd_rawBytes=(((kd_uMeta.bytes??kd_reflectedBytes))??256);
if((!kd_graphApi.validBufferSize(kd_rawBytes))){
((e)=>{throw e})(new (kd_env.RangeError)((((("Invalid uniform bytes="+kd_env.String(kd_rawBytes))+" for '")+kd_env.String(kd_uMeta.name))+"'")));
}
const kd_size=kd_env.Math.max(16,(kd_env.Math.ceil((kd_rawBytes/16))*16));
const kd_buf=kd_device.createBuffer(({label:("selena-u-"+kd_env.String(kd_uMeta.name)),size:kd_size,usage:(kd_BUF_USAGE.UNIFORM|kd_BUF_USAGE.COPY_DST),}));
kd_uniformBuffers.set(kd_uMeta.name,kd_buf);
kd_ownedBuffers.push(kd_buf);
}
const kd_linearSampler=kd_device.createSampler(({magFilter:"linear",minFilter:"linear",addressModeU:"clamp-to-edge",addressModeV:"clamp-to-edge",}));
const kd_repeatSampler=kd_device.createSampler(({magFilter:"linear",minFilter:"linear",addressModeU:"repeat",addressModeV:"repeat",}));
const kd_shaderModules=new (kd_env.Map)();
const kd_getShaderModule=((kd_alias,kd_isCompute)=>{
const kd_key=((kd_env.String(kd_alias)+":")+kd_env.String((kd_isCompute?"c":"r")));
if(kd_shaderModules.has(kd_key)){
return kd_shaderModules.get(kd_key);
}
const kd_bundle=kd_shaderBundles[kd_alias];
if((!kd_bundle)){
((e)=>{throw e})(new (kd_env.Error)((("Missing shaderBundle for alias '"+kd_env.String(kd_alias))+"'")));
}
const kd_code=(kd_isCompute?((kd_bundle.computeWgsl||kd_bundle.wgsl)||((kd_bundle.plan?.["compute"])?.["source"])):((kd_bundle.renderWgsl||kd_bundle.wgsl)||((kd_bundle.plan?.["render"])?.["source"])));
if(((!kd_code)||((typeof kd_code)!=="string"))){
((e)=>{throw e})(new (kd_env.Error)((((("Missing WGSL source for alias '"+kd_env.String(kd_alias))+"' (")+kd_env.String((kd_isCompute?"compute":"render")))+")")));
}
const kd_mod=kd_device.createShaderModule(({label:((("selena-"+kd_env.String(kd_alias))+"-")+kd_env.String((kd_isCompute?"c":"r"))),code:kd_code,}));
kd_shaderModules.set(kd_key,kd_mod);
return kd_mod;
}
);
const kd_pipelines=new (kd_env.Map)();
const kd_buildPassPipeline=((kd_pass)=>{
if(kd_pipelines.has(kd_pass.pipeline)){
return kd_pipelines.get(kd_pass.pipeline);
}
const kd_bundle=(kd_shaderBundles[kd_pass.shader]||({}));
const kd_entries=[];
const kd_seenBindings=new (kd_env.Set)();
const kd_pushEntry=((kd_e)=>{
if(kd_seenBindings.has(kd_e.binding)){
return ;
}
kd_seenBindings.add(kd_e.binding);
return kd_entries.push(kd_e);
}
);
const kd_vis=((kd_pass.kind==="compute")?kd_STAGE.COMPUTE:(kd_STAGE.VERTEX|kd_STAGE.FRAGMENT));
if((kd_pass.uniformField||(kd_pass.materials&&(kd_pass.materials.length>0)))){
kd_pushEntry(({binding:0,visibility:kd_vis,buffer:({type:"uniform",}),}));
}
for(const kd_inp of (kd_pass.inputs||[])){
if(kd_inp.buffer){
kd_pushEntry(({binding:kd_inp.binding,visibility:kd_vis,buffer:({type:(kd_inp.writable?"storage":"read-only-storage"),}),}));
}
else if(kd_inp.texture){
const kd_tm=kd_texMetaByName.get(kd_inp.texture);
const kd_isDepth=(kd_tm&&kd_env.String(kd_tm.format).startsWith("depth"));
kd_pushEntry(({binding:kd_inp.binding,visibility:((kd_pass.kind==="compute")?kd_STAGE.COMPUTE:kd_STAGE.FRAGMENT),texture:({sampleType:(kd_isDepth?"depth":"float"),viewDimension:"2d",}),}));
if(((kd_inp.samplerBinding!==(void 0))&&(kd_inp.samplerBinding!==null))){
kd_pushEntry(({binding:kd_inp.samplerBinding,visibility:((kd_pass.kind==="compute")?kd_STAGE.COMPUTE:kd_STAGE.FRAGMENT),sampler:({type:"filtering",}),}));
}
}
}
kd_entries.sort(((kd_a,kd_b)=>{
return (kd_a.binding-kd_b.binding);
}
));
const kd_bgl=kd_device.createBindGroupLayout(({label:("selena-bgl-"+kd_env.String(kd_pass.pipeline)),entries:kd_entries,}));
const kd_layout=kd_device.createPipelineLayout(({label:("selena-pl-"+kd_env.String(kd_pass.pipeline)),bindGroupLayouts:[kd_bgl],}));
let kd_pipeline=(void 0);
if((kd_pass.kind==="compute")){
const kd_mod=kd_getShaderModule(kd_pass.shader,true);
const kd_computeEntry=(((kd_pass.kernel||kd_bundle.computeEntry)||((((kd_bundle.plan?.["compute"])?.["kernels"])?.[0])?.["name"]))||"main");
kd_pipeline=kd_device.createComputePipeline(({label:("selena-pipe-"+kd_env.String(kd_pass.name)),layout:kd_layout,compute:({module:kd_mod,entryPoint:kd_computeEntry,}),}));
}
else {
const kd_mod=kd_getShaderModule(kd_pass.shader,false);
const kd_targets=((kd_pass.colors||[])).map(((kd_cName)=>{
const kd_meta=kd_texMetaByName.get(kd_cName);
return ({format:kd_resolveSurfaceFormat(((kd_meta?.["format"])||kd_swapFormat),kd_swapFormat),});
}
));
const kd_vertexEntry=(((kd_bundle.vertexEntry||((kd_bundle.plan?.["render"])?.["vertex"]))||(((kd_bundle.plan?.["layout"])?.["entryPoints"])?.["vertex"]))||"vertexMain");
const kd_fragmentEntry=(((kd_bundle.fragmentEntry||((kd_bundle.plan?.["render"])?.["fragment"]))||(((kd_bundle.plan?.["layout"])?.["entryPoints"])?.["fragment"]))||"fragmentMain");
const kd_reflectedBuffers=(kd_env.Array.isArray(((kd_bundle.plan?.["render"])?.["buffers"]))?kd_bundle.plan.render.buffers.map(((kd_b)=>{
return ({arrayStride:kd_b.arrayStride,stepMode:(kd_b.stepMode||"vertex"),attributes:kd_b.attributes,});
}
)):(void 0));
const kd_vertexBuffers=(kd_bundle.vertexBuffers??kd_reflectedBuffers);
const kd_vertex=({module:kd_mod,entryPoint:kd_vertexEntry,});
if((kd_vertexBuffers&&(kd_vertexBuffers.length>0))){
kd_vertex.buffers=kd_vertexBuffers;
}
const kd_fragment=({module:kd_mod,entryPoint:kd_fragmentEntry,targets:kd_targets,});
const kd_desc=({label:("selena-pipe-"+kd_env.String(kd_pass.name)),layout:kd_layout,vertex:kd_vertex,fragment:kd_fragment,primitive:({topology:"triangle-list",}),});
if(kd_pass.depth){
const kd_dm=kd_texMetaByName.get(kd_pass.depth);
kd_desc.depthStencil=({format:((kd_dm?.["format"])||"depth32float"),depthWriteEnabled:true,depthCompare:"less",});
}
kd_pipeline=kd_device.createRenderPipeline(kd_desc);
}
const kd_record=({kind:kd_pass.kind,bgl:kd_bgl,layout:kd_layout,pipeline:kd_pipeline,});
kd_pipelines.set(kd_pass.pipeline,kd_record);
return kd_record;
}
);
for(const kd_pass of kd_plan.passes){
kd_buildPassPipeline(kd_pass);
}
const kd_completedOnce=new (kd_env.Set)();
const kd_resolveTextureView=((kd_name,kd_frameCtx)=>{
if((kd_name==="swapchain")){
if((kd_frameCtx?.["swapchainView"])){
return kd_frameCtx.swapchainView;
}
((e)=>{throw e})(new (kd_env.Error)("Pass references 'swapchain' without frameCtx.swapchainView"));
}
const kd_override=(((kd_frameCtx?.["externalTextures"])?.[kd_name])||kd_externalTextures.get(kd_name));
if(kd_override){
return (kd_override.view||kd_override);
}
const kd_meta=kd_texMetaByName.get(kd_name);
const kd_spec=(kd_meta?kd_physicalSpecs.get(kd_meta.physical):null);
if((!(kd_spec?.["view"]))){
((e)=>{throw e})(new (kd_env.Error)((("Missing texture view for '"+kd_env.String(kd_name))+"'")));
}
return kd_spec.view;
}
);
const kd_isGateEnabled=((kd_pass,kd_frameCtx)=>{
if(!(kd_pass.conditional)){
return true;
}
if(((kd_frameCtx?.["gates"])&&((typeof kd_frameCtx.gates)==="object"))){
if(kd_env.Reflect.has(kd_frameCtx.gates,kd_pass.name)){
return kd_env.Boolean(kd_frameCtx.gates[kd_pass.name]);
}
if(kd_env.Reflect.has(kd_frameCtx.gates,kd_pass.index)){
return kd_env.Boolean(kd_frameCtx.gates[kd_pass.index]);
}
}
if(((kd_frameCtx?.["gateEnabled"])!==(void 0))){
return kd_env.Boolean(kd_frameCtx.gateEnabled);
}
return true;
}
);
const kd_buildBindGroup=((kd_pass,kd_pipeRec,kd_frameCtx,kd_gatesDisabled,kd_givenMaterialName)=>{
const kd_materialName=((kd_givenMaterialName===(void 0))?null:kd_givenMaterialName);
const kd_bgEntries=[];
const kd_seen=new (kd_env.Set)();
const kd_push=((kd_e)=>{
if(kd_seen.has(kd_e.binding)){
return ;
}
kd_seen.add(kd_e.binding);
return kd_bgEntries.push(kd_e);
}
);
if((kd_pass.uniformField||(kd_pass.materials&&(kd_pass.materials.length>0)))){
const kd_uName=(kd_materialName||(kd_pass.materials?.[0]));
const kd_uBuf=((kd_uName&&kd_uniformBuffers.get(kd_uName))||kd_uniformBuffers.values().next().value);
if(kd_uBuf){
kd_push(({binding:0,resource:({buffer:kd_uBuf,}),}));
}
}
for(const kd_inp of (kd_pass.inputs||[])){
if(kd_inp.buffer){
const kd_altName=(kd_inp.alternate||kd_inp.fallback);
const kd_useAlt=kd_env.Boolean((kd_altName&&((kd_gatesDisabled||((kd_frameCtx?.["useAlternate"])?.[kd_pass.name])))));
const kd_bRec=kd_buffers.get((kd_useAlt?kd_altName:kd_inp.buffer));
if((!kd_bRec)){
((e)=>{throw e})(new (kd_env.Error)((((("Missing buffer '"+kd_env.String((kd_useAlt?kd_altName:kd_inp.buffer)))+"' for pass '")+kd_env.String(kd_pass.name))+"'")));
}
kd_push(({binding:kd_inp.binding,resource:({buffer:kd_bRec.buffer,}),}));
}
else if(kd_inp.texture){
kd_push(({binding:kd_inp.binding,resource:kd_resolveTextureView(kd_inp.texture,kd_frameCtx),}));
if(((kd_inp.samplerBinding!==(void 0))&&(kd_inp.samplerBinding!==null))){
const kd_tm=kd_texMetaByName.get(kd_inp.texture);
kd_push(({binding:kd_inp.samplerBinding,resource:((kd_tm?.["repeat"])?kd_repeatSampler:kd_linearSampler),}));
}
}
}
kd_bgEntries.sort(((kd_a,kd_b)=>{
return (kd_a.binding-kd_b.binding);
}
));
return kd_device.createBindGroup(({layout:kd_pipeRec.bgl,entries:kd_bgEntries,}));
}
);
const kd_bindMeshBuffers=((kd_rPass,kd_pass,kd_mesh)=>{
if((kd_mesh?.["vertexBuffers"])){
{const $start=0,$end=kd_mesh.vertexBuffers.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_vb=$start;kd_vb<$end;kd_vb++){
kd_rPass.setVertexBuffer(kd_vb,kd_mesh.vertexBuffers[kd_vb]);
}
}
}
if((kd_pass.instances&&kd_buffers.has(kd_pass.instances))){
kd_rPass.setVertexBuffer((((kd_mesh?.["vertexBuffers"])?.["length"])??0),kd_buffers.get(kd_pass.instances).buffer);
}
if((kd_pass.indexed&&(kd_mesh?.["indexBuffer"]))){
kd_rPass.setIndexBuffer(kd_mesh.indexBuffer,(kd_mesh.indexFormat||"uint16"));
}
}
);
const kd_execute=((kd_encoder,kd_givenFrameCtx)=>{
const kd_frameCtx=((kd_givenFrameCtx===(void 0))?({}):kd_givenFrameCtx);
let kd_executedPasses=0;
let kd_skippedOnce=0;
let kd_skippedGated=0;
let kd_conditionalDisabled=false;
const kd_pendingOnce=[];
for(const kd_pass of kd_plan.passes){
if((kd_pass.conditional&&(!kd_isGateEnabled(kd_pass,kd_frameCtx)))){
kd_conditionalDisabled=true;
kd_skippedGated+=1;
}
}
for(const kd_pass of kd_plan.passes){
if((kd_pass.once&&kd_completedOnce.has(kd_pass.index))){
kd_skippedOnce+=1;
continue;
}
if((kd_pass.conditional&&(!kd_isGateEnabled(kd_pass,kd_frameCtx)))){
continue;
}
const kd_pipeRec=kd_pipelines.get(kd_pass.pipeline);
const kd_useFallback=kd_env.Boolean((kd_conditionalDisabled&&(!kd_pass.conditional)));
const kd_bg=kd_buildBindGroup(kd_pass,kd_pipeRec,kd_frameCtx,kd_useFallback);
if((kd_pass.kind==="compute")){
const kd_cPass=kd_encoder.beginComputePass(({label:kd_pass.name,}));
kd_cPass.setPipeline(kd_pipeRec.pipeline);
kd_cPass.setBindGroup(0,kd_bg);
const kd_pair=kd_dispatchApi.computeGraphDispatch(kd_pass,kd_width,kd_height);
const kd_dx=kd_pair[0];
const kd_dy=kd_pair[1];
const kd_dz=kd_pair[2];
kd_cPass.dispatchWorkgroups(kd_dx,kd_dy,kd_dz);
kd_cPass.end();
}
else {
const kd_clear=(kd_pass.clear||[0,0,0,1]);
const kd_colorAttachments=((kd_pass.colors||[])).map(((kd_cName)=>{
return ({view:kd_resolveTextureView(kd_cName,kd_frameCtx),clearValue:({r:(kd_clear[0]??0),g:(kd_clear[1]??0),b:(kd_clear[2]??0),a:(kd_clear[3]??1),}),loadOp:(kd_pass.load?"load":"clear"),storeOp:"store",});
}
));
const kd_rpDesc=({label:kd_pass.name,colorAttachments:kd_colorAttachments,});
if(kd_pass.depth){
kd_rpDesc.depthStencilAttachment=({view:kd_resolveTextureView(kd_pass.depth,kd_frameCtx),depthClearValue:1,depthLoadOp:(kd_pass.load?"load":"clear"),depthStoreOp:"store",});
}
const kd_rPass=kd_encoder.beginRenderPass(kd_rpDesc);
kd_rPass.setPipeline(kd_pipeRec.pipeline);
kd_rPass.setBindGroup(0,kd_bg);
if((kd_pass.arguments&&kd_buffers.has(kd_pass.arguments))){
const kd_argBufMeta=kd_buffers.get(kd_pass.arguments);
const kd_argBuf=kd_argBufMeta.buffer;
const kd_mesh=(((kd_frameCtx?.["meshes"])?.[kd_pass.name])||(kd_frameCtx?.["mesh"]));
kd_bindMeshBuffers(kd_rPass,kd_pass,kd_mesh);
const kd_stride=kd_graphApi.drawStride(kd_pass.indexed);
const kd_count=(kd_pass.indirectCount??1);
if(((!kd_graphApi.isFinitePosInt(kd_count))||(kd_argBufMeta.meta.bytes<(kd_count*kd_stride)))){
((e)=>{throw e})(new (kd_env.RangeError)((((((((((("Pass '"+kd_env.String(kd_pass.name))+"' indirect draw count=")+kd_env.String(kd_count))+" exceeds buffer '")+kd_env.String(kd_pass.arguments))+"' (")+kd_env.String(kd_argBufMeta.meta.bytes))+" B, stride=")+kd_env.String(kd_stride))+")")));
}
const kd_materials=(kd_env.Array.isArray(kd_pass.materials)?kd_pass.materials:[]);
let kd_boundMat=(kd_materials[0]??null);
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_k=$start;kd_k<$end;kd_k++){
const kd_batchMat=((kd_materials.length>0)?kd_materials[kd_env.Math.min(kd_k,(kd_materials.length-1))]:null);
if((kd_batchMat&&(kd_batchMat!==kd_boundMat))){
kd_rPass.setBindGroup(0,kd_buildBindGroup(kd_pass,kd_pipeRec,kd_frameCtx,kd_useFallback,kd_batchMat));
kd_boundMat=kd_batchMat;
}
const kd_byteOff=(kd_k*kd_stride);
if((kd_pass.indexed&&((typeof kd_rPass.drawIndexedIndirect)==="function"))){
kd_rPass.drawIndexedIndirect(kd_argBuf,kd_byteOff);
}
else if(((typeof kd_rPass.drawIndirect)==="function")){
kd_rPass.drawIndirect(kd_argBuf,kd_byteOff);
}
else if(kd_pass.indexed){
kd_rPass.drawIndexed(((kd_mesh?.["indexCount"])??3));
}
else {
kd_rPass.draw(3);
}
}
}
}
else if((kd_pass.kind==="post")){
kd_rPass.draw(3);
}
else {
const kd_mesh=(((kd_frameCtx?.["meshes"])?.[kd_pass.name])||(kd_frameCtx?.["mesh"]));
kd_bindMeshBuffers(kd_rPass,kd_pass,kd_mesh);
if((kd_mesh?.["indexBuffer"])){
kd_rPass.drawIndexed((kd_mesh.indexCount??3));
}
else {
kd_rPass.draw(((kd_mesh?.["vertexCount"])??3));
}
}
kd_rPass.end();
}
if(kd_pass.once){
kd_pendingOnce.push(kd_pass.index);
}
kd_executedPasses+=1;
}
for(const kd_idx of kd_pendingOnce){
kd_completedOnce.add(kd_idx);
}
return ({executedPasses:kd_executedPasses,skippedOnce:kd_skippedOnce,skippedGated:kd_skippedGated,});
}
);
const kd_resetOnce=((kd_ignored)=>{
return kd_completedOnce.clear();
}
);
const kd_resize=((kd_newW,kd_newH)=>{
const kd_nw=kd_env.Math.min(kd_maxSide,kd_env.Math.max(1,(kd_newW|0)));
const kd_nh=kd_env.Math.min(kd_maxSide,kd_env.Math.max(1,(kd_newH|0)));
if(((kd_nw===kd_width)&&(kd_nh===kd_height))){
return ;
}
kd_width=kd_nw;
kd_height=kd_nh;
const kd_resizedSlots=new (kd_env.Set)();
for(const kd_spec of kd_physicalSpecs.values()){
if(kd_createPhysicalTexture(kd_spec,kd_width,kd_height,false)){
kd_resizedSlots.add(kd_spec.slot);
}
}
if(((kd_resizedSlots.size>0)&&(kd_completedOnce.size>0))){
const kd_invalidated=new (kd_env.Set)();
const kd_touchesResized=((kd_pass)=>{
for(const kd_c of (kd_pass.colors||[])){
const kd_m=kd_texMetaByName.get(kd_c);
if((kd_m&&kd_resizedSlots.has(kd_m.physical))){
return true;
}
}
if(kd_pass.depth){
const kd_m=kd_texMetaByName.get(kd_pass.depth);
if((kd_m&&kd_resizedSlots.has(kd_m.physical))){
return true;
}
}
for(const kd_inp of (kd_pass.inputs||[])){
if(kd_inp.texture){
const kd_m=kd_texMetaByName.get(kd_inp.texture);
if((kd_m&&kd_resizedSlots.has(kd_m.physical))){
return true;
}
}
}
return false;
}
);
for(const kd_pass of kd_plan.passes){
if((kd_pass.once&&kd_touchesResized(kd_pass))){
kd_invalidated.add(kd_pass.index);
}
}
let kd_changed=true;
while(kd_changed){
kd_changed=false;
for(const kd_pass of kd_plan.passes){
if(((!kd_pass.once)||kd_invalidated.has(kd_pass.index))){
continue;
}
if(((kd_pass.needs||[])).some(((kd_dep)=>{
return kd_invalidated.has(kd_dep);
}
))){
kd_invalidated.add(kd_pass.index);
kd_changed=true;
}
}
}
for(const kd_idx of kd_invalidated){
kd_completedOnce.delete(kd_idx);
}
}
}
);
const kd_destroy=((kd_ignored)=>{
for(const kd_buf of kd_ownedBuffers){
(kd_buf?.["destroy"]?.());
}
kd_ownedBuffers.length=0;
kd_buffers.clear();
kd_uniformBuffers.clear();
for(const kd_tex of kd_ownedTextures){
(kd_tex?.["destroy"]?.());
}
kd_ownedTextures.clear();
for(const kd_spec of kd_physicalSpecs.values()){
kd_spec.tex=null;
kd_spec.view=null;
}
return kd_completedOnce.clear();
}
);
return ({plan:kd_plan,buffers:kd_buffers,uniformBuffers:kd_uniformBuffers,pipelines:kd_pipelines,execute:kd_execute,resetOnce:kd_resetOnce,resize:kd_resize,destroy:kd_destroy,getStats:((kd_ignored)=>{
return ({physicalTextureCount:kd_physicalSpecs.size,logicalTextureCount:kd_plan.textures.filter(((kd_t)=>{
return ((kd_t.name!=="swapchain")&&(!kd_t.external));
}
)).length,bufferCount:kd_buffers.size,pipelineCount:kd_pipelines.size,completedOnceCount:kd_completedOnce.size,width:kd_width,height:kd_height,});
}
),});
}
