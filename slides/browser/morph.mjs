// Compiled from slides/browser/morph.kd. Rebuild with kuda run cmd/browser.
export {kd_CaptureRects as captureRects};
export {kd_PlayFlip as playFlip};
function kd_CaptureRects(kd_root){
const kd_out=({});
if(((!kd_root)||(!(kd_root?.["querySelectorAll"])))){
return kd_out;
}
const kd_nodes=kd_root.querySelectorAll("[data-morph-id]");
{const $start=0,$end=kd_nodes.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_id=kd_nodes[kd_i].getAttribute("data-morph-id");
if((kd_id&&(kd_id.length>0))){
const kd_r=kd_nodes[kd_i].getBoundingClientRect();
kd_out[kd_id]=({x:kd_r.left,y:kd_r.top,w:kd_r.width,h:kd_r.height,});
}
}
}
return kd_out;
}
function kd_PlayFlip(kd_root,kd_before,kd_durationMs){
if((((!kd_root)||(!kd_before))||(!(kd_root?.["querySelectorAll"])))){
return 0;
}
const kd_nodes=kd_root.querySelectorAll("[data-morph-id]");
let kd_count=0;
{const $start=0,$end=kd_nodes.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_el=kd_nodes[kd_i];
const kd_id=kd_el.getAttribute("data-morph-id");
if((!kd_id)){
continue;
}
const kd_prev=kd_before[kd_id];
if((!kd_prev)){
continue;
}
const kd_next=kd_el.getBoundingClientRect();
const kd_dx=(kd_prev.x-kd_next.left);
const kd_dy=(kd_prev.y-kd_next.top);
let kd_sx=1;
let kd_sy=1;
if((kd_next.width>0.5)){
kd_sx=(kd_prev.w/kd_next.width);
}
if((kd_next.height>0.5)){
kd_sy=(kd_prev.h/kd_next.height);
}
if((kd_el?.["animate"])){
const kd_startTf=(((((((("translate("+kd_dx)+"px,")+kd_dy)+"px) scale(")+kd_sx)+",")+kd_sy)+")");
const kd_frames=[({transform:kd_startTf,}),({transform:"none",})];
kd_el.animate(kd_frames,({duration:kd_durationMs,easing:"cubic-bezier(0.22,1,0.36,1)",}));
kd_count=(kd_count+1);
}
}
}
return kd_count;
}
