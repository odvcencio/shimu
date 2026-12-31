// Compiled from web/scene3d/browser/nedo_gpu.kd. Rebuild with kuda run cmd/browser.
export {kd_destroy as destroyNedoGPU};
export {kd_create as createNedoGPU};
export {kd_bindGraph as bindNedoGPU};
export {kd_encode as encodeNedo};
const kd_NETWORK="// Eos v4 cold start. The layer weights are transposed at upload so\x0a// adjacent lanes fetch adjacent coefficients for each input channel.\x0astruct Plan {\x0a    count: u32, h: u32, edges: u32, limit: f32,\x0a    encoder: u32, layer: u32, direction: u32, scale: u32,\x0a}\x0a@group(0) @binding(0) var\x3cuniform> cfg: Plan;\x0a@group(0) @binding(1) var\x3cstorage, read> w: array\x3cf32>;\x0a@group(0) @binding(2) var\x3cstorage, read> csr: array\x3cu32>;\x0a@group(0) @binding(3) var\x3cstorage, read_write> gradient: array\x3cf32>;\x0a@group(0) @binding(4) var\x3cstorage, read_write> src: array\x3cf32>;\x0a@group(0) @binding(5) var\x3cstorage, read_write> dst: array\x3cf32>;\x0a@group(0) @binding(6) var\x3cstorage, read_write> aux: array\x3cf32>;\x0a@group(0) @binding(7) var\x3cstorage, read_write> stepXYZ: array\x3cf32>;\x0a\x0avar\x3cworkgroup> x: array\x3cf32,384>;\x0avar\x3cworkgroup> hidden: array\x3cf32,384>;\x0avar\x3cworkgroup> sums: array\x3cf32,128>;\x0a\x0afn total(lane: u32, term: f32) -> f32 {\x0a    sums[lane] = term;\x0a    workgroupBarrier();\x0a    for (var span = 64u; span > 0u; span >>= 1u) {\x0a        if (lane \x3c span) { sums[lane] += sums[lane + span]; }\x0a        workgroupBarrier();\x0a    }\x0a    let ans = sums[0];\x0a    workgroupBarrier();\x0a    return ans;\x0a}\x0a\x0a@compute @workgroup_size(128)\x0afn norm(@builtin(local_invocation_index) lane: u32) {\x0a    var t = 0.0;\x0a    for (var i = lane; i \x3c 3u * cfg.count; i += 128u) {\x0a        t += gradient[i] * gradient[i];\x0a    }\x0a    let rms = sqrt(total(lane, t) / f32(3u * cfg.count));\x0a    if (lane == 0u) { aux[0] = rms + 1e-8; }\x0a}\x0a\x0a// Every normalized layer begins with gain and shift, followed by the\x0a// two affine maps. x is populated cooperatively by the entry point.\x0afn normalizeInput(lane: u32, base: u32, n: u32) {\x0a    workgroupBarrier();\x0a    var t = 0.0;\x0a    for (var i = lane; i \x3c n; i += 128u) { t += x[i]; }\x0a    let mean = total(lane, t) / f32(n);\x0a    t = 0.0;\x0a    for (var i = lane; i \x3c n; i += 128u) {\x0a        let d = x[i] - mean;\x0a        t += d*d;\x0a    }\x0a    let inv = inverseSqrt(total(lane, t)/f32(n) + 1e-5);\x0a    for (var i = lane; i \x3c n; i += 128u) {\x0a        x[i] = (x[i]-mean)*inv*w[base+i] + w[base+n+i];\x0a    }\x0a}\x0a\x0afn activate(lane: u32, base: u32, n: u32, width: u32) -> u32 {\x0a    workgroupBarrier();\x0a    let bias = base + n * width;\x0a    for (var j = lane; j \x3c width; j += 128u) {\x0a        var v = w[bias+j];\x0a        for (var k = 0u; k \x3c n; k++) {\x0a            v = fma(x[k], w[base+k*width+j], v);\x0a        }\x0a        hidden[j] = 0.5*v*(1.0 + tanh(0.79788456*(v+0.044715*v*v*v)));\x0a    }\x0a    workgroupBarrier();\x0a    return bias + width;\x0a}\x0a\x0afn linear(base: u32, col: u32, n: u32, width: u32) -> f32 {\x0a    var v = w[base+n*width+col];\x0a    for (var k = 0u; k \x3c n; k++) {\x0a        v = fma(hidden[k], w[base+k*width+col], v);\x0a    }\x0a    return v;\x0a}\x0a\x0a@compute @workgroup_size(128)\x0afn encode(@builtin(workgroup_id) id: vec3u, @builtin(local_invocation_index) lane: u32) {\x0a    // The 24 history entries and centered log diagonal are zero.\x0a    if (lane \x3c 3u) {\x0a        let v = gradient[3u*id.x+lane]/aux[0];\x0a        x[lane] = v;\x0a        x[27u+lane] = v;\x0a    }\x0a    let mat = activate(lane, cfg.encoder, 31u, cfg.h);\x0a    if (lane \x3c cfg.h) {\x0a        src[id.x*cfg.h+lane] = linear(mat, lane, cfg.h, cfg.h);\x0a    }\x0a}\x0a\x0a@compute @workgroup_size(128)\x0afn pool(@builtin(local_invocation_index) lane: u32) {\x0a    if (lane \x3c cfg.h) {\x0a        var t = 0.0;\x0a        for (var i = 0u; i \x3c cfg.count; i++) { t += src[i*cfg.h+lane]; }\x0a        aux[1u+lane] = t / f32(cfg.count);\x0a    }\x0a}\x0a\x0a@compute @workgroup_size(128)\x0afn aggregate(@builtin(workgroup_id) id: vec3u, @builtin(local_invocation_index) lane: u32) {\x0a    let i = id.x;\x0a    let h = cfg.h;\x0a    if (lane \x3c h) {\x0a        let center = src[i*h+lane];\x0a        let first = csr[i];\x0a        let end = csr[i+1u];\x0a        var mean = center;\x0a        if (end > first) {\x0a            var sum = 0.0;\x0a            for (var j = first; j \x3c end; j++) {\x0a                let node = csr[cfg.count + 1u + j];\x0a                sum += src[node*h + lane];\x0a            }\x0a            mean = sum/f32(end-first);\x0a        }\x0a        x[lane] = mean;\x0a        x[h+lane] = center-mean;\x0a        x[2u*h+lane] = aux[1u+lane];\x0a    }\x0a    normalizeInput(lane, cfg.layer, 3u*h);\x0a    let mat = activate(lane, cfg.layer+6u*h, 3u*h, 4u*h);\x0a    if (lane \x3c h) {\x0a        dst[i*h+lane] = src[i*h+lane] + linear(mat, lane, 4u*h, h);\x0a    }\x0a}\x0a\x0a@compute @workgroup_size(128)\x0afn heads(@builtin(workgroup_id) id: vec3u, @builtin(local_invocation_index) lane: u32) {\x0a    let h = cfg.h;\x0a    let global = id.x == cfg.count;\x0a    let base = select(cfg.direction, cfg.scale, global);\x0a    if (lane \x3c h) {\x0a        if (global) { x[lane] = aux[lane+1u]; }\x0a        else { x[lane] = src[id.x*h+lane]; }\x0a    }\x0a    normalizeInput(lane, base, h);\x0a    let mat = activate(lane, base+2u*h, h, h);\x0a    let width = select(5u, 1u, global);\x0a    if (lane \x3c width) {\x0a        aux[1u+h+5u*id.x+lane] = linear(mat, lane, h, width);\x0a    }\x0a}\x0a\x0a@compute @workgroup_size(128)\x0afn applyStep(@builtin(global_invocation_id) id: vec3u) {\x0a    let i = id.x;\x0a    if (i >= cfg.count) { return; }\x0a    let base = 1u+cfg.h;\x0a    let d = base+5u*i;\x0a    let scale = 0.25*exp(clamp(aux[base+5u*cfg.count], -0.5, 0.5));\x0a    let local = scale*aux[0]*exp(clamp(aux[d+3u], -cfg.limit, cfg.limit));\x0a    let alpha = 0.5/(1.0+exp(-clamp(aux[d+4u], -12.0, 12.0)));\x0a    let pin = csr[cfg.count+1u+cfg.edges+i] != 0u || aux[0] == 1e-8;\x0a    for (var j = 0u; j \x3c 3u; j++) {\x0a        let k = 3u*i+j;\x0a        stepXYZ[k] = select(local*aux[d+j]-alpha*gradient[k], 0.0, pin);\x0a    }\x0a}\x0a";
function kd_require(kd_ok,kd_message){
if((!kd_ok)){
((e)=>{throw e})(new (globalThis.Error)(kd_message));
}
}
function kd_transposeInto(kd_data,kd_mat,kd_rows){
const kd_cols=(kd_mat.length/kd_rows);
{const $start=0,$end=kd_cols;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_k=$start;kd_k<$end;kd_k++){
{const $start=0,$end=kd_rows;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
let kd_p=((kd_j*kd_cols)+kd_k);
if(((kd_rows%8)===0)){
kd_p=(((((kd_j-(kd_j%8)))*kd_cols)+(kd_k*8))+(kd_j%8));
}
kd_data.push(kd_mat[kd_p]);
}
}
}
}
}
function kd_appendNet(kd_data,kd_net){
const kd_offset=kd_data.length;
if(kd_net.gain){
for(const kd_x of kd_net.gain){
kd_data.push(kd_x);
}
for(const kd_x of kd_net.shift){
kd_data.push(kd_x);
}
}
kd_transposeInto(kd_data,kd_net.w,kd_net.b.length);
for(const kd_x of kd_net.b){
kd_data.push(kd_x);
}
kd_transposeInto(kd_data,kd_net.out,kd_net.bias.length);
for(const kd_x of kd_net.bias){
kd_data.push(kd_x);
}
return kd_offset;
}
function kd_buffer(kd_s,kd_bytes,kd_usage){
const kd_b=kd_s.device.createBuffer(({size:kd_bytes,usage:kd_usage,}));
kd_s.owned.push(kd_b);
return kd_b;
}
function kd_upload(kd_s,kd_data,kd_usage){
const kd_b=kd_buffer(kd_s,kd_data.byteLength,(kd_usage+globalThis.GPUBufferUsage.COPY_DST));
kd_s.device.queue.writeBuffer(kd_b,0,kd_data);
return kd_b;
}
function kd_destroy(kd_s){
for(const kd_b of kd_s.owned){
kd_b.destroy();
}
kd_s.owned.length=0;
kd_s.closed=true;
}
function kd_create(kd_device,kd_model){
const kd_env=globalThis;
kd_require(((((kd_model.width===32)||(kd_model.width===96)))&&(kd_model.layers.length===4)),"expected Eos NeDO v4");
const kd_s=({device:kd_device,model:kd_model,owned:[],layers:[],kernels:({}),});
const kd_data=[];
kd_s.encoder=kd_appendNet(kd_data,kd_model.encoder);
for(const kd_net of kd_model.layers){
kd_s.layers.push(kd_appendNet(kd_data,kd_net));
}
kd_s.direction=kd_appendNet(kd_data,kd_model.direction);
kd_s.scale=kd_appendNet(kd_data,kd_model.scale);
const kd_entries=[];
{const $start=0,$end=8;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
let kd_kind="storage";
if((kd_i===0)){
kd_kind="uniform";
}
else if((kd_i<3)){
kd_kind="read-only-storage";
}
kd_entries.push(({binding:kd_i,visibility:kd_env.GPUShaderStage.COMPUTE,buffer:({type:kd_kind,}),}));
}
}
kd_s.layout=kd_device.createBindGroupLayout(({entries:kd_entries,}));
const kd_layout=kd_device.createPipelineLayout(({bindGroupLayouts:[kd_s.layout],}));
const kd_shader=kd_device.createShaderModule(({code:kd_NETWORK,label:"NeDO v4",}));
for(const kd_name of ["norm","encode","pool","aggregate","heads","applyStep"]){
kd_s.kernels[kd_name]=kd_device.createComputePipeline(({layout:kd_layout,compute:({module:kd_shader,entryPoint:kd_name,}),}));
}
kd_s.weights=kd_upload(kd_s,new (kd_env.Float32Array)(kd_data),kd_env.GPUBufferUsage.STORAGE);
return kd_s;
}
function kd_bind(kd_s,kd_items){
const kd_entries=[];
{const $start=0,$end=kd_items.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_entries.push(({binding:kd_i,resource:({buffer:kd_items[kd_i],}),}));
}
}
return kd_s.device.createBindGroup(({layout:kd_s.host.layout,entries:kd_entries,}));
}
function kd_bindGraph(kd_host,kd_graph){
const kd_env=globalThis;
const kd_usage=kd_env.GPUBufferUsage;
const kd_h=kd_host.model.width;
const kd_n=kd_graph.count;
const kd_edges=kd_graph.neighbors.length;
kd_require(((((!kd_host.closed)&&(kd_graph.model===kd_host.model))&&(kd_n>0))&&((kd_n+1)<=kd_host.device.limits.maxComputeWorkgroupsPerDimension)),"unsupported NeDO graph");
const kd_limit=kd_host.device.limits.maxStorageBufferBindingSize;
kd_require((((4*((((2*kd_n)+kd_edges)+1)))<=kd_limit)&&(((4*kd_n)*kd_h)<=kd_limit)),"NeDO graph exceeds device limits");
const kd_csr=new (kd_env.Uint32Array)((((2*kd_n)+kd_edges)+1));
kd_csr.set(kd_graph.rows);
kd_csr.set(kd_graph.neighbors,(kd_n+1));
kd_csr.set(kd_graph.fixed,((kd_n+1)+kd_edges));
const kd_s=({host:kd_host,count:kd_n,device:kd_host.device,owned:[],groups:[],});
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_start)=>{
const kd_links=kd_upload(kd_s,kd_csr,kd_usage.STORAGE);
const kd_io=((kd_usage.STORAGE+kd_usage.COPY_SRC)+kd_usage.COPY_DST);
kd_s.gradient=kd_buffer(kd_s,(kd_n*12),kd_io);
kd_s.step=kd_buffer(kd_s,(kd_n*12),kd_io);
let kd_a=kd_buffer(kd_s,((kd_n*kd_h)*4),kd_usage.STORAGE);
let kd_b=kd_buffer(kd_s,((kd_n*kd_h)*4),kd_usage.STORAGE);
const kd_aux=kd_buffer(kd_s,((((2+kd_h)+(5*kd_n)))*4),kd_usage.STORAGE);
for(const kd_offset of kd_host.layers){
const kd_cfg=new (kd_env.Uint32Array)([kd_n,kd_h,kd_edges,0,kd_host.encoder,kd_offset,kd_host.direction,kd_host.scale]);
const kd_words=new (kd_env.Float32Array)(kd_cfg.buffer);
kd_words[3]=kd_host.model.limit;
const kd_plan=kd_upload(kd_s,kd_cfg,kd_usage.UNIFORM);
kd_s.groups.push(kd_bind(kd_s,[kd_plan,kd_host.weights,kd_links,kd_s.gradient,kd_a,kd_b,kd_aux,kd_s.step]));
const kd_tmp=kd_a;
kd_a=kd_b;
kd_b=kd_tmp;
}
}
),((kd_error)=>{
kd_destroy(kd_s);
return ((e)=>{throw e})(kd_error);
}
));
return kd_s;
}
function kd_encode(kd_s,kd_pass){
kd_require(((!kd_s.closed)&&(!kd_s.host.closed)),"closed NeDO graph");
const kd_k=kd_s.host.kernels;
kd_pass.setBindGroup(0,kd_s.groups[0]);
kd_pass.setPipeline(kd_k.norm);
kd_pass.dispatchWorkgroups(1);
kd_pass.setPipeline(kd_k.encode);
kd_pass.dispatchWorkgroups(kd_s.count);
for(const kd_group of kd_s.groups){
kd_pass.setBindGroup(0,kd_group);
kd_pass.setPipeline(kd_k.pool);
kd_pass.dispatchWorkgroups(1);
kd_pass.setPipeline(kd_k.aggregate);
kd_pass.dispatchWorkgroups(kd_s.count);
}
kd_pass.setBindGroup(0,kd_s.groups[0]);
kd_pass.setPipeline(kd_k.pool);
kd_pass.dispatchWorkgroups(1);
kd_pass.setPipeline(kd_k.heads);
kd_pass.dispatchWorkgroups((kd_s.count+1));
kd_pass.setPipeline(kd_k.applyStep);
kd_pass.dispatchWorkgroups(globalThis.Math.ceil((kd_s.count/128)));
}
