// Compiled from web/scene3d/browser/nedo_solvers_gpu.kd. Rebuild with kuda run cmd/browser.
import * as kd_gpu from "./nedo_gpu.mjs";
export {kd_destroy as destroySolverGPU};
export {kd_createFluid as createFluidGPU};
export {kd_fluid as encodeFluidGPU};
export {kd_createContacts as createContactPairsGPU};
export {kd_contacts as encodeContactPairsGPU};
const kd_FLUID="// Periodic MAC grid. One vec4 per cell stores the three positive\x0a// face velocities. W is reserved. The pressure solve starts at zero.\x0astruct Config { side: u32, dt: f32, correction: u32, pad: u32 }\x0a@group(0) @binding(0) var\x3cuniform> cfg: Config;\x0a@group(0) @binding(1) var\x3cstorage, read_write> velocity: array\x3cvec4f>;\x0a@group(0) @binding(2) var\x3cstorage, read_write> flow: array\x3cvec4f>;\x0a@group(0) @binding(3) var\x3cstorage, read_write> rhs: array\x3cf32>;\x0a@group(0) @binding(4) var\x3cstorage, read_write> p: array\x3cf32>;\x0a@group(0) @binding(5) var\x3cstorage, read_write> q: array\x3cf32>;\x0a@group(0) @binding(6) var\x3cstorage, read_write> gradient: array\x3cf32>;\x0a@group(0) @binding(7) var\x3cstorage, read_write> prediction: array\x3cf32>;\x0a\x0aconst X = vec3u(1,0,0);\x0aconst Y = vec3u(0,1,0);\x0aconst Z = vec3u(0,0,1);\x0a\x0afn index(at: vec3u, side: u32) -> u32 {\x0a    let t = at & vec3u(side - 1u);\x0a    return t.x + side * (t.y + side * t.z);\x0a}\x0a\x0afn cell(i: u32, side: u32) -> vec3u {\x0a    return vec3u(i%side, (i/side)%side, i/(side*side));\x0a}\x0a\x0afn ix(at: vec3u) -> u32 { return index(at, cfg.side); }\x0a\x0afn sampleAt(pos: vec3f, component: u32, coarse: bool) -> f32 {\x0a    let a = vec3u(vec3i(floor(pos)));\x0a    let t = fract(pos);\x0a    var sum = 0.0;\x0a    for (var k = 0u; k \x3c 8u; k++) {\x0a        let o = vec3u(k&1u, (k>>1u)&1u, k>>2u);\x0a        let b = select(1.0-t, t, o == vec3u(1));\x0a        var value = 0.0;\x0a        if (coarse) {\x0a            value = prediction[3u*index(a+o,cfg.side/4u)];\x0a        } else {\x0a            value = velocity[ix(a+o)][component];\x0a        }\x0a        sum += value*b.x*b.y*b.z;\x0a    }\x0a    return sum;\x0a}\x0a\x0a@compute @workgroup_size(128)\x0afn advect(@builtin(global_invocation_id) id: vec3u) {\x0a    let i = id.x;\x0a    let a = cell(i,cfg.side);\x0a    var v = velocity[i];\x0a    if (cfg.dt > 0.0) {\x0a        for (var j = 0u; j \x3c 3u; j++) {\x0a            var right = a;\x0a            right[j]++;\x0a            var speed = velocity[i].xyz;\x0a            for (var k = 0u; k \x3c 3u; k++) {\x0a                if (j != k) {\x0a                    var shift = vec3u(0);\x0a                    shift[k] = 1u;\x0a                    speed[k] = 0.25*(speed[k]+velocity[ix(right)][k]+velocity[ix(a-shift)][k]+velocity[ix(right-shift)][k]);\x0a                }\x0a            }\x0a            v[j] = sampleAt(vec3f(a)-cfg.dt*speed,j,false);\x0a        }\x0a    }\x0a    flow[i] = vec4f(v.xyz,0.0);\x0a    p[i] = 0.0;\x0a}\x0a\x0a@compute @workgroup_size(128)\x0afn divergence(@builtin(global_invocation_id) id: vec3u) {\x0a    let i = id.x;\x0a    let a = cell(i,cfg.side);\x0a    let v = flow[i].xyz - vec3f(flow[ix(a-X)].x,flow[ix(a-Y)].y,flow[ix(a-Z)].z);\x0a    rhs[i] = v.x+v.y+v.z;\x0a}\x0a\x0afn residual(a: vec3u) -> f32 {\x0a    return rhs[ix(a)]+6.0*p[ix(a)]-p[ix(a-X)]-p[ix(a+X)]-p[ix(a-Y)]-p[ix(a+Y)]-p[ix(a-Z)]-p[ix(a+Z)];\x0a}\x0a\x0a@compute @workgroup_size(128)\x0afn jacobi(@builtin(global_invocation_id) id: vec3u) {\x0a    q[id.x] = p[id.x] - residual(cell(id.x,cfg.side))*(0.8/6.0);\x0a}\x0a\x0avar\x3cworkgroup> reduction: array\x3cvec2f,256>;\x0afn sum(lane: u32, n: u32, v: vec2f) -> vec2f {\x0a    reduction[lane] = v;\x0a    workgroupBarrier();\x0a    for (var offset = n/2u; offset > 0u; offset >>= 1u) {\x0a        if (lane \x3c offset) { reduction[lane] += reduction[lane+offset]; }\x0a        workgroupBarrier();\x0a    }\x0a    return reduction[0];\x0a}\x0a\x0a// One 4x4x4 block per graph node. The nonlearned coarse control uses\x0a// the same restriction, interpolation and full-resolution line search.\x0a@compute @workgroup_size(64)\x0afn restrictGrid(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) lane: u32) {\x0a    let at = 4u*cell(group.x,cfg.side/4u)+cell(lane,4u);\x0a    let r = sum(lane,64u,vec2f(residual(at),0)).x / 384.0;\x0a    if (lane == 0u) {\x0a        let i = 3u*group.x;\x0a        gradient[i] = r;\x0a        gradient[i+1u] = 0;\x0a        gradient[i+2u] = 0;\x0a        if (cfg.correction == 1u) { prediction[i] = r; }\x0a    }\x0a}\x0a\x0a@compute @workgroup_size(128)\x0afn prolong(@builtin(global_invocation_id) id: vec3u) {\x0a    let at = (vec3f(cell(id.x,cfg.side))+0.5)*0.25-0.5;\x0a    q[id.x] = sampleAt(at,0u,true);\x0a}\x0a\x0a@compute @workgroup_size(256)\x0afn fit(@builtin(local_invocation_index) lane: u32) {\x0a    var terms = vec2f(0);\x0a    for (var i = lane; i \x3c cfg.side*cfg.side*cfg.side; i += 256u) {\x0a        let a = cell(i,cfg.side);\x0a        let lap = 6.0*q[i]-q[ix(a-X)]-q[ix(a+X)]-q[ix(a-Y)]-q[ix(a+Y)]-q[ix(a-Z)]-q[ix(a+Z)];\x0a        terms += vec2f(residual(a),lap)*lap;\x0a    }\x0a    let pair = sum(lane,256u,terms);\x0a    if (lane == 0u) {\x0a        // This minimizes squared divergence over all multiples of q.\x0a        var rate = 0.0;\x0a        if (pair.y > 1e-20) { rate = -pair.x/pair.y; }\x0a        gradient[0] = rate;\x0a    }\x0a}\x0a\x0a@compute @workgroup_size(128)\x0afn project(@builtin(global_invocation_id) id: vec3u) {\x0a    let i = id.x;\x0a    let a = cell(i,cfg.side);\x0a    let x = ix(a+X);\x0a    let y = ix(a+Y);\x0a    let z = ix(a+Z);\x0a    var delta = vec3f(p[x],p[y],p[z])-p[i];\x0a    if (cfg.correction != 0u) {\x0a        delta += gradient[0]*(vec3f(q[x],q[y],q[z])-q[i]);\x0a    }\x0a    flow[i] = vec4f(flow[i].xyz-delta,0);\x0a}\x0a";
const kd_PAIRS="// Independent two-contact islands. The caller supplies the symmetric\x0a// positive-definite effective mass matrix J M^-1 J^T (including angular\x0a// response), the two approach velocities, and the world normals.\x0astruct Pair { matrix: vec4f, rhs: vec4f, n0: vec4f, n1: vec4f }\x0astruct Control { count: u32, iterations: u32, mode: u32, pad: u32 }\x0a@group(0) @binding(0) var\x3cuniform> cfg: Control;\x0a@group(0) @binding(1) var\x3cstorage, read_write> pairs: array\x3cPair>;\x0a@group(0) @binding(2) var\x3cstorage, read_write> solution: array\x3cvec4f>;\x0a@group(0) @binding(3) var\x3cstorage, read_write> gradient: array\x3cf32>;\x0a@group(0) @binding(4) var\x3cstorage, read_write> prediction: array\x3cf32>;\x0a\x0afn response(a: vec3f, p: vec2f) -> vec2f {\x0a    return a.xy*p + a.z*p.yx;\x0a}\x0a\x0afn residual(a: vec3f, rhs: vec2f, p: vec2f) -> vec2f {\x0a    return min(p, (rhs+response(a,p))/a.xy);\x0a}\x0a\x0a// Strong conventional control. Enumerate the four possible active sets.\x0afn direct(a: vec3f, rhs: vec2f) -> vec2f {\x0a    let free = -rhs/a.xy;\x0a    if (all(rhs >= vec2f(0))) { return vec2f(0); }\x0a    if (free.x >= 0.0 && rhs.y+a.z*free.x >= 0.0) { return vec2f(free.x,0); }\x0a    if (free.y >= 0.0 && rhs.x+a.z*free.y >= 0.0) { return vec2f(0,free.y); }\x0a    return max(vec2f(0),(a.z*rhs.yx-a.yx*rhs)/(a.x*a.y-a.z*a.z));\x0a}\x0a\x0a@compute @workgroup_size(64)\x0afn solve(@builtin(global_invocation_id) id: vec3u) {\x0a    let i = id.x;\x0a    if (i >= cfg.count) { return; }\x0a    let row = pairs[i];\x0a    let a = row.matrix.xyz;\x0a    let b = row.rhs.xy;\x0a    var p = vec2f(0);\x0a    if (cfg.mode == 0u) {\x0a        p = direct(a,b);\x0a    } else {\x0a        for (var j = 0u; j \x3c cfg.iterations; j++) {\x0a            p.x = max(0.0, -(b.x+a.z*p.y)/a.x);\x0a            p.y = max(0.0, -(b.y+a.z*p.x)/a.y);\x0a        }\x0a    }\x0a    let r = residual(a,b,p);\x0a    solution[i] = vec4f(p,dot(r,r),0);\x0a    if (cfg.mode == 2u) {\x0a        for (var j = 0u; j \x3c 3u; j++) {\x0a            gradient[6u*i+j] = r.x*row.n0[j];\x0a            gradient[6u*i+3u+j] = r.y*row.n1[j];\x0a        }\x0a    }\x0a}\x0a\x0a@compute @workgroup_size(64)\x0afn refine(@builtin(global_invocation_id) id: vec3u) {\x0a    let i = id.x;\x0a    if (i >= cfg.count) { return; }\x0a    let row = pairs[i];\x0a    let a = row.matrix.xyz;\x0a    let b = row.rhs.xy;\x0a    let prior = solution[i];\x0a    var d = vec2f(0);\x0a    for (var j = 0u; j \x3c 3u; j++) {\x0a        d.x += row.n0[j]*prediction[6u*i+j];\x0a        d.y += row.n1[j]*prediction[6u*i+3u+j];\x0a    }\x0a    d = max(-prior.xy,d);\x0a    let slope = dot(d,b+response(a,prior.xy));\x0a    let curvature = dot(d,response(a,d));\x0a    if (slope \x3c 0 && curvature > 0) {\x0a        let p = max(vec2f(0),prior.xy+min(1.0,-slope/curvature)*d);\x0a        let r = residual(a,b,p);\x0a        if (dot(r,r) \x3c prior.z) {\x0a            solution[i] = vec4f(p,dot(r,r),1);\x0a        }\x0a    }\x0a}\x0a";
function kd_require(kd_ok,kd_message){
if((!kd_ok)){
((e)=>{throw e})(new (globalThis.Error)(kd_message));
}
}
function kd_storage(kd_s,kd_bytes){
const kd_u=globalThis.GPUBufferUsage;
const kd_b=kd_s.device.createBuffer(({size:kd_bytes,usage:((kd_u.STORAGE+kd_u.COPY_DST)+kd_u.COPY_SRC),}));
kd_s.owned.push(kd_b);
return kd_b;
}
function kd_program(kd_device,kd_code,kd_names,kd_count,kd_params){
const kd_env=globalThis;
const kd_entries=[];
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
let kd_kind="storage";
if((kd_i===0)){
kd_kind="uniform";
}
kd_entries.push(({binding:kd_i,visibility:kd_env.GPUShaderStage.COMPUTE,buffer:({type:kd_kind,}),}));
}
}
const kd_bgl=kd_device.createBindGroupLayout(({entries:kd_entries,}));
const kd_layout=kd_device.createPipelineLayout(({bindGroupLayouts:[kd_bgl],}));
const kd_shader=kd_device.createShaderModule(({code:kd_code,}));
const kd_kernels=({});
for(const kd_name of kd_names){
kd_kernels[kd_name]=kd_device.createComputePipeline(({layout:kd_layout,compute:({module:kd_shader,entryPoint:kd_name,}),}));
}
const kd_u=kd_env.GPUBufferUsage;
const kd_cfg=kd_device.createBuffer(({size:16,usage:(kd_u.UNIFORM+kd_u.COPY_DST),}));
kd_device.queue.writeBuffer(kd_cfg,0,kd_params);
return ({device:kd_device,kernels:kd_kernels,layout:kd_bgl,cfg:kd_cfg,owned:[kd_cfg],});
}
function kd_bind(kd_s,kd_buffers){
const kd_entries=[];
{const $start=0,$end=kd_buffers.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_entries.push(({binding:kd_i,resource:({buffer:kd_buffers[kd_i],}),}));
}
}
return kd_s.device.createBindGroup(({layout:kd_s.layout,entries:kd_entries,}));
}
function kd_destroy(kd_s){
if(kd_s.graph){
kd_gpu.destroyNedoGPU(kd_s.graph);
}
for(const kd_b of kd_s.owned){
kd_b.destroy();
}
kd_s.owned.length=0;
kd_s.closed=true;
}
function kd_network(kd_s,kd_host,kd_n,kd_side){
const kd_env=globalThis;
if((!kd_host)){
kd_s.gradient=kd_storage(kd_s,(kd_n*12));
kd_s.step=kd_storage(kd_s,(kd_n*12));
return ;
}
kd_require((kd_host.device===kd_s.device),"NeDO device mismatch");
const kd_rows=new (kd_env.Uint32Array)((kd_n+1));
const kd_edges=[];
{const $start=0,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if((kd_side===0)){
kd_edges.push(((kd_i+1)-(2*((kd_i%2)))));
}
else {
let kd_stride=1;
{const $start=0,$end=3;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_axis=$start;kd_axis<$end;kd_axis++){
const kd_x=(kd_env.Math.floor((kd_i/kd_stride))%kd_side);
kd_edges.push((kd_i+(((((((kd_x+kd_side)-1))%kd_side)-kd_x))*kd_stride)),(kd_i+((((((kd_x+1))%kd_side)-kd_x))*kd_stride)));
kd_stride*=kd_side;
}
}
}
kd_rows[(kd_i+1)]=kd_edges.length;
}
}
kd_s.graph=kd_gpu.bindNedoGPU(kd_host,({model:kd_host.model,count:kd_n,rows:kd_rows,neighbors:kd_edges,fixed:new (kd_env.Uint8Array)(kd_n),}));
kd_s.gradient=kd_s.graph.gradient;
kd_s.step=kd_s.graph.step;
}
function kd_createFluid(kd_device,kd_host,kd_side,kd_dt,kd_correction){
const kd_env=globalThis;
kd_require(((((kd_side===8)||(kd_side===16))||(kd_side===32))||(kd_side===64)),"expected a power of two from 8 to 64");
kd_require((kd_env.Number.isFinite(kd_env.Math.fround(kd_dt))&&(kd_dt>=0)),"invalid time step");
const kd_mode=["none","coarse","nedo"].indexOf(kd_correction);
kd_require(((kd_mode>=0)&&((((kd_mode===2))===kd_env.Boolean(kd_host)))),"supply the network only for nedo correction");
const kd_params=new (kd_env.Uint32Array)([kd_side,0,kd_mode,0]);
const kd_words=new (kd_env.Float32Array)(kd_params.buffer);
kd_words[1]=kd_dt;
const kd_s=kd_program(kd_device,kd_FLUID,["advect","divergence","jacobi","restrictGrid","prolong","fit","project"],8,kd_params);
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_start)=>{
const kd_n=((kd_side*kd_side)*kd_side);
kd_s.mode=kd_mode;
kd_s.cells=kd_n;
kd_network(kd_s,kd_host,(kd_n/64),(kd_side/4));
kd_s.velocity=kd_storage(kd_s,(kd_n*16));
kd_s.flow=kd_storage(kd_s,(kd_n*16));
const kd_rhs=kd_storage(kd_s,(kd_n*4));
const kd_a=kd_storage(kd_s,(kd_n*4));
const kd_b=kd_storage(kd_s,(kd_n*4));
kd_s.groups=[kd_bind(kd_s,[kd_s.cfg,kd_s.velocity,kd_s.flow,kd_rhs,kd_a,kd_b,kd_s.gradient,kd_s.step]),kd_bind(kd_s,[kd_s.cfg,kd_s.velocity,kd_s.flow,kd_rhs,kd_b,kd_a,kd_s.gradient,kd_s.step])];
}
),((kd_error)=>{
kd_destroy(kd_s);
return ((e)=>{throw e})(kd_error);
}
));
return kd_s;
}
function kd_dispatch(kd_pass,kd_kernel,kd_groups){
kd_pass.setPipeline(kd_kernel);
kd_pass.dispatchWorkgroups(kd_groups);
}
function kd_fluid(kd_s,kd_pass,kd_iterations){
kd_require(((((!kd_s.closed)&&globalThis.Number.isSafeInteger(kd_iterations))&&(kd_iterations>0))&&(kd_iterations<=1024)),"invalid pressure solve");
const kd_k=kd_s.kernels;
const kd_count=(kd_s.cells/128);
kd_pass.setBindGroup(0,kd_s.groups[0]);
kd_dispatch(kd_pass,kd_k.advect,kd_count);
kd_dispatch(kd_pass,kd_k.divergence,kd_count);
{const $start=0,$end=kd_iterations;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_pass.setBindGroup(0,kd_s.groups[(kd_i%2)]);
kd_dispatch(kd_pass,kd_k.jacobi,kd_count);
}
}
const kd_last=kd_s.groups[(kd_iterations%2)];
kd_pass.setBindGroup(0,kd_last);
if((kd_s.mode!==0)){
kd_dispatch(kd_pass,kd_k.restrictGrid,(kd_s.cells/64));
if(kd_s.graph){
kd_gpu.encodeNedo(kd_s.graph,kd_pass);
kd_pass.setBindGroup(0,kd_last);
}
kd_dispatch(kd_pass,kd_k.prolong,kd_count);
kd_dispatch(kd_pass,kd_k.fit,1);
}
kd_dispatch(kd_pass,kd_k.project,kd_count);
}
function kd_createContacts(kd_device,kd_host,kd_count,kd_iterations){
const kd_env=globalThis;
kd_require(((kd_env.Number.isSafeInteger(kd_count)&&(kd_count>0))&&(kd_count<=32767)),"invalid pair count");
kd_require(((kd_env.Number.isSafeInteger(kd_iterations)&&(kd_iterations>=0))&&(kd_iterations<=1024)),"invalid iterations");
let kd_mode=1;
if((kd_iterations===0)){
kd_require((!kd_host),"direct solve needs no model");
kd_mode=0;
}
else if(kd_host){
kd_mode=2;
}
const kd_params=new (kd_env.Uint32Array)([kd_count,kd_iterations,kd_mode,0]);
const kd_s=kd_program(kd_device,kd_PAIRS,["solve","refine"],5,kd_params);
((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_start)=>{
kd_network(kd_s,kd_host,(2*kd_count),0);
kd_s.pairs=kd_storage(kd_s,(kd_count*64));
kd_s.solution=kd_storage(kd_s,(kd_count*16));
kd_s.count=kd_count;
kd_s.group=kd_bind(kd_s,[kd_s.cfg,kd_s.pairs,kd_s.solution,kd_s.gradient,kd_s.step]);
}
),((kd_error)=>{
kd_destroy(kd_s);
return ((e)=>{throw e})(kd_error);
}
));
return kd_s;
}
function kd_contacts(kd_s,kd_pass){
kd_require((!kd_s.closed),"closed contact solver");
const kd_n=globalThis.Math.ceil((kd_s.count/64));
kd_pass.setBindGroup(0,kd_s.group);
kd_dispatch(kd_pass,kd_s.kernels.solve,kd_n);
if(kd_s.graph){
kd_gpu.encodeNedo(kd_s.graph,kd_pass);
kd_pass.setBindGroup(0,kd_s.group);
kd_dispatch(kd_pass,kd_s.kernels.refine,kd_n);
}
}
