'use client';
import * as THREE from 'three';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {OrbitControls,Html,Sparkles,Sky} from '@react-three/drei';
import {useEffect,useMemo,useRef} from 'react';
import {T,evaluate} from '@/lib/engine';
const RX=(i:number)=>(i-2.5)*1.8, PZ=(j:number)=>j-5.5;
export const NODES:Record<string,{label:string;pos:[number,number,number]}>={
 camera:{label:'Edge-AI Vision Camera',pos:[RX(3),3.1,-0.5]},
 dht:{label:'DHT22 Climate Node',pos:[-1.8,1.6,-3]},
 soil:{label:'Soil Probe',pos:[RX(1),0.45,2]},
 fan:{label:'Exhaust Fan',pos:[0,2,7.1]},
 sprayer:{label:'Spot-Sprayer',pos:[RX(3),2.3,3]}};
function tex(base:string,sp:string[],rep:number){const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d')!;
 g.fillStyle=base;g.fillRect(0,0,256,256);g.globalAlpha=.4;
 for(let i=0;i<2500;i++){g.fillStyle=sp[i%sp.length];g.fillRect(Math.random()*256,Math.random()*256,2+Math.random()*3,2+Math.random()*4);}
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rep,rep);t.colorSpace=THREE.SRGBColorSpace;return t;}
const M=({c,m=0,r=0.7,...p}:any)=><meshStandardMaterial color={c} metalness={m} roughness={r} {...p}/>;

