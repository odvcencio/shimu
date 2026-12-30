// Compiled from web/runtime/browser/hub.kd. Rebuild with kuda run cmd/browser.
export {kd_Connect as connect};
function kd_Connect(kd_url,kd_cfg){
const kd_env=globalThis;
const kd_onEvent=kd_cfg.onEvent;
const kd_onState=((kd_cfg.onState===(void 0))?(((kd_ignoredSt)=>{
}
)):kd_cfg.onState);
const kd_lastId=((kd_cfg.lastId===(void 0))?0:kd_cfg.lastId);
const kd_sig=kd_cfg.signal;
const kd_request=((kd_cfg.request===(void 0))?kd_env.fetch:kd_cfg.request);
const kd_minDelay=((kd_cfg.minDelay===(void 0))?500:kd_cfg.minDelay);
const kd_maxDelay=((kd_cfg.maxDelay===(void 0))?15000:kd_cfg.maxDelay);
let kd_cursor=kd_lastId;
let kd_delay=kd_minDelay;
let kd_timer=(void 0);
const kd_life=new (kd_env.AbortController)();
const kd_closeHolder=({fn:null,});
const kd_readHolder=({fn:null,});
kd_closeHolder.fn=((kd_ignoredClose)=>{
if(kd_life.signal.aborted){
return ;
}
(kd_sig?.["removeEventListener"]?.("abort",kd_closeHolder.fn));
kd_env.clearTimeout(kd_timer);
kd_life.abort();
return kd_onState("closed");
}
);
const kd_sepRe=new (kd_env.RegExp)("\\r?\\n\\r?\\n");
const kd_lineRe=new (kd_env.RegExp)("\\r?\\n");
const kd_leadSpaceRe=new (kd_env.RegExp)("^ ");
const kd_ctRe=new (kd_env.RegExp)("^text\\/event-stream(?:;|$)","i");
kd_readHolder.fn=(async(kd_ignoredRead)=>{
if(kd_life.signal.aborted){
return ;
}
kd_onState("connecting");
let kd_reader=(void 0);
try{
const kd_caught=(async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_run)=>{
const kd_headers=({Accept:"text/event-stream",});
if((kd_cursor!==0)){
kd_headers["Last-Event-ID"]=kd_env.String(kd_cursor);
}
const kd_response=(await kd_request(kd_url,({headers:kd_headers,signal:kd_life.signal,})));
if((kd_response.status===204)){
kd_closeHolder.fn();
return ;
}
if(((!kd_response.ok)||(!kd_ctRe.test(kd_response.headers.get("content-type"))))){
(await (kd_response.body?.["cancel"]?.()));
((e)=>{throw e})(new (kd_env.Error)("Expected an event stream"));
}
kd_reader=kd_response.body.pipeThrough(new (kd_env.TextDecoderStream)()).getReader();
let kd_buffer="";
kd_onState("open");
while((!kd_life.signal.aborted)){
const kd_chunk=(await kd_reader.read());
if(kd_chunk.done){
break;
}
kd_buffer+=kd_chunk.value;
let kd_sepMatch=kd_sepRe.exec(kd_buffer);
while((kd_sepMatch&&(!kd_life.signal.aborted))){
if((kd_sepMatch.index>65536)){
((e)=>{throw e})(new (kd_env.Error)("Event too large"));
}
const kd_lines=kd_buffer.slice(0,kd_sepMatch.index).split(kd_lineRe);
kd_buffer=kd_buffer.slice((kd_sepMatch.index+kd_sepMatch[0].length));
const kd_fields=((kd_fieldName)=>{
const kd_prefix=(kd_fieldName+":");
return kd_lines.filter(((kd_line)=>{
return kd_line.startsWith(kd_prefix);
}
)).map(((kd_lineMap)=>{
return kd_lineMap.slice(kd_prefix.length).replace(kd_leadSpaceRe,"");
}
));
}
);
const kd_idList=kd_fields("id");
const kd_rawId=((kd_idList.length>0)?kd_idList[(kd_idList.length-1)]:(void 0));
const kd_id=kd_env.Number(kd_rawId);
if(((!kd_env.Number.isSafeInteger(kd_id))||(kd_id<=kd_cursor))){
kd_sepMatch=kd_sepRe.exec(kd_buffer);
continue;
}
const kd_typeList=kd_fields("event");
const kd_evType=((kd_typeList.length>0)?(kd_typeList[(kd_typeList.length-1)]||"message"):"message");
const kd_data=kd_fields("data").join("\n");
(await kd_onEvent(({id:kd_id,type:kd_evType,data:kd_data,})));
kd_cursor=kd_id;
kd_delay=kd_minDelay;
kd_sepMatch=kd_sepRe.exec(kd_buffer);
}
if((kd_buffer.length>65536)){
((e)=>{throw e})(new (kd_env.Error)("Event too large"));
}
}
}
),((kd_err)=>{
if((!kd_life.signal.aborted)){
kd_onState("error",kd_err);
}
}
));
(await kd_caught);
if((!kd_life.signal.aborted)){
kd_onState("retrying");
kd_timer=kd_env.setTimeout(kd_readHolder.fn,kd_delay);
kd_delay=kd_env.Math.min(kd_maxDelay,(kd_delay*2));
}
}finally{(async(run,fail)=>{try{return await run()}catch(e){return fail(e)}})((async(kd_cancelRun)=>{
return (await (kd_reader?.["cancel"]?.()));
}
),((kd_ignoredCancel)=>{
}
));}
}
);
if((kd_sig?.["aborted"])){
kd_closeHolder.fn();
}
else {
(kd_sig?.["addEventListener"]?.("abort",kd_closeHolder.fn,({once:true,})));
kd_readHolder.fn();
}
const kd_handle=({close:kd_closeHolder.fn,});
kd_env.Object.defineProperty(kd_handle,"lastId",({get:((kd_ignoredGet)=>{
return kd_cursor;
}
),enumerable:true,}));
return kd_handle;
}
