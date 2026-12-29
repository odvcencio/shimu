// Compiled from web/scene3d/browser/dispatch.kd. Rebuild with kuda run cmd/browser.
export {kd_Dispatch as computeGraphDispatch};
function kd_groups(kd_count,kd_tiled,kd_pixels){
const kd_env=globalThis;
const kd_math=kd_env.Math;
if(kd_tiled){
return kd_math.ceil((kd_math.max(1,kd_pixels)/kd_math.max(1,kd_count)));
}
if(((kd_env.Number.isInteger(kd_count)&&(kd_count>=1))&&(kd_count<=2147483647))){
return kd_count;
}
const kd_literal=new (kd_env.Int32Array)([kd_count]);
return kd_math.max(1,kd_literal[0]);
}
function kd_Dispatch(kd_pass,kd_width,kd_height){
let kd_counts=kd_pass.dispatch;
if((!kd_counts)){
kd_counts=[1,1,1];
}
let kd_tiled=kd_pass.tiled;
if((!kd_tiled)){
kd_tiled=[false,false,false];
}
const kd_x=kd_groups(kd_counts[0],kd_tiled[0],kd_width);
const kd_y=kd_groups(kd_counts[1],kd_tiled[1],kd_height);
return [kd_x,kd_y,kd_groups(kd_counts[2],false,1)];
}
