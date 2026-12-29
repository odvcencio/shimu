// Compiled from web/scene3d/browser/graph.kd. Rebuild with kuda run cmd/browser.
export {kd_Positive as isFinitePosInt};
export {kd_ValidBufferSize as validBufferSize};
export {kd_DrawStride as drawStride};
export {kd_Validate as validateSelenaGraphPlan};
const kd_MaxBufferBytes=16777216;
const kd_DrawBytes=16;
const kd_IndexedDrawBytes=20;
function kd_malformed(kd_reason){
((e)=>{throw e})(new (globalThis.TypeError)(kd_reason));
}
function kd_invalid(kd_reason){
((e)=>{throw e})(new (globalThis.RangeError)(kd_reason));
}
function kd_present(kd_value){
return ((typeof kd_value)!=="undefined");
}
function kd_name(kd_value){
return (((typeof kd_value)==="string")&&(kd_value.length>0));
}
function kd_index(kd_value){
return (globalThis.Number.isInteger(kd_value)&&(kd_value>=0));
}
function kd_Positive(kd_value){
return (globalThis.Number.isInteger(kd_value)&&(kd_value>0));
}
function kd_ValidBufferSize(kd_bytes){
return (kd_Positive(kd_bytes)&&(kd_bytes<=kd_MaxBufferBytes));
}
function kd_shaders(kd_items){
const kd_aliases=new (globalThis.Set)();
{const $start=0,$end=kd_items.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_shader=kd_items[kd_i];
if(!((kd_shader&&kd_name(kd_shader.alias)))){
kd_malformed(("Invalid shader entry at index "+kd_i));
}
if(kd_aliases.has(kd_shader.alias)){
kd_invalid((("Duplicate shader alias '"+kd_shader.alias)+"'"));
}
kd_aliases.add(kd_shader.alias);
}
}
return kd_aliases;
}
function kd_textures(kd_items){
const kd_names=new (globalThis.Set)();
{const $start=0,$end=kd_items.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_texture=kd_items[kd_i];
if(!(((kd_texture&&kd_name(kd_texture.name))&&((typeof kd_texture.format)==="string")))){
kd_malformed(("Invalid texture entry at index "+kd_i));
}
if(kd_names.has(kd_texture.name)){
kd_invalid((("Duplicate texture name '"+kd_texture.name)+"'"));
}
kd_names.add(kd_texture.name);
if(((kd_present(kd_texture.physical)&&(kd_texture.physical!==null))&&(!kd_index(kd_texture.physical)))){
kd_invalid((((("Invalid physical slot="+kd_texture.physical)+" for texture '")+kd_texture.name)+"'"));
}
if((kd_present(kd_texture.width)&&(!kd_Positive(kd_texture.width)))){
kd_invalid((((("Invalid fixed width="+kd_texture.width)+" for texture '")+kd_texture.name)+"'"));
}
if((kd_present(kd_texture.height)&&(!kd_Positive(kd_texture.height)))){
kd_invalid((((("Invalid fixed height="+kd_texture.height)+" for texture '")+kd_texture.name)+"'"));
}
}
}
return kd_names;
}
function kd_buffers(kd_plan){
const kd_env=globalThis;
const kd_sizes=new (kd_env.Map)();
let kd_total=0;
{const $start=0,$end=kd_plan.buffers.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_buffer=kd_plan.buffers[kd_i];
if(!((kd_buffer&&kd_name(kd_buffer.name)))){
kd_malformed(("Invalid buffer entry at index "+kd_i));
}
if(!(((kd_buffer.mode==="upload")||(kd_buffer.mode==="storage")))){
kd_invalid((((("Invalid buffer mode='"+kd_buffer.mode)+"' for '")+kd_buffer.name)+"'"));
}
if(!(kd_ValidBufferSize(kd_buffer.bytes))){
kd_invalid((((((("Invalid buffer bytes="+kd_buffer.bytes)+" for '")+kd_buffer.name)+"' (limit ")+kd_MaxBufferBytes)+")"));
}
if(kd_sizes.has(kd_buffer.name)){
kd_invalid((("Duplicate buffer name '"+kd_buffer.name)+"'"));
}
kd_sizes.set(kd_buffer.name,kd_buffer.bytes);
kd_total+=kd_buffer.bytes;
if((kd_total>kd_plan.budgetBytes)){
kd_invalid((((("Aggregate buffer bytes ("+kd_total)+") exceed plan.budgetBytes (")+kd_plan.budgetBytes)+")"));
}
}
}
if(kd_present(kd_plan.targetBytes)){
if(!((kd_env.Number.isFinite(kd_plan.targetBytes)&&(kd_plan.targetBytes>=0)))){
kd_invalid(("Invalid plan.targetBytes="+kd_plan.targetBytes));
}
kd_total+=kd_plan.targetBytes;
if((kd_total>kd_plan.budgetBytes)){
kd_invalid((((("Aggregate targetBytes + bufferBytes ("+kd_total)+") exceed plan.budgetBytes (")+kd_plan.budgetBytes)+")"));
}
}
return kd_sizes;
}
function kd_reference(kd_names,kd_pass,kd_field,kd_key){
if((!kd_names.has(kd_key))){
kd_invalid((((((("Pass '"+kd_pass)+"' ")+kd_field)+" '")+kd_key)+"' not declared"));
}
}
function kd_DrawStride(kd_indexed){
if(kd_indexed){
return kd_IndexedDrawBytes;
}
return kd_DrawBytes;
}
function kd_resources(kd_pass,kd_targets,kd_sizes){
if(kd_pass.colors){
kd_pass.colors.forEach(((kd_color)=>{
return kd_reference(kd_targets,kd_pass.name,"color target",kd_color);
}
));
}
if(kd_pass.depth){
kd_reference(kd_targets,kd_pass.name,"depth target",kd_pass.depth);
}
if(kd_pass.inputs){
kd_pass.inputs.forEach(((kd_input)=>{
if(kd_input.texture){
kd_reference(kd_targets,kd_pass.name,"input texture",kd_input.texture);
}
if(kd_input.buffer){
kd_reference(kd_sizes,kd_pass.name,"input buffer",kd_input.buffer);
}
let kd_alternate=kd_input.alternate;
if((!kd_alternate)){
kd_alternate=kd_input.fallback;
}
if(kd_alternate){
kd_reference(kd_sizes,kd_pass.name,"alternate buffer",kd_alternate);
}
}
));
}
if(kd_pass.arguments){
kd_reference(kd_sizes,kd_pass.name,"indirect arguments buffer",kd_pass.arguments);
}
if((kd_present(kd_pass.indirectCount)&&(!kd_Positive(kd_pass.indirectCount)))){
kd_invalid(((("Pass '"+kd_pass.name)+"' invalid indirectCount=")+kd_pass.indirectCount));
}
if(kd_pass.arguments){
const kd_stride=kd_DrawStride(kd_pass.indexed);
let kd_count=1;
if(kd_present(kd_pass.indirectCount)){
kd_count=kd_pass.indirectCount;
}
const kd_size=kd_sizes.get(kd_pass.arguments);
if((kd_size<(kd_count*kd_stride))){
kd_invalid((((((((((("Pass '"+kd_pass.name)+"' indirect buffer '")+kd_pass.arguments)+"' (")+kd_size)+" B) smaller than ")+kd_count)+" * ")+kd_stride)+" B"));
}
}
if(kd_pass.instances){
kd_reference(kd_sizes,kd_pass.name,"instance buffer",kd_pass.instances);
}
}
function kd_Validate(kd_plan){
const kd_env=globalThis;
if(!((kd_plan&&((typeof kd_plan)==="object")))){
kd_malformed("Selena graph plan must be an object");
}
if(!((kd_plan.kind==="graph"))){
kd_malformed((("Expected plan.kind === 'graph', got '"+kd_plan.kind)+"'"));
}
if(!((kd_plan.version===1))){
kd_invalid((("Unsupported Selena graph plan version="+kd_plan.version)+" (expected 1)"));
}
if(!(kd_Positive(kd_plan.maxSide))){
kd_invalid(("Invalid plan.maxSide="+kd_plan.maxSide));
}
if(!((kd_env.Number.isFinite(kd_plan.budgetBytes)&&(kd_plan.budgetBytes>=0)))){
kd_invalid(("Invalid plan.budgetBytes="+kd_plan.budgetBytes));
}
const kd_array=kd_env.Array;
if(!((((kd_array.isArray(kd_plan.shaders)&&kd_array.isArray(kd_plan.textures))&&kd_array.isArray(kd_plan.buffers))&&kd_array.isArray(kd_plan.passes)))){
kd_malformed("Selena graph plan must define shaders, textures, buffers, and passes arrays");
}
const kd_aliases=kd_shaders(kd_plan.shaders);
const kd_targets=kd_textures(kd_plan.textures);
const kd_sizes=kd_buffers(kd_plan);
const kd_uniforms=new (kd_env.Set)();
if(kd_plan.uniforms){
kd_plan.uniforms.forEach(((kd_uniform)=>{
if((kd_uniform&&kd_uniform.name)){
kd_uniforms.add(kd_uniform.name);
}
}
));
}
const kd_seen=new (kd_env.Set)();
{const $start=0,$end=kd_plan.passes.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_pass=kd_plan.passes[kd_i];
if(!((kd_pass&&kd_name(kd_pass.name)))){
kd_malformed(("Invalid pass entry at index "+kd_i));
}
if(!((((kd_pass.kind==="compute")||(kd_pass.kind==="render"))||(kd_pass.kind==="post")))){
kd_invalid((((("Invalid pass kind='"+kd_pass.kind)+"' for '")+kd_pass.name)+"'"));
}
if(!(kd_aliases.has(kd_pass.shader))){
kd_invalid((((("Pass '"+kd_pass.name)+"' references unknown shader '")+kd_pass.shader)+"'"));
}
if(!((kd_index(kd_pass.index)&&(!kd_seen.has(kd_pass.index))))){
kd_invalid((((("Invalid or duplicate pass index="+kd_pass.index)+" for '")+kd_pass.name)+"'"));
}
kd_seen.add(kd_pass.index);
if(!(kd_index(kd_pass.pipeline))){
kd_invalid((((("Invalid pipeline owner="+kd_pass.pipeline)+" for pass '")+kd_pass.name)+"'"));
}
kd_resources(kd_pass,kd_targets,kd_sizes);
if(kd_pass.materials){
kd_pass.materials.forEach(((kd_material)=>{
if(((kd_uniforms.size>0)&&(!kd_uniforms.has(kd_material)))){
kd_invalid((((("Pass '"+kd_pass.name)+"' references unknown uniform '")+kd_material)+"'"));
}
}
));
}
}
}
return kd_plan;
}
