// Render the game's live engine and tyre synthesis to WAV.
// GAME_HTML=... node engine_audio.js <existing out folder>
const fs=require('fs'),boot=require('./probe.js'),OUT=process.argv[2];
(async()=>{ const g=await boot('#rally=329B4EC5');
 const code=(kind)=>`(()=>{ const bench=(rpm,gas,i)=>({rpm,gas,gear:1,brake:0,cut:0,speed:0,slip:0,snow:0,rough:0,l:0,r:0,impact:0,road:0,reset:i===0,preview:true});
  const rate=48000,bl=800,sound=makeStraightSix(rate);sound.impactFx=createImpactLayer(rate,getImpactPCM());sound.wiperFx=createWiperLayer(rate,getWiperPCM());
  const L=new Float32Array(bl),R0=new Float32Array(bl);
  const secs=${JSON.stringify(kind)}.s,kind=${JSON.stringify(kind)}.k,out=new Int16Array(secs*rate*2);let c=newCar(9352+5),pk=0;c.x=roadX(c.s);
  if(kind==='drift'){c.u=c.speed=65/3.6;c.gear=c.fromGear=c.nextGear=2;for(const w of c.wheels)w.rolling=c.u}
  const N=secs*60;for(let i=0;i<N;i++){let st;const t=i/60;
   if(kind==='idle')st=bench(860,0,i);
   else if(kind==='rev')st=bench(t<4?1100+1100*t:max(870,5500-2600*(t-4)),t<4?.9:0,i);
   else{for(let k=0;k<2;k++){streamAround(c.s);const d=6+.9*c.u,s=c.s+d,a=Math.atan2(roadX(s)-c.x,s-c.s)-c.body;let inp={steer:driveClamp(a*3.2-.25*c.yawRate,-1,1),digital:false,throttle:1,brake:0,handbrake:0,assist:true};
     if(kind==='drift'){const D=180/PI;inp={steer:t<.6?1:(c.beta*D<-14?-1:0),digital:true,throttle:1,brake:0,handbrake:t>.25&&t<.6?1:0,assist:true}}
     stepCar(c,inp,1/120)}st=driveSoundState(c,.41,i===0)}
   st.exhaust=.78;st.mix=window.__mix;sound(L,R0,st);for(let j=0;j<bl;j++){out[(i*bl+j)*2]=driveClamp(L[j]*.8,-1,1)*32767;out[(i*bl+j)*2+1]=driveClamp(R0[j]*.8,-1,1)*32767;pk=max(pk,abs(L[j]*.8))}}
  const b=new Uint8Array(out.buffer);let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));return {b64:btoa(s),pk,crash:c.crashing} })()`;
 // the player mix = defaults declared in the page's own audio menu
 console.log('mix',JSON.stringify(await g.run(`window.__mix=takeSettings().audio||takeSettings().mix||takeSettings()`)));
 for(const k of [{k:'idle',s:4},{k:'rev',s:6},{k:'accelerate',s:12},{k:'drift',s:3}]){ const r=await g.run(code(k)); const pcm=Buffer.from(r.b64,'base64'); const h=Buffer.alloc(44);h.write('RIFF',0);h.writeUInt32LE(36+pcm.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(2,22);h.writeUInt32LE(48000,24);h.writeUInt32LE(192000,28);h.writeUInt16LE(4,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);
  fs.writeFileSync(`${OUT}/engine_${k.k}.wav`,Buffer.concat([h,pcm])); console.log(k.k,pcm.length/192000+'s','peak',r.pk.toFixed(3),r.crash); }
 await g.close(); })().catch(e=>{console.error(String(e).slice(0,900));process.exit(1)});
