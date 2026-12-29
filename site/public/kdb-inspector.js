// Compiled from site/browser/inspector.kd. Rebuild with kuda run cmd/browser.
import * as kd_kdb from "./_shimu/kdb/kdb.js";
function kd_show(kd_key,kd_value){
globalThis.document.getElementById(("kdb-"+kd_key)).textContent=kd_value;
}
function kd_hex(kd_n,kd_size){
return kd_n.toString(16).padStart(kd_size,"0");
}
function kd_ready(kd_module){
const kd_env=globalThis;
const kd_doc=kd_env.document;
const kd_api=kd_module.instance.exports;
kd_show("imports",kd_env.WebAssembly.Module.imports(kd_module.module).length);
const kd_names=" TEXT ATTR PROP CLASS STYLE HTML REMOVE APPEND_TEXT SIGNAL MORPH_LIST".split(" ");
const kd_node=kd_doc.querySelector("[data-kdb=removable]");
const kd_anchor=kd_doc.createComment("removable");
kd_node.before(kd_anchor);
const kd_box=kd_doc.querySelector("[data-kdb=htmlbox]");
const kd_original=kd_box.cloneNode(true);
const kd_run=((kd_action)=>{
if((kd_action===0)){
kd_anchor.after(kd_node);
kd_env.Reflect.apply(kd_box.replaceChildren,kd_box,kd_original.cloneNode(true).childNodes);
}
const kd_frame=kd_api.kdb_packet(kd_action);
const kd_bytes=new (kd_env.Uint8Array)(kd_api.memory.buffer,kd_frame[0],kd_frame[1]);
const kd_ops=[];
const kd_result=kd_kdb.applyKdb(kd_bytes,kd_doc,({sanitize:((kd_html)=>{
if(((kd_html==="\x3cstrong>Andromeda\x3c/strong> &middot; \x3cem>zeta\x3c/em>")||(kd_html==="\x3cstrong>Shimu\x3c/strong> &middot; \x3cem>0-import WASM\x3c/em>"))){
return kd_html;
}
return "";
}
),onSignal:((kd_id,kd_key,kd_value,kd_el)=>{
kd_el.textContent=kd_value;
}
),onOp:((kd_op,kd_id,kd_key,kd_value)=>{
return kd_ops.push(((((((kd_names[kd_op]+" #")+kd_hex(kd_id,8))+" ")+kd_key)+"=")+kd_env.JSON.stringify(kd_value)));
}
),}));
if(!(kd_result)){
((e)=>{throw e})(new (kd_env.Error)("Invalid KDB frame"));
}
kd_show("bytes",(kd_bytes.length+" B"));
kd_show("ops",kd_ops.length);
let kd_rev=kd_result.rev;
if((kd_rev===null)){
kd_rev="none";
}
kd_show("rev",kd_rev);
kd_show("hex",kd_env.Array.from(kd_bytes,((kd_byte)=>{
return kd_hex(kd_byte,2);
}
)).join(" "));
return kd_show("log-ops",kd_ops.join("\n"));
}
);
kd_doc.querySelectorAll("[data-kdb-act]").forEach(((kd_button)=>{
return kd_button.addEventListener("click",((kd_event)=>{
return kd_run(kd_env.Number(kd_button.dataset.kdbAct));
}
));
}
));
kd_run(0);
}
function kd_main(){
const kd_env=globalThis;
kd_env.fetch("/kdb_demo.wasm?v=4").then(((kd_resp)=>{
return kd_resp.arrayBuffer();
}
)).then(((kd_data)=>{
return kd_env.WebAssembly.instantiate(kd_data);
}
)).then(kd_ready);
}
kd_main();
