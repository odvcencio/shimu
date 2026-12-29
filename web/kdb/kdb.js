const D=new TextDecoder(),E=new TextEncoder();
export const hashId=s=>{let h=2166136261;for(let c of s.charAt?E.encode(s):s)h=Math.imul(h^c,16777619)>>>0;return h};
export function applyKdb(b,root=document,o={}){
let u=b.buffer?new Uint8Array(b.buffer,b.byteOffset,b.byteLength):new Uint8Array(b),v=new DataView(u.buffer,u.byteOffset,u.byteLength),g=i=>v.getUint32(i,1),t=n=>D.decode(u.subarray(p,p+=n)),f=u.length>7&&g(0)==0x3142444b&&v.getUint16(4,1),n,p,m=new Map(),a=0,e,k,w,op,fl,id,kl,vl,r;
if(!f||(f&255)-1||(p=(f>>8)&16?12:8)>u.length)return 0;
n=v.getUint16(6,1);
for(e of root.querySelectorAll("[data-kdb]"))k=e.dataset.kdb,m.set(/^\d+$/.test(k)?+k>>>0:hashId(k),e);
for(;n--;){
if(p+12>u.length)return 0;
id=g(p);vl=g(p+4);kl=v.getUint16(p+8,1);op=u[p+10];fl=u[p+11];p+=12;
if(op<1||op>10||p+kl+vl>u.length)return 0;
k=t(kl);w=t(vl);o.onOp?.(op,id,k,w);if(!(e=m.get(id)))continue;
op<2?e.textContent=w:op<3?fl&1&&!w?e.removeAttribute(k):e.setAttribute(k,w):op<4?/^(__proto__|constructor|prototype)$/.test(k)||(e[k]=w=="true"?!0:w=="false"?!1:w):op<5?e.classList[w=="0"||w=="-"?"remove":w=="toggle"?"toggle":"add"](k):op<6?w?e.style.setProperty(k,w):e.style.removeProperty(k):op<7?o.sanitize?e.innerHTML=o.sanitize(w):e.textContent=w:op<8?e.remove():op<9?e.append(w):op<10?(o.onSignal?.(id,k,w,e),e.dispatchEvent(new CustomEvent("kdb:signal",{detail:{id,k,w}}))):((r=w?w.split("\n"):[]),e.replaceChildren(...r.map(x=>{let c=document.createElement(k||"li");c.textContent=x;return c})));
a++}
return{a,rev:f&4096?g(8):null}}
