// Compiled from web/devtools/browser/devtools.kd. Rebuild with kuda run cmd/browser.
export {kd_GRADE_SPECS as GRADE_SPECS};
export {kd_MOOD_PRESETS as MOOD_PRESETS};
export {kd_DefaultGrade as defaultGrade};
export {kd_FormatKudaLookdevPreset as formatKudaLookdevPreset};
export {kd_CreateDevTools as createDevTools};
const kd_GRADE_SPECS=globalThis.Object.freeze([globalThis.Object.freeze(({key:"exposure",label:"Exposure",min:0.4,max:2.2,step:0.01,def:1.12,})),globalThis.Object.freeze(({key:"contrast",label:"Contrast",min:0.6,max:1.6,step:0.01,def:1.14,})),globalThis.Object.freeze(({key:"saturation",label:"Saturation",min:0.0,max:1.8,step:0.01,def:1.16,})),globalThis.Object.freeze(({key:"bloomThreshold",label:"Bloom Threshold",min:0.2,max:2.0,step:0.01,def:0.92,})),globalThis.Object.freeze(({key:"bloomStrength",label:"Bloom Strength",min:0.0,max:1.2,step:0.01,def:0.44,})),globalThis.Object.freeze(({key:"vignette",label:"Vignette",min:0.0,max:0.8,step:0.01,def:0.24,})),globalThis.Object.freeze(({key:"fogDensity",label:"Fog Density",min:0.0,max:0.15,step:0.002,def:0.024,})),globalThis.Object.freeze(({key:"ambientIntensity",label:"Ambient Intensity",min:0.0,max:2.0,step:0.01,def:0.38,})),globalThis.Object.freeze(({key:"rimGain",label:"Rim Gain",min:0.0,max:3.0,step:0.02,def:1.25,}))]);
const kd_MOOD_PRESETS=globalThis.Object.freeze(({Stage:globalThis.Object.freeze(({exposure:1.12,contrast:1.14,saturation:1.16,bloomThreshold:0.92,bloomStrength:0.44,vignette:0.24,fogDensity:0.024,ambientIntensity:0.38,rimGain:1.25,})),Eclipse:globalThis.Object.freeze(({exposure:0.96,contrast:1.26,saturation:1.22,bloomThreshold:0.78,bloomStrength:0.62,vignette:0.42,fogDensity:0.042,ambientIntensity:0.2,rimGain:1.85,})),Moonlit:globalThis.Object.freeze(({exposure:1.18,contrast:1.06,saturation:1.04,bloomThreshold:1.08,bloomStrength:0.26,vignette:0.16,fogDensity:0.012,ambientIntensity:0.58,rimGain:0.95,})),Dusk:globalThis.Object.freeze(({exposure:1.04,contrast:1.16,saturation:1.18,bloomThreshold:0.86,bloomStrength:0.48,vignette:0.32,fogDensity:0.032,ambientIntensity:0.3,rimGain:1.45,})),}));
function kd_DefaultGrade(){
const kd_g=({});
{const $start=0,$end=kd_GRADE_SPECS.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_s=kd_GRADE_SPECS[kd_i];
kd_g[kd_s.key]=kd_s.def;
}
}
return kd_g;
}
function kd_clampGradeValue(kd_spec,kd_v){
const kd_env=globalThis;
const kd_n=kd_env.Number(kd_v);
if((!kd_env.Number.isFinite(kd_n))){
return kd_spec.def;
}
return kd_env.Math.max(kd_spec.min,kd_env.Math.min(kd_spec.max,kd_n));
}
function kd_fmtF32(kd_v){
const kd_env=globalThis;
const kd_n=kd_env.Number(kd_v);
const kd_safe=(kd_env.Number.isFinite(kd_n)?kd_n:0);
return (kd_safe.toFixed(3)+"f32");
}
function kd_FormatKudaLookdevPreset(kd_givenGrade,kd_givenName){
const kd_env=globalThis;
const kd_name=((kd_givenName===(void 0))?"CUSTOM":kd_givenName);
const kd_g=kd_env.Object.assign(kd_DefaultGrade(),(kd_givenGrade||({})));
const kd_lb=kd_env.String.fromCharCode(123);
const kd_rb=kd_env.String.fromCharCode(125);
const kd_lines=[("// Preset: "+kd_name),("LookdevGrade."+kd_lb),(("    exposure: "+kd_fmtF32(kd_g.exposure))+","),(("    contrast: "+kd_fmtF32(kd_g.contrast))+","),(("    saturation: "+kd_fmtF32(kd_g.saturation))+","),(("    bloom_thresh: "+kd_fmtF32(kd_g.bloomThreshold))+","),(("    bloom_strength: "+kd_fmtF32(kd_g.bloomStrength))+","),(("    vignette: "+kd_fmtF32(kd_g.vignette))+","),(("    fog_density: "+kd_fmtF32(kd_g.fogDensity))+","),(("    env_intensity: "+kd_fmtF32(kd_g.ambientIntensity))+","),(("    rim_gain: "+kd_fmtF32(kd_g.rimGain))+","),kd_rb];
return kd_lines.join("\n");
}
function kd_shouldAutoOpen(kd_search){
const kd_env=globalThis;
if((!kd_search)){
return false;
}
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_run)=>{
return (new (kd_env.URLSearchParams)(kd_search).get("devtools")==="1");
}
),((kd_err)=>{
return kd_env.String(kd_search).includes("devtools=1");
}
));
}
function kd_CreateDevTools(kd_givenOpts){
const kd_env=globalThis;
const kd_options=((kd_givenOpts===(void 0))?({}):kd_givenOpts);
const kd_canvas=(kd_options.canvas??null);
const kd_initialGrade=(kd_options.initialGrade??null);
const kd_onGradeChange=(kd_options.onGradeChange??null);
const kd_onCommand=(kd_options.onCommand??null);
const kd_hotkey=((kd_options.hotkey===(void 0))?"F9":kd_options.hotkey);
const kd_doc=((kd_options.doc===(void 0))?(kd_env.document||null):kd_options.doc);
const kd_win=((kd_options.win===(void 0))?(kd_env.window||null):kd_options.win);
const kd_nav=((kd_options.nav===(void 0))?(kd_env.navigator||null):kd_options.nav);
const kd_mount=((kd_options.mount===(void 0))?((kd_doc?.["body"])||null):kd_options.mount);
const kd_search=(kd_options.search??(((kd_win?.["location"])?.["search"])??((kd_env.location?.["search"])??"")));
const kd_grade=kd_DefaultGrade();
if(kd_initialGrade){
{const $start=0,$end=kd_GRADE_SPECS.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_s=kd_GRADE_SPECS[kd_i];
if(kd_env.Object.hasOwn(kd_initialGrade,kd_s.key)){
kd_grade[kd_s.key]=kd_clampGradeValue(kd_s,kd_initialGrade[kd_s.key]);
}
}
}
}
const kd_abort=new (kd_env.AbortController)();
const kd_sig=kd_abort.signal;
const kd_frameBuf=new (kd_env.Float32Array)(60);
const kd_sortBuf=new (kd_env.Float32Array)(60);
const kd_sliderEls=new (kd_env.Map)();
const kd_valueEls=new (kd_env.Map)();
let kd_frameIdx=0;
let kd_frameCount=0;
let kd_isOpen=false;
let kd_disposed=false;
let kd_paused=false;
let kd_timeScale=1.0;
let kd_activeMood="Custom";
let kd_panel=null;
let kd_telemetryEl=null;
let kd_pauseBtn=null;
let kd_copyStatusEl=null;
const kd_emitGrade=((kd_ignoredEg)=>{
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_tryEg)=>{
if(kd_onGradeChange){
kd_onGradeChange(kd_env.Object.assign(({}),kd_grade),kd_activeMood);
}
}
),((kd_errEg)=>{
}
));
}
);
const kd_emitCmd=((kd_cmd)=>{
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_tryEc)=>{
if(kd_onCommand){
kd_onCommand(kd_cmd);
}
}
),((kd_errEc)=>{
}
));
}
);
const kd_syncSliders=((kd_ignoredSs)=>{
{const $start=0,$end=kd_GRADE_SPECS.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_s=kd_GRADE_SPECS[kd_i];
const kd_v=kd_grade[kd_s.key];
const kd_inp=kd_sliderEls.get(kd_s.key);
if(kd_inp){
kd_inp.value=kd_env.String(kd_v);
}
const kd_outEl=kd_valueEls.get(kd_s.key);
if(kd_outEl){
const kd_digits=((kd_s.step<0.01)?3:2);
kd_outEl.textContent=kd_v.toFixed(kd_digits);
}
}
}
}
);
const kd_getTelemetry=((kd_ignoredGt)=>{
const kd_n=kd_frameCount;
if((kd_n===0)){
return ({frames:0,avgMs:0,maxMs:0,p95Ms:0,fps:0,});
}
let kd_sum=0;
let kd_max=0;
{const $start=0,$end=kd_n;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_v=kd_frameBuf[kd_i];
kd_sum+=kd_v;
if((kd_v>kd_max)){
kd_max=kd_v;
}
kd_sortBuf[kd_i]=kd_v;
}
}
kd_sortBuf.subarray(0,kd_n).sort();
const kd_avgMs=(kd_sum/kd_n);
const kd_p95Ms=kd_sortBuf[kd_env.Math.min((kd_n-1),kd_env.Math.floor((kd_n*0.95)))];
const kd_fps=((kd_avgMs>0)?(1000/kd_avgMs):0);
return ({frames:kd_n,avgMs:kd_avgMs,maxMs:kd_max,p95Ms:kd_p95Ms,fps:kd_fps,});
}
);
const kd_updateTelemetryDOM=((kd_ignoredUt)=>{
if(((!kd_isOpen)||(!kd_telemetryEl))){
return ;
}
const kd_t=kd_getTelemetry();
kd_telemetryEl.textContent=((kd_t.frames>0)?(((((((kd_t.fps.toFixed(1)+" fps · avg ")+kd_t.avgMs.toFixed(2))+"ms · p95 ")+kd_t.p95Ms.toFixed(2))+"ms · max ")+kd_t.maxMs.toFixed(2))+"ms"):"No frame samples yet");
}
);
const kd_setGradeValue=((kd_key,kd_raw)=>{
const kd_spec=kd_GRADE_SPECS.find(((kd_s)=>{
return (kd_s.key===kd_key);
}
));
if((!kd_spec)){
return ;
}
kd_grade[kd_key]=kd_clampGradeValue(kd_spec,kd_raw);
kd_activeMood="Custom";
kd_syncSliders();
return kd_emitGrade();
}
);
const kd_applyMood=((kd_name)=>{
const kd_preset=kd_MOOD_PRESETS[kd_name];
if((!kd_preset)){
return false;
}
{const $start=0,$end=kd_GRADE_SPECS.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_s=kd_GRADE_SPECS[kd_i];
kd_grade[kd_s.key]=kd_clampGradeValue(kd_s,kd_preset[kd_s.key]);
}
}
kd_activeMood=kd_name;
kd_syncSliders();
kd_emitGrade();
return true;
}
);
const kd_copyPreset=((kd_ignoredCp)=>{
const kd_text=kd_FormatKudaLookdevPreset(kd_grade,kd_activeMood);
const kd_finish=((kd_copied)=>{
if(kd_copyStatusEl){
kd_copyStatusEl.textContent=(kd_copied?"Copied":"Ready");
}
kd_emitCmd(({type:"copy",text:kd_text,copied:kd_copied,}));
return kd_text;
}
);
const kd_clip=(kd_nav?.["clipboard"]);
if((kd_clip?.["writeText"])){
return ((run,fail)=>{try{return run()}catch(e){return fail(e)}})(((kd_tryCopy)=>{
return kd_env.Promise.resolve(kd_clip.writeText(kd_text)).then(((kd_ignoredOk)=>{
return kd_finish(true);
}
),((kd_ignoredNo)=>{
return kd_finish(false);
}
));
}
),((kd_errCopy)=>{
return kd_env.Promise.resolve(kd_finish(false));
}
));
}
return kd_env.Promise.resolve(kd_finish(false));
}
);
const kd_togglePause=((kd_ignoredTp)=>{
kd_paused=(!kd_paused);
if(kd_pauseBtn){
kd_pauseBtn.textContent=(kd_paused?"Resume":"Pause");
}
kd_emitCmd(({type:"pause",paused:kd_paused,}));
return kd_paused;
}
);
const kd_stepFrame=((kd_ignoredSf)=>{
return kd_emitCmd(({type:"step",frames:1,}));
}
);
const kd_setTimeScale=((kd_scale)=>{
const kd_n=kd_env.Number(kd_scale);
if(((!kd_env.Number.isFinite(kd_n))||(kd_n<=0))){
return kd_timeScale;
}
kd_timeScale=kd_n;
kd_emitCmd(({type:"timescale",scale:kd_timeScale,}));
return kd_timeScale;
}
);
const kd_openBox=({fn:null,});
const kd_evOpts=({signal:kd_sig,});
const kd_buildPanel=((kd_ignoredBp)=>{
if(((kd_panel||(!kd_doc))||(!kd_mount))){
return ;
}
kd_panel=kd_doc.createElement("aside");
kd_panel.className="shimu-devtools";
(kd_panel?.["setAttribute"]?.("data-shimu-devtools","true"));
if(kd_panel.style){
kd_env.Object.assign(kd_panel.style,({position:"fixed",top:"12px",right:"12px",width:"272px",zIndex:"9999",padding:"10px",borderRadius:"8px",background:"rgba(10, 12, 18, 0.90)",color:"#e8edf5",font:"12px/1.35 ui-monospace, SFMono-Regular, monospace",border:"1px solid rgba(255, 180, 90, 0.35)",boxShadow:"0 8px 28px rgba(0,0,0,0.5)",}));
}
const kd_header=kd_doc.createElement("div");
if(kd_header.style){
kd_env.Object.assign(kd_header.style,({display:"flex",justifyContent:"space-between",marginBottom:"6px",}));
}
const kd_title=kd_doc.createElement("strong");
kd_title.textContent="SHIMU LOOKDEV";
const kd_closeBtn=kd_doc.createElement("button");
kd_closeBtn.type="button";
kd_closeBtn.textContent="×";
(kd_closeBtn?.["addEventListener"]?.("click",((kd_ignoredCl)=>{
return kd_openBox.fn(false);
}
),kd_evOpts));
(kd_header?.["append"]?.(kd_title,kd_closeBtn));
(kd_panel?.["append"]?.(kd_header));
kd_telemetryEl=kd_doc.createElement("div");
(kd_telemetryEl?.["setAttribute"]?.("data-devtools-telemetry","true"));
if(kd_telemetryEl.style){
kd_env.Object.assign(kd_telemetryEl.style,({fontSize:"11px",opacity:"0.82",marginBottom:"8px",}));
}
(kd_panel?.["append"]?.(kd_telemetryEl));
const kd_moodRow=kd_doc.createElement("div");
if(kd_moodRow.style){
kd_env.Object.assign(kd_moodRow.style,({display:"flex",gap:"4px",marginBottom:"8px",flexWrap:"wrap",}));
}
const kd_moodNames=kd_env.Object.keys(kd_MOOD_PRESETS);
for(const kd_mName of kd_moodNames){
const kd_mb=kd_doc.createElement("button");
kd_mb.type="button";
kd_mb.textContent=kd_mName;
(kd_mb?.["setAttribute"]?.("data-mood",kd_mName));
(kd_mb?.["addEventListener"]?.("click",((kd_ignoredMb)=>{
return kd_applyMood(kd_mName);
}
),kd_evOpts));
(kd_moodRow?.["append"]?.(kd_mb));
}
(kd_panel?.["append"]?.(kd_moodRow));
{const $start=0,$end=kd_GRADE_SPECS.length;if(!Number.isSafeInteger($start)||!Number.isSafeInteger($end))throw new RangeError('Invalid range bounds');
for(let kd_i=$start;kd_i<$end;kd_i++){
const kd_s=kd_GRADE_SPECS[kd_i];
const kd_row=kd_doc.createElement("label");
if(kd_row.style){
kd_env.Object.assign(kd_row.style,({display:"grid",gridTemplateColumns:"1fr 44px",gap:"2px 6px",marginBottom:"4px",}));
}
const kd_lbl=kd_doc.createElement("span");
kd_lbl.textContent=kd_s.label;
const kd_valEl=kd_doc.createElement("span");
const kd_d=((kd_s.step<0.01)?3:2);
kd_valEl.textContent=kd_grade[kd_s.key].toFixed(kd_d);
const kd_inp=kd_doc.createElement("input");
kd_inp.type="range";
kd_inp.min=kd_env.String(kd_s.min);
kd_inp.max=kd_env.String(kd_s.max);
kd_inp.step=kd_env.String(kd_s.step);
kd_inp.value=kd_env.String(kd_grade[kd_s.key]);
(kd_inp?.["setAttribute"]?.("data-grade",kd_s.key));
if(kd_inp.style){
kd_inp.style.gridColumn="1 / span 2";
}
(kd_inp?.["addEventListener"]?.("input",((kd_evInp)=>{
return kd_setGradeValue(kd_s.key,((kd_evInp.target?.["value"])??kd_inp.value));
}
),kd_evOpts));
kd_sliderEls.set(kd_s.key,kd_inp);
kd_valueEls.set(kd_s.key,kd_valEl);
(kd_row?.["append"]?.(kd_lbl,kd_valEl,kd_inp));
(kd_panel?.["append"]?.(kd_row));
}
}
const kd_bar=kd_doc.createElement("div");
if(kd_bar.style){
kd_env.Object.assign(kd_bar.style,({display:"flex",gap:"4px",marginTop:"8px",flexWrap:"wrap",}));
}
kd_pauseBtn=kd_doc.createElement("button");
kd_pauseBtn.type="button";
kd_pauseBtn.textContent=(kd_paused?"Resume":"Pause");
(kd_pauseBtn?.["setAttribute"]?.("data-cmd","pause"));
(kd_pauseBtn?.["addEventListener"]?.("click",kd_togglePause,kd_evOpts));
const kd_stepBtn=kd_doc.createElement("button");
kd_stepBtn.type="button";
kd_stepBtn.textContent="+1f";
(kd_stepBtn?.["setAttribute"]?.("data-cmd","step"));
(kd_stepBtn?.["addEventListener"]?.("click",kd_stepFrame,kd_evOpts));
(kd_bar?.["append"]?.(kd_pauseBtn,kd_stepBtn));
const kd_scales=[0.25,0.5,1.0];
for(const kd_sc of kd_scales){
const kd_sb=kd_doc.createElement("button");
kd_sb.type="button";
kd_sb.textContent=(kd_env.String(kd_sc)+"x");
(kd_sb?.["setAttribute"]?.("data-timescale",kd_env.String(kd_sc)));
(kd_sb?.["addEventListener"]?.("click",((kd_ignoredSb)=>{
return kd_setTimeScale(kd_sc);
}
),kd_evOpts));
(kd_bar?.["append"]?.(kd_sb));
}
(kd_panel?.["append"]?.(kd_bar));
const kd_copyRow=kd_doc.createElement("div");
if(kd_copyRow.style){
kd_env.Object.assign(kd_copyRow.style,({display:"flex",alignItems:"center",gap:"6px",marginTop:"8px",}));
}
const kd_copyBtn=kd_doc.createElement("button");
kd_copyBtn.type="button";
kd_copyBtn.textContent="Copy Kuda Preset";
(kd_copyBtn?.["setAttribute"]?.("data-cmd","copy"));
(kd_copyBtn?.["addEventListener"]?.("click",((kd_ignoredCb)=>{
return kd_copyPreset();
}
),kd_evOpts));
kd_copyStatusEl=kd_doc.createElement("span");
(kd_copyStatusEl?.["setAttribute"]?.("data-copy-status","true"));
(kd_copyRow?.["append"]?.(kd_copyBtn,kd_copyStatusEl));
(kd_panel?.["append"]?.(kd_copyRow));
(kd_mount?.["append"]?.(kd_panel));
(kd_canvas?.["setAttribute"]?.("data-devtools-open","true"));
return kd_updateTelemetryDOM();
}
);
const kd_setOpen=((kd_next)=>{
if(kd_disposed){
return false;
}
kd_isOpen=(!((!kd_next)));
if(kd_isOpen){
kd_buildPanel();
if(kd_panel){
kd_panel.hidden=false;
}
(kd_canvas?.["setAttribute"]?.("data-devtools-open","true"));
kd_updateTelemetryDOM();
}
else if(kd_panel){
kd_panel.hidden=true;
(kd_canvas?.["setAttribute"]?.("data-devtools-open","false"));
}
return kd_isOpen;
}
);
kd_openBox.fn=kd_setOpen;
if(((kd_doc?.["addEventListener"])&&kd_hotkey)){
kd_doc.addEventListener("keydown",((kd_evKey)=>{
if((kd_disposed||(kd_evKey?.["repeat"]))){
return ;
}
if((((kd_evKey?.["code"])===kd_hotkey)||((kd_evKey?.["key"])===kd_hotkey))){
(kd_evKey?.["preventDefault"]?.());
kd_setOpen((!kd_isOpen));
}
}
),kd_evOpts);
}
if(kd_shouldAutoOpen(kd_search)){
kd_setOpen(true);
}
return ({isOpen:((kd_ignoredIo)=>{
return kd_isOpen;
}
),setOpen:kd_setOpen,toggle:((kd_ignoredTg)=>{
return kd_setOpen((!kd_isOpen));
}
),getGrade:((kd_ignoredGg)=>{
return kd_env.Object.assign(({}),kd_grade);
}
),setGradeValue:kd_setGradeValue,applyMood:kd_applyMood,copyPreset:kd_copyPreset,togglePause:kd_togglePause,stepFrame:kd_stepFrame,setTimeScale:kd_setTimeScale,recordFrame:((kd_ms)=>{
if(((!kd_isOpen)||kd_disposed)){
return ;
}
const kd_v=kd_env.Number(kd_ms);
if(((!kd_env.Number.isFinite(kd_v))||(kd_v<0))){
return ;
}
kd_frameBuf[kd_frameIdx]=kd_v;
kd_frameIdx=(((kd_frameIdx+1))%60);
if((kd_frameCount<60)){
kd_frameCount+=1;
}
return kd_updateTelemetryDOM();
}
),getTelemetry:kd_getTelemetry,dispose:((kd_ignoredDisp)=>{
if(kd_disposed){
return ;
}
if(kd_isOpen){
(kd_canvas?.["setAttribute"]?.("data-devtools-open","false"));
}
kd_disposed=true;
kd_abort.abort();
(kd_panel?.["remove"]?.());
kd_panel=null;
kd_telemetryEl=null;
kd_pauseBtn=null;
kd_copyStatusEl=null;
kd_sliderEls.clear();
kd_valueEls.clear();
kd_isOpen=false;
}
),});
}
