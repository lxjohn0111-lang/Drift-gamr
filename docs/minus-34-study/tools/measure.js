// Drive the game's own physics without drawing.  GAME_HTML=... node measure.js <existing out folder> [seed]
const fs=require('fs'),path=require('path'),boot=require('./probe.js'),OUT=process.argv[2],SEED=process.argv[3]||'329B4EC5';
(async()=>{ const g=await boot('#rally='+SEED); const t0=Date.now();
 const r=await g.run(`(()=>{
  const R={}; const tick=1/120, D=180/PI;
  R.seed=rallySeed.toString(16);
  // ---- track
  const bends=rally.bendsBetween(-10,roadStation(20000));
  R.bendKeys=Object.keys(bends[0]); R.noteKeys=bends[0].note?Object.keys(bends[0].note):null;
  R.bends=bends.map(b=>({start:b.start,end:b.end,length:b.length,radius:b.radius,dir:b.direction,speed:b.speed,tight:!!b.tight,tilt:b.tilt,afterStraight:!!b.afterStraight,note:b.note&&{...b.note}}));
  R.line=[]; for(let m=0;m<=20000;m+=10){const s=roadStation(m);R.line.push([m,+s.toFixed(2),+roadX(s).toFixed(2),+roadLevel(s).toFixed(2),+(roadTilt(s)*D).toFixed(2),+roadSurface(s,1).edge.toFixed(2),+roadSurface(s,-1).edge.toFixed(2),+gladeWidth(s,1).toFixed(1),+gladeWidth(s,-1).toFixed(1)])}
  const inp=o=>({steer:0,digital:true,throttle:0,brake:0,handbrake:0,assist:true,...o});
  const go=(c,i)=>{streamAround(c.s);stepCar(c,inp(i),tick)};
  // steering toward the road centre a little ahead (my own test driver, analog)
  const follow=(c,off=0,look=0.9)=>{const d=6+look*Math.max(0,c.u),s=c.s+d*cos(c.body);const tx=roadX(s)+off,a=Math.atan2(tx-c.x,s-c.s)-c.body;return driveClamp(a*3.2-0.25*c.yawRate,-1,1)};
  // ---- acceleration + top speed + braking on this seed's start, following the road
  { const c=newCar(0); const marks={}; let top=0,rows=[]; for(let i=0;i<120*40&&!c.crashing;i++){go(c,{throttle:1,steer:follow(c),digital:false});const k=c.speed*3.6;for(const v of [50,80,100,120])if(k>=v&&!marks[v])marks[v]=[+c.t.toFixed(2),+c.distance.toFixed(0)];top=max(top,k);if(i%60===0)rows.push([+c.t.toFixed(2),+c.distance.toFixed(1),+k.toFixed(1),c.gear,Math.round(c.rpm),+(c.beta*D).toFixed(1),+(c.x-roadX(c.s)).toFixed(2)])}
    R.accel={marks,top,crashed:c.crashing,dist:c.distance,t:c.t,rows}; }
  // flat reference: put car at start, set speed directly
  const at=(m,k)=>{const c=newCar(m);c.u=k/3.6;c.speed=c.u;c.gear=k<45?1:k<70?2:k<100?3:4;c.fromGear=c.nextGear=c.gear;for(const w of c.wheels)w.rolling=c.u;return c};
  // longest straight in 20 km
  let best=[0,0]; {const e=R.bends;for(let i=1;i<e.length;i++){const gap=e[i].start-e[i-1].end;if(gap>best[0])best=[gap,e[i-1].end]}} R.longest=best;
  const S=best[1]+5;
  for(const k of [60,80,100]){const c=at(S,k);let n=0;const d0=c.distance;while(c.speed>0.3&&n++<1200)go(c,{brake:1,steer:0,digital:false});(R.brake=R.brake||{})[k]=[+(n/120).toFixed(2),+(c.distance-d0).toFixed(1)]}
  // coast-down
  {const c=at(S,80);let n=0;while(n++<360)go(c,{});R.coast=+(c.speed*3.6).toFixed(1)}
  // ---- drift experiments: 65 km/h on the straight, steer right + handbrake tap, then countersteer policy
  const drift=(assist,tap,hold,policy,gas=1,k=65)=>{const c=at(S,k),d0=c.distance;const log=[];for(let i=0;i<120*4;i++){const t=i/120;let o={assist};
     if(t<0.25)Object.assign(o,{steer:1,throttle:gas});else if(t<0.25+tap)Object.assign(o,{steer:1,handbrake:1,throttle:gas});
     else o={assist,throttle:gas,steer:policy==='hold'?1:policy==='none'?0:(t<0.25+tap+hold?1:(c.beta*D<-14?-1:0))};
     go(c,o);if(i%12===0)log.push([+t.toFixed(1),+(c.beta*D).toFixed(1),+(c.speed*3.6).toFixed(0),+(c.yawRate*D).toFixed(0),+(c.delta*D).toFixed(0),+(c.x-roadX(c.s)).toFixed(1),+c.catchTime.toFixed(2),+c.catchHold.toFixed(2)]);if(c.crashing)break}
     return {maxAngle:+(max(...log.map(r=>abs(r[1])))).toFixed(1),bestAngle:c.bestAngle*D,maxSlide:c.maxSlide,crash:c.crashing,log}};
  R.drift={assist_tap_counter:drift(true,.35,0,'counter'),noassist_tap_counter:drift(false,.35,0,'counter'),assist_tap_release:drift(true,.35,0,'none'),noassist_tap_release:drift(false,.35,0,'none'),assist_hold:drift(true,.35,0,'hold'),noassist_hold:drift(false,.35,0,'hold'),nohandbrake:drift(true,0,0,'hold')};
  // ---- determinism
  const demo=()=>{const c=newCar(0);for(let i=0;i<120*15;i++)go(c,{throttle:.7,steer:follow(c),digital:false,handbrake:i%400<20?1:0});return [c.x,c.s,c.body,c.u,c.v,c.rpm]};
  R.determinism=JSON.stringify(demo())===JSON.stringify(demo());
  // ---- test driver over 10 km, speed capped by the game's own advice
  { const c=newCar(0);let maxOff=0,sl=0,n=0,note;const v=[];for(;n<120*900&&c.distance<10000&&!c.crashing;n++){note=rally.note(c.distance);let lim=100;for(const b of R.bends){const nn=b.note;if(b.end<c.distance||b.start>c.distance+90)continue;lim=min(lim,(b.speed??nn?.speed??70)*.92)}
      const k=c.speed*3.6;go(c,{throttle:k<lim?1:0,brake:k>lim+8?.7:0,steer:follow(c),digital:false});maxOff=max(maxOff,abs(c.x-roadX(c.s)));sl=max(sl,abs(c.beta)*D);if(n%1200===0)v.push([Math.round(c.distance),Math.round(k)])}
    R.lap={seconds:n/120,dist:c.distance,crashed:c.crashing,maxOff,maxBeta:sl,avg:c.distance/(n/120)*3.6,v:v.slice(0,20)}; }
  // ---- crash threshold: steer off the road at fixed speeds
  R.crash=[50,65,72,85,110].map(k=>{const c=at(S,k);let hit=null;for(let i=0;i<120*6;i++){const z=c.speed*3.6;go(c,{steer:.55,digital:false,throttle:z<k?1:0});if(c.crashing||c.treeNote>0){hit={kmh:+(z).toFixed(1),fatal:c.crashing,crashSpeed:c.crashSpeed,off:+(c.x-roadX(c.s)).toFixed(1),t:+(i/120).toFixed(2)};break}}return {k,hit,end:+(c.speed*3.6).toFixed(0)}});
  R.lateRecovery=(()=>{const c=at(10050,95);let ev=[];for(let i=0;i<120*12;i++){const was=c.crashing;go(c,{steer:was?0:(ev.length?0:.55),digital:false,throttle:ev.length?0:1});if(c.crashing&&!was)ev.push(['hit',+(i/120).toFixed(2),+c.distance.toFixed(1),+(c.crashSpeed).toFixed(0),c.recoverableHit]);if(!c.crashing&&was){ev.push(['back',+(i/120).toFixed(2),+c.distance.toFixed(1),+(c.speed*3.6).toFixed(0)]);break}}return ev})();
  return R})()`);
 fs.writeFileSync(path.join(OUT,'measurements.json'),JSON.stringify(r)); console.log('sim s',(Date.now()-t0)/1e3);
 const {line,bends,drift,accel,...rest}=r; console.log(JSON.stringify({...rest,bends:bends.slice(0,4),nBends:bends.length,accel:{...accel,rows:accel.rows.slice(0,24)}},null,0));
 for(const k in drift) console.log(k,drift[k].maxAngle,drift[k].bestAngle?.toFixed(1),drift[k].maxSlide,drift[k].crash,JSON.stringify(drift[k].log.filter((_,i)=>i%3===0)));
 await g.close();
})().catch(e=>{console.error(e);process.exit(1)});
