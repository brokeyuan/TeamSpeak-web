const http=require('node:http');
function getPageTarget(){return new Promise((res,rej)=>{http.get('http://127.0.0.1:39728/json/list',r=>{let b='';r.on('data',c=>b+=c);r.on('end',()=>{const t=JSON.parse(b).find(i=>i.type==='page'&&i.url.startsWith('tsui://'));t?res(t):rej(new Error('no tsui'));});}).on('error',rej);});}
(async()=>{const t=await getPageTarget();const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});let id=0;const p=new Map();ws.onmessage=e=>{const m=JSON.parse(e.data);const x=p.get(m.id);if(!x)return;p.delete(m.id);m.error?x.reject(new Error(m.error.message)):x.resolve(m.result);};const send=(method,params={})=>new Promise((res,rej)=>{const i=++id;p.set(i,{resolve:res,reject:rej});ws.send(JSON.stringify({id:i,method,params}));});
await send('Emulation.setDeviceMetricsOverride',{width:982,height:519,deviceScaleFactor:1.5,mobile:false});
await new Promise(r=>setTimeout(r,800));
const before=await send('Runtime.evaluate',{expression:`(()=>({size:[innerWidth,innerHeight,devicePixelRatio],theme:document.querySelector('main')?.__vue__?.currentTheme,route:document.querySelector('main')?.__vue__?.$route?.fullPath}))()`,returnByValue:true});
console.log('BEFORE',JSON.stringify(before.result.value));
// click the second 127.0.0.1 server entry
const click=await send('Runtime.evaluate',{expression:`(()=>{const rows=[...document.querySelectorAll('.tsv-item-container.tsv-action-primary')].filter(e=>e.textContent.trim()==='127.0.0.1');const el=rows[1];if(!el)return {clicked:false,count:rows.length};el.click();return {clicked:true,count:rows.length,rect:(()=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})()};})()`,returnByValue:true});
console.log('CLICK',JSON.stringify(click.result.value));
await new Promise(r=>setTimeout(r,6000));
const after=await send('Runtime.evaluate',{expression:`(()=>{const main=document.querySelector('main');const root=main?.__vue__;const texts=[...document.querySelectorAll('.ts-server-tree-item-leaf.client,.tree-person')].map(el=>{const r=el.getBoundingClientRect();return {text:el.textContent.trim().replace(/\s+/g,' ').slice(0,80),cls:typeof el.className==='string'?el.className:'',rect:[r.x,r.y,r.width,r.height]};});return {url:location.href,size:[innerWidth,innerHeight,devicePixelRatio],theme:root?.currentTheme,route:root?.$route?.fullPath,serverName:document.querySelector('.ts-server-header')?.textContent.trim().replace(/\s+/g,' ').slice(0,100),texts};})()`,returnByValue:true});
console.log('AFTER',JSON.stringify(after.result.value,null,2));
ws.close();})().catch(e=>{console.error(e);process.exit(1);});
