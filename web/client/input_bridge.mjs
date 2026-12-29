// Compiled from web/client/browser/input_bridge.kd. Rebuild with kuda run cmd/browser.
export {kd_DIR_LEFT as DIR_LEFT};
export {kd_DIR_RIGHT as DIR_RIGHT};
export {kd_DIR_UP as DIR_UP};
export {kd_DIR_DOWN as DIR_DOWN};
export {kd_ResolveSOCD as resolveSOCD};
export {kd_SampleGamepadAxes as sampleGamepadAxes};
export {kd_CreateInputBridge as createInputBridge};
const kd_DIR_LEFT=1;
const kd_DIR_RIGHT=2;
const kd_DIR_UP=4;
const kd_DIR_DOWN=8;
const kd_DEFAULT_BINDINGS=globalThis.Object.freeze(({KeyA:kd_DIR_LEFT,ArrowLeft:kd_DIR_LEFT,KeyD:kd_DIR_RIGHT,ArrowRight:kd_DIR_RIGHT,KeyW:kd_DIR_UP,ArrowUp:kd_DIR_UP,KeyS:kd_DIR_DOWN,ArrowDown:kd_DIR_DOWN,}));
const kd_DEFAULT_SOCD=globalThis.Object.freeze(({left:kd_DIR_LEFT,right:kd_DIR_RIGHT,up:kd_DIR_UP,down:kd_DIR_DOWN,horizontal:"neutral",vertical:"neutral",}));
function kd_ResolveSOCD(kd_bits,kd_givenOptions){
const kd_options=((kd_givenOptions===(void 0))?({}):kd_givenOptions);
const kd_left=(kd_options.left??kd_DIR_LEFT);
const kd_right=(kd_options.right??kd_DIR_RIGHT);
const kd_up=(kd_options.up??kd_DIR_UP);
const kd_down=(kd_options.down??kd_DIR_DOWN);
const kd_horizontal=(kd_options.horizontal??"neutral");
const kd_vertical=(kd_options.vertical??"neutral");
let kd_out=(kd_bits|0);
if(((kd_out&kd_left)&&(kd_out&kd_right))){
if((kd_horizontal==="left")){
kd_out&=(~kd_right);
}
else if((kd_horizontal==="right")){
kd_out&=(~kd_left);
}
else {
kd_out&=(~((kd_left|kd_right)));
}
}
if(((kd_out&kd_up)&&(kd_out&kd_down))){
if((kd_vertical==="up")){
kd_out&=(~kd_down);
}
else if((kd_vertical==="down")){
kd_out&=(~kd_up);
}
else {
kd_out&=(~((kd_up|kd_down)));
}
}
return (kd_out>>>0);
}
function kd_buttonPressed(kd_btn,kd_threshold){
const kd_env=globalThis;
if(((typeof kd_btn)==="number")){
return (kd_btn>=kd_threshold);
}
if(!(kd_btn)){
return false;
}
if(((typeof kd_btn.value)==="number")){
return (kd_btn.value>=kd_threshold);
}
return kd_env.Boolean(kd_btn.pressed);
}
function kd_rescaleDeadzone(kd_value,kd_deadzone){
const kd_env=globalThis;
const kd_v=(kd_env.Number.isFinite(kd_value)?kd_value:0);
const kd_abs=kd_env.Math.abs(kd_v);
if((kd_abs<=kd_deadzone)){
return 0;
}
const kd_clamped=kd_env.Math.min(1,(((kd_abs-kd_deadzone))/((1-kd_deadzone))));
return ((kd_v<0)?(-kd_clamped):kd_clamped);
}
function kd_SampleGamepadAxes(kd_pad,kd_givenOptions){
const kd_env=globalThis;
const kd_options=((kd_givenOptions===(void 0))?({}):kd_givenOptions);
if(!(kd_pad)){
return ({left:false,right:false,up:false,down:false,x:0,y:0,});
}
const kd_deadzone=kd_env.Math.max(0,kd_env.Math.min(0.95,(kd_options.deadzone??0.25)));
const kd_threshold=(kd_options.buttonThreshold??0.5);
const kd_xAxis=(kd_options.xAxis??0);
const kd_yAxis=(kd_options.yAxis??1);
const kd_dpadUp=(kd_options.dpadUp??12);
const kd_dpadDown=(kd_options.dpadDown??13);
const kd_dpadLeft=(kd_options.dpadLeft??14);
const kd_dpadRight=(kd_options.dpadRight??15);
const kd_axes=(kd_pad.axes||[]);
const kd_rawX=(kd_env.Number.isFinite(kd_axes[kd_xAxis])?kd_axes[kd_xAxis]:0);
const kd_rawY=(kd_env.Number.isFinite(kd_axes[kd_yAxis])?kd_axes[kd_yAxis]:0);
const kd_mag=kd_env.Math.hypot(kd_rawX,kd_rawY);
let kd_x=0;
let kd_y=0;
if((kd_mag>kd_deadzone)){
const kd_scale=(kd_env.Math.min(1,(((kd_mag-kd_deadzone))/((1-kd_deadzone))))/kd_mag);
kd_x=kd_env.Math.max((-1),kd_env.Math.min(1,(kd_rawX*kd_scale)));
kd_y=kd_env.Math.max((-1),kd_env.Math.min(1,(kd_rawY*kd_scale)));
}
else if((kd_mag===0)){
kd_x=0;
kd_y=0;
}
const kd_ax=kd_rescaleDeadzone(kd_rawX,kd_deadzone);
const kd_ay=kd_rescaleDeadzone(kd_rawY,kd_deadzone);
if((kd_env.Math.abs(kd_x)<(kd_env.Math.abs(kd_ax)*0.5))){
kd_x=kd_ax;
}
if((kd_env.Math.abs(kd_y)<(kd_env.Math.abs(kd_ay)*0.5))){
kd_y=kd_ay;
}
const kd_buttons=(kd_pad.buttons||[]);
const kd_axisThreshold=(kd_options.axisDirectionThreshold??0.35);
const kd_left=((kd_x<=(-kd_axisThreshold))||kd_buttonPressed(kd_buttons[kd_dpadLeft],kd_threshold));
const kd_right=((kd_x>=kd_axisThreshold)||kd_buttonPressed(kd_buttons[kd_dpadRight],kd_threshold));
const kd_up=((kd_y<=(-kd_axisThreshold))||kd_buttonPressed(kd_buttons[kd_dpadUp],kd_threshold));
const kd_down=((kd_y>=kd_axisThreshold)||kd_buttonPressed(kd_buttons[kd_dpadDown],kd_threshold));
return ({left:kd_left,right:kd_right,up:kd_up,down:kd_down,x:kd_x,y:kd_y,});
}
function kd_CreateInputBridge(kd_givenOptions){
const kd_env=globalThis;
const kd_options=((kd_givenOptions===(void 0))?({}):kd_givenOptions);
const kd_target=((kd_options.target===(void 0))?(kd_env.window||null):kd_options.target);
const kd_doc=((kd_options.doc===(void 0))?(kd_env.document||null):kd_options.doc);
const kd_gamepadProvider=((kd_options.gamepadProvider===(void 0))?(((kd_ignored)=>{
return ((kd_env.navigator?.["getGamepads"]?.())||[]);
}
)):kd_options.gamepadProvider);
const kd_bindings=((kd_options.bindings===(void 0))?kd_DEFAULT_BINDINGS:kd_options.bindings);
const kd_gamepadButtons=((kd_options.gamepadButtons===(void 0))?({}):kd_options.gamepadButtons);
const kd_gamepadDirs=((kd_options.gamepadDirs===(void 0))?kd_DEFAULT_SOCD:kd_options.gamepadDirs);
const kd_gamepadIndex=(kd_options.gamepadIndex??null);
const kd_deadzone=((kd_options.deadzone===(void 0))?0.25:kd_options.deadzone);
const kd_buttonThreshold=((kd_options.buttonThreshold===(void 0))?0.5:kd_options.buttonThreshold);
const kd_axisDirectionThreshold=((kd_options.axisDirectionThreshold===(void 0))?0.35:kd_options.axisDirectionThreshold);
const kd_socd=((kd_options.socd===(void 0))?kd_DEFAULT_SOCD:kd_options.socd);
const kd_preventDefaultCodes=(kd_options.preventDefaultCodes??null);
const kd_now=((kd_options.now===(void 0))?(((kd_ignored)=>{
return ((kd_env.performance?.["now"]?.())??kd_env.Date.now());
}
)):kd_options.now);
const kd_preventSet=(kd_preventDefaultCodes?new (kd_env.Set)(kd_preventDefaultCodes):null);
const kd_abort=new (kd_env.AbortController)();
const kd_signal=kd_abort.signal;
const kd_heldKeys=new (kd_env.Set)();
const kd_padButtonEntries=kd_env.Object.entries(kd_gamepadButtons).map(((kd_entry)=>{
const kd_idx=kd_entry[0];
const kd_mask=kd_entry[1];
return [kd_env.Number(kd_idx),(kd_mask|0)];
}
));
let kd_disposed=false;
let kd_currentMask=0;
let kd_prevMask=0;
let kd_latchedMask=0;
let kd_suppressedUntilMs=0;
let kd_ignoredPadMask=0;
const kd_computeKeyMask=((kd_ignored)=>{
let kd_m=0;
for(const kd_code of kd_heldKeys){
const kd_bit=kd_bindings[kd_code];
if((kd_bit!==(void 0))){
kd_m|=kd_bit;
}
}
return (kd_m>>>0);
}
);
const kd_pickGamepad=((kd_ignored)=>{
const kd_pads=((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_attempt)=>{
return kd_gamepadProvider();
}
),((kd_err)=>{
return null;
}
));
if(!(kd_pads)){
return null;
}
if((((typeof kd_gamepadIndex)==="number")&&(kd_gamepadIndex>=0))){
const kd_p=kd_pads[kd_gamepadIndex];
return ((kd_p&&(kd_p.connected!==false))?kd_p:null);
}
{const $start=0,$end=kd_pads.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_p=kd_pads[kd_i];
if((kd_p&&(kd_p.connected!==false))){
return kd_p;
}
}
}
return null;
}
);
const kd_samplePadRaw=((kd_ignored)=>{
const kd_pad=kd_pickGamepad();
if(!(kd_pad)){
return ({mask:0,x:0,y:0,connected:false,});
}
const kd_dir=kd_SampleGamepadAxes(kd_pad,({deadzone:kd_deadzone,buttonThreshold:kd_buttonThreshold,axisDirectionThreshold:kd_axisDirectionThreshold,}));
let kd_mask=0;
if(kd_dir.left){
kd_mask|=(kd_gamepadDirs.left??kd_DIR_LEFT);
}
if(kd_dir.right){
kd_mask|=(kd_gamepadDirs.right??kd_DIR_RIGHT);
}
if(kd_dir.up){
kd_mask|=(kd_gamepadDirs.up??kd_DIR_UP);
}
if(kd_dir.down){
kd_mask|=(kd_gamepadDirs.down??kd_DIR_DOWN);
}
const kd_buttons=(kd_pad.buttons||[]);
{const $start=0,$end=kd_padButtonEntries.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_pair=kd_padButtonEntries[kd_i];
const kd_btnIdx=kd_pair[0];
const kd_bit=kd_pair[1];
if(kd_buttonPressed(kd_buttons[kd_btnIdx],kd_buttonThreshold)){
kd_mask|=kd_bit;
}
}
}
return ({mask:(kd_mask>>>0),x:kd_dir.x,y:kd_dir.y,connected:true,});
}
);
const kd_clear=((kd_ignored)=>{
kd_heldKeys.clear();
kd_currentMask=0;
kd_prevMask=0;
kd_latchedMask=0;
}
);
const kd_suppressAfterPause=((kd_givenDurationMs)=>{
const kd_durationMs=((kd_givenDurationMs===(void 0))?0:kd_givenDurationMs);
if(kd_disposed){
return ;
}
kd_heldKeys.clear();
kd_latchedMask=0;
kd_prevMask=0;
kd_currentMask=0;
kd_ignoredPadMask=kd_samplePadRaw().mask;
const kd_dur=((kd_env.Number.isFinite(kd_durationMs)&&(kd_durationMs>0))?kd_durationMs:0);
kd_suppressedUntilMs=((kd_dur>0)?(kd_now()+kd_dur):0);
}
);
const kd_onKeyDown=((kd_e)=>{
if((kd_disposed||(!(kd_e?.["code"])))){
return ;
}
if((kd_preventSet?.["has"]?.(kd_e.code))){
(kd_e?.["preventDefault"]?.());
}
if((((kd_doc?.["hidden"])||(kd_bindings[kd_e.code]===(void 0)))||(kd_e.repeat&&(!kd_heldKeys.has(kd_e.code))))){
return ;
}
if(((kd_suppressedUntilMs>0)&&(kd_now()<kd_suppressedUntilMs))){
return ;
}
return kd_heldKeys.add(kd_e.code);
}
);
const kd_onKeyUp=((kd_e)=>{
if((kd_disposed||(!(kd_e?.["code"])))){
return ;
}
if((kd_heldKeys.has(kd_e.code)&&(!(kd_doc?.["hidden"])))){
const kd_bits=kd_computeKeyMask();
const kd_active=(kd_socd?kd_ResolveSOCD(kd_bits,kd_socd):kd_bits);
kd_latchedMask=((kd_latchedMask|((kd_active&kd_bindings[kd_e.code])&(~kd_prevMask)))>>>0);
}
return kd_heldKeys.delete(kd_e.code);
}
);
const kd_onBlur=((kd_ignored)=>{
return kd_suppressAfterPause();
}
);
const kd_onVisibilityChange=((kd_ignored)=>{
if(kd_disposed){
return ;
}
if((kd_doc?.["hidden"])){
kd_suppressAfterPause();
}
}
);
if((kd_target?.["addEventListener"])){
kd_target.addEventListener("keydown",kd_onKeyDown,({signal:kd_signal,}));
kd_target.addEventListener("keyup",kd_onKeyUp,({signal:kd_signal,}));
kd_target.addEventListener("blur",kd_onBlur,({signal:kd_signal,}));
}
if((kd_doc?.["addEventListener"])){
kd_doc.addEventListener("visibilitychange",kd_onVisibilityChange,({signal:kd_signal,}));
}
const kd_sample=((kd_ignored)=>{
if((kd_disposed||(kd_doc?.["hidden"]))){
return ({mask:0,latched:0,analogX:0,analogY:0,rawMask:0,gamepadConnected:false,});
}
const kd_keyMask=kd_computeKeyMask();
const kd_pad=kd_samplePadRaw();
if((kd_ignoredPadMask!==0)){
kd_ignoredPadMask&=kd_pad.mask;
}
const kd_filteredPadMask=((kd_pad.mask&(~kd_ignoredPadMask))>>>0);
const kd_rawMask=((kd_keyMask|kd_filteredPadMask)>>>0);
if(((kd_suppressedUntilMs>0)&&(kd_now()<kd_suppressedUntilMs))){
kd_currentMask=0;
kd_prevMask=0;
return ({mask:0,latched:(kd_latchedMask>>>0),analogX:0,analogY:0,rawMask:kd_rawMask,gamepadConnected:kd_pad.connected,});
}
kd_suppressedUntilMs=0;
const kd_resolved=(kd_socd?kd_ResolveSOCD(kd_rawMask,kd_socd):kd_rawMask);
const kd_edges=((kd_resolved&(~kd_prevMask))>>>0);
kd_latchedMask=((kd_latchedMask|kd_edges)>>>0);
kd_prevMask=kd_resolved;
kd_currentMask=kd_resolved;
return ({mask:kd_resolved,latched:kd_latchedMask,analogX:kd_pad.x,analogY:kd_pad.y,rawMask:kd_rawMask,gamepadConnected:kd_pad.connected,});
}
);
const kd_consumeLatches=((kd_ignored)=>{
const kd_out=(kd_latchedMask>>>0);
kd_latchedMask=0;
return kd_out;
}
);
const kd_dispose=((kd_ignored)=>{
if(kd_disposed){
return ;
}
kd_disposed=true;
kd_abort.abort();
kd_clear();
kd_ignoredPadMask=0;
kd_suppressedUntilMs=0;
}
);
return ({sample:kd_sample,consumeLatches:kd_consumeLatches,getMask:((kd_ignored)=>{
return (kd_currentMask>>>0);
}
),clear:kd_clear,suppressAfterPause:kd_suppressAfterPause,dispose:kd_dispose,});
}
