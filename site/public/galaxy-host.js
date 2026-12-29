// Compiled from site/browser/galaxy.kd. Rebuild with kuda run cmd/browser.
import * as kd_eng from "./engine.js";
const kd_wgsl="struct VSOut { @builtin(position) pos: vec4\x3cf32>, @location(0) col: vec4\x3cf32>, @location(1) uv: vec2\x3cf32> };\x0astruct Uniforms { aspect: f32, pad0: f32, pad1: f32, pad2: f32 };\x0a@group(0) @binding(0) var\x3cuniform> u: Uniforms;\x0a@group(0) @binding(1) var\x3cstorage, read> posBuf: array\x3cvec4\x3cf32>>;\x0a@group(0) @binding(2) var\x3cstorage, read> colBuf: array\x3cvec4\x3cf32>>;\x0a@vertex fn vs(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VSOut {\x0a  var corners = array\x3cvec2\x3cf32>, 6>(vec2(-1.0,-1.0),vec2(1.0,-1.0),vec2(1.0,1.0),vec2(-1.0,-1.0),vec2(1.0,1.0),vec2(-1.0,1.0));\x0a  let p = posBuf[iid]; let c = colBuf[iid];\x0a  let persp = 26.0 / (26.0 + p.z + 8.0); let s = p.w * 0.044 * persp;\x0a  let off = corners[vid] * s; var out: VSOut;\x0a  out.pos = vec4((p.x * 0.068 * persp + off.x) / u.aspect, p.y * 0.068 * persp + off.y + 0.04, 0.0, 1.0);\x0a  out.col = vec4(c.rgb, c.a * clamp(persp, 0.35, 1.0)); out.uv = corners[vid]; return out;\x0a}\x0a@fragment fn fs(in: VSOut) -> @location(0) vec4\x3cf32> {\x0a  let d = length(in.uv); let glow = exp(-d * d * 3.8);\x0a  return vec4(in.col.rgb * glow, in.col.a * glow);\x0a}\x0a";
async function kd_run(){
const kd_env=globalThis;
const kd_doc=kd_env.document;
let kd_canvas=kd_doc.getElementById("galaxy-canvas");
if((!kd_canvas)){
return ;
}
const kd_hRen=kd_doc.getElementById("galaxy-renderer");
const kd_hCnt=kd_doc.getElementById("galaxy-count");
const kd_hImp=kd_doc.getElementById("galaxy-imports");
const kd_hFps=kd_doc.getElementById("galaxy-fps");
const kd_pBtn=kd_doc.getElementById("galaxy-pause");
const kd_state=({clock:null,});
const kd_animate=((kd_frame,kd_dispose)=>{
(kd_state.clock?.["destroy"]?.());
const kd_clk=kd_eng.engine(({frame:kd_frame,dispose:kd_dispose,}));
kd_state.clock=kd_clk;
if(kd_pBtn){
let kd_paused=false;
kd_pBtn.textContent="Pause";
kd_pBtn.addEventListener("click",((kd_ignoredClk)=>{
kd_paused=(!kd_paused);
kd_clk.pause(kd_paused);
kd_pBtn.textContent=(kd_paused?"Resume":"Pause");
}
),({signal:kd_clk.signal,}));
}
}
);
const kd_loaded=(async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_tryLoad)=>{
const kd_res=(await kd_env.fetch("/galaxy.wasm",({cache:"no-cache",})));
if((!kd_res.ok)){
((e)=>{throw e})(new (kd_env.Error)(("wasm fetch failed: "+kd_res.status)));
}
const kd_raw=(await kd_res.arrayBuffer());
const kd_mod=(await kd_env.WebAssembly.compile(kd_raw));
const kd_impN=kd_env.WebAssembly.Module.imports(kd_mod).length;
const kd_inst=(await kd_env.WebAssembly.instantiate(kd_mod,({})));
return ({wasm:kd_inst.exports,imports:kd_impN,});
}
),((kd_errLoad)=>{
if(kd_hRen){
kd_hRen.textContent="Unavailable";
}
kd_env.console.warn("galaxy.wasm unavailable:",kd_errLoad);
return null;
}
));
const kd_info=(await kd_loaded);
if((!kd_info)){
return ;
}
const kd_wasm=kd_info.wasm;
const kd_count=kd_wasm.galaxy_init();
if(kd_hCnt){
kd_hCnt.textContent=kd_env.String(kd_count);
}
if(kd_hImp){
kd_hImp.textContent=kd_env.String(kd_info.imports);
}
const kd_lanes=(kd_count*4);
const kd_bytes=(kd_lanes*kd_env.Float32Array.BYTES_PER_ELEMENT);
const kd_base=(kd_wasm.memory.grow(kd_env.Math.ceil(((2*kd_bytes)/65536)))*65536);
const kd_pts=new (kd_env.Float32Array)(kd_wasm.memory.buffer,kd_base,kd_lanes);
const kd_cols=new (kd_env.Float32Array)(kd_wasm.memory.buffer,(kd_base+kd_bytes),kd_lanes);
if((kd_wasm.galaxy_colors(kd_cols.byteOffset,kd_lanes)!==kd_count)){
((e)=>{throw e})(new (kd_env.Error)("Galaxy colors failed"));
}
const kd_frameAt=((kd_t)=>{
if((kd_wasm.galaxy_frame(kd_t,kd_base,kd_lanes)!==kd_count)){
((e)=>{throw e})(new (kd_env.Error)("Galaxy frame failed"));
}
return kd_pts;
}
);
const kd_resize=((kd_el)=>{
const kd_dpr=kd_env.Math.min((kd_env.window.devicePixelRatio||1),2);
const kd_w=kd_env.Math.max(320,kd_env.Math.floor((((kd_el.clientWidth||960))*kd_dpr)));
const kd_h=kd_env.Math.max(240,kd_env.Math.floor((((kd_el.clientHeight||560))*kd_dpr)));
if(((kd_el.width!==kd_w)||(kd_el.height!==kd_h))){
kd_el.width=kd_w;
kd_el.height=kd_h;
}
return ({w:kd_w,h:kd_h,});
}
);
let kd_fpsF=0;
let kd_fpsA=0;
const kd_tickHud=((kd_dt)=>{
kd_fpsF+=1;
kd_fpsA+=kd_dt;
if(((kd_fpsA>=0.4)&&kd_hFps)){
kd_hFps.textContent=kd_env.String(kd_env.Math.round((kd_fpsF/kd_fpsA)));
kd_fpsF=0;
kd_fpsA=0;
}
}
);
const kd_run2D=((kd_el)=>{
const kd_ctx=kd_el.getContext("2d");
if((!kd_ctx)){
return ;
}
if(kd_hRen){
kd_hRen.textContent="Canvas2D fallback";
}
const kd_draw2D=((kd_now,kd_dt,kd_simT)=>{
kd_tickHud(kd_dt);
const kd_sz=kd_resize(kd_el);
const kd_w=kd_sz.w;
const kd_h=kd_sz.h;
const kd_p=kd_frameAt(kd_simT);
const kd_bg=kd_ctx.createRadialGradient((kd_w*0.5),(kd_h*0.44),0,(kd_w*0.5),(kd_h*0.48),(kd_env.Math.max(kd_w,kd_h)*0.65));
kd_bg.addColorStop(0,"#121a3a");
kd_bg.addColorStop(0.45,"#070b18");
kd_bg.addColorStop(1,"#03050c");
kd_ctx.fillStyle=kd_bg;
kd_ctx.fillRect(0,0,kd_w,kd_h);
const kd_core=kd_ctx.createRadialGradient((kd_w*0.5),(kd_h*0.48),0,(kd_w*0.5),(kd_h*0.48),(kd_env.Math.min(kd_w,kd_h)*0.28));
kd_core.addColorStop(0,"rgba(255,224,166,0.48)");
kd_core.addColorStop(0.38,"rgba(103,184,247,0.16)");
kd_core.addColorStop(1,"rgba(0,0,0,0)");
kd_ctx.fillStyle=kd_core;
kd_ctx.fillRect(0,0,kd_w,kd_h);
const kd_sc=(kd_env.Math.min(kd_w,kd_h)*0.044);
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_o=(kd_i*4);
const kd_persp=(26/(((26+kd_p[(kd_o+2)])+8)));
const kd_sx=((kd_w*0.5)+((kd_p[kd_o]*kd_sc)*kd_persp));
const kd_sy=((kd_h*0.48)-((kd_p[(kd_o+1)]*kd_sc)*kd_persp));
const kd_r=kd_env.Math.max(1.1,(((kd_p[(kd_o+3)]*kd_sc)*kd_persp)*0.78));
const kd_cr=kd_env.Math.round((kd_cols[kd_o]*255));
const kd_cg=kd_env.Math.round((kd_cols[(kd_o+1)]*255));
const kd_cb=kd_env.Math.round((kd_cols[(kd_o+2)]*255));
const kd_ca=(kd_cols[(kd_o+3)]*((0.45+(0.55*kd_persp))));
kd_ctx.fillStyle=(((((((("rgba("+kd_cr)+",")+kd_cg)+",")+kd_cb)+",")+kd_ca.toFixed(2))+")");
kd_ctx.beginPath();
kd_ctx.arc(kd_sx,kd_sy,kd_r,0,(kd_env.Math.PI*2));
kd_ctx.fill();
}
}
}
);
return kd_animate(kd_draw2D,(void 0));
}
);
const kd_fallback=((kd_ignoredFb)=>{
const kd_fresh=kd_canvas.cloneNode(false);
kd_canvas.replaceWith(kd_fresh);
kd_canvas=kd_fresh;
return kd_run2D(kd_fresh);
}
);
let kd_dev=null;
let kd_useFb=true;
if(kd_env.navigator.gpu){
const kd_ok=(async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_tryGpu)=>{
const kd_adapter=(await kd_env.navigator.gpu.requestAdapter());
if((!kd_adapter)){
return false;
}
kd_dev=(await kd_adapter.requestDevice());
const kd_gpuCtx=kd_canvas.getContext("webgpu");
if((!kd_gpuCtx)){
return false;
}
const kd_pref=kd_env.navigator.gpu.getPreferredCanvasFormat();
const kd_fmt=(((kd_pref==="rgba8unorm")||(kd_pref==="bgra8unorm"))?kd_pref:"bgra8unorm");
kd_gpuCtx.configure(({device:kd_dev,format:kd_fmt,alphaMode:"opaque",}));
const kd_shader=kd_dev.createShaderModule(({code:kd_wgsl,}));
const kd_pipe=kd_dev.createRenderPipeline(({layout:"auto",vertex:({module:kd_shader,entryPoint:"vs",}),fragment:({module:kd_shader,entryPoint:"fs",targets:[({format:kd_fmt,blend:({color:({srcFactor:"src-alpha",dstFactor:"one",operation:"add",}),alpha:({srcFactor:"one",dstFactor:"one",operation:"add",}),}),})],}),primitive:({topology:"triangle-list",}),}));
const kd_uBuf=kd_dev.createBuffer(({size:16,usage:(kd_env.GPUBufferUsage.UNIFORM|kd_env.GPUBufferUsage.COPY_DST),}));
const kd_pBuf=kd_dev.createBuffer(({size:(kd_count*16),usage:(kd_env.GPUBufferUsage.STORAGE|kd_env.GPUBufferUsage.COPY_DST),}));
const kd_cBuf=kd_dev.createBuffer(({size:(kd_count*16),usage:(kd_env.GPUBufferUsage.STORAGE|kd_env.GPUBufferUsage.COPY_DST),}));
kd_dev.queue.writeBuffer(kd_cBuf,0,kd_cols);
const kd_bg=kd_dev.createBindGroup(({layout:kd_pipe.getBindGroupLayout(0),entries:[({binding:0,resource:({buffer:kd_uBuf,}),}),({binding:1,resource:({buffer:kd_pBuf,}),}),({binding:2,resource:({buffer:kd_cBuf,}),})],}));
if(kd_hRen){
kd_hRen.textContent="WebGPU";
}
const kd_drawGpu=((kd_now,kd_dt,kd_simT)=>{
kd_tickHud(kd_dt);
const kd_sz=kd_resize(kd_canvas);
kd_dev.queue.writeBuffer(kd_uBuf,0,new (kd_env.Float32Array)([(kd_sz.w/kd_sz.h),0,0,0]));
kd_dev.queue.writeBuffer(kd_pBuf,0,kd_frameAt(kd_simT));
const kd_enc=kd_dev.createCommandEncoder();
const kd_pass=kd_enc.beginRenderPass(({colorAttachments:[({view:kd_gpuCtx.getCurrentTexture().createView(),clearValue:({r:0.016,g:0.024,b:0.062,a:1.0,}),loadOp:"clear",storeOp:"store",})],}));
kd_pass.setPipeline(kd_pipe);
kd_pass.setBindGroup(0,kd_bg);
kd_pass.draw(6,kd_count);
kd_pass.end();
return kd_dev.queue.submit([kd_enc.finish()]);
}
);
kd_animate(kd_drawGpu,((kd_ignoredGpuDisp)=>{
kd_uBuf.destroy();
kd_pBuf.destroy();
kd_cBuf.destroy();
kd_gpuCtx.unconfigure();
return kd_dev.destroy();
}
));
const kd_gpuClock=kd_state.clock;
kd_dev.lost.then(((kd_ignoredLost)=>{
if((!kd_gpuClock.signal.aborted)){
kd_fallback();
}
}
));
return true;
}
),((kd_errGpu)=>{
kd_env.console.warn("WebGPU unavailable, falling back to 2D canvas:",kd_errGpu);
return false;
}
));
kd_useFb=(!(await kd_ok));
}
if(kd_useFb){
(kd_dev?.["destroy"]?.());
kd_fallback();
}
}
function kd_main(){
kd_run();
}
kd_main();
