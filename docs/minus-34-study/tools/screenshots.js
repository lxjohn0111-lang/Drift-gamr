// Put the car at a distance and save one real frame.
// GAME_HTML=... node screenshots.js <existing out folder> '#rally=329B4EC5' name:metres:kmh ...
const boot=require('./probe.js'),OUT=process.argv[2],hash=process.argv[3],list=process.argv.slice(4);
(async()=>{ const g=await boot(hash,{width:1280,height:720});
 await g.run(`driverDesk?.close?.(); for(const d of document.querySelectorAll('dialog[open]'))d.close(); mode='probe'; 0`).catch(e=>console.log(String(e).slice(0,200)));
 for(const it of list){ const [name,m,k]=it.split(':'); const t=Date.now();
  const info=await g.run(`(()=>{car=newCar(${m});streamAround(car.s);car.u=car.speed=${k}/3.6;car.gear=car.fromGear=car.nextGear=${k}>95?4:${k}>65?3:2;for(const w of car.wheels)w.rolling=car.u;
    for(let i=0;i<150;i++){const d=6+.9*car.u,s=car.s+d;const a=Math.atan2(roadX(s)-car.x,s-car.s)-car.body;driveTick({steer:driveClamp(a*3.2-.25*car.yawRate,-1,1),digital:false,throttle:car.speed*3.6<${k}?.8:0,brake:0,handbrake:0,assist:true})}
    draw(1);const c=document.querySelector('#stage canvas');return {url:c.toDataURL('image/jpeg',.9),d:car.distance,k:car.speed*3.6,w:c.width,h:c.height}})()`);
  require('fs').writeFileSync(`${OUT}/${name}.jpg`,Buffer.from(info.url.split(',')[1],'base64')); console.log(name,Math.round(info.d),Math.round(info.k),info.w+'x'+info.h,(Date.now()-t)/1e3+'s'); }
 await g.close(); })().catch(e=>{console.error(e);process.exit(1)});
