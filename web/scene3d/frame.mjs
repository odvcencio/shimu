// Compiled from web/scene3d/browser/frame.kd. Rebuild with kuda run cmd/browser.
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
export {kd_ToIdHash as toIdHash};
export {kd_ToBytesView as toBytesView};
export {kd_AllFiniteF32 as allFiniteF32};
export {kd_DecodeStageFrame as decodeStageFrame};
const kd_STAGE_MAGIC=0x3154534b;
const kd_STAGE_VERSION=1;
const kd_STAGE_HEADER_SIZE=16;
const kd_COMMAND_HEADER_SIZE=4;
const kd_KIND_CAMERA=1;
const kd_KIND_MODEL=2;
const kd_KIND_LIGHT=3;
const kd_KIND_UNIFORMS=4;
const kd_KIND_RIBBON=5;
const kd_KIND_BURST=6;
const kd_KIND_DECAL=7;
const kd_KIND_POSTFX=8;
const kd_KIND_MORPH=9;
const kd_MORPH_MAX_WEIGHTS=8;
const kd_KIND_ATMOSPHERE=10;
const kd_ATMOSPHERE_SIZE=40;
const kd_COMMAND_PAYLOAD_SIZES=globalThis.Object.freeze(globalThis.Object.fromEntries([[kd_KIND_CAMERA,36],[kd_KIND_MODEL,84],[kd_KIND_LIGHT,56],[kd_KIND_UNIFORMS,8],[kd_KIND_RIBBON,28],[kd_KIND_BURST,88],[kd_KIND_DECAL,28],[kd_KIND_POSTFX,24],[kd_KIND_MORPH,12],[kd_KIND_ATMOSPHERE,40]]));
const kd__utf8=(((typeof globalThis.TextEncoder)!=="undefined")?new (globalThis.TextEncoder)():null);
const kd_MAX_FILM_UNIFORMS=12;
function kd_HashName(kd_input){
const kd_env=globalThis;
if(((typeof kd_input)==="number")){
return (kd_input>>>0);
}
const kd_bytes=((kd_input instanceof kd_env.Uint8Array)?kd_input:(kd__utf8?kd__utf8.encode(kd_env.String(kd_input)):kd_env.Uint8Array.from(kd_env.String(kd_input),((kd_c)=>{
return (kd_c.charCodeAt(0)&0xff);
}
))));
let kd_h=2166136261;
for(const kd_byte of kd_bytes){
kd_h^=kd_byte;
kd_h=(kd_env.Math.imul(kd_h,16777619)>>>0);
}
return (kd_h>>>0);
}
function kd_ToIdHash(kd_key){
const kd_env=globalThis;
if(((typeof kd_key)==="number")){
return (kd_key>>>0);
}
if((((typeof kd_key)==="string")&&new (kd_env.RegExp)("^\\d+$","").test(kd_key))){
return (kd_env.Number(kd_key)>>>0);
}
return kd_HashName(kd_key);
}
function kd_ToBytesView(kd_src){
const kd_env=globalThis;
if((kd_src instanceof kd_env.Uint8Array)){
return kd_src;
}
if(kd_env.ArrayBuffer.isView(kd_src)){
return new (kd_env.Uint8Array)(kd_src.buffer,kd_src.byteOffset,kd_src.byteLength);
}
if((kd_src instanceof kd_env.ArrayBuffer)){
return new (kd_env.Uint8Array)(kd_src);
}
return ((e)=>{throw e})(new (kd_env.TypeError)("Expected Uint8Array, TypedArray, or ArrayBuffer"));
}
function kd_allFinite(kd_arr){
const kd_env=globalThis;
{const $start=0,$end=kd_arr.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if(!(kd_env.Number.isFinite(kd_arr[kd_i]))){
return false;
}
}
}
return true;
}
function kd_AllFiniteF32(kd_arr){
const kd_env=globalThis;
{const $start=0,$end=kd_arr.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_v=kd_env.Math.fround(kd_arr[kd_i]);
if(!(kd_env.Number.isFinite(kd_v))){
return false;
}
}
}
return true;
}
function kd_DecodeStageFrame(kd_input,kd_givenOut){
const kd_env=globalThis;
const kd_out=((kd_givenOut===(void 0))?null:kd_givenOut);
const kd_bytes=kd_ToBytesView(kd_input);
const kd_frame=(kd_out||({tick:0,opCount:0,camera:null,models:[],lights:[],uniforms:[],ribbons:[],bursts:[],decals:[],morphs:[],postfx:null,atmosphere:null,error:null,_cam:({pos:[0,0,0],target:[0,0,0],fov:45,near:0.1,far:100,}),_postfx:({bloomThresh:0,bloomStrength:0,exposure:1,contrast:1,saturation:1,vignette:0,}),_atmosphere:({ambientRgb:[0.14,0.17,0.24],envIntensity:0.78,fogRgb:[0.027,0.047,0.086],fogDensity:0.038,fogHeightFalloff:0,fogStart:0,}),_modelPool:[],_lightPool:[],_uniformPool:[],_ribbonPool:[],_burstPool:[],_decalPool:[],_morphPool:[],}));
kd_frame.tick=0;
kd_frame.opCount=0;
kd_frame.camera=null;
kd_frame.models.length=0;
kd_frame.lights.length=0;
kd_frame.uniforms.length=0;
kd_frame.ribbons.length=0;
kd_frame.bursts.length=0;
kd_frame.decals.length=0;
kd_frame.morphs.length=0;
kd_frame.postfx=null;
kd_frame.atmosphere=null;
kd_frame.error=null;
if((kd_bytes.byteLength<kd_STAGE_HEADER_SIZE)){
kd_frame.error="KST1 frame shorter than 16-byte header";
return kd_frame;
}
const kd_dv=new (kd_env.DataView)(kd_bytes.buffer,kd_bytes.byteOffset,kd_bytes.byteLength);
const kd_magic=kd_dv.getUint32(0,true);
const kd_version=kd_dv.getUint16(4,true);
const kd_flags=kd_dv.getUint16(6,true);
const kd_tick=kd_dv.getUint32(8,true);
const kd_opCount=kd_dv.getUint16(12,true);
const kd_reserved=kd_dv.getUint16(14,true);
if((kd_magic!==kd_STAGE_MAGIC)){
kd_frame.error=("Invalid KST1 magic: 0x"+kd_env.String(kd_magic.toString(16)));
return kd_frame;
}
if((((kd_version!==kd_STAGE_VERSION)||(kd_flags!==0))||(kd_reserved!==0))){
kd_frame.error=((((("Unsupported KST1 header version="+kd_env.String(kd_version))+" flags=")+kd_env.String(kd_flags))+" reserved=")+kd_env.String(kd_reserved));
return kd_frame;
}
if(((kd_opCount===0)&&(kd_bytes.byteLength!==kd_STAGE_HEADER_SIZE))){
kd_frame.error="KST1 trailing bytes after zero-op frame";
return kd_frame;
}
kd_frame.tick=kd_tick;
kd_frame.opCount=kd_opCount;
let kd_off=kd_STAGE_HEADER_SIZE;
{const $start=0,$end=kd_opCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
if(((kd_bytes.byteLength-kd_off)<kd_COMMAND_HEADER_SIZE)){
kd_frame.error=("KST1 truncated command header at op "+kd_env.String(kd_i));
return kd_frame;
}
const kd_kind=kd_dv.getUint8(kd_off);
const kd_len=kd_dv.getUint16((kd_off+2),true);
const kd_p=(kd_off+kd_COMMAND_HEADER_SIZE);
if(((kd_bytes.byteLength-kd_p)<kd_len)){
kd_frame.error=((("KST1 truncated payload for kind="+kd_env.String(kd_kind))+" at op ")+kd_env.String(kd_i));
return kd_frame;
}
if((((kd_len&3))!==0)){
kd_frame.error=((("KST1 unaligned payload length="+kd_env.String(kd_len))+" at op ")+kd_env.String(kd_i));
return kd_frame;
}
if((kd_kind===kd_KIND_CAMERA)){
if((kd_len!==36)){
kd_frame.error=("Invalid CAMERA payload len="+kd_env.String(kd_len));
return kd_frame;
}
if((!kd_frame._cam)){
kd_frame._cam=({pos:[0,0,0],target:[0,0,0],fov:45,near:0.1,far:100,});
}
const kd_cam=kd_frame._cam;
kd_cam.pos[0]=kd_dv.getFloat32(kd_p,true);
kd_cam.pos[1]=kd_dv.getFloat32((kd_p+4),true);
kd_cam.pos[2]=kd_dv.getFloat32((kd_p+8),true);
kd_cam.target[0]=kd_dv.getFloat32((kd_p+12),true);
kd_cam.target[1]=kd_dv.getFloat32((kd_p+16),true);
kd_cam.target[2]=kd_dv.getFloat32((kd_p+20),true);
kd_cam.fov=kd_dv.getFloat32((kd_p+24),true);
kd_cam.near=kd_dv.getFloat32((kd_p+28),true);
kd_cam.far=kd_dv.getFloat32((kd_p+32),true);
const kd_nf=(1/((kd_cam.near-kd_cam.far)));
if(((((((((((((((!kd_AllFiniteF32(kd_cam.pos))||(!kd_AllFiniteF32(kd_cam.target)))||(!kd_env.Number.isFinite(kd_cam.fov)))||(kd_cam.fov<1))||(kd_cam.fov>=179))||(!kd_env.Number.isFinite(kd_cam.near)))||(!kd_env.Number.isFinite(kd_cam.far)))||(kd_cam.near<0.0001))||(kd_cam.far<=kd_cam.near))||(!kd_env.Number.isFinite(kd_env.Math.fround((1/kd_env.Math.tan(((kd_cam.fov*kd_env.Math.PI)/360)))))))||(!kd_env.Number.isFinite(kd_env.Math.fround(kd_nf))))||(!kd_env.Number.isFinite(kd_env.Math.fround((kd_cam.far*kd_nf)))))||(!kd_env.Number.isFinite(kd_env.Math.fround(((kd_cam.far*kd_cam.near)*kd_nf)))))||(kd_env.Math.hypot((kd_cam.target[0]-kd_cam.pos[0]),(kd_cam.target[1]-kd_cam.pos[1]),(kd_cam.target[2]-kd_cam.pos[2]))<=0.000001))){
kd_frame.error="Invalid CAMERA parameters";
return kd_frame;
}
kd_frame.camera=kd_cam;
}
else if((kd_kind===kd_KIND_MODEL)){
if(((kd_len!==84)||(kd_dv.getUint32((kd_p+80),true)!==0))){
kd_frame.error=("Invalid MODEL payload len="+kd_env.String(kd_len));
return kd_frame;
}
const kd_visible=kd_dv.getUint32((kd_p+4),true);
const kd_loopA=kd_dv.getUint32((kd_p+56),true);
const kd_loopB=kd_dv.getUint32((kd_p+68),true);
if((((kd_visible>1)||(kd_loopA>1))||(kd_loopB>1))){
kd_frame.error="Invalid MODEL bool field";
return kd_frame;
}
if((!kd_frame._modelPool)){
kd_frame._modelPool=[];
}
const kd_mPool=kd_frame._modelPool;
const kd_mIdx=kd_frame.models.length;
if((!kd_mPool[kd_mIdx])){
kd_mPool[kd_mIdx]=({idHash:0,visible:false,pos:[0,0,0],rot:[0,0,0],scale:[1,1,1],opacity:1,clipA:0,timeA:0,loopA:false,clipB:0,timeB:0,loopB:false,blend:0,hitstopX:0,});
}
const kd_m=kd_mPool[kd_mIdx];
kd_m.idHash=kd_dv.getUint32(kd_p,true);
kd_m.visible=(kd_visible===1);
kd_m.pos[0]=kd_dv.getFloat32((kd_p+8),true);
kd_m.pos[1]=kd_dv.getFloat32((kd_p+12),true);
kd_m.pos[2]=kd_dv.getFloat32((kd_p+16),true);
kd_m.rot[0]=kd_dv.getFloat32((kd_p+20),true);
kd_m.rot[1]=kd_dv.getFloat32((kd_p+24),true);
kd_m.rot[2]=kd_dv.getFloat32((kd_p+28),true);
kd_m.scale[0]=kd_dv.getFloat32((kd_p+32),true);
kd_m.scale[1]=kd_dv.getFloat32((kd_p+36),true);
kd_m.scale[2]=kd_dv.getFloat32((kd_p+40),true);
kd_m.opacity=kd_dv.getFloat32((kd_p+44),true);
kd_m.clipA=kd_dv.getUint32((kd_p+48),true);
kd_m.timeA=kd_dv.getFloat32((kd_p+52),true);
kd_m.loopA=(kd_loopA===1);
kd_m.clipB=kd_dv.getUint32((kd_p+60),true);
kd_m.timeB=kd_dv.getFloat32((kd_p+64),true);
kd_m.loopB=(kd_loopB===1);
kd_m.blend=kd_dv.getFloat32((kd_p+72),true);
kd_m.hitstopX=kd_dv.getFloat32((kd_p+76),true);
if(((((((((!kd_allFinite(kd_m.pos))||(!kd_allFinite(kd_m.rot)))||(!kd_allFinite(kd_m.scale)))||(!kd_env.Number.isFinite(kd_m.opacity)))||(!kd_env.Number.isFinite(kd_m.timeA)))||(!kd_env.Number.isFinite(kd_m.timeB)))||(!kd_env.Number.isFinite(kd_m.blend)))||(!kd_env.Number.isFinite(kd_m.hitstopX)))){
kd_frame.error="Invalid non-finite MODEL float field";
return kd_frame;
}
kd_frame.models.push(kd_m);
}
else if((kd_kind===kd_KIND_LIGHT)){
if((kd_len!==56)){
kd_frame.error=("Invalid LIGHT payload len="+kd_env.String(kd_len));
return kd_frame;
}
const kd_lightKind=kd_dv.getUint32((kd_p+4),true);
if((kd_lightKind>2)){
kd_frame.error=("Invalid LIGHT kind="+kd_env.String(kd_lightKind));
return kd_frame;
}
if((!kd_frame._lightPool)){
kd_frame._lightPool=[];
}
const kd_lPool=kd_frame._lightPool;
const kd_lIdx=kd_frame.lights.length;
if((!kd_lPool[kd_lIdx])){
kd_lPool[kd_lIdx]=({idHash:0,kind:0,pos:[0,0,0],dir:[0,0,0],rgb:[0,0,0],intensity:0,range:0,cone:0,});
}
const kd_l=kd_lPool[kd_lIdx];
kd_l.idHash=kd_dv.getUint32(kd_p,true);
kd_l.kind=kd_lightKind;
kd_l.pos[0]=kd_dv.getFloat32((kd_p+8),true);
kd_l.pos[1]=kd_dv.getFloat32((kd_p+12),true);
kd_l.pos[2]=kd_dv.getFloat32((kd_p+16),true);
kd_l.dir[0]=kd_dv.getFloat32((kd_p+20),true);
kd_l.dir[1]=kd_dv.getFloat32((kd_p+24),true);
kd_l.dir[2]=kd_dv.getFloat32((kd_p+28),true);
kd_l.rgb[0]=kd_dv.getFloat32((kd_p+32),true);
kd_l.rgb[1]=kd_dv.getFloat32((kd_p+36),true);
kd_l.rgb[2]=kd_dv.getFloat32((kd_p+40),true);
kd_l.intensity=kd_dv.getFloat32((kd_p+44),true);
kd_l.range=kd_dv.getFloat32((kd_p+48),true);
kd_l.cone=kd_dv.getFloat32((kd_p+52),true);
if(((((((!kd_allFinite(kd_l.pos))||(!kd_allFinite(kd_l.dir)))||(!kd_allFinite(kd_l.rgb)))||(!kd_env.Number.isFinite(kd_l.intensity)))||(!kd_env.Number.isFinite(kd_l.range)))||(!kd_env.Number.isFinite(kd_l.cone)))){
kd_frame.error="Invalid non-finite LIGHT float field";
return kd_frame;
}
kd_frame.lights.push(kd_l);
}
else if((kd_kind===kd_KIND_UNIFORMS)){
if((kd_len<12)){
kd_frame.error=("Invalid UNIFORMS payload len="+kd_env.String(kd_len));
return kd_frame;
}
const kd_targetKind=kd_dv.getUint32(kd_p,true);
if((kd_targetKind>1)){
kd_frame.error=("Invalid UNIFORMS targetKind="+kd_env.String(kd_targetKind));
return kd_frame;
}
const kd_n=(((kd_len-8)>>>0)>>2);
if(((kd_n===0)||((kd_targetKind===1)&&(kd_n>kd_MAX_FILM_UNIFORMS)))){
kd_frame.error=((("Invalid UNIFORMS count="+kd_env.String(kd_n))+" targetKind=")+kd_env.String(kd_targetKind));
return kd_frame;
}
if((!kd_frame._uniformPool)){
kd_frame._uniformPool=[];
}
const kd_uPool=kd_frame._uniformPool;
const kd_uIdx=kd_frame.uniforms.length;
if((!kd_uPool[kd_uIdx])){
kd_uPool[kd_uIdx]=({targetKind:0,idHash:0,values:new (kd_env.Float32Array)(kd_n),});
}
const kd_uRec=kd_uPool[kd_uIdx];
if((kd_uRec.values.length!==kd_n)){
kd_uRec.values=new (kd_env.Float32Array)(kd_n);
}
{const $start=0,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_val=kd_dv.getFloat32(((kd_p+8)+(kd_j*4)),true);
if(!(kd_env.Number.isFinite(kd_val))){
kd_frame.error=("Invalid non-finite UNIFORMS value at index="+kd_env.String(kd_j));
return kd_frame;
}
kd_uRec.values[kd_j]=kd_val;
}
}
kd_uRec.targetKind=kd_targetKind;
kd_uRec.idHash=kd_dv.getUint32((kd_p+4),true);
kd_frame.uniforms.push(kd_uRec);
}
else if((kd_kind===kd_KIND_RIBBON)){
if((kd_len<28)){
kd_frame.error=("Invalid RIBBON payload len="+kd_env.String(kd_len));
return kd_frame;
}
const kd_ptCount=kd_dv.getUint32((kd_p+24),true);
if(((kd_len-28)!==(kd_ptCount*12))){
kd_frame.error=((("Invalid RIBBON ptCount="+kd_env.String(kd_ptCount))+" len=")+kd_env.String(kd_len));
return kd_frame;
}
if((!kd_frame._ribbonPool)){
kd_frame._ribbonPool=[];
}
const kd_rPool=kd_frame._ribbonPool;
const kd_rIdx=kd_frame.ribbons.length;
if((!kd_rPool[kd_rIdx])){
kd_rPool[kd_rIdx]=({idHash:0,width:0,rgba:[0,0,0,0],ptCount:0,pts:new (kd_env.Float32Array)(0),});
}
const kd_r=kd_rPool[kd_rIdx];
if((kd_r.pts.length!==(kd_ptCount*3))){
kd_r.pts=new (kd_env.Float32Array)((kd_ptCount*3));
}
{const $start=0,$end=kd_r.pts.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_val=kd_dv.getFloat32(((kd_p+28)+(kd_j*4)),true);
if(!(kd_env.Number.isFinite(kd_val))){
kd_frame.error="Invalid non-finite RIBBON point";
return kd_frame;
}
kd_r.pts[kd_j]=kd_val;
}
}
kd_r.idHash=kd_dv.getUint32(kd_p,true);
kd_r.width=kd_dv.getFloat32((kd_p+4),true);
kd_r.rgba[0]=kd_dv.getFloat32((kd_p+8),true);
kd_r.rgba[1]=kd_dv.getFloat32((kd_p+12),true);
kd_r.rgba[2]=kd_dv.getFloat32((kd_p+16),true);
kd_r.rgba[3]=kd_dv.getFloat32((kd_p+20),true);
kd_r.ptCount=kd_ptCount;
if(((!kd_env.Number.isFinite(kd_r.width))||(!kd_allFinite(kd_r.rgba)))){
kd_frame.error="Invalid non-finite RIBBON field";
return kd_frame;
}
kd_frame.ribbons.push(kd_r);
}
else if((kd_kind===kd_KIND_BURST)){
if((kd_len!==88)){
kd_frame.error=("Invalid BURST payload len="+kd_env.String(kd_len));
return kd_frame;
}
const kd_burstKind=kd_dv.getUint32(kd_p,true);
if((kd_burstKind>3)){
kd_frame.error=("Invalid BURST kind="+kd_env.String(kd_burstKind));
return kd_frame;
}
if((!kd_frame._burstPool)){
kd_frame._burstPool=[];
}
const kd_bPool=kd_frame._burstPool;
const kd_bIdx=kd_frame.bursts.length;
if((!kd_bPool[kd_bIdx])){
kd_bPool[kd_bIdx]=({kind:0,count:0,additive:false,pos:[0,0,0],radius:0,life:0,scatter:0,wind:[0,0,0],gravity:0,orbit:0,size0:0,size1:0,col0:[0,0,0],col1:[0,0,0],});
}
const kd_b=kd_bPool[kd_bIdx];
kd_b.kind=kd_burstKind;
kd_b.count=kd_dv.getUint32((kd_p+4),true);
kd_b.additive=(kd_dv.getUint32((kd_p+8),true)!==0);
kd_b.pos[0]=kd_dv.getFloat32((kd_p+12),true);
kd_b.pos[1]=kd_dv.getFloat32((kd_p+16),true);
kd_b.pos[2]=kd_dv.getFloat32((kd_p+20),true);
kd_b.radius=kd_dv.getFloat32((kd_p+24),true);
kd_b.life=kd_dv.getFloat32((kd_p+28),true);
kd_b.scatter=kd_dv.getFloat32((kd_p+32),true);
kd_b.wind[0]=kd_dv.getFloat32((kd_p+36),true);
kd_b.wind[1]=kd_dv.getFloat32((kd_p+40),true);
kd_b.wind[2]=kd_dv.getFloat32((kd_p+44),true);
kd_b.gravity=kd_dv.getFloat32((kd_p+48),true);
kd_b.orbit=kd_dv.getFloat32((kd_p+52),true);
kd_b.size0=kd_dv.getFloat32((kd_p+56),true);
kd_b.size1=kd_dv.getFloat32((kd_p+60),true);
kd_b.col0[0]=kd_dv.getFloat32((kd_p+64),true);
kd_b.col0[1]=kd_dv.getFloat32((kd_p+68),true);
kd_b.col0[2]=kd_dv.getFloat32((kd_p+72),true);
kd_b.col1[0]=kd_dv.getFloat32((kd_p+76),true);
kd_b.col1[1]=kd_dv.getFloat32((kd_p+80),true);
kd_b.col1[2]=kd_dv.getFloat32((kd_p+84),true);
if((((((((((((!kd_allFinite(kd_b.pos))||(!kd_allFinite(kd_b.wind)))||(!kd_allFinite(kd_b.col0)))||(!kd_allFinite(kd_b.col1)))||(!kd_env.Number.isFinite(kd_b.radius)))||(!kd_env.Number.isFinite(kd_b.life)))||(!kd_env.Number.isFinite(kd_b.scatter)))||(!kd_env.Number.isFinite(kd_b.gravity)))||(!kd_env.Number.isFinite(kd_b.orbit)))||(!kd_env.Number.isFinite(kd_b.size0)))||(!kd_env.Number.isFinite(kd_b.size1)))){
kd_frame.error="Invalid non-finite BURST field";
return kd_frame;
}
kd_frame.bursts.push(kd_b);
}
else if((kd_kind===kd_KIND_DECAL)){
if((kd_len!==28)){
kd_frame.error=("Invalid DECAL payload len="+kd_env.String(kd_len));
return kd_frame;
}
if((!kd_frame._decalPool)){
kd_frame._decalPool=[];
}
const kd_dPool=kd_frame._decalPool;
const kd_dIdx=kd_frame.decals.length;
if((!kd_dPool[kd_dIdx])){
kd_dPool[kd_dIdx]=({frame:0,x:0,y:0,z:0,size:0,rot:0,opacity:0,});
}
const kd_d=kd_dPool[kd_dIdx];
kd_d.frame=kd_dv.getUint32(kd_p,true);
kd_d.x=kd_dv.getFloat32((kd_p+4),true);
kd_d.y=kd_dv.getFloat32((kd_p+8),true);
kd_d.z=kd_dv.getFloat32((kd_p+12),true);
kd_d.size=kd_dv.getFloat32((kd_p+16),true);
kd_d.rot=kd_dv.getFloat32((kd_p+20),true);
kd_d.opacity=kd_dv.getFloat32((kd_p+24),true);
if(((((((!kd_env.Number.isFinite(kd_d.x))||(!kd_env.Number.isFinite(kd_d.y)))||(!kd_env.Number.isFinite(kd_d.z)))||(!kd_env.Number.isFinite(kd_d.size)))||(!kd_env.Number.isFinite(kd_d.rot)))||(!kd_env.Number.isFinite(kd_d.opacity)))){
kd_frame.error="Invalid non-finite DECAL field";
return kd_frame;
}
kd_frame.decals.push(kd_d);
}
else if((kd_kind===kd_KIND_POSTFX)){
if((kd_len!==24)){
kd_frame.error=("Invalid POSTFX payload len="+kd_env.String(kd_len));
return kd_frame;
}
if((!kd_frame._postfx)){
kd_frame._postfx=({bloomThresh:0,bloomStrength:0,exposure:1,contrast:1,saturation:1,vignette:0,});
}
const kd_fx=kd_frame._postfx;
kd_fx.bloomThresh=kd_dv.getFloat32(kd_p,true);
kd_fx.bloomStrength=kd_dv.getFloat32((kd_p+4),true);
kd_fx.exposure=kd_dv.getFloat32((kd_p+8),true);
kd_fx.contrast=kd_dv.getFloat32((kd_p+12),true);
kd_fx.saturation=kd_dv.getFloat32((kd_p+16),true);
kd_fx.vignette=kd_dv.getFloat32((kd_p+20),true);
if(((((((!kd_env.Number.isFinite(kd_fx.bloomThresh))||(!kd_env.Number.isFinite(kd_fx.bloomStrength)))||(!kd_env.Number.isFinite(kd_fx.exposure)))||(!kd_env.Number.isFinite(kd_fx.contrast)))||(!kd_env.Number.isFinite(kd_fx.saturation)))||(!kd_env.Number.isFinite(kd_fx.vignette)))){
kd_frame.error="Invalid non-finite POSTFX field";
return kd_frame;
}
kd_frame.postfx=kd_fx;
}
else if((kd_kind===kd_KIND_MORPH)){
if((kd_len<12)){
kd_frame.error=("Invalid MORPH payload len="+kd_env.String(kd_len));
return kd_frame;
}
const kd_weightCount=kd_dv.getUint32((kd_p+8),true);
if(((kd_weightCount>kd_MORPH_MAX_WEIGHTS)||((kd_len-12)!==(kd_weightCount*4)))){
kd_frame.error=((("Invalid MORPH weightCount="+kd_env.String(kd_weightCount))+" len=")+kd_env.String(kd_len));
return kd_frame;
}
const kd_dissolve=kd_dv.getFloat32((kd_p+4),true);
if(!(kd_env.Number.isFinite(kd_dissolve))){
kd_frame.error="Invalid non-finite MORPH dissolve field";
return kd_frame;
}
if((!kd_frame._morphPool)){
kd_frame._morphPool=[];
}
const kd_mpPool=kd_frame._morphPool;
const kd_mpIdx=kd_frame.morphs.length;
if((!kd_mpPool[kd_mpIdx])){
kd_mpPool[kd_mpIdx]=({idHash:0,dissolve:0,weightCount:0,weights:new (kd_env.Float32Array)(kd_weightCount),});
}
const kd_mp=kd_mpPool[kd_mpIdx];
if((kd_mp.weights.length<kd_weightCount)){
kd_mp.weights=new (kd_env.Float32Array)(kd_weightCount);
}
{const $start=0,$end=kd_weightCount;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_j=$start;kd_j<$end;kd_j++){
const kd_val=kd_dv.getFloat32(((kd_p+12)+(kd_j*4)),true);
if(!(kd_env.Number.isFinite(kd_val))){
kd_frame.error=("Invalid non-finite MORPH weight at index="+kd_env.String(kd_j));
return kd_frame;
}
kd_mp.weights[kd_j]=kd_val;
}
}
kd_mp.idHash=kd_dv.getUint32(kd_p,true);
kd_mp.dissolve=kd_dissolve;
kd_mp.weightCount=kd_weightCount;
kd_frame.morphs.push(kd_mp);
}
else if((kd_kind===kd_KIND_ATMOSPHERE)){
if((kd_len!==kd_ATMOSPHERE_SIZE)){
kd_frame.error=("Invalid ATMOSPHERE payload len="+kd_env.String(kd_len));
return kd_frame;
}
if((!kd_frame._atmosphere)){
kd_frame._atmosphere=({ambientRgb:[0.14,0.17,0.24],envIntensity:0.78,fogRgb:[0.027,0.047,0.086],fogDensity:0.038,fogHeightFalloff:0,fogStart:0,});
}
const kd_atm=kd_frame._atmosphere;
kd_atm.ambientRgb[0]=kd_dv.getFloat32(kd_p,true);
kd_atm.ambientRgb[1]=kd_dv.getFloat32((kd_p+4),true);
kd_atm.ambientRgb[2]=kd_dv.getFloat32((kd_p+8),true);
kd_atm.envIntensity=kd_dv.getFloat32((kd_p+12),true);
kd_atm.fogRgb[0]=kd_dv.getFloat32((kd_p+16),true);
kd_atm.fogRgb[1]=kd_dv.getFloat32((kd_p+20),true);
kd_atm.fogRgb[2]=kd_dv.getFloat32((kd_p+24),true);
kd_atm.fogDensity=kd_dv.getFloat32((kd_p+28),true);
kd_atm.fogHeightFalloff=kd_dv.getFloat32((kd_p+32),true);
kd_atm.fogStart=kd_dv.getFloat32((kd_p+36),true);
if(((((((((((!kd_allFinite(kd_atm.ambientRgb))||(!kd_allFinite(kd_atm.fogRgb)))||(!kd_env.Number.isFinite(kd_atm.envIntensity)))||(kd_atm.envIntensity<0))||(!kd_env.Number.isFinite(kd_atm.fogDensity)))||(kd_atm.fogDensity<0))||(!kd_env.Number.isFinite(kd_atm.fogHeightFalloff)))||(kd_atm.fogHeightFalloff<0))||(!kd_env.Number.isFinite(kd_atm.fogStart)))||(kd_atm.fogStart<0))){
kd_frame.error="Invalid ATMOSPHERE parameters";
return kd_frame;
}
kd_frame.atmosphere=kd_atm;
}
else {
kd_frame.error=((("Unknown KST1 command kind="+kd_env.String(kd_kind))+" at op ")+kd_env.String(kd_i));
return kd_frame;
}
kd_off=(kd_p+kd_len);
}
}
if((kd_off!==kd_bytes.byteLength)){
kd_frame.error=((("KST1 length mismatch parsed="+kd_env.String(kd_off))+" total=")+kd_env.String(kd_bytes.byteLength));
}
return kd_frame;
}
