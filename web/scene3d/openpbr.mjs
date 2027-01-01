// Compiled from web/scene3d/browser/openpbr.kd. Rebuild with kuda run cmd/browser.
export {kd_Parse as parseOpenPBR};
export {kd_Packed as packedOpenPBR};
export {kd_Load as loadOpenPBR};
export {kd_Scene as sceneOpenPBR};
function kd_check(kd_ok,kd_message){
if((!kd_ok)){
((e)=>{throw e})(new (globalThis.Error)(("OpenPBR: "+kd_message)));
}
}
function kd_propertyType(kd_key){
if((kd_key==="geometry_thin_walled")){
return "boolean";
}
if((kd_key==="geometry_normal")){
return "vector3";
}
const kd_colors=["base_color","specular_color","transmission_color","transmission_scatter","subsurface_color","subsurface_radius_scale","coat_color","fuzz_color","emission_color"];
if(kd_colors.includes(kd_key)){
return "color3";
}
const kd_scalars=["base_weight","base_diffuse_roughness","base_metalness","specular_weight","specular_roughness","specular_roughness_anisotropy","specular_ior","transmission_weight","transmission_depth","transmission_scatter_anisotropy","transmission_dispersion_scale","transmission_dispersion_abbe_number","subsurface_weight","subsurface_radius","subsurface_scatter_anisotropy","coat_weight","coat_roughness","coat_roughness_anisotropy","coat_ior","coat_darkening","fuzz_weight","fuzz_roughness","thin_film_weight","thin_film_thickness","thin_film_ior","emission_luminance","geometry_opacity"];
kd_check(kd_scalars.includes(kd_key),("unknown input "+kd_key));
return "float";
}
function kd_scalar(kd_key,kd_value,kd_xml){
const kd_env=globalThis;
let kd_n=kd_value;
if(kd_xml){
const kd_raw=kd_value.trim();
kd_check(new (kd_env.RegExp)("^[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?$").test(kd_raw),("invalid number for "+kd_key));
kd_n=kd_env.Number(kd_raw);
}
kd_check((kd_env.Number.isFinite(kd_n)&&kd_env.Number.isFinite(kd_env.Math.fround(kd_n))),("expected finite "+kd_key));
if(kd_key.endsWith("_anisotropy")){
kd_check(((kd_n>=(-1))&&(kd_n<=1)),"invalid anisotropy");
}
else {
kd_check((kd_n>=0),("negative "+kd_key));
if(((((kd_key.endsWith("_weight")||kd_key.endsWith("_roughness"))||(kd_key==="geometry_opacity"))||(kd_key==="base_metalness"))||(kd_key==="coat_darkening"))){
kd_check((kd_n<=1),("expected unit interval for "+kd_key));
}
if((kd_key.endsWith("_ior")||(kd_key==="transmission_dispersion_abbe_number"))){
kd_check((kd_n>0),("expected positive "+kd_key));
}
}
return kd_n;
}
function kd_literal(kd_key,kd_value,kd_xml){
const kd_kind=kd_propertyType(kd_key);
if((kd_kind==="boolean")){
if(kd_xml){
kd_check(((kd_value==="true")||(kd_value==="false")),"invalid boolean");
return (kd_value==="true");
}
kd_check(((typeof kd_value)==="boolean"),"expected a boolean");
return kd_value;
}
if((kd_kind==="color3")){
const kd_c=(kd_xml?kd_value.split(","):kd_value);
kd_check((globalThis.Array.isArray(kd_c)&&(kd_c.length===3)),("expected three components for "+kd_key));
return [kd_scalar(kd_key,kd_c[0],kd_xml),kd_scalar(kd_key,kd_c[1],kd_xml),kd_scalar(kd_key,kd_c[2],kd_xml)];
}
kd_check((kd_kind==="float"),"geometry_normal requires a normalmap node");
return kd_scalar(kd_key,kd_value,kd_xml);
}
function kd_element(kd_node,kd_allowed){
kd_check((!kd_node.namespaceURI),"namespaces are unsupported");
for(const kd_attr of kd_node.attributes){
kd_check(kd_allowed.includes(kd_attr.name),("unsupported attribute "+kd_attr.name));
}
for(const kd_item of kd_node.childNodes){
kd_check((((kd_item.nodeType===1)||(kd_item.nodeType===8))||(((kd_item.nodeType===3)&&(kd_item.data.trim()==="")))),("unexpected content in "+kd_node.tagName));
}
}
function kd_pin(kd_input){
kd_element(kd_input,["name","type","value","nodename"]);
const kd_key=kd_input.getAttribute("name");
kd_check(((((kd_input.tagName==="input")&&(kd_input.children.length===0))&&kd_key)&&(kd_input.hasAttribute("value")!==kd_input.hasAttribute("nodename"))),"expected one literal or connected input");
return kd_key;
}
function kd_single(kd_node,kd_key,kd_kind,kd_attr){
const kd_input=kd_node.firstElementChild;
kd_check(((((kd_node.children.length===1)&&(kd_pin(kd_input)===kd_key))&&(kd_input.getAttribute("type")===kd_kind))&&kd_input.getAttribute(kd_attr)),((("expected "+kd_key)+" on ")+kd_node.tagName));
return kd_input.getAttribute(kd_attr);
}
function kd_take(kd_nodes,kd_name,kd_tag,kd_kind){
const kd_node=kd_nodes.get(kd_name);
kd_check(((kd_node&&(kd_node.tagName===kd_tag))&&(kd_node.getAttribute("type")===kd_kind)),("missing or mistyped "+kd_name));
kd_nodes.delete(kd_name);
return kd_node;
}
function kd_imageFile(kd_nodes,kd_name,kd_kind){
const kd_node=kd_take(kd_nodes,kd_name,"image",kd_kind);
const kd_space=((kd_kind==="color3")?"srgb_texture":"raw");
kd_check((kd_node.getAttribute("colorspace")===kd_space),((("expected "+kd_space)+" for ")+kd_name));
const kd_path=kd_single(kd_node,"file","filename","value");
const kd_unsafe=new (globalThis.RegExp)("[/\\\\:?#%\\x00-\\x1f\\x7f]");
kd_check((((((kd_path.length<=255)&&(kd_path.trim()===kd_path))&&(kd_path!=="."))&&(kd_path!==".."))&&(!kd_unsafe.test(kd_path))),"expected a sibling filename");
return kd_path;
}
function kd_Parse(kd_xml){
const kd_env=globalThis;
kd_check(((((typeof kd_xml)==="string")&&(kd_xml.length<=262144))&&(!new (kd_env.RegExp)("\x3c!(?!--)|\x3c[?](?!xml\\s)").test(kd_xml))),"unsafe or oversized XML");
const kd_doc=new (kd_env.DOMParser)().parseFromString(kd_xml,"application/xml");
const kd_root=kd_doc.documentElement;
kd_check(((((kd_root&&(kd_root.tagName==="materialx"))&&(kd_root.getAttribute("version")==="1.39"))&&(!kd_doc.doctype))&&(!kd_doc.querySelector("parsererror"))),"expected MaterialX 1.39");
kd_element(kd_root,["version"]);
kd_check((kd_root.children.length<=9),"too many nodes");
const kd_nodes=new (kd_env.Map)();
const kd_identifier=new (kd_env.RegExp)("^[A-Za-z_][A-Za-z_0-9]*$");
let kd_material=null;
for(const kd_node of kd_root.children){
const kd_id=kd_node.getAttribute("name");
kd_check((((kd_id&&(kd_id.length<=320))&&kd_identifier.test(kd_id))&&(!kd_nodes.has(kd_id))),"invalid or duplicate node name");
const kd_attrs=["name","type"];
if((kd_node.tagName==="surfacematerial")){
kd_check(((!kd_material)&&(kd_node.getAttribute("type")==="material")),"expected one material");
kd_material=kd_node;
kd_attrs.push("uiname");
}
else if((kd_node.tagName==="image")){
kd_attrs.push("colorspace");
}
kd_element(kd_node,kd_attrs);
kd_nodes.set(kd_id,kd_node);
}
kd_check(kd_material,"missing surfacematerial");
const kd_name=kd_material.getAttribute("name");
kd_nodes.delete(kd_name);
const kd_shader=kd_single(kd_material,"surfaceshader","surfaceshader","nodename");
const kd_surface=kd_take(kd_nodes,kd_shader,"open_pbr_surface","surfaceshader");
const kd_values=({});
const kd_images=({});
for(const kd_input of kd_surface.children){
const kd_key=kd_pin(kd_input);
const kd_kind=kd_propertyType(kd_key);
kd_check((((kd_input.getAttribute("type")===kd_kind)&&(!kd_env.Object.hasOwn(kd_values,kd_key)))&&(!kd_env.Object.hasOwn(kd_images,kd_key))),("duplicate or mistyped "+kd_key));
if(kd_input.hasAttribute("value")){
kd_values[kd_key]=kd_literal(kd_key,kd_input.getAttribute("value"),true);
}
else {
let kd_link=kd_input.getAttribute("nodename");
if((kd_key==="geometry_normal")){
kd_link=kd_single(kd_take(kd_nodes,kd_link,"normalmap","vector3"),"in","vector3","nodename");
}
else {
kd_check((((kd_key==="base_color")||(kd_key==="specular_roughness"))||(kd_key==="base_metalness")),("unsupported image input "+kd_key));
}
kd_images[kd_key]=kd_imageFile(kd_nodes,kd_link,kd_kind);
}
}
for(const kd_key of ["occlusion","height"]){
const kd_id=((("TX_"+kd_name)+"_")+kd_key);
if(kd_nodes.has(kd_id)){
kd_images[kd_key]=kd_imageFile(kd_nodes,kd_id,"float");
}
}
kd_check((kd_nodes.size===0),"unused or unsupported node");
if((!kd_images.base_color)){
kd_values.base_color=(kd_values.base_color??[0.8,0.8,0.8]);
}
if((!kd_images.specular_roughness)){
kd_values.specular_roughness=(kd_values.specular_roughness??0.3);
}
if((!kd_images.base_metalness)){
kd_values.base_metalness=(kd_values.base_metalness??0);
}
return ({name:kd_name,openPBR:kd_values,images:kd_images,});
}
function kd_area(kd_width,kd_height){
const kd_env=globalThis;
kd_check((((((kd_env.Number.isInteger(kd_width)&&kd_env.Number.isInteger(kd_height))&&(kd_width>0))&&(kd_height>0))&&(kd_env.Math.max(kd_width,kd_height)<=8192))&&((kd_width*kd_height)<=16777216)),"invalid texture dimensions");
return (kd_width*kd_height);
}
function kd_rgba(kd_data,kd_n){
const kd_env=globalThis;
kd_check(((kd_env.ArrayBuffer.isView(kd_data)&&(((kd_data.constructor===kd_env.Uint8Array)||(kd_data.constructor===kd_env.Uint8ClampedArray))))&&(kd_data.length===(kd_n*4))),"expected tightly packed RGBA8");
}
function kd_Packed(kd_width,kd_height,kd_pixels,kd_materials,kd_openPBR){
const kd_n=kd_area(kd_width,kd_height);
kd_rgba(kd_pixels,kd_n);
kd_rgba(kd_materials,kd_n);
const kd_env=globalThis;
const kd_values=(kd_openPBR??({}));
kd_check((((typeof kd_values)==="object")&&(((kd_env.Object.getPrototypeOf(kd_values)===kd_env.Object.prototype)||(kd_env.Object.getPrototypeOf(kd_values)===null)))),"expected an OpenPBR property object");
for(const kd_key of kd_env.Object.keys(kd_values)){
kd_literal(kd_key,kd_values[kd_key],false);
}
return ({width:kd_width,height:kd_height,pixels:kd_pixels,materials:kd_materials,openPBR:kd_values,ao:null,heightMap:null,});
}
async function kd_imageBytes(kd_blob){
const kd_env=globalThis;
kd_check((((kd_blob&&kd_env.Blob.prototype.isPrototypeOf(kd_blob))&&(kd_blob.size>=33))&&(kd_blob.size<=67108864)),"expected a PNG blob");
const kd_head=new (kd_env.DataView)((await kd_blob.slice(0,25).arrayBuffer()));
kd_check(((((kd_head.getUint32(0)===0x89504e47)&&(kd_head.getUint32(4)===0x0d0a1a0a))&&(kd_head.getUint32(8)===13))&&(kd_head.getUint32(12)===0x49484452)),"expected a PNG header");
kd_check((kd_head.getUint8(24)===8),"expected 8-bit PNG channels");
const kd_w=kd_head.getUint32(16);
const kd_h=kd_head.getUint32(20);
kd_area(kd_w,kd_h);
kd_check((kd_env.VideoFrame&&kd_env.createImageBitmap),"PNG loading requires VideoFrame and createImageBitmap");
const kd_bitmap=(await kd_env.createImageBitmap(kd_blob,({colorSpaceConversion:"none",premultiplyAlpha:"none",})));
try{
kd_check(((kd_bitmap.width===kd_w)&&(kd_bitmap.height===kd_h)),"unexpected PNG orientation or size");
const kd_frame=new (kd_env.VideoFrame)(kd_bitmap,({timestamp:0,}));
try{
const kd_fmt=kd_frame.format;
kd_check(((((kd_fmt==="RGBA")||(kd_fmt==="RGBX"))||(kd_fmt==="BGRA"))||(kd_fmt==="BGRX")),"expected RGB image data");
const kd_data=new (kd_env.Uint8Array)(((kd_w*kd_h)*4));
const kd_layout=(await kd_frame.copyTo(kd_data));
kd_check((((kd_layout.length===1)&&(kd_layout[0].offset===0))&&(kd_layout[0].stride===(4*kd_w))),"unexpected pixel layout");
const kd_red=((kd_fmt[0]==="B")?2:0);
return ({width:kd_w,height:kd_h,data:kd_data,red:kd_red,});
}finally{kd_frame.close();}
}finally{kd_bitmap.close();}
}
function kd_srgb(kd_c){
if((kd_c<=0.0031308)){
return ((255*12.92)*kd_c);
}
return (255*(((1.055*globalThis.Math.pow(kd_c,(1/2.4)))-0.055)));
}
function kd_plane(kd_n,kd_pixel){
const kd_env=globalThis;
const kd_sample=new (kd_env.Uint8ClampedArray)(kd_pixel);
const kd_data=new (kd_env.Uint32Array)(kd_n);
kd_data.fill(new (kd_env.Uint32Array)(kd_sample.buffer)[0]);
return new (kd_env.Uint8Array)(kd_data.buffer);
}
function kd_blank(kd_graph,kd_width,kd_height){
const kd_v=kd_graph.openPBR;
const kd_n=(kd_width*kd_height);
const kd_c=(kd_v.base_color??[1,1,1]);
const kd_pixels=kd_plane(kd_n,[kd_srgb(kd_c[0]),kd_srgb(kd_c[1]),kd_srgb(kd_c[2]),255]);
const kd_materials=kd_plane(kd_n,[128,128,(255*((kd_v.specular_roughness??0.3))),(255*((kd_v.base_metalness??0)))]);
const kd_layer=kd_Packed(kd_width,kd_height,kd_pixels,kd_materials,kd_v);
kd_layer.name=kd_graph.name;
return kd_layer;
}
function kd_applyImage(kd_layer,kd_key,kd_image){
kd_check(((kd_layer.width===kd_image.width)&&(kd_layer.height===kd_image.height)),"texture dimensions differ");
const kd_src=kd_image.data;
const kd_red=kd_image.red;
const kd_n=(kd_layer.width*kd_layer.height);
if(((kd_key==="occlusion")||(kd_key==="height"))){
const kd_bytes=new (globalThis.Uint8Array)(kd_n);
{const $start=0,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_bytes[kd_i]=kd_src[((4*kd_i)+kd_red)];
}
}
if((kd_key==="occlusion")){
kd_layer.ao=kd_bytes;
}
else {
kd_layer.heightMap=kd_bytes;
}
return ;
}
const kd_target=((kd_key==="base_color")?kd_layer.pixels:kd_layer.materials);
const kd_offset=((kd_key==="specular_roughness")?2:3);
{const $start=0,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_k=(4*kd_i);
if(((kd_key==="base_color")||(kd_key==="geometry_normal"))){
kd_target[kd_k]=kd_src[(kd_k+kd_red)];
kd_target[(kd_k+1)]=kd_src[(kd_k+1)];
if((kd_key==="base_color")){
kd_target[(kd_k+2)]=kd_src[((kd_k+2)-kd_red)];
}
}
else {
kd_target[(kd_k+kd_offset)]=kd_src[(kd_k+kd_red)];
}
}
}
}
async function kd_Load(kd_xml,kd_files){
const kd_env=globalThis;
const kd_graph=kd_Parse(kd_xml);
let kd_layer=null;
for(const kd_key of kd_env.Object.keys(kd_graph.images)){
const kd_file=kd_graph.images[kd_key];
kd_check(kd_files,("missing "+kd_file));
let kd_blob=null;
if(kd_env.Map.prototype.isPrototypeOf(kd_files)){
kd_blob=kd_files.get(kd_file);
}
else if(kd_env.Object.hasOwn(kd_files,kd_file)){
kd_blob=kd_files[kd_file];
}
kd_check(kd_blob,("missing "+kd_file));
const kd_image=(await kd_imageBytes(kd_blob));
if((!kd_layer)){
kd_layer=kd_blank(kd_graph,kd_image.width,kd_image.height);
}
kd_applyImage(kd_layer,kd_key,kd_image);
}
return (kd_layer??kd_blank(kd_graph,1,1));
}
function kd_Scene(kd_layers){
const kd_env=globalThis;
kd_check(((kd_env.Array.isArray(kd_layers)&&(kd_layers.length>0))&&kd_layers[0]),"expected at least one layer");
const kd_side=kd_layers[0].width;
const kd_bytes=(4*kd_area(kd_side,kd_side));
const kd_count=kd_layers.length;
kd_check(((kd_count<=2048)&&((kd_count*kd_bytes)<=268435456)),"texture array too large");
const kd_props=[];
for(const kd_item of kd_layers){
kd_check(((kd_item&&(kd_item.width===kd_side))&&(kd_item.height===kd_side)),"expected equal square layers");
const kd_checked=kd_Packed(kd_side,kd_side,kd_item.pixels,kd_item.materials,kd_item.openPBR);
kd_props.push(kd_checked.openPBR);
}
let kd_pixels=kd_layers[0].pixels;
let kd_materials=kd_layers[0].materials;
if((kd_count>1)){
kd_pixels=new (kd_env.Uint8Array)((kd_count*kd_bytes));
kd_materials=new (kd_env.Uint8Array)((kd_count*kd_bytes));
{const $start=0,$end=kd_count;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
kd_pixels.set(kd_layers[kd_i].pixels,(kd_i*kd_bytes));
kd_materials.set(kd_layers[kd_i].materials,(kd_i*kd_bytes));
}
}
}
return ({textureSide:kd_side,layers:kd_count,pixels:kd_pixels,materials:kd_materials,openPBR:kd_props,});
}
