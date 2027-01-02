// Compiled from web/client/browser/gltf_bridge.kd. Rebuild with kuda run cmd/browser.
export {kd_PRIM_DESC_BYTES as PRIM_DESC_BYTES};
export {kd_MAX_JOINTS as MAX_JOINTS};
export {kd_JOINT_PALETTE_BYTES as JOINT_PALETTE_BYTES};
export {kd_PRIM_FLAG_SKINNED as PRIM_FLAG_SKINNED};
export {kd_PRIM_FLAG_U32_INDICES as PRIM_FLAG_U32_INDICES};
export {kd_PRIM_FLAG_U8_JOINTS as PRIM_FLAG_U8_JOINTS};
export {kd_PRIM_FLAG_DOUBLE_SIDED as PRIM_FLAG_DOUBLE_SIDED};
export {kd_PRIM_FLAG_EMBEDDED_BASE_TEX as PRIM_FLAG_EMBEDDED_BASE_TEX};
export {kd_PRIM_FLAG_EMBEDDED_MR_TEX as PRIM_FLAG_EMBEDDED_MR_TEX};
export {kd_PRIM_FLAG_EMBEDDED_NORMAL_TEX as PRIM_FLAG_EMBEDDED_NORMAL_TEX};
export {kd_PRIM_FLAG_EMBEDDED_EMISSIVE_TEX as PRIM_FLAG_EMBEDDED_EMISSIVE_TEX};
export {kd_PRIM_FLAG_U8_INDICES as PRIM_FLAG_U8_INDICES};
export {kd_PRIM_DECODE_FIRST as PRIM_DECODE_FIRST};
export {kd_DecodePrimDesc as decodePrimDesc};
export {kd_CreateGltfBridge as createGltfBridge};
const kd_PRIM_DESC_BYTES=128;
const kd_MAX_JOINTS=128;
const kd_JOINT_PALETTE_BYTES=((kd_MAX_JOINTS*16)*4);
const kd_PRIM_FLAG_SKINNED=1;
const kd_PRIM_FLAG_U32_INDICES=2;
const kd_PRIM_FLAG_U8_JOINTS=4;
const kd_PRIM_FLAG_DOUBLE_SIDED=8;
const kd_PRIM_FLAG_EMBEDDED_BASE_TEX=16;
const kd_PRIM_FLAG_EMBEDDED_MR_TEX=32;
const kd_PRIM_FLAG_EMBEDDED_NORMAL_TEX=64;
const kd_PRIM_FLAG_EMBEDDED_EMISSIVE_TEX=128;
const kd_PRIM_FLAG_U8_INDICES=256;
const kd_PRIM_DECODE_FIRST=512;
const kd_decodeBytes=16384;
function kd_alignUp(kd_n,kd_givenAlign){
const kd_align=((kd_givenAlign===(void 0))?16:kd_givenAlign);
const kd_rem=(kd_n%kd_align);
return ((kd_rem===0)?kd_n:(kd_n+((kd_align-kd_rem))));
}
function kd_DecodePrimDesc(kd_bytes,kd_givenOffset){
const kd_env=globalThis;
const kd_offset=((kd_givenOffset===(void 0))?0:kd_givenOffset);
if(((((!(kd_bytes instanceof kd_env.Uint8Array))||(!kd_env.Number.isSafeInteger(kd_offset)))||(kd_offset<0))||((kd_bytes.byteLength-kd_offset)<kd_PRIM_DESC_BYTES))){
((e)=>{throw e})(new (kd_env.RangeError)(((("PrimDesc requires "+kd_env.String(kd_PRIM_DESC_BYTES))+" bytes at offset ")+kd_env.String(kd_offset))));
}
const kd_dv=new (kd_env.DataView)(kd_bytes.buffer,(kd_bytes.byteOffset+kd_offset),kd_PRIM_DESC_BYTES);
const kd_flags=kd_dv.getUint32(8,true);
const kd_desc=({});
kd_desc.vertCount=kd_dv.getUint32(0,true);
kd_desc.indexCount=kd_dv.getUint32(4,true);
kd_desc.flags=kd_flags;
kd_desc.posPtr=kd_dv.getUint32(12,true);
kd_desc.normPtr=kd_dv.getUint32(16,true);
kd_desc.uvPtr=kd_dv.getUint32(20,true);
kd_desc.jointsPtr=kd_dv.getUint32(24,true);
kd_desc.weightsPtr=kd_dv.getUint32(28,true);
kd_desc.idxPtr=kd_dv.getUint32(32,true);
kd_desc.baseColor=[36,40,44,48].map(((kd_off)=>{
return kd_dv.getFloat32(kd_off,true);
}
));
kd_desc.metallic=kd_dv.getFloat32(52,true);
kd_desc.roughness=kd_dv.getFloat32(56,true);
kd_desc.emissive=[60,64,68].map(((kd_off)=>{
return kd_dv.getFloat32(kd_off,true);
}
));
kd_desc.baseTexPtr=kd_dv.getUint32(72,true);
kd_desc.baseTexLen=kd_dv.getUint32(76,true);
kd_desc.mrTexPtr=kd_dv.getUint32(80,true);
kd_desc.mrTexLen=kd_dv.getUint32(84,true);
kd_desc.normTexPtr=kd_dv.getUint32(88,true);
kd_desc.normTexLen=kd_dv.getUint32(92,true);
kd_desc.emissiveTexPtr=kd_dv.getUint32(96,true);
kd_desc.emissiveTexLen=kd_dv.getUint32(100,true);
kd_desc.slotHash=kd_dv.getUint32(104,true);
kd_desc.matKind=kd_dv.getUint32(108,true);
kd_desc.tangentPtr=kd_dv.getUint32(112,true);
kd_desc.normalScale=(kd_dv.getFloat32(116,true)||1);
kd_desc.strides=kd_env.Array.from(kd_bytes.subarray((kd_offset+120),(kd_offset+126)));
kd_desc.uvWidth=kd_dv.getUint8(126);
kd_desc.weightWidth=kd_dv.getUint8(127);
kd_desc.u8Indices=(((kd_flags&kd_PRIM_FLAG_U8_INDICES))!==0);
kd_desc.skinned=(((kd_flags&kd_PRIM_FLAG_SKINNED))!==0);
kd_desc.u32Indices=(((kd_flags&kd_PRIM_FLAG_U32_INDICES))!==0);
kd_desc.u8Joints=(((kd_flags&kd_PRIM_FLAG_U8_JOINTS))!==0);
kd_desc.doubleSided=(((kd_flags&kd_PRIM_FLAG_DOUBLE_SIDED))!==0);
return kd_desc;
}
function kd_CreateGltfBridge(kd_wasmExports,kd_renderer,kd_givenOptions){
const kd_env=globalThis;
const kd_options=((kd_givenOptions===(void 0))?({}):kd_givenOptions);
if(((!kd_wasmExports)||(!kd_wasmExports.memory))){
((e)=>{throw e})(new (kd_env.TypeError)("createGltfBridge requires wasmExports with linear memory"));
}
const kd_native=((typeof kd_wasmExports.LoadAndPackPrimDescs)==="function");
if(((!kd_native)&&((typeof kd_wasmExports.gltf_load_and_pack)!=="function"))){
((e)=>{throw e})(new (kd_env.TypeError)("missing glTF packer export"));
}
const kd_slotCount=kd_env.Math.max(1,(kd_options.slotCount??8));
const kd_maxPrims=kd_env.Math.max(1,(kd_options.maxPrims??32));
const kd_maxGlbBytes=kd_env.Math.max(65536,(kd_options.maxGlbBytes??((4*1024)*1024)));
const kd_required=(((typeof kd_wasmExports.gltf_asset_size)==="function")?kd_env.Number(kd_wasmExports.gltf_asset_size()):1048576);
const kd_assetBytes=kd_alignUp((kd_options.assetBytes??kd_required),16);
if(((![kd_slotCount,kd_maxPrims,kd_maxGlbBytes,kd_required,kd_assetBytes].every(((kd_n)=>{
return (kd_env.Number.isSafeInteger(kd_n)&&(kd_n>0));
}
)))||(kd_assetBytes<kd_required))){
((e)=>{throw e})(new (kd_env.RangeError)("invalid glTF arena dimensions"));
}
const kd_fetchFn=(kd_options.fetchFn??kd_env.fetch);
const kd_createBitmapFn=(kd_options.createImageBitmapFn??kd_env.createImageBitmap);
const kd_BlobCtor=(kd_options.BlobCtor??kd_env.Blob);
const kd_memory=kd_wasmExports.memory;
const kd_base=kd_alignUp(kd_memory.buffer.byteLength,16);
const kd_assetsPtr=kd_base;
const kd_descPtr=kd_alignUp((kd_assetsPtr+(kd_slotCount*kd_assetBytes)),16);
const kd_descBytes=(kd_maxPrims*kd_PRIM_DESC_BYTES);
const kd_decodePtr=kd_alignUp((kd_descPtr+kd_descBytes),16);
const kd_palettesPtr=(kd_decodePtr+kd_decodeBytes);
const kd_palettesBytes=(kd_slotCount*kd_JOINT_PALETTE_BYTES);
const kd_scratchPtr=kd_alignUp((kd_palettesPtr+kd_palettesBytes),16);
const kd_slotBytes=kd_alignUp(kd_maxGlbBytes,16);
const kd_totalEnd=(kd_scratchPtr+(kd_slotCount*kd_slotBytes));
if((kd_totalEnd>0xffffffff)){
((e)=>{throw e})(new (kd_env.RangeError)("glTF arena exceeds wasm32 memory"));
}
const kd_extraBytes=(kd_totalEnd-kd_memory.buffer.byteLength);
const kd_grownPages=((kd_extraBytes>0)?kd_env.Math.ceil((kd_extraBytes/65536)):0);
if((kd_grownPages>0)){
kd_memory.grow(kd_grownPages);
}
const kd_slots=new (kd_env.Map)();
let kd_loadQueue=kd_env.Promise.resolve();
let kd_loadId=0;
const kd_textureCache=new (kd_env.Map)();
let kd_disposed=false;
const kd_decodeEmbeddedTexture=(async(kd_ptr,kd_len,kd_givenMime)=>{
const kd_mime=((kd_givenMime===(void 0))?"image/png":kd_givenMime);
if(((((!kd_ptr)||(!kd_len))||((typeof kd_createBitmapFn)!=="function"))||((typeof kd_BlobCtor)!=="function"))){
return null;
}
const kd_key=((((((("emb:"+kd_env.String(kd_loadId))+":")+kd_env.String(kd_ptr))+":")+kd_env.String(kd_len))+":")+kd_env.String(kd_mime));
if(kd_textureCache.has(kd_key)){
return kd_textureCache.get(kd_key);
}
const kd_slice=new (kd_env.Uint8Array)(kd_memory.buffer,kd_ptr,kd_len).slice();
const kd_blob=new (kd_BlobCtor)([kd_slice],({type:kd_mime,}));
const kd_bmp=(await kd_createBitmapFn(kd_blob));
if(kd_disposed){
(kd_bmp?.["close"]?.());
((e)=>{throw e})(new (kd_env.Error)("gltf bridge has been disposed"));
}
if(((typeof (kd_renderer?.["uploadTexture"]))==="function")){
try{
const kd_texture=(await kd_renderer.uploadTexture(kd_key,kd_bmp));
kd_textureCache.set(kd_key,kd_texture);
return kd_texture;
}finally{
(kd_bmp?.["close"]?.());
}
}
kd_textureCache.set(kd_key,kd_bmp);
return kd_bmp;
}
);
const kd_extractPrimGeometry=((kd_desc,kd_primIndex,kd_glbPtr,kd_glbLength,kd_assetPtr)=>{
const kd_buf=kd_memory.buffer;
const kd_expanded=((kd_field,kd_lanes,kd_Type)=>{
if(((((typeof kd_wasmExports.ReadPrimAttribute)!=="function")||(!kd_desc.vertCount))||(kd_desc.vertCount>kd_glbLength))){
((e)=>{throw e})(new (kd_env.RangeError)("invalid encoded glTF attribute"));
}
const kd_out=new (kd_Type)((kd_desc.vertCount*kd_lanes));
const kd_max=kd_env.Math.floor((kd_decodeBytes/((kd_lanes*kd_Type.BYTES_PER_ELEMENT))));
let kd_first=0;
while((kd_first<kd_desc.vertCount)){
const kd_n=kd_wasmExports.ReadPrimAttribute(kd_glbPtr,kd_glbLength,kd_assetPtr,kd_env.BigInt(kd_primIndex),kd_env.BigInt(kd_field),kd_env.BigInt(kd_first),kd_decodePtr,kd_decodeBytes);
if(((((!kd_env.Number.isInteger(kd_n))||(kd_n<=0))||(kd_n>kd_max))||((kd_first+kd_n)>kd_desc.vertCount))){
((e)=>{throw e})(new (kd_env.RangeError)("glTF attribute decode failed"));
}
kd_out.set(new (kd_Type)(kd_buf,kd_decodePtr,(kd_n*kd_lanes)),(kd_first*kd_lanes));
kd_first+=kd_n;
}
if(((kd_field===1)||(kd_field===5))){
{const $start=0,$end=kd_desc.vertCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_j=(kd_i*kd_lanes);
const kd_len=kd_env.Math.hypot(kd_out[kd_j],kd_out[(kd_j+1)],kd_out[(kd_j+2)]);
if((kd_len>0)){
{const $start=0,$end=3;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_k=$start;kd_k<$end;kd_k++){
kd_out[(kd_j+kd_k)]/=kd_len;
}
}
}
}
}
}
return kd_out;
}
);
const kd_attribute=((kd_field,kd_ptr,kd_width,kd_lanes,kd_stride,kd_givenInteger)=>{
const kd_integer=((kd_givenInteger===(void 0))?false:kd_givenInteger);
const kd_Type=((kd_width===1)?kd_env.Uint8Array:((kd_width===2)?kd_env.Uint16Array:kd_env.Float32Array));
if((((kd_desc.flags&((kd_PRIM_DECODE_FIRST<<kd_field))))!==0)){
return kd_expanded(kd_field,kd_lanes,(kd_integer?kd_Type:kd_env.Float32Array));
}
if(((!kd_ptr)||(!kd_desc.vertCount))){
return null;
}
const kd_size=kd_Type.BYTES_PER_ELEMENT;
const kd_step=((kd_stride!==0)?kd_stride:(kd_size*kd_lanes));
if((((kd_step<(kd_size*kd_lanes))||(kd_step%kd_size))||(((kd_ptr+(((kd_desc.vertCount-1))*kd_step))+(kd_lanes*kd_size))>kd_buf.byteLength))){
((e)=>{throw e})(new (kd_env.RangeError)("invalid glTF vertex range"));
}
const kd_src=new (kd_Type)(kd_buf,kd_ptr,(((((kd_desc.vertCount-1))*kd_step)/kd_size)+kd_lanes));
if(((kd_step===(kd_size*kd_lanes))&&((kd_integer||(!kd_width))))){
return kd_src.slice();
}
const kd_out=(kd_integer?new (kd_Type)((kd_desc.vertCount*kd_lanes)):new (kd_env.Float32Array)((kd_desc.vertCount*kd_lanes)));
const kd_scale=((kd_integer||(!kd_width))?1:((kd_width===1)?255:65535));
{const $start=0,$end=kd_desc.vertCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_v=$start;kd_v<$end;kd_v++){
{const $start=0,$end=kd_lanes;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_c=$start;kd_c<$end;kd_c++){
kd_out[((kd_v*kd_lanes)+kd_c)]=(kd_src[(((kd_v*kd_step)/kd_size)+kd_c)]/kd_scale);
}
}
}
}
return kd_out;
}
);
const kd_stride=kd_desc.strides;
const kd_positions=kd_attribute(0,kd_desc.posPtr,0,3,kd_stride[0]);
const kd_normals=kd_attribute(1,kd_desc.normPtr,0,3,kd_stride[1]);
const kd_uvs=kd_attribute(2,kd_desc.uvPtr,kd_desc.uvWidth,2,kd_stride[2]);
const kd_tangents=kd_attribute(5,kd_desc.tangentPtr,0,4,kd_stride[5]);
const kd_joints=kd_attribute(3,kd_desc.jointsPtr,(kd_desc.u8Joints?1:2),4,kd_stride[3],true);
const kd_weights=kd_attribute(4,kd_desc.weightsPtr,kd_desc.weightWidth,4,kd_stride[4]);
const kd_Index=(kd_desc.u32Indices?kd_env.Uint32Array:(kd_desc.u8Indices?kd_env.Uint8Array:kd_env.Uint16Array));
const kd_src=((kd_desc.idxPtr&&kd_desc.indexCount)?new (kd_Index)(kd_buf,kd_desc.idxPtr,kd_desc.indexCount):null);
const kd_indices=((kd_desc.u8Indices&&kd_src)?kd_env.Uint16Array.from(kd_src):((kd_src?.["slice"]?.())??null));
return ({positions:kd_positions,normals:kd_normals,uvs:kd_uvs,tangents:kd_tangents,indices:kd_indices,joints:kd_joints,weights:kd_weights,});
}
);
const kd_loadOne=(async(kd_slot,kd_id,kd_url,kd_givenLoadOpts)=>{
const kd_loadOpts=((kd_givenLoadOpts===(void 0))?({}):kd_givenLoadOpts);
kd_loadId+=1;
if(kd_disposed){
((e)=>{throw e})(new (kd_env.Error)("gltf bridge has been disposed"));
}
if((((!kd_env.Number.isInteger(kd_slot))||(kd_slot<0))||(kd_slot>=kd_slotCount))){
((e)=>{throw e})(new (kd_env.RangeError)((((("slot "+kd_env.String(kd_slot))+" out of range [0, ")+kd_env.String(kd_slotCount))+")")));
}
if(((typeof kd_fetchFn)!=="function")){
((e)=>{throw e})(new (kd_env.Error)("fetch is unavailable"));
}
const kd_res=(await kd_fetchFn(kd_url,(kd_loadOpts.signal?({signal:kd_loadOpts.signal,}):(void 0))));
if((!kd_res.ok)){
((e)=>{throw e})(new (kd_env.Error)(((("failed to load GLB "+kd_env.String(kd_url))+": HTTP ")+kd_env.String(kd_res.status))));
}
const kd_ab=(await kd_res.arrayBuffer());
if((kd_ab.byteLength>kd_maxGlbBytes)){
((e)=>{throw e})(new (kd_env.RangeError)((((((("GLB "+kd_env.String(kd_url))+" (")+kd_env.String(kd_ab.byteLength))+" B) exceeds scratch capacity (")+kd_env.String(kd_maxGlbBytes))+" B)")));
}
if(kd_disposed){
((e)=>{throw e})(new (kd_env.Error)("gltf bridge has been disposed"));
}
kd_slots.delete(kd_slot);
const kd_glbPtr=(kd_scratchPtr+(kd_slot*kd_slotBytes));
const kd_glbBytes=new (kd_env.Uint8Array)(kd_ab);
new (kd_env.Uint8Array)(kd_memory.buffer,kd_glbPtr,kd_glbBytes.byteLength).set(kd_glbBytes);
const kd_assetPtr=(kd_assetsPtr+(kd_slot*kd_assetBytes));
const kd_primCount=kd_env.Number((kd_native?kd_wasmExports.LoadAndPackPrimDescs(kd_glbPtr,kd_glbBytes.byteLength,kd_glbPtr,(kd_id>>>0),kd_assetPtr,kd_descPtr,kd_descBytes):kd_wasmExports.gltf_load_and_pack(kd_glbPtr,kd_glbBytes.byteLength,kd_assetPtr,(kd_id>>>0),kd_descPtr,kd_descBytes)));
if(((!kd_env.Number.isInteger(kd_primCount))||(kd_primCount>kd_maxPrims))){
((e)=>{throw e})(new (kd_env.RangeError)("invalid glTF descriptor count"));
}
if((kd_primCount===(-16))){
((e)=>{throw e})(new (kd_env.RangeError)(("GLB primitive count exceeds maxPrims="+kd_env.String(kd_maxPrims))));
}
if((kd_primCount<0)){
((e)=>{throw e})(new (kd_env.Error)((((("gltf_load_and_pack failed for "+kd_env.String(kd_url))+" (err=")+kd_env.String(kd_primCount))+")")));
}
const kd_prims=[];
const kd_castShadow=(kd_loadOpts.castShadow??true);
const kd_rimColor=(kd_loadOpts.rimColor??null);
const kd_rimGain=(kd_loadOpts.rimGain??0);
{const $start=0,$end=kd_primCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_desc=kd_DecodePrimDesc(new (kd_env.Uint8Array)(kd_memory.buffer),(kd_descPtr+(kd_i*kd_PRIM_DESC_BYTES)));
const kd_geom=kd_extractPrimGeometry(kd_desc,kd_i,kd_glbPtr,kd_glbBytes.byteLength,kd_assetPtr);
const kd_baseTexture=((((kd_desc.flags&kd_PRIM_FLAG_EMBEDDED_BASE_TEX))!==0)?(await kd_decodeEmbeddedTexture(kd_desc.baseTexPtr,kd_desc.baseTexLen)):null);
const kd_mrTexture=((((kd_desc.flags&kd_PRIM_FLAG_EMBEDDED_MR_TEX))!==0)?(await kd_decodeEmbeddedTexture(kd_desc.mrTexPtr,kd_desc.mrTexLen)):null);
const kd_normalTexture=((((kd_desc.flags&kd_PRIM_FLAG_EMBEDDED_NORMAL_TEX))!==0)?(await kd_decodeEmbeddedTexture(kd_desc.normTexPtr,kd_desc.normTexLen)):null);
const kd_emissiveTexture=((((kd_desc.flags&kd_PRIM_FLAG_EMBEDDED_EMISSIVE_TEX))!==0)?(await kd_decodeEmbeddedTexture(kd_desc.emissiveTexPtr,kd_desc.emissiveTexLen)):null);
const kd_material=({kind:kd_desc.matKind,baseColor:kd_desc.baseColor,metallic:kd_desc.metallic,roughness:kd_desc.roughness,emissive:kd_desc.emissive,normalScale:kd_desc.normalScale,doubleSided:kd_desc.doubleSided,rimColor:kd_rimColor,rimGain:kd_rimGain,baseTex:kd_baseTexture,mrTex:kd_mrTexture,normalTex:kd_normalTexture,emissiveTex:kd_emissiveTexture,});
const kd_meshRecord=kd_env.Object.assign(({vertexCount:kd_desc.vertCount,indexCount:kd_desc.indexCount,id:(kd_desc.slotHash||(kd_id>>>0)),primIndex:kd_i,}),kd_geom);
kd_meshRecord.material=kd_material;
kd_meshRecord.castShadow=kd_castShadow;
kd_meshRecord.skinned=kd_desc.skinned;
kd_prims.push(kd_meshRecord);
}
}
if(kd_disposed){
((e)=>{throw e})(new (kd_env.Error)("gltf bridge has been disposed"));
}
if((kd_prims.length&&((typeof (kd_renderer?.["registerMesh"]))==="function"))){
kd_renderer.registerMesh(kd_prims[0].id,((kd_prims.length===1)?kd_prims[0]:({submeshes:kd_prims,})));
}
const kd_entry=({slot:kd_slot,id:(kd_id>>>0),url:kd_url,glbPtr:kd_glbPtr,glbLength:kd_glbBytes.byteLength,assetPtr:kd_assetPtr,primCount:kd_primCount,prims:kd_prims,});
kd_slots.set(kd_slot,kd_entry);
return kd_entry;
}
);
const kd_load=((kd_slot,kd_id,kd_url,kd_opts)=>{
const kd_result=kd_loadQueue.then(((kd_ignored)=>{
return kd_loadOne(kd_slot,kd_id,kd_url,kd_opts);
}
));
kd_loadQueue=kd_result.catch(((kd_ignored)=>{
}
));
return kd_result;
}
);
const kd_evalSkin=((kd_slot,kd_clipA,kd_timeA,kd_loopA,kd_givenClipB,kd_givenTimeB,kd_givenLoopB,kd_givenBlend,kd_givenSkin)=>{
const kd_clipB=((kd_givenClipB===(void 0))?0:kd_givenClipB);
const kd_timeB=((kd_givenTimeB===(void 0))?0:kd_givenTimeB);
const kd_loopB=((kd_givenLoopB===(void 0))?0:kd_givenLoopB);
const kd_blend=((kd_givenBlend===(void 0))?0:kd_givenBlend);
const kd_skin=((kd_givenSkin===(void 0))?0:kd_givenSkin);
if(((!kd_env.Number.isInteger(kd_skin))||(kd_skin<0))){
((e)=>{throw e})(new (kd_env.RangeError)("skin index must be a non-negative integer"));
}
if(kd_disposed){
return 0;
}
const kd_entry=kd_slots.get(kd_slot);
if((!kd_entry)){
return 0;
}
const kd_palPtr=(kd_palettesPtr+(kd_slot*kd_JOINT_PALETTE_BYTES));
if((kd_native&&((typeof kd_wasmExports.EvalSkinBlended)==="function"))){
return kd_env.Number(kd_wasmExports.EvalSkinBlended(kd_entry.glbPtr,kd_entry.glbLength,kd_entry.assetPtr,kd_env.BigInt(kd_skin),(kd_clipA>>>0),kd_timeA,(kd_loopA?1:0),(kd_clipB>>>0),kd_timeB,(kd_loopB?1:0),kd_blend,kd_palPtr,(kd_MAX_JOINTS*16)));
}
if((kd_skin!==0)){
((e)=>{throw e})(new (kd_env.RangeError)("legacy gltf_eval_skin supports only skin index 0"));
}
if(((typeof kd_wasmExports.gltf_eval_skin)!=="function")){
return 0;
}
return kd_env.Number(kd_wasmExports.gltf_eval_skin(kd_entry.assetPtr,(kd_clipA>>>0),kd_timeA,(kd_loopA?1:0),(kd_clipB>>>0),kd_timeB,(kd_loopB?1:0),kd_blend,kd_palPtr,kd_JOINT_PALETTE_BYTES));
}
);
const kd_getPalette=((kd_idx)=>{
if((((!kd_env.Number.isInteger(kd_idx))||(kd_idx<0))||(kd_idx>=kd_slotCount))){
((e)=>{throw e})(new (kd_env.RangeError)((((("palette index "+kd_env.String(kd_idx))+" out of range [0, ")+kd_env.String(kd_slotCount))+")")));
}
const kd_palPtr=(kd_palettesPtr+(kd_idx*kd_JOINT_PALETTE_BYTES));
return new (kd_env.Float32Array)(kd_memory.buffer,kd_palPtr,(kd_MAX_JOINTS*16));
}
);
const kd_dispose=((kd_ignored)=>{
if(kd_disposed){
return ;
}
kd_disposed=true;
for(const kd_bmp of kd_textureCache.values()){
(kd_bmp?.["close"]?.());
}
kd_textureCache.clear();
return kd_slots.clear();
}
);
return ({layout:({base:kd_base,assetsPtr:kd_assetsPtr,descPtr:kd_descPtr,palettesPtr:kd_palettesPtr,scratchPtr:kd_scratchPtr,totalBytes:(kd_totalEnd-kd_base),grownPages:kd_grownPages,slotCount:kd_slotCount,assetBytes:kd_assetBytes,}),load:kd_load,evalSkin:kd_evalSkin,getPalette:kd_getPalette,dispose:kd_dispose,});
}
