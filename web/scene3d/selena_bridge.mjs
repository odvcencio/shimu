// Compiled from web/scene3d/browser/selena_bridge.kd. Rebuild with kuda run cmd/browser.
export {kd_BVH_NODE_FLOATS as BVH_NODE_FLOATS};
export {kd_BVH_NODE_BYTES as BVH_NODE_BYTES};
export {kd_BVH_TRI_FLOATS as BVH_TRI_FLOATS};
export {kd_BVH_TRI_BYTES as BVH_TRI_BYTES};
export {kd_FIBER_UNIFORM_FLOATS as FIBER_UNIFORM_FLOATS};
export {kd_VOLUME_UNIFORM_FLOATS as VOLUME_UNIFORM_FLOATS};
export {kd_CreateSelenaBVHBuffers as createSelenaBVHBuffers};
export {kd_PackSelenaFiberUniforms as packSelenaFiberUniforms};
export {kd_PackSelenaVolumeUniforms as packSelenaVolumeUniforms};
export {kd_CreateSelenaPassPipeline as createSelenaPassPipeline};
const kd_BVH_NODE_FLOATS=8;
const kd_BVH_NODE_BYTES=32;
const kd_BVH_TRI_FLOATS=12;
const kd_BVH_TRI_BYTES=48;
const kd_FIBER_UNIFORM_FLOATS=8;
const kd_VOLUME_UNIFORM_FLOATS=12;
const kd_USAGE_STORAGE=((globalThis.GPUBufferUsage?.["STORAGE"])??0x80);
const kd_USAGE_COPY_DST=((globalThis.GPUBufferUsage?.["COPY_DST"])??0x08);
const kd_USAGE_UNIFORM=((globalThis.GPUBufferUsage?.["UNIFORM"])??0x40);
const kd_VIS_VERTEX=((globalThis.GPUShaderStage?.["VERTEX"])??0x1);
const kd_VIS_FRAGMENT=((globalThis.GPUShaderStage?.["FRAGMENT"])??0x2);
const kd_VIS_COMPUTE=((globalThis.GPUShaderStage?.["COMPUTE"])??0x4);
function kd_asF32(kd_input,kd_label){
const kd_env=globalThis;
if((kd_input instanceof kd_env.Float32Array)){
return kd_input;
}
if(kd_env.ArrayBuffer.isView(kd_input)){
if(((kd_input.byteLength%4)!==0)){
((e)=>{throw e})(new (kd_env.RangeError)((kd_env.String(kd_label)+" must contain whole floats")));
}
return new (kd_env.Float32Array)(kd_input.buffer,kd_input.byteOffset,(kd_input.byteLength/4));
}
if((kd_input instanceof kd_env.ArrayBuffer)){
return new (kd_env.Float32Array)(kd_input);
}
if(kd_env.Array.isArray(kd_input)){
return kd_env.Float32Array.from(kd_input);
}
return ((e)=>{throw e})(new (kd_env.TypeError)((kd_env.String(kd_label)+" must be a Float32Array, ArrayBuffer, or numeric array")));
}
function kd_assertFinite(kd_v,kd_label){
const kd_env=globalThis;
if((((typeof kd_v)!=="number")||(!kd_env.Number.isFinite(kd_env.Math.fround(kd_v))))){
((e)=>{throw e})(new (kd_env.RangeError)((((kd_env.String(kd_label)+" must be finite (got ")+kd_env.String(kd_v))+")")));
}
return kd_v;
}
function kd_clampFinite(kd_v,kd_lo,kd_hi,kd_label){
const kd_env=globalThis;
const kd_n=kd_assertFinite(kd_v,kd_label);
return kd_env.Math.max(kd_lo,kd_env.Math.min(kd_hi,kd_n));
}
function kd_parseVisibility(kd_vis,kd_kind){
if(((typeof kd_vis)==="number")){
return kd_vis;
}
if(((typeof kd_vis)==="string")){
const kd_s=kd_vis.toLowerCase();
let kd_mask=0;
if(kd_s.includes("vert")){
kd_mask|=kd_VIS_VERTEX;
}
if(kd_s.includes("frag")){
kd_mask|=kd_VIS_FRAGMENT;
}
if(kd_s.includes("comp")){
kd_mask|=kd_VIS_COMPUTE;
}
if((kd_mask!==0)){
return kd_mask;
}
}
return ((kd_kind==="compute")?kd_VIS_COMPUTE:(kd_VIS_VERTEX|kd_VIS_FRAGMENT));
}
function kd_bufferLayout(kd_kind,kd_buffer){
const kd_layout=({type:kd_kind,});
const kd_minimum=(kd_buffer?.["minBindingSize"]);
if((kd_minimum!==(void 0))){
kd_layout.minBindingSize=kd_minimum;
}
return kd_layout;
}
function kd_normalizeBindingEntry(kd_b,kd_kind){
const kd_env=globalThis;
const kd_binding=kd_b.binding;
if(((!kd_env.Number.isInteger(kd_binding))||(kd_binding<0))){
((e)=>{throw e})(new (kd_env.RangeError)(("Invalid binding index: "+kd_env.String(kd_binding))));
}
const kd_entry=({binding:kd_binding,visibility:kd_parseVisibility(kd_b.visibility,kd_kind),});
const kd_fallbackKind=(kd_b.texture?"texture":(kd_b.sampler?"sampler":(kd_b.storageTexture?"storage-texture":"uniform")));
const kd_t=kd_env.String((((kd_b["type"]||kd_b.kind)||(kd_b.buffer?.["type"]))||kd_fallbackKind)).toLowerCase();
if(((kd_t==="uniform")||((kd_b.buffer?.["type"])==="uniform"))){
kd_entry.buffer=kd_bufferLayout("uniform",kd_b.buffer);
}
else if((((kd_t==="storage")||(kd_t==="read-only-storage"))||(kd_b.buffer?.["type"]))){
const kd_storageType=((kd_b.readOnly||(kd_t==="read-only-storage"))?"read-only-storage":((kd_b.buffer?.["type"])||"storage"));
kd_entry.buffer=kd_bufferLayout(kd_storageType,kd_b.buffer);
}
else if(((kd_t==="sampler")||kd_b.sampler)){
kd_entry.sampler=({type:((kd_b.sampler?.["type"])||"filtering"),});
}
else if(((kd_t==="texture-depth")||(kd_t==="texture-depth-array"))){
kd_entry.texture=({sampleType:"depth",viewDimension:((kd_t==="texture-depth")?"2d":"2d-array"),});
}
else if(((kd_t==="texture-cube")||(kd_t==="texture-unfilterable"))){
kd_entry.texture=((kd_t==="texture-cube")?({viewDimension:"cube",}):({sampleType:"unfilterable-float",}));
}
else if(((kd_t==="texture")||kd_b.texture)){
kd_entry.texture=({sampleType:((kd_b.texture?.["sampleType"])||"float"),viewDimension:((kd_b.texture?.["viewDimension"])||"2d"),});
}
else if(((kd_t==="storage-texture")||kd_b.storageTexture)){
kd_entry.storageTexture=({access:((kd_b.storageTexture?.["access"])||"write-only"),format:((kd_b.storageTexture?.["format"])||"rgba8unorm"),viewDimension:((kd_b.storageTexture?.["viewDimension"])||"2d"),});
}
else {
((e)=>{throw e})(new (kd_env.RangeError)(("Unsupported Selena binding type: "+kd_env.String(kd_t))));
}
return kd_entry;
}
function kd_validateGeometry(kd_nodesRaw,kd_trisRaw){
const kd_env=globalThis;
const kd_nodes=kd_asF32(kd_nodesRaw,"nodesF32");
const kd_tris=kd_asF32(kd_trisRaw,"trianglesF32");
if(((kd_nodes.length===0)||((kd_nodes.length%kd_BVH_NODE_FLOATS)!==0))){
((e)=>{throw e})(new (kd_env.RangeError)(((("nodesF32 length ("+kd_env.String(kd_nodes.length))+") must be a positive multiple of ")+kd_env.String(kd_BVH_NODE_FLOATS))));
}
if(((kd_tris.length===0)||((kd_tris.length%kd_BVH_TRI_FLOATS)!==0))){
((e)=>{throw e})(new (kd_env.RangeError)(((("trianglesF32 length ("+kd_env.String(kd_tris.length))+") must be a positive multiple of ")+kd_env.String(kd_BVH_TRI_FLOATS))));
}
{const $start=0,$end=kd_nodes.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_assertFinite(kd_nodes[kd_i],(("nodesF32["+kd_env.String(kd_i))+"]"));
}
}
{const $start=0,$end=kd_tris.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_assertFinite(kd_tris[kd_i],(("trianglesF32["+kd_env.String(kd_i))+"]"));
}
}
return ({nodes:kd_nodes,tris:kd_tris,});
}
function kd_storageBuffer(kd_device,kd_label,kd_size){
return kd_device.createBuffer(({label:kd_label,size:kd_size,usage:(kd_USAGE_STORAGE|kd_USAGE_COPY_DST),}));
}
function kd_CreateSelenaBVHBuffers(kd_device,kd_nodesInput,kd_trianglesInput,kd_givenLabel){
const kd_env=globalThis;
const kd_label=((kd_givenLabel===(void 0))?"selena-bvh":kd_givenLabel);
if(((!kd_device)||((typeof kd_device.createBuffer)!=="function"))){
((e)=>{throw e})(new (kd_env.TypeError)("Valid WebGPU device with createBuffer is required"));
}
const kd_fields=kd_validateGeometry(kd_nodesInput,kd_trianglesInput);
const kd_nodes=kd_fields.nodes;
const kd_tris=kd_fields.tris;
let kd_nodeCapacity=kd_nodes.byteLength;
let kd_triCapacity=kd_tris.byteLength;
let kd_nodeBuffer=kd_storageBuffer(kd_device,(kd_env.String(kd_label)+"-nodes"),kd_nodeCapacity);
let kd_triangleBuffer=kd_storageBuffer(kd_device,(kd_env.String(kd_label)+"-triangles"),kd_triCapacity);
kd_device.queue.writeBuffer(kd_nodeBuffer,0,kd_nodes);
kd_device.queue.writeBuffer(kd_triangleBuffer,0,kd_tris);
let kd_nodeCount=(kd_nodes.length/kd_BVH_NODE_FLOATS);
let kd_triangleCount=(kd_tris.length/kd_BVH_TRI_FLOATS);
let kd_destroyed=false;
const kd_refit=((kd_nextNodesRaw,kd_nextTrisRaw)=>{
if(kd_destroyed){
((e)=>{throw e})(new (kd_env.Error)("BVH buffers already destroyed"));
}
const kd_next=kd_validateGeometry(kd_nextNodesRaw,kd_nextTrisRaw);
if((kd_next.nodes.byteLength!==kd_nodeCapacity)){
(kd_nodeBuffer?.["destroy"]?.());
kd_nodeCapacity=kd_next.nodes.byteLength;
kd_nodeBuffer=kd_storageBuffer(kd_device,(kd_env.String(kd_label)+"-nodes"),kd_nodeCapacity);
}
if((kd_next.tris.byteLength!==kd_triCapacity)){
(kd_triangleBuffer?.["destroy"]?.());
kd_triCapacity=kd_next.tris.byteLength;
kd_triangleBuffer=kd_storageBuffer(kd_device,(kd_env.String(kd_label)+"-triangles"),kd_triCapacity);
}
kd_device.queue.writeBuffer(kd_nodeBuffer,0,kd_next.nodes);
kd_device.queue.writeBuffer(kd_triangleBuffer,0,kd_next.tris);
kd_nodeCount=(kd_next.nodes.length/kd_BVH_NODE_FLOATS);
kd_triangleCount=(kd_next.tris.length/kd_BVH_TRI_FLOATS);
}
);
const kd_destroy=((kd_ignored)=>{
if(kd_destroyed){
return ;
}
kd_destroyed=true;
(kd_nodeBuffer?.["destroy"]?.());
return (kd_triangleBuffer?.["destroy"]?.());
}
);
const kd_api=({refit:kd_refit,destroy:kd_destroy,});
return kd_env.Object.defineProperties(kd_api,({nodeBuffer:({enumerable:true,configurable:true,get:((kd_ignored)=>{
return kd_nodeBuffer;
}
),}),triangleBuffer:({enumerable:true,configurable:true,get:((kd_ignored)=>{
return kd_triangleBuffer;
}
),}),nodeCount:({enumerable:true,configurable:true,get:((kd_ignored)=>{
return kd_nodeCount;
}
),}),triangleCount:({enumerable:true,configurable:true,get:((kd_ignored)=>{
return kd_triangleCount;
}
),}),}));
}
function kd_PackSelenaFiberUniforms(kd_givenPreset,kd_givenOut){
const kd_env=globalThis;
const kd_preset=((kd_givenPreset===(void 0))?({}):kd_givenPreset);
const kd_out=((kd_givenOut===(void 0))?new (kd_env.Float32Array)(kd_FIBER_UNIFORM_FLOATS):kd_givenOut);
if(((!(kd_out instanceof kd_env.Float32Array))||(kd_out.length<kd_FIBER_UNIFORM_FLOATS))){
((e)=>{throw e})(new (kd_env.RangeError)((("out must be Float32Array of at least "+kd_env.String(kd_FIBER_UNIFORM_FLOATS))+" floats")));
}
const kd_sigma=(kd_preset.sigmaA??[0.24,0.64,1.3]);
const kd_optics=(kd_preset.optics??[(kd_preset.ior??1.55),(kd_preset.betaM??0.27),(kd_preset.betaN??0.34),(kd_preset.alpha??0.035)]);
kd_out[0]=kd_env.Math.max(0,kd_assertFinite(kd_sigma[0],"sigmaA[0]"));
kd_out[1]=kd_env.Math.max(0,kd_assertFinite(kd_sigma[1],"sigmaA[1]"));
kd_out[2]=kd_env.Math.max(0,kd_assertFinite(kd_sigma[2],"sigmaA[2]"));
kd_out[3]=kd_clampFinite((kd_preset.h??0),(-1),1,"h");
kd_out[4]=kd_clampFinite(kd_optics[0],1.0001,3,"optics.ior");
kd_out[5]=kd_clampFinite(kd_optics[1],0.02,1,"optics.betaM");
kd_out[6]=kd_clampFinite(kd_optics[2],0.02,1,"optics.betaN");
kd_out[7]=kd_clampFinite(kd_optics[3],(-0.5),0.5,"optics.alpha");
return kd_out;
}
function kd_PackSelenaVolumeUniforms(kd_givenField,kd_givenOut){
const kd_env=globalThis;
const kd_field=((kd_givenField===(void 0))?({}):kd_givenField);
const kd_out=((kd_givenOut===(void 0))?new (kd_env.Float32Array)(kd_VOLUME_UNIFORM_FLOATS):kd_givenOut);
if(((!(kd_out instanceof kd_env.Float32Array))||(kd_out.length<kd_VOLUME_UNIFORM_FLOATS))){
((e)=>{throw e})(new (kd_env.RangeError)((("out must be Float32Array of at least "+kd_env.String(kd_VOLUME_UNIFORM_FLOATS))+" floats")));
}
const kd_abs=(kd_field.absorption??[0.03,0.03,0.03]);
const kd_scat=(kd_field.scattering??[0.25,0.35,0.47]);
const kd_emit=(kd_field.emission??[0,0,0]);
kd_out[0]=kd_env.Math.max(0,kd_assertFinite(kd_abs[0],"absorption[0]"));
kd_out[1]=kd_env.Math.max(0,kd_assertFinite(kd_abs[1],"absorption[1]"));
kd_out[2]=kd_env.Math.max(0,kd_assertFinite(kd_abs[2],"absorption[2]"));
kd_out[3]=kd_env.Math.max(0,kd_assertFinite((kd_field.density??1),"density"));
kd_out[4]=kd_env.Math.max(0,kd_assertFinite(kd_scat[0],"scattering[0]"));
kd_out[5]=kd_env.Math.max(0,kd_assertFinite(kd_scat[1],"scattering[1]"));
kd_out[6]=kd_env.Math.max(0,kd_assertFinite(kd_scat[2],"scattering[2]"));
kd_out[7]=kd_clampFinite((kd_field.g??0),(-0.999),0.999,"g");
kd_out[8]=kd_env.Math.max(0,kd_assertFinite(kd_emit[0],"emission[0]"));
kd_out[9]=kd_env.Math.max(0,kd_assertFinite(kd_emit[1],"emission[1]"));
kd_out[10]=kd_env.Math.max(0,kd_assertFinite(kd_emit[2],"emission[2]"));
kd_out[11]=kd_env.Math.max(0,kd_assertFinite((kd_field.mediumDepth??5),"mediumDepth"));
return kd_out;
}
function kd_CreateSelenaPassPipeline(kd_device,kd_givenOptions){
const kd_env=globalThis;
const kd_options=((kd_givenOptions===(void 0))?({}):kd_givenOptions);
if((!kd_device)){
((e)=>{throw e})(new (kd_env.TypeError)("WebGPU device is required"));
}
const kd_plan=kd_options.plan;
const kd_source=kd_options.wgsl;
const kd_defaults=(kd_options.defaults??null);
const kd_format=((kd_options.format===(void 0))?"rgba16float":kd_options.format);
const kd_vertexBuffers=kd_options.vertexBuffers;
const kd_primitive=((kd_options.primitive===(void 0))?(void 0):kd_options.primitive);
const kd_blend=((kd_options.blend===(void 0))?(void 0):kd_options.blend);
const kd_depthStencil=((kd_options.depthStencil===(void 0))?(void 0):kd_options.depthStencil);
const kd_label=((kd_options.label===(void 0))?((kd_plan?.["name"])||"selena-pass"):kd_options.label);
if(((!kd_plan)||((typeof kd_plan)!=="object"))){
((e)=>{throw e})(new (kd_env.TypeError)("Selena plan object is required"));
}
const kd_kind=(((kd_env.String(kd_plan.kind).toLowerCase()==="compute")||(((!kd_plan.kind)&&(!kd_plan.render))&&kd_plan.compute))?"compute":"render");
const kd_stage=(kd_plan[kd_kind]||kd_plan);
const kd_wgsl=(kd_source??kd_stage.source);
if((((typeof kd_wgsl)!=="string")||(!kd_wgsl.trim()))){
((e)=>{throw e})(new (kd_env.TypeError)("WGSL source string is required"));
}
const kd_groupDefs=(kd_env.Array.isArray(kd_stage.groups)?kd_stage.groups.map(((kd_group,kd_i)=>{
return (kd_env.Array.isArray(kd_group)?({group:kd_i,entries:kd_group,}):kd_group);
}
)):(kd_env.Array.isArray(kd_stage.bindings)?[({group:0,entries:kd_stage.bindings,})]:[]));
const kd_maxGroup=kd_groupDefs.reduce(((kd_m,kd_g)=>{
return kd_env.Math.max(kd_m,(kd_g.group??0));
}
),(kd_groupDefs.length?0:(-1)));
const kd_bindGroupLayouts=[];
{const $start=0,$end=kd_maxGroup;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_gi=$start;kd_gi<=$end;kd_gi++){
const kd_def=kd_groupDefs.find(((kd_g)=>{
return (((kd_g.group??0))===kd_gi);
}
));
const kd_entries=((((kd_def?.["entries"])||(kd_def?.["bindings"]))||[])).map(((kd_b)=>{
return kd_normalizeBindingEntry(kd_b,kd_kind);
}
));
kd_bindGroupLayouts.push(kd_device.createBindGroupLayout(({label:((kd_env.String(kd_label)+"-bgl-")+kd_env.String(kd_gi)),entries:kd_entries,})));
}
}
const kd_pipelineLayout=kd_device.createPipelineLayout(({label:(kd_env.String(kd_label)+"-layout"),bindGroupLayouts:kd_bindGroupLayouts,}));
const kd_module=kd_device.createShaderModule(({label:(kd_env.String(kd_label)+"-wgsl"),code:kd_wgsl,}));
let kd_uniformBuffer=null;
if(kd_defaults){
const kd_bytes=((kd_defaults instanceof kd_env.Uint8Array)?kd_defaults:new (kd_env.Uint8Array)((kd_defaults.buffer||kd_defaults),(kd_defaults.byteOffset||0),kd_defaults.byteLength));
if((kd_bytes.byteLength>0)){
const kd_aligned=((kd_bytes.byteLength+15)&(~15));
kd_uniformBuffer=kd_device.createBuffer(({label:(kd_env.String(kd_label)+"-defaults"),size:kd_aligned,usage:(kd_USAGE_UNIFORM|kd_USAGE_COPY_DST),}));
kd_device.queue.writeBuffer(kd_uniformBuffer,0,kd_bytes);
}
}
let kd_pipeline=(void 0);
if((kd_kind==="compute")){
kd_pipeline=kd_device.createComputePipeline(({label:(kd_env.String(kd_label)+"-compute"),layout:kd_pipelineLayout,compute:({module:kd_module,entryPoint:((((kd_plan.entryPoints?.["compute"])||kd_plan.entryPoint)||((kd_stage.kernels?.[0])?.["name"]))||"cs_main"),}),}));
}
else {
const kd_color=({format:kd_format,});
if(kd_blend){
kd_color.blend=kd_blend;
}
const kd_vertex=({module:kd_module,entryPoint:(((kd_plan.entryPoints?.["vertex"])||kd_stage.vertex)||"vs_main"),buffers:(kd_vertexBuffers??(kd_stage.buffers??[])),});
const kd_fragment=({module:kd_module,entryPoint:(((kd_plan.entryPoints?.["fragment"])||kd_stage.fragment)||"fs_main"),targets:[kd_color],});
const kd_descriptor=({label:(kd_env.String(kd_label)+"-render"),layout:kd_pipelineLayout,vertex:kd_vertex,fragment:kd_fragment,});
if(kd_primitive){
kd_descriptor.primitive=kd_primitive;
}
if(kd_depthStencil){
kd_descriptor.depthStencil=kd_depthStencil;
}
kd_pipeline=kd_device.createRenderPipeline(kd_descriptor);
}
return ({kind:kd_kind,pipeline:kd_pipeline,pipelineLayout:kd_pipelineLayout,bindGroupLayouts:kd_bindGroupLayouts,module:kd_module,uniformBuffer:kd_uniformBuffer,createBindGroup:((kd_groupIndex,kd_entries)=>{
const kd_layout=kd_bindGroupLayouts[kd_groupIndex];
if((!kd_layout)){
((e)=>{throw e})(new (kd_env.RangeError)((("Bind group "+kd_env.String(kd_groupIndex))+" out of range")));
}
return kd_device.createBindGroup(({label:((kd_env.String(kd_label)+"-bg-")+kd_env.String(kd_groupIndex)),layout:kd_layout,entries:kd_entries,}));
}
),destroy:((kd_ignored)=>{
(kd_uniformBuffer?.["destroy"]?.());
kd_uniformBuffer=null;
}
),});
}
