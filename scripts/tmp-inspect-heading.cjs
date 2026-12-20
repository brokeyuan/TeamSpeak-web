const http = require("node:http");
function getPageTarget(){return new Promise((res,rej)=>{http.get("http://127.0.0.1:39728/json/list",r=>{let b="";r.on("data",c=>b+=c);r.on("end",()=>{const t=JSON.parse(b).find(i=>i.type==="page"&&i.url.startsWith("tsui://"));t?res(t):rej(new Error("no tsui"));});}).on("error",rej);});}
(async()=>{
 const target=await getPageTarget();const ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
 let id=0;const pending=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);const p=pending.get(m.id);if(!p)return;pending.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);};
 const send=(method,params={})=>new Promise((res,rej)=>{const i=++id;pending.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method,params}));});
 const expr=`(()=>{
   const out={};
   const el0=document.elementFromPoint(618,99); const heading=el0; const pathEl=(el0&&el0.tagName==='svg')?el0.querySelector('path'):el0; const pathStyle=pathEl?getComputedStyle(pathEl):null; out.pathStyle=pathStyle?{d:pathEl.getAttribute('d'),stroke:pathStyle.stroke,strokeWidth:pathStyle.strokeWidth,fill:pathStyle.fill,color:pathStyle.color,opacity:pathStyle.opacity,strokeOpacity:pathStyle.strokeOpacity,filter:pathStyle.filter,transform:pathStyle.transform,mixBlendMode:pathStyle.mixBlendMode,webkitTextStroke:pathStyle.webkitTextStroke}:null;
   const desc=el=>{if(!el)return null;const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {tag:el.tagName,cls:typeof el.className==='string'?el.className:'',rect:[r.x,r.y,r.width,r.height],color:s.color,fill:s.fill,opacity:s.opacity,filter:s.filter,background:s.backgroundColor,border:s.border,svgHTML:el.tagName==='svg'?el.outerHTML.slice(0,1000):undefined};};
   out.heading=desc(heading);
   let anc=el0; const chain=[]; for(let i=0;i<8&&anc;i++,anc=anc.parentElement){const r=anc.getBoundingClientRect();const st=getComputedStyle(anc);chain.push({tag:anc.tagName,cls:typeof anc.className==='string'?anc.className:'',rect:[r.x,r.y,r.width,r.height],color:st.color,fill:st.fill,opacity:st.opacity,svg:anc.tagName==='svg'?anc.outerHTML.slice(0,2000):undefined});} out.chain=chain; const buttons=heading?[...heading.querySelectorAll('button')]:[];
   out.buttons=buttons.map(b=>{const svg=b.querySelector('svg');const use=svg?.querySelector('use');const path=svg?.querySelector('path');return {button:desc(b),svg:desc(svg),use:use?{href:use.getAttribute('href')||use.getAttribute('xlink:href'),color:getComputedStyle(use).color,fill:getComputedStyle(use).fill}:null,paths:path?[...svg.querySelectorAll('path')].map(p=>({d:p.getAttribute('d'),fill:p.getAttribute('fill'),color:getComputedStyle(p).color})):null};});
   return out;
 })()`;
 const result=await send("Runtime.evaluate",{expression:expr,returnByValue:true});
 console.log(JSON.stringify(result.result.value,null,2));
 ws.close();
})().catch(e=>{console.error(e);process.exit(1);});