function Crop({blight}:{blight:boolean}){
 const lf=useRef<THREE.InstancedMesh>(null!),rc=useRef<THREE.InstancedMesh>(null!),fr=useRef<THREE.InstancedMesh>(null!),st=useRef<THREE.InstancedMesh>(null!),sk=useRef<THREE.InstancedMesh>(null!);
 const leaf=useMemo(()=>{const s=new THREE.Shape(),n=14,a:number[][]=[],b:number[][]=[];
  for(let k=0;k<=n;k++){const u=k/n,w=Math.sin(Math.PI*Math.pow(u,.8))*.32*(k%2?1.18:.95);a.push([u,w]);b.push([u,-w]);}
  s.moveTo(0,0);a.forEach(p=>s.lineTo(p[0],p[1]));b.reverse().forEach(p=>s.lineTo(p[0],p[1]));return new THREE.ShapeGeometry(s);},[]);
 const D=useMemo(()=>{let sd=7;const r=()=>{sd=(sd*16807)%2147483647;return sd/2147483647;};
  const L:any[]=[],R:any[]=[],F:any[]=[],S:any[]=[];
  for(let i=0;i<6;i++)for(let j=0;j<12;j++){const px=RX(i)+(r()-.5)*.1,pz=PZ(j),bad=i===3&&j>=6,h=1.5+r()*.35;S.push({x:px,z:pz,h});
   for(let n=0;n<7;n++){const y=.35+n*(h-.35)/7,a=r()*6.28,d=.35-n*.07-r()*.25,len=.5-n*.02+r()*.1;R.push({x:px,y,z:pz,a,d,len});
    const dx=Math.cos(a)*Math.cos(d),dy=Math.sin(d),dz=Math.sin(a)*Math.cos(d);
    for(let q=0;q<5;q++){const s=len*(.3+q*.17),side=q===4?0:(q%2?1:-1);
     L.push({x:px+dx*s,y:y+dy*s,z:pz+dz*s,ya:a+side*.9,d:d-.15+(r()-.5)*.3,sc:.2+r()*.06+(q===4?.05:0),roll:-Math.PI/2+(r()-.5)*.5,bad,rr:r()});}}
   for(let f=0;f<4;f++)F.push({x:px+(r()-.5)*.35,y:.5+r()*(h-.8),z:pz+(r()-.5)*.35,sc:.07+r()*.04,c:r()});}
  return{L,R,F,S};},[]);
 useEffect(()=>{const o=new THREE.Object3D(),up=new THREE.Vector3(0,1,0);
  D.L.forEach((l:any,k:number)=>{o.position.set(l.x,l.y,l.z);o.rotation.set(l.roll,-l.ya,l.d,'YZX');o.scale.setScalar(l.sc);o.updateMatrix();lf.current.setMatrixAt(k,o.matrix);});
  D.R.forEach((l:any,k:number)=>{const dir=new THREE.Vector3(Math.cos(l.a)*Math.cos(l.d),Math.sin(l.d),Math.sin(l.a)*Math.cos(l.d));
   o.position.set(l.x+dir.x*l.len/2,l.y+dir.y*l.len/2,l.z+dir.z*l.len/2);o.quaternion.setFromUnitVectors(up,dir);o.scale.set(.012,l.len,.012);o.updateMatrix();rc.current.setMatrixAt(k,o.matrix);});
  const c=new THREE.Color();
  D.F.forEach((f:any,k:number)=>{o.position.set(f.x,f.y,f.z);o.rotation.set(0,0,0);o.scale.set(f.sc,f.sc*.9,f.sc);o.updateMatrix();fr.current.setMatrixAt(k,o.matrix);
   c.set(f.c<.4?'#d62f1f':f.c<.6?'#ef7d22':f.c<.8?'#c0281c':'#6aa84f');fr.current.setColorAt(k,c);});
  D.S.forEach((s:any,k:number)=>{o.rotation.set(0,0,0);o.position.set(s.x,s.h/2,s.z);o.scale.set(.03,s.h,.03);o.updateMatrix();st.current.setMatrixAt(k,o.matrix);
   o.position.set(s.x+.13,1.1,s.z);o.scale.set(.025,2.2,.025);o.updateMatrix();sk.current.setMatrixAt(k,o.matrix);});
  [lf,rc,fr,st,sk].forEach(m=>{m.current.instanceMatrix.needsUpdate=true;});fr.current.instanceColor!.needsUpdate=true;},[D]);
 useEffect(()=>{const c=new THREE.Color(),g=['#2e7d32','#388e3c','#43a047','#2f6b2a'],b=['#a8862f','#7a4a1f','#b5651d','#5a3a1a'];
  D.L.forEach((l:any,k:number)=>{c.set(blight&&l.bad?(l.rr<.8?b[k%4]:'#4c7f2c'):g[k%4]);c.offsetHSL(0,0,(l.rr-.5)*.06);lf.current.setColorAt(k,c);});
  lf.current.instanceColor!.needsUpdate=true;},[blight,D]);
 return <group>
  <instancedMesh ref={lf} args={[leaf,undefined,D.L.length]} castShadow receiveShadow><meshStandardMaterial side={THREE.DoubleSide} roughness={.55}/></instancedMesh>
  <instancedMesh ref={rc} args={[undefined,undefined,D.R.length]}><cylinderGeometry args={[1,1,1,5]}/><M c="#5f8f3a"/></instancedMesh>
  <instancedMesh ref={st} args={[undefined,undefined,72]} castShadow><cylinderGeometry args={[1,1.3,1,6]}/><M c="#6b8f3a"/></instancedMesh>
  <instancedMesh ref={sk} args={[undefined,undefined,72]}><cylinderGeometry args={[1,1,1,5]}/><M c="#8b6a3e"/></instancedMesh>
  <instancedMesh ref={fr} args={[undefined,undefined,D.F.length]} castShadow><sphereGeometry args={[1,12,10]}/><meshStandardMaterial roughness={.35}/></instancedMesh>
 </group>;
}
function Fan({on,z}:{on:boolean;z:number}){
 const r=useRef<THREE.Group>(null!);useFrame((_,dt)=>{if(on)r.current.rotation.z+=dt*14;});
 return <group position={[0,2,z]}>
  {[[0,1.05],[0,-1.05]].map((p,i)=><mesh key={'h'+i} position={[0,p[1],0]}><boxGeometry args={[2.2,.12,.25]}/><M c="#9aa5b1" m={.8} r={.4}/></mesh>)}
  {[-1.05,1.05].map(x=><mesh key={x} position={[x,0,0]}><boxGeometry args={[.12,2.2,.25]}/><M c="#9aa5b1" m={.8} r={.4}/></mesh>)}
  <mesh><torusGeometry args={[.9,.05,8,28]}/><M c="#475569" m={.7}/></mesh>
  <mesh position={[0,0,.02]}><circleGeometry args={[.9,24]}/><meshBasicMaterial color="#0b1215" transparent opacity={.55}/></mesh>
  <group ref={r}>{[0,1,2,3,4].map(i=><mesh key={i} rotation={[0,0,i*Math.PI*2/5]} position={[0,0,.05]}><boxGeometry args={[.22,.8,.02]}/><M c={on?'#38bdf8':'#64748b'}/></mesh>)}<mesh><cylinderGeometry args={[.1,.1,.12,12]} /><M c="#1e293b"/></mesh></group></group>;
}
function Pulse({c,speed=6}:{c:string;speed?:number}){const m=useRef<THREE.Mesh>(null!);const l=useRef<THREE.PointLight>(null!);
 useFrame(({clock})=>{const s=1+.35*Math.sin(clock.elapsedTime*speed);m.current.scale.setScalar(s);l.current.intensity=3+2*Math.sin(clock.elapsedTime*speed);});
 return <group><mesh ref={m}><sphereGeometry args={[.2]}/><meshBasicMaterial color={c}/></mesh><pointLight ref={l} color={c} distance={6}/></group>;}
