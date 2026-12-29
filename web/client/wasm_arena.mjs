// Compiled from web/client/browser/wasm_arena.kd. Rebuild with kuda run cmd/browser.
export {kd_WASM_PAGE_BYTES as WASM_PAGE_BYTES};
export {kd_HashName as hashName};
export {kd_LoadWasmModule as loadWasmModule};
export {kd_LoadWasmModules as loadWasmModules};
export {kd_CreateWasmArena as createWasmArena};
const kd_WASM_PAGE_BYTES=65536;
const kd__utf8=(((typeof globalThis.TextEncoder)!=="undefined")?new (globalThis.TextEncoder)():null);
const kd_TYPED_ARRAY_SPECS=globalThis.Object.freeze(({u8:({Ctor:globalThis.Uint8Array,elemBytes:1,}),u16:({Ctor:globalThis.Uint16Array,elemBytes:2,}),u32:({Ctor:globalThis.Uint32Array,elemBytes:4,}),i32:({Ctor:globalThis.Int32Array,elemBytes:4,}),f32:({Ctor:globalThis.Float32Array,elemBytes:4,}),f64:({Ctor:globalThis.Float64Array,elemBytes:8,}),}));
function kd_HashName(kd_input){
const kd_env=globalThis;
if(((typeof kd_input)==="number")){
return (kd_input>>>0);
}
const kd_bytes=((kd_input instanceof kd_env.Uint8Array)?kd_input:(kd__utf8?kd__utf8.encode(kd_env.String(kd_input)):kd_env.Uint8Array.from(kd_env.String(kd_input),((kd_ch)=>{
return (kd_ch.charCodeAt(0)&0xff);
}
))));
let kd_h=(2166136261>>>0);
{const $start=0,$end=kd_bytes.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_h^=kd_bytes[kd_i];
kd_h=(kd_env.Math.imul(kd_h,16777619)>>>0);
}
}
return (kd_h>>>0);
}
function kd_isPow2(kd_n){
const kd_env=globalThis;
return (((kd_env.Number.isSafeInteger(kd_n)&&(kd_n>0))&&(kd_n<=1048576))&&(((kd_n&(kd_n-1)))===0));
}
function kd_alignUp(kd_offset,kd_align){
const kd_env=globalThis;
return (kd_env.Math.ceil((kd_offset/kd_align))*kd_align);
}
async function kd_LoadWasmModule(kd_source,kd_givenImports,kd_signal){
const kd_env=globalThis;
const kd_imports=((kd_givenImports===(void 0))?({}):kd_givenImports);
if((kd_source instanceof kd_env.WebAssembly.Module)){
const kd_inst=(await kd_env.WebAssembly.instantiate(kd_source,kd_imports));
return kd_inst.exports;
}
if(((kd_source instanceof kd_env.Uint8Array)||(kd_source instanceof kd_env.ArrayBuffer))){
const kd_res=(await kd_env.WebAssembly.instantiate(kd_source,kd_imports));
return ((kd_res.instance||kd_res)).exports;
}
if(kd_env.ArrayBuffer.isView(kd_source)){
const kd_slice=new (kd_env.Uint8Array)(kd_source.buffer,kd_source.byteOffset,kd_source.byteLength);
const kd_res=(await kd_env.WebAssembly.instantiate(kd_slice,kd_imports));
return ((kd_res.instance||kd_res)).exports;
}
const kd_resp=(await kd_env.fetch(((kd_source instanceof kd_env.Request)?kd_source:kd_env.String(kd_source)),({signal:kd_signal,})));
if((!kd_resp.ok)){
((e)=>{throw e})(new (kd_env.Error)(("wasm fetch failed: "+kd_env.String(kd_resp.status))));
}
if(((typeof kd_env.WebAssembly.instantiateStreaming)==="function")){
const kd_streamed=(await (async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_attempt)=>{
const kd_res=(await kd_env.WebAssembly.instantiateStreaming(kd_resp.clone(),kd_imports));
return kd_res.instance.exports;
}
),((kd_err)=>{
if(((!(kd_err instanceof kd_env.TypeError))||(kd_signal?.["aborted"]))){
((e)=>{throw e})(kd_err);
}
return null;
}
)));
if((kd_streamed!==null)){
return kd_streamed;
}
}
const kd_buf=(await kd_resp.arrayBuffer());
const kd_res=(await kd_env.WebAssembly.instantiate(kd_buf,kd_imports));
return kd_res.instance.exports;
}
function kd_isDescriptor(kd_asset){
const kd_env=globalThis;
if((((kd_asset===null)||((typeof kd_asset)!=="object"))||kd_env.ArrayBuffer.isView(kd_asset))){
return false;
}
if(((kd_asset instanceof kd_env.ArrayBuffer)||(kd_asset instanceof kd_env.WebAssembly.Module))){
return false;
}
if((((typeof kd_env.Request)!=="undefined")&&(kd_asset instanceof kd_env.Request))){
return false;
}
if((((typeof kd_env.URL)!=="undefined")&&(kd_asset instanceof kd_env.URL))){
return false;
}
return kd_env.Object.prototype.hasOwnProperty.call(kd_asset,"source");
}
async function kd_LoadWasmModules(kd_manifest,kd_signal){
const kd_env=globalThis;
if(((!kd_manifest)||((typeof kd_manifest)!=="object"))){
((e)=>{throw e})(new (kd_env.TypeError)("loadWasmModules requires a manifest object"));
}
const kd_entries=kd_env.Object.entries(kd_manifest);
const kd_results=(await kd_env.Promise.all(kd_entries.map((async(kd_entry)=>{
const kd_name=kd_entry[0];
const kd_asset=kd_entry[1];
const kd_isDesc=kd_isDescriptor(kd_asset);
const kd_source=(kd_isDesc?kd_asset.source:kd_asset);
const kd_imports=((kd_isDesc&&kd_asset.imports)?kd_asset.imports:({}));
const kd_exports=(await kd_LoadWasmModule(kd_source,kd_imports,kd_signal));
return [kd_name,kd_exports];
}
))));
const kd_out=({});
{const $start=0,$end=kd_results.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_out[kd_results[kd_i][0]]=kd_results[kd_i][1];
}
}
return kd_out;
}
function kd_CreateWasmArena(kd_memory,kd_spec){
const kd_env=globalThis;
if((!(kd_memory instanceof kd_env.WebAssembly.Memory))){
((e)=>{throw e})(new (kd_env.TypeError)("createWasmArena requires a WebAssembly.Memory"));
}
if(((!kd_spec)||((typeof kd_spec)!=="object"))){
((e)=>{throw e})(new (kd_env.TypeError)("createWasmArena requires a spec object"));
}
const kd_entries=kd_env.Object.entries(kd_spec);
const kd_layout=[];
{const $start=0,$end=kd_entries.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_pair=kd_entries[kd_i];
const kd_name=kd_pair[0];
const kd_desc=kd_pair[1];
if(((!kd_desc)||((typeof kd_desc)!=="object"))){
((e)=>{throw e})(new (kd_env.TypeError)((("Invalid memory slot descriptor for \""+kd_env.String(kd_name))+"\"")));
}
let kd_Ctor=(void 0);
let kd_byteLength=(void 0);
let kd_count=(void 0);
let kd_align=(void 0);
if(kd_env.Object.prototype.hasOwnProperty.call(kd_desc,"type")){
const kd_info=(kd_env.Object.hasOwn(kd_TYPED_ARRAY_SPECS,kd_desc["type"])&&kd_TYPED_ARRAY_SPECS[kd_desc["type"]]);
if((!kd_info)){
((e)=>{throw e})(new (kd_env.RangeError)((((("Unsupported typed slot \""+kd_env.String(kd_desc["type"]))+"\" for \"")+kd_env.String(kd_name))+"\"")));
}
if(((!kd_env.Number.isInteger(kd_desc.count))||(kd_desc.count<0))){
((e)=>{throw e})(new (kd_env.RangeError)((("Invalid element count for \""+kd_env.String(kd_name))+"\"")));
}
kd_align=((kd_desc.align===(void 0))?kd_info.elemBytes:kd_desc.align);
if(((!kd_isPow2(kd_align))||(kd_align<kd_info.elemBytes))){
((e)=>{throw e})(new (kd_env.RangeError)((((((("Invalid alignment "+kd_env.String(kd_align))+" for \"")+kd_env.String(kd_name))+"\" (type ")+kd_env.String(kd_desc["type"]))+")")));
}
kd_Ctor=kd_info.Ctor;
kd_count=kd_desc.count;
kd_byteLength=(kd_count*kd_info.elemBytes);
}
else if(kd_env.Object.prototype.hasOwnProperty.call(kd_desc,"bytes")){
if(((!kd_env.Number.isInteger(kd_desc.bytes))||(kd_desc.bytes<0))){
((e)=>{throw e})(new (kd_env.RangeError)((("Invalid byte length for \""+kd_env.String(kd_name))+"\"")));
}
kd_align=((kd_desc.align===(void 0))?16:kd_desc.align);
if((!kd_isPow2(kd_align))){
((e)=>{throw e})(new (kd_env.RangeError)((((("Invalid alignment "+kd_env.String(kd_align))+" for \"")+kd_env.String(kd_name))+"\"")));
}
kd_Ctor=kd_env.Uint8Array;
kd_count=kd_desc.bytes;
kd_byteLength=kd_desc.bytes;
}
else {
((e)=>{throw e})(new (kd_env.TypeError)((("Slot \""+kd_env.String(kd_name))+"\" must specify either \"bytes\" or \"type\"+\"count\"")));
}
if((!kd_env.Number.isSafeInteger(kd_byteLength))){
((e)=>{throw e})(new (kd_env.RangeError)("invalid region size"));
}
kd_align=kd_env.Math.max(16,kd_align);
kd_layout.push(({name:kd_name,Ctor:kd_Ctor,count:kd_count,byteLength:kd_byteLength,align:kd_align,ptr:0,}));
}
}
const kd_currentBytes=kd_memory.buffer.byteLength;
const kd_base=kd_alignUp(kd_currentBytes,16);
let kd_cursor=kd_base;
{const $start=0,$end=kd_layout.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_slot=kd_layout[kd_i];
kd_cursor=kd_alignUp(kd_cursor,kd_slot.align);
kd_slot.ptr=kd_cursor;
kd_cursor+=kd_alignUp(kd_slot.byteLength,kd_slot.align);
if((kd_cursor>0xffffffff)){
((e)=>{throw e})(new (kd_env.RangeError)("arena exceeds wasm32 memory"));
}
}
}
const kd_totalBytes=(kd_cursor-kd_base);
let kd_pages=0;
if((kd_cursor>kd_currentBytes)){
kd_pages=kd_env.Math.ceil((((kd_cursor-kd_currentBytes))/kd_WASM_PAGE_BYTES));
kd_memory.grow(kd_pages);
}
const kd_buf=kd_memory.buffer;
const kd_ptrs=kd_env.Object.create(null);
const kd_sizes=kd_env.Object.create(null);
const kd_views=kd_env.Object.create(null);
{const $start=0,$end=kd_layout.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_slot=kd_layout[kd_i];
kd_ptrs[kd_slot.name]=kd_slot.ptr;
kd_sizes[kd_slot.name]=kd_slot.byteLength;
kd_views[kd_slot.name]=new (kd_slot.Ctor)(kd_buf,kd_slot.ptr,kd_slot.count);
}
}
const kd_dataView=((kd_name)=>{
if((!kd_env.Object.prototype.hasOwnProperty.call(kd_ptrs,kd_name))){
((e)=>{throw e})(new (kd_env.RangeError)((("Unknown memory slot \""+kd_env.String(kd_name))+"\"")));
}
return new (kd_env.DataView)(kd_memory.buffer,kd_ptrs[kd_name],kd_sizes[kd_name]);
}
);
return ({base:kd_base,totalBytes:kd_totalBytes,pages:kd_pages,ptrs:kd_ptrs,sizes:kd_sizes,views:kd_views,dataView:kd_dataView,});
}
