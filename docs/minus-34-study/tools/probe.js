// Boots a LOCAL copy of the game with a one-line probe added. All outside traffic is blocked,
// so nothing reaches the online leaderboard. Set GAME_HTML to your copy of minus-34.html (v96).
const {chromium}=require('playwright'),http=require('http'),fs=require('fs');
module.exports=async function(hash,vp={width:640,height:360}){
 let html=fs.readFileSync(process.env.GAME_HTML,'utf8');
 const mark='      window.isReady = true;\n'; if(html.split(mark).length!==2) throw 'marker';
 html=html.replace(mark,()=>'      window.__p=(s)=>eval(s);\n'+mark);
 const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html; charset=utf-8');r.end(html)}).listen(0,'127.0.0.1');
 await new Promise(r=>srv.on('listening',r)); const base='http://127.0.0.1:'+srv.address().port;
 const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const c=await b.newContext({viewport:vp,locale:'en-US'}); const p=await c.newPage(); const ext=[];
 await p.route('**/*',r=>{const u=r.request().url(); if(u.startsWith(base)||/^(data|blob):/.test(u))return r.continue(); ext.push(u); r.abort()});
 p.on('pageerror',e=>console.error('pageerror',String(e).slice(0,300)));
 await p.goto(base+'/minus-34.html'+hash); await p.waitForFunction(()=>window.isReady===true,null,{timeout:80000});
 return {p,run:s=>p.evaluate(s=>window.__p(s),s),close:async()=>{await b.close();srv.close();if(ext.length)console.log('blocked',ext)}};
};