function Rig({selected}:{selected:string|null}){const {camera,controls}=useThree() as any;const n=useRef(0);
 useEffect(()=>{n.current=100;},[selected]);
 useFrame(()=>{if(n.current<=0||!controls)return;n.current--;
  const tp=selected?new THREE.Vector3(...NODES[selected].pos):new THREE.Vector3(0,1,0);
  const cp=selected?tp.clone().add(new THREE.Vector3(3,1.5,4)):new THREE.Vector3(16,10,20);
  controls.target.lerp(tp,.08);camera.position.lerp(cp,.08);controls.update();});return null;}
function Tree({p,s}:{p:number[];s:number}){return <group position={p as any} scale={s}>
 <mesh position={[0,1.2,0]} castShadow><cylinderGeometry args={[.2,.3,2.4,6]}/><M c="#5b3d24"/></mesh>
 {[[0,3.2,0,1.6,'#2f6b2f'],[.5,4.2,.2,1.2,'#3a7d36'],[-.5,3.9,-.3,1.3,'#2a5f2c']].map((b:any,i)=><mesh key={i} position={[b[0],b[1],b[2]]} castShadow><icosahedronGeometry args={[b[3],1]}/><M c={b[4]} flatShading r={.9}/></mesh>)}</group>;}
export default function FarmTwin3D({t,selected,onSelect}:{t:T;selected:string|null;onSelect:(k:string|null)=>void}){
 const e=useMemo(()=>evaluate(t),[t]);
 const grass=useMemo(()=>tex('#4f7a34',['#3f6a2a','#5e8a3c','#6f9a45'],60),[]);
 const soil=useMemo(()=>tex('#3a2616',['#2a1a0e','#4b3220','#5a3d26'],6),[]);
 const trees=useMemo(()=>Array.from({length:30},(_,i)=>{const a=i*2.4,r=38+(i*7%14);return{p:[Math.cos(a)*r,0,Math.sin(a)*r],s:.9+(i%5)*.2};}),[]);
 const status:any={camera:t.blight?'⚠ BLIGHT':'SCANNING',dht:`${t.temp.toFixed(0)}°C · ${t.hum.toFixed(0)}%`,soil:`${t.soil.toFixed(0)}%`,fan:e.fan?'ON':'OFF',sprayer:e.spray?'SPRAYING':'IDLE'};
 const active:any={camera:t.blight,dht:t.hum>85,soil:false,fan:e.fan,sprayer:e.spray};
 const Dev=(k:string,child:any)=><group key={k} position={NODES[k].pos} onClick={(ev:any)=>{ev.stopPropagation();onSelect(k);}}>
  {child}
  {selected===k&&<mesh rotation={[Math.PI/2,0,0]}><torusGeometry args={[.7,.03,8,40]}/><meshBasicMaterial color="#34d399"/></mesh>}
  <Html center distanceFactor={14} position={[0,k==='fan'?1.5:.85,0]}><div onClick={()=>onSelect(k)} style={{cursor:'pointer',whiteSpace:'nowrap',padding:'3px 9px',fontSize:11,color:'#e5f5ee',background:'rgba(10,25,22,.78)',border:`1px solid ${active[k]?'#f87171':'rgba(110,231,183,.5)'}`,borderRadius:8,backdropFilter:'blur(6px)'}}><b>{NODES[k].label}</b> · <span style={{color:active[k]?'#fca5a5':'#6ee7b7'}}>{status[k]}</span></div></Html></group>;
 return <Canvas shadows dpr={[1,1.75]} camera={{position:[16,10,20],fov:50}} style={{position:'absolute',inset:0}} onPointerMissed={()=>onSelect(null)}>
  <Sky sunPosition={[100,45,60]} turbidity={6} rayleigh={1.5}/><fog attach="fog" args={['#cfe3ee',45,140]}/>
  <ambientLight intensity={.55}/><hemisphereLight args={['#bcd8ff','#4a5a2a',.5]}/>
  <directionalLight position={[20,28,14]} intensity={1.6} castShadow shadow-mapSize={[2048,2048]} shadow-camera-left={-24} shadow-camera-right={24} shadow-camera-top={24} shadow-camera-bottom={-24} shadow-camera-far={90}/>
  {/* ground, path, hills, fields */}
  <mesh rotation={[-Math.PI/2,0,0]} receiveShadow><circleGeometry args={[120,48]}/><meshStandardMaterial map={grass} roughness={1}/></mesh>
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,.02,0]} receiveShadow><planeGeometry args={[13.5,15.5]}/><meshStandardMaterial map={soil} roughness={1}/></mesh>
  <mesh rotation={[-Math.PI/2,0,0]} position={[0,.03,-26]} receiveShadow><planeGeometry args={[3,24]}/><M c="#a58b63" r={1}/></mesh>
  {[[-70,-90,'#6f8f7a',40],[0,-110,'#5f8068',50],[75,-85,'#6c8c78',38],[-100,10,'#6a8a74',34]].map((h:any,i)=><mesh key={i} position={[h[0],0,h[1]]} scale={[1.8,1,1]}><sphereGeometry args={[h[3],24,12,0,6.28,0,1.57]}/><M c={h[2]} r={1} flatShading/></mesh>)}
  {Array.from({length:9}).map((_,i)=><mesh key={i} position={[18+i*1.6,.2,0]} receiveShadow><boxGeometry args={[.9,.4,26]}/><M c={i%2?'#5c9a3a':'#6aa84f'}/></mesh>)}
  {Array.from({length:7}).map((_,i)=><mesh key={i} position={[-18-i*1.8,.18,0]} receiveShadow><boxGeometry args={[1,.35,26]}/><M c={i%2?'#c9b458':'#d6c46a'}/></mesh>)}
  {trees.map((tr,i)=><Tree key={i} p={tr.p} s={tr.s}/>)}
  {/* fence */}
  {Array.from({length:9}).map((_,i)=>[-14,14].map(x=><mesh key={x+'_'+i} position={[x,.65,-16+i*4]} castShadow><boxGeometry args={[.14,1.3,.14]}/><M c="#6b4a2b"/></mesh>))}
  {Array.from({length:8}).map((_,i)=><mesh key={'b'+i} position={[-14+i*4,.65,16]} castShadow><boxGeometry args={[.14,1.3,.14]}/><M c="#6b4a2b"/></mesh>)}
  {[.6,1.1].map(y=><group key={y}><mesh position={[-14,y,0]}><boxGeometry args={[.06,.08,32]}/><M c="#8b6a3e"/></mesh><mesh position={[14,y,0]}><boxGeometry args={[.06,.08,32]}/><M c="#8b6a3e"/></mesh><mesh position={[0,y,16]}><boxGeometry args={[28,.08,.06]}/><M c="#8b6a3e"/></mesh></group>)}
  {/* shed, tank, solar farm */}
  <group position={[-10,0,-5]}><mesh position={[0,1.2,0]} castShadow receiveShadow><boxGeometry args={[3.4,2.4,3]}/><M c="#b9a98a"/></mesh><mesh position={[0,2.6,0]} rotation={[0,0,Math.PI/2]} castShadow><cylinderGeometry args={[1.9,1.9,3.6,3]}/><M c="#8a3b2c"/></mesh><mesh position={[0,.9,1.51]}><boxGeometry args={[1,1.8,.05]}/><M c="#4a3524"/></mesh></group>
  <group position={[-10,0,3]}><mesh position={[0,1.5,0]} castShadow><cylinderGeometry args={[1.2,1.2,3,20]}/><M c="#3b6f8f" m={.3} r={.5}/></mesh><mesh position={[0,3.1,0]}><cylinderGeometry args={[1.25,1.2,.2,20]}/><M c="#2d566f"/></mesh></group>
  <group position={[10,0,-7]}>{[-2.2,0,2.2].map(x=><group key={x} position={[x,1.1,0]} rotation={[-.7,0,0]}><mesh castShadow><boxGeometry args={[2,.06,1.6]}/><M c="#13264d" m={.6} r={.25}/></mesh><mesh position={[0,.04,0]}><boxGeometry args={[1.9,.01,1.5]}/><M c="#27408b" m={.7} r={.2}/></mesh></group>)}
   <mesh position={[0,.4,-1]} castShadow><boxGeometry args={[1.2,.8,.7]}/><M c="#e2e8f0"/></mesh><Html position={[0,1.9,0]} center distanceFactor={18}><div style={{fontSize:11,padding:'2px 8px',borderRadius:8,background:'rgba(10,25,22,.75)',color:'#fde68a'}}>☀ Solar + Battery · {t.battery.toFixed(0)}%</div></Html></group>
  {/* high tunnel */}
  <group scale={[1,.7,1]}>
   <mesh rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[6,6,14,48,1,true,Math.PI/2,Math.PI]}/><meshPhysicalMaterial color="#d6eef5" transparent opacity={.14} roughness={.08} side={THREE.DoubleSide} depthWrite={false}/></mesh>
   {[-7,-5,-3,-1,1,3,5,7].map(z=><mesh key={z} position={[0,0,z]}><torusGeometry args={[6,.07,8,48,Math.PI]}/><M c="#aab4be" m={.9} r={.3}/></mesh>)}
   {[7,-7].map(z=><mesh key={z} position={[0,0,z]}><circleGeometry args={[6,48,0,Math.PI]}/><meshPhysicalMaterial color="#e8f4f7" transparent opacity={.22} side={THREE.DoubleSide} depthWrite={false}/></mesh>)}
  </group>
  <mesh position={[0,.12,0]}><boxGeometry args={[.1,.1,14]}/><M c="#94a3b8" m={.9}/></mesh>
  {[0,1,2,3,4,5].map(i=><group key={i}><mesh position={[RX(i),.2,0]} receiveShadow><boxGeometry args={[1.1,.4,13]}/><meshStandardMaterial map={soil} roughness={1}/></mesh>
   <mesh position={[RX(i)-.2,.41,0]}><cylinderGeometry args={[.012,.012,13,6]}/><M c="#111"/></mesh><mesh position={[RX(i),1.95,0]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.008,.008,13,4]}/><M c="#d1d5db" m={.8}/></mesh></group>)}
  <Crop blight={t.blight}/>
  {t.blight&&<mesh rotation={[-Math.PI/2,0,0]} position={[RX(3),.05,3]}><planeGeometry args={[1.5,5.3]}/><meshBasicMaterial color="#ef4444" transparent opacity={.28}/></mesh>}
  {e.fan&&<Sparkles count={160} scale={[10,3,13]} position={[0,1.8,0]} size={6} speed={.4} color="#ffffff" opacity={.35}/>}
  <Fan on={e.fan} z={7.1}/><Fan on={e.fan} z={-7.1}/>
  {/* edge devices */}
  {Dev('fan',<group position={[0,0,0]}><mesh visible={false}><sphereGeometry args={[1.2]}/></mesh></group>)}
  {Dev('camera',<group>
    <mesh position={[0,.55,0]}><cylinderGeometry args={[.03,.03,1.1,8]}/><M c="#64748b" m={.8}/></mesh>
    <group rotation={[.5,0,0]}><mesh castShadow><boxGeometry args={[.36,.24,.5]}/><M c="#e5e7eb" m={.3} r={.4}/></mesh>
     <mesh position={[0,0,.3]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.09,.11,.14,16]}/><M c="#0b0f14" m={.9} r={.1}/></mesh>
     <mesh position={[.12,.14,-.1]}><sphereGeometry args={[.035]}/><meshBasicMaterial color={t.blight?'#ef4444':'#22c55e'}/></mesh>
     <mesh position={[0,0,2.9]} rotation={[-Math.PI/2,0,0]}><coneGeometry args={[1.5,5,24,1,true]}/><meshBasicMaterial color={t.blight?'#ef4444':'#22d3ee'} transparent opacity={t.blight?.14:.06} side={THREE.DoubleSide} depthWrite={false}/></mesh></group></group>)}
  {Dev('dht',<group>
    <mesh position={[0,-.8,0]}><cylinderGeometry args={[.035,.035,1.6,8]}/><M c="#64748b" m={.8}/></mesh>
    {[0,1,2,3,4].map(i=><mesh key={i} position={[0,-.12+i*.06,0]}><cylinderGeometry args={[.24,.2,.03,16]}/><M c="#f8fafc"/></mesh>)}
    <mesh position={[0,.28,0]} rotation={[-.4,0,0]}><boxGeometry args={[.5,.03,.35]}/><M c="#1e3a8a" m={.6} r={.25}/></mesh></group>)}
  {Dev('soil',<group>
    {[-.05,.05].map(x=><mesh key={x} position={[x,-.2,0]}><cylinderGeometry args={[.012,.012,.5,6]}/><M c="#cbd5e1" m={.9}/></mesh>)}
    <mesh position={[0,.08,0]} castShadow><boxGeometry args={[.22,.16,.14]}/><M c="#f97316"/></mesh>
    <mesh position={[.08,.35,0]}><cylinderGeometry args={[.008,.008,.5,5]}/><M c="#111"/></mesh></group>)}
  {Dev('sprayer',<group>
    <mesh rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.04,.04,5.3,10]}/><M c="#2563eb" m={.4}/></mesh>
    <mesh position={[0,0,-2.9]} castShadow><boxGeometry args={[.28,.22,.3]}/><M c="#1d4ed8"/></mesh>
    {[-1.5,0,1.5].map(z=><group key={z} position={[0,0,z]}><mesh position={[0,-.1,0]}><coneGeometry args={[.07,.14,10]}/><M c="#e2e8f0" m={.8}/></mesh>
     {e.spray&&<mesh position={[0,-1.05,0]}><coneGeometry args={[.7,1.8,20,1,true]}/><meshBasicMaterial color="#22d3ee" transparent opacity={.22} depthWrite={false}/></mesh>}</group>)}
    {e.spray&&<><Pulse c="#ff2a2a"/><Sparkles count={90} scale={[1.4,2,4.2]} position={[0,-1,0]} size={5} speed={3} color="#67e8f9"/></>}</group>)}
  <OrbitControls makeDefault maxPolarAngle={Math.PI/2.05} minDistance={3} maxDistance={60}/>
  <Rig selected={selected}/>
 </Canvas>;
}
