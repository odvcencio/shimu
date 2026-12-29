// Compiled from web/scene3d/browser/texture.kd. Rebuild with kuda run cmd/browser.
export {kd_Format as vkFormatToWebGPU};
export {kd_Header as parseHeader};
export {kd_Decode as decode};
const kd_HeaderSize=80;
const kd_LevelSize=24;
const kd_MaxLevels=16;
const kd_MaxLevelBytes=67108864;
const kd_Uncompressed=0;
const kd_Zlib=3;
function kd_invalid(kd_message){
((e)=>{throw e})(new (globalThis.Error)(kd_message));
}
function kd_readSize(kd_view,kd_at,kd_name){
const kd_number=globalThis.Number;
const kd_result=kd_number(kd_view.getBigUint64(kd_at,true));
if(!(kd_number.isSafeInteger(kd_result))){
kd_invalid((("KTX2 "+kd_name)+" exceeds safe integer range"));
}
return kd_result;
}
function kd_Format(kd_code){
if((kd_code===37)){
return ({format:"rgba8unorm",bytesPerPixel:4,});
}
if((kd_code===43)){
return ({format:"rgba8unorm-srgb",bytesPerPixel:4,});
}
if((kd_code===83)){
return ({format:"rg16float",bytesPerPixel:4,});
}
if((kd_code===97)){
return ({format:"rgba16float",bytesPerPixel:8,});
}
if((kd_code===109)){
return ({format:"rgba32float",bytesPerPixel:16,});
}
return kd_invalid(("Unsupported KTX2 vkFormat="+kd_code));
}
function kd_Header(kd_bytes){
const kd_env=globalThis;
const kd_math=kd_env.Math;
if(!((kd_bytes.byteLength>=kd_HeaderSize))){
kd_invalid("KTX2 file too small");
}
const kd_magic=[171,75,84,88,32,50,48,187,13,10,26,10];
{const $start=0,$end=kd_magic.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if(!((kd_bytes[kd_i]===kd_magic[kd_i]))){
kd_invalid("Invalid KTX2 magic");
}
}
}
const kd_view=new (kd_env.DataView)(kd_bytes.buffer,kd_bytes.byteOffset,kd_bytes.byteLength);
const kd_width=kd_view.getUint32(20,true);
const kd_height=kd_math.max(kd_view.getUint32(24,true),1);
const kd_depth=kd_math.max(kd_view.getUint32(28,true),1);
const kd_layers=kd_math.max(kd_view.getUint32(32,true),1);
const kd_faces=kd_view.getUint32(36,true);
const kd_count=kd_math.max(kd_view.getUint32(40,true),1);
if(!((kd_width>0))){
kd_invalid("KTX2 width must be > 0");
}
if(!((((kd_depth===1)&&(kd_layers===1))&&(((kd_faces===1)||(kd_faces===6)))))){
kd_invalid(((((("Unsupported KTX2 dimensions depth="+kd_depth)+" layers=")+kd_layers)+" faces=")+kd_faces));
}
if(!((kd_count<=kd_MaxLevels))){
kd_invalid(((("KTX2 levelCount="+kd_count)+" exceeds limit ")+kd_MaxLevels));
}
const kd_levels=[];
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_at=(kd_HeaderSize+(kd_i*kd_LevelSize));
if(!(((kd_at+kd_LevelSize)<=kd_bytes.byteLength))){
kd_invalid("Truncated KTX2 level index");
}
const kd_offset=kd_readSize(kd_view,kd_at,"byteOffset");
const kd_length=kd_readSize(kd_view,(kd_at+8),"byteLength");
const kd_raw=kd_readSize(kd_view,(kd_at+16),"uncompressedByteLength");
if(!((((kd_length>0)&&(kd_offset<=kd_bytes.byteLength))&&(kd_length<=(kd_bytes.byteLength-kd_offset))))){
kd_invalid((("KTX2 level "+kd_i)+" byte range out of bounds"));
}
if(!(((kd_raw>0)&&(kd_raw<=kd_MaxLevelBytes)))){
kd_invalid((((("KTX2 level "+kd_i)+" uncompressedByteLength=")+kd_raw)+" invalid"));
}
kd_levels.push(({byteOffset:kd_offset,byteLength:kd_length,uncompressedByteLength:kd_raw,}));
}
}
return ({vkFormat:kd_view.getUint32(12,true),typeSize:kd_view.getUint32(16,true),width:kd_width,height:kd_height,depth:kd_depth,layers:kd_layers,faces:kd_faces,levelCount:kd_count,supercompression:kd_view.getUint32(44,true),levels:kd_levels,});
}
function kd_levelBytes(kd_header,kd_index,kd_pixelBytes){
const kd_env=globalThis;
const kd_math=kd_env.Math;
const kd_scale=kd_math.pow(2,kd_index);
const kd_w=kd_math.max(1,kd_math.floor((kd_header.width/kd_scale)));
const kd_h=kd_math.max(1,kd_math.floor((kd_header.height/kd_scale)));
const kd_size=(((kd_w*kd_h)*kd_header.faces)*kd_pixelBytes);
if(!(((kd_env.Number.isSafeInteger(kd_size)&&(kd_size>0))&&(kd_size<=kd_MaxLevelBytes)))){
kd_invalid((((("KTX2 level "+kd_index)+" expected size=")+kd_size)+" invalid"));
}
const kd_declared=kd_header.levels[kd_index].uncompressedByteLength;
if(!((kd_declared===kd_size))){
kd_invalid(((((("KTX2 level "+kd_index)+" uncompressedByteLength=")+kd_declared)+" != expected=")+kd_size));
}
return kd_size;
}
function kd_readLevel(kd_reader,kd_out,kd_at,kd_index){
return kd_reader.read().then(((kd_chunk)=>{
if(kd_chunk.done){
if(!((kd_at===kd_out.length))){
kd_invalid(((((("KTX2 level "+kd_index)+" inflated length=")+kd_at)+" != expected=")+kd_out.length));
}
return kd_out;
}
const kd_next=(kd_at+kd_chunk.value.length);
if(!((kd_next<=kd_out.length))){
kd_reader.cancel().catch(((kd_ignored)=>{
return null;
}
));
kd_invalid((("KTX2 decompressed level exceeds "+kd_out.length)+" bytes"));
}
kd_out.set(kd_chunk.value,kd_at);
return kd_readLevel(kd_reader,kd_out,kd_next,kd_index);
}
));
}
function kd_inflate(kd_src,kd_size,kd_index){
const kd_env=globalThis;
if(!(((typeof kd_env.DecompressionStream)==="function"))){
kd_invalid("DecompressionStream unavailable for KTX2 ZLIB decompression");
}
const kd_decoder=new (kd_env.DecompressionStream)("deflate");
const kd_input=new (kd_env.Blob)([kd_src]);
const kd_reader=kd_input.stream().pipeThrough(kd_decoder).getReader();
return kd_readLevel(kd_reader,new (kd_env.Uint8Array)(kd_size),0,kd_index);
}
function kd_decodeLevels(kd_bytes,kd_image){
const kd_env=globalThis;
while((kd_image.mips.length<kd_image.levelCount)){
const kd_i=kd_image.mips.length;
const kd_item=kd_image.levels[kd_i];
const kd_size=kd_levelBytes(kd_image,kd_i,kd_image.bytesPerPixel);
const kd_data=kd_bytes.subarray(kd_item.byteOffset,(kd_item.byteOffset+kd_item.byteLength));
if((kd_image.supercompression===kd_Zlib)){
return kd_inflate(kd_data,kd_size,kd_i).then(((kd_level)=>{
kd_image.mips.push(kd_level);
return kd_decodeLevels(kd_bytes,kd_image);
}
));
}
if(!((kd_image.supercompression===kd_Uncompressed))){
kd_invalid(("Unsupported KTX2 supercompression scheme="+kd_image.supercompression));
}
if(!((kd_data.byteLength===kd_size))){
kd_invalid(((((("KTX2 level "+kd_i)+" raw length=")+kd_data.byteLength)+" != expected=")+kd_size));
}
kd_image.mips.push(kd_data);
}
return kd_env.Promise.resolve(kd_image);
}
function kd_Decode(kd_bytes){
const kd_header=kd_Header(kd_bytes);
const kd_info=kd_Format(kd_header.vkFormat);
kd_header.format=kd_info.format;
kd_header.bytesPerPixel=kd_info.bytesPerPixel;
kd_header.mips=[];
return kd_decodeLevels(kd_bytes,kd_header);
}
