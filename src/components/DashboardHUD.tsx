'use client';
import {useEffect,useRef,useState} from 'react';
import {Thermometer,Droplets,Sprout,BatteryCharging,WifiOff,Wifi,Bot,Swords,X} from 'lucide-react';
import {BarChart,Bar,XAxis,YAxis,Tooltip,ResponsiveContainer,Cell} from 'recharts';
import {T,SCEN_LABEL,evaluate} from '@/lib/engine';
import {NODES} from './FarmTwin3D';
export default function DashboardHUD({t,mode,setMode,scen,setScen,liveOk,selected,onSelect}:any){
 const e=evaluate(t); const [gt,setGt]=useState(false); const [feed,setFeed]=useState<{ts:string;a:number;n:string;m:string}[]>([]);
 const last=useRef('');
 useEffect(()=>{const key=JSON.stringify(t); if(key===last.current)return; last.current=key;
  const ts=new Date().toLocaleTimeString();
  setFeed(f=>[...e.logs.map(l=>({ts,a:l.a,n:l.n,m:l.m})).reverse(),...f].slice(0,40));},[t]);
 const G=({i,l,v,c}:any)=><div className="glass px-3 py-2 flex items-center gap-2 min-w-[130px]"><i.type {...i.props} size={18} className={c}/><div><div className="text-[10px] opacity-60">{l}</div><div className="font-semibold text-sm">{v}</div></div></div>;
 const chart=[{n:'Blanket spray',v:e.game.blanket},{n:'Edge-AI spot-spray',v:e.game.edge}];
 const node=selected?NODES[selected]:null;
 const nodeVal:any={camera:t.blight?'Lesion detected – Row 4 Zone B':'No anomaly',dht:`${t.temp.toFixed(1)}°C / ${t.hum.toFixed(0)}% RH`,soil:`${t.soil.toFixed(0)}% moisture`,fan:e.fan?'RUNNING':'Idle',sprayer:e.spray?'SPRAYING Zone B':'Idle'};
 return <>
  <div className="absolute top-3 left-3 right-3 flex flex-wrap gap-2 items-center pointer-events-none">
   <div className="glass px-3 py-2 pointer-events-auto"><b>mandi.pk</b> <span className="opacity-60 text-xs">Edge-AI Tomato Farm Twin</span></div>
   <G i={<Thermometer/>} l="Temp" v={`${t.temp.toFixed(1)} °C`} c="text-orange-300"/>
   <G i={<Droplets/>} l="Humidity" v={`${t.hum.toFixed(0)} %`} c={t.hum>85?'text-red-400':'text-sky-300'}/>
   <G i={<Sprout/>} l="Soil" v={`${t.soil.toFixed(0)} %`} c="text-emerald-300"/>
   <G i={<BatteryCharging/>} l="Solar/Battery" v={`${t.battery.toFixed(0)} %`} c="text-yellow-300"/>
   <G i={t.offline?<WifiOff/>:<Wifi/>} l="Resilience" v={t.offline?'OFFLINE – edge active':'Online + edge'} c={t.offline?'text-amber-300':'text-emerald-300'}/>
  </div>
  <div className="absolute left-3 bottom-3 glass p-3 w-[330px] max-w-[92vw] text-sm">
   <div className="flex gap-1 mb-2">{['demo','live'].map(m=><button key={m} onClick={()=>setMode(m)} className={`px-3 py-1 rounded-lg text-xs ${mode===m?'bg-emerald-500 text-black':'bg-white/10'}`}>{m==='demo'?'Demo scenarios':'Live Wokwi'}</button>)}</div>
   {mode==='live'?<div className="text-xs opacity-80">{liveOk?'Streaming live from Wokwi ESP32 ✔':'Waiting for Wokwi data (showing defaults)…'}</div>
   :<div className="grid grid-cols-2 gap-1">{Object.keys(SCEN_LABEL).map(k=><button key={k} onClick={()=>setScen(k)} className={`px-2 py-1.5 rounded-lg text-xs text-left ${scen===k?'bg-emerald-500 text-black':'bg-white/10 hover:bg-white/20'}`}>{SCEN_LABEL[k]}</button>)}</div>}
   <button onClick={()=>setGt(true)} className="mt-2 w-full bg-indigo-500/80 rounded-lg py-1.5 text-xs flex items-center justify-center gap-1"><Swords size={14}/>Game Theory Panel</button>
  </div>
  <div className="absolute right-3 bottom-3 top-24 glass p-3 w-[360px] max-w-[92vw] flex flex-col">
   <div className="flex items-center gap-2 mb-2 text-sm font-semibold"><Bot size={16}/>4-Agent Pipeline <span className="ml-auto text-xs opacity-70">Risk {e.risk}/100</span></div>
   <div className="overflow-y-auto text-xs space-y-2 flex-1">{feed.map((l,i)=><div key={i} className="border-l-2 border-emerald-400/60 pl-2"><div className="opacity-50">{l.ts} · Agent {l.a} — {l.n}</div><div>{l.m}</div></div>)}</div>
  </div>
  {node&&<div className="absolute top-24 left-3 glass p-3 w-60 text-sm"><div className="flex"><b>{node.label}</b><X size={16} className="ml-auto cursor-pointer" onClick={()=>onSelect(null)}/></div><div className="mt-1 text-emerald-300">{nodeVal[selected]}</div><div className="text-[11px] opacity-60 mt-1">Live card · updates with telemetry</div></div>}
  {gt&&<div className="absolute inset-0 bg-black/60 flex items-center justify-center p-4" onClick={()=>setGt(false)}><div className="glass p-5 w-[640px] max-w-full" onClick={ev=>ev.stopPropagation()}>
   <div className="flex mb-3"><b>Game Theory: Information Asymmetry & Chemical Cost</b><X className="ml-auto cursor-pointer" onClick={()=>setGt(false)}/></div>
   <div className="text-xs opacity-70 mb-1">Payoff matrix (You , Neighbour) — anonymous mesh makes “Share” the dominant strategy.</div>
   <table className="w-full text-xs mb-4 border-collapse"><thead><tr><th/><th className="p-1 border border-white/10">Neighbour: Share</th><th className="p-1 border border-white/10">Neighbour: Hide</th></tr></thead>
    <tbody>{e.game.matrix.map((r:string[],i:number)=><tr key={i}>{r.map((c,j)=><td key={j} className="p-1 border border-white/10">{c}</td>)}</tr>)}</tbody></table>
   <div className="text-xs opacity-70">Fungicide cost index: blanket vs targeted (≈{e.game.saving}% reduction, zero crop loss)</div>
   <div style={{height:160}}><ResponsiveContainer><BarChart data={chart}><XAxis dataKey="n" stroke="#9ca3af" fontSize={11}/><YAxis stroke="#9ca3af" fontSize={11}/><Tooltip/><Bar dataKey="v">{chart.map((_,i)=><Cell key={i} fill={i?'#34d399':'#f87171'}/>)}</Bar></BarChart></ResponsiveContainer></div>
  </div></div>}
 </>;
}
