// Compiled from slides/browser/ink.kd. Rebuild with kuda run cmd/browser.
export {kd_MountInk as mountInk};
function kd_MountInk(kd_canvas){
if(((!kd_canvas)||(!(kd_canvas?.["getContext"])))){
return ({ok:false,});
}
const kd_ctx=kd_canvas.getContext("2d");
const kd_state=({active:false,drawing:false,color:"#f59e0b",width:3,});
const kd_clear=((kd_ignored)=>{
if(kd_ctx){
kd_ctx.clearRect(0,0,kd_canvas.width,kd_canvas.height);
}
}
);
const kd_setActive=((kd_enabled)=>{
kd_state.active=kd_enabled;
if((kd_canvas?.["style"])){
if(kd_enabled){
kd_canvas.style.pointerEvents="auto";
}
else {
kd_canvas.style.pointerEvents="none";
}
}
}
);
const kd_onDown=((kd_ev)=>{
if(((!kd_state.active)||(!kd_ctx))){
return ;
}
kd_state.drawing=true;
kd_ctx.strokeStyle=kd_state.color;
kd_ctx.lineWidth=kd_state.width;
kd_ctx.lineCap="round";
kd_ctx.beginPath();
return kd_ctx.moveTo(kd_ev.offsetX,kd_ev.offsetY);
}
);
const kd_onMove=((kd_ev)=>{
if(((!kd_state.drawing)||(!kd_ctx))){
return ;
}
kd_ctx.lineTo(kd_ev.offsetX,kd_ev.offsetY);
return kd_ctx.stroke();
}
);
const kd_onUp=((kd_ignored)=>{
kd_state.drawing=false;
}
);
kd_canvas.addEventListener("pointerdown",kd_onDown);
kd_canvas.addEventListener("pointermove",kd_onMove);
kd_canvas.addEventListener("pointerup",kd_onUp);
return ({ok:true,state:kd_state,clear:kd_clear,setActive:kd_setActive,});
}
