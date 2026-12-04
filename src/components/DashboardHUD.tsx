'use client';
import { useEffect, useRef, useState } from 'react';
import {
  Thermometer,
  Droplets,
  Sprout,
  BatteryCharging,
  WifiOff,
  Wifi,
  Bot,
  Swords,
  X,
  CloudSun,
  CloudRain,
  CloudFog,
  Camera,
  Eye,
  EyeOff,
  PanelRightClose,
  PanelRightOpen,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import Image from 'next/image';
import { T, SCEN_LABEL, evaluate, Weather, WEATHER_LABEL } from '@/lib/engine';
import { NODES } from './FarmTwin3D';

export default function DashboardHUD({
  t,
  mode,
  setMode,
  scen,
  setScen,
  liveOk,
  selected,
  onSelect,
  showLabels = true,
  setShowLabels,
}: any) {
  const e = evaluate(t);
  const [gt, setGt] = useState(false);
  const [showAgent, setShowAgent] = useState(true);
  const [showLeft, setShowLeft] = useState(true);
  const [feed, setFeed] = useState<{ ts: string; a: number; n: string; m: string }[]>([]);
  const last = useRef('');
  const weather: Weather = e.weather;

  useEffect(() => {
    const key = JSON.stringify(t);
    if (key === last.current) return;
    last.current = key;
    const ts = new Date().toLocaleTimeString();
    setFeed((f) =>
      [...e.logs.map((l) => ({ ts, a: l.a, n: l.n, m: l.m })).reverse(), ...f].slice(0, 40)
    );
  }, [t]);

  const setWeather = async (w: Weather) => {
    try {
      await fetch('/api/telemetry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          temp: t.temp,
          hum: t.hum,
          soil: t.soil,
          blight: t.blight,
          battery: t.battery,
          offline: t.offline,
          weather: w,
          cameraZone: t.cameraZone ?? null,
        }),
      });
    } catch {
      /* ignore */
    }
  };

  const G = ({ i, l, v, c }: any) => (
    <div className="glass px-3 py-2 flex items-center gap-2 min-w-[120px]">
      <i.type {...i.props} size={16} className={c} />
      <div>
        <div className="text-[10px] opacity-60">{l}</div>
        <div className="font-semibold text-sm">{v}</div>
      </div>
    </div>
  );

  const chart = [
    { n: 'Blanket spray', v: e.game.blanket },
    { n: 'Edge-AI spot-spray', v: e.game.edge },
  ];

  const node = selected ? NODES[selected] : null;

  const nodeVal: any = {
    'CAM-Z1A': t.blight && (t.cameraZone ?? 'CAM-Z4B') === 'CAM-Z1A'
      ? 'Early blight risk · North Block A'
      : 'Healthy · North Block A',
    'CAM-Z4B': t.blight && (t.cameraZone ?? 'CAM-Z4B') === 'CAM-Z4B'
      ? 'Early blight risk · Central Block B'
      : 'Healthy · Central Block B',
    'CAM-Z6C': t.blight && (t.cameraZone ?? 'CAM-Z4B') === 'CAM-Z6C'
      ? 'Early blight risk · South Block C'
      : 'Healthy · South Block C',
    dht: `${t.temp.toFixed(1)}°C / ${t.hum.toFixed(0)}% RH`,
    soil: `${t.soil.toFixed(0)}% moisture`,
    fan: e.fan ? 'Ventilation advised · approval required' : 'Idle · approval required',
    sprayer: t.blight ? 'Targeted action · approval required' : 'Idle · approval required',
  };

  const weatherIcon = (w: Weather) =>
    w === 'sunny' ? CloudSun : w === 'humid' ? CloudFog : CloudRain;

  return (
    <>
      {/* Top bar – always visible */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap gap-2 items-center pointer-events-none z-20">
        <div className="glass px-2 py-1 pointer-events-auto flex items-center gap-2">
          <Image
            src="/mandi-logo.jpg"
            alt="mandi.pk"
            width={48}
            height={48}
            priority
            className="rounded-lg bg-white object-contain"
          />
          <span className="opacity-75 text-xs">Edge-AI Tomato Farm Twin</span>
        </div>
        <G i={<Thermometer />} l="Temp" v={`${t.temp.toFixed(1)} °C`} c="text-orange-300" />
        <G
          i={<Droplets />}
          l="Humidity"
          v={`${t.hum.toFixed(0)} %`}
          c={t.hum > 85 ? 'text-red-400' : 'text-sky-300'}
        />
        <G i={<Sprout />} l="Soil" v={`${t.soil.toFixed(0)} %`} c="text-emerald-300" />
        <G
          i={<BatteryCharging />}
          l="Solar/Battery"
          v={`${t.battery.toFixed(0)} %`}
          c="text-yellow-300"
        />
        <G
          i={t.offline ? <WifiOff /> : <Wifi />}
          l="Resilience"
          v={t.offline ? 'OFFLINE – edge active' : 'Online + edge'}
          c={t.offline ? 'text-amber-300' : 'text-emerald-300'}
        />
        <G
          i={(() => {
            const Icon = weatherIcon(weather);
            return <Icon />;
          })()}
          l="Weather"
          v={WEATHER_LABEL[weather]}
          c={
            weather === 'sunny'
              ? 'text-amber-300'
              : weather === 'humid'
                ? 'text-sky-300'
                : 'text-blue-300'
          }
        />
      </div>

      {/* Floating UI toggles (top-right of left area) */}
      <div className="absolute top-20 left-3 z-30 flex flex-col gap-1.5 pointer-events-auto">
        <button
          onClick={() => setShowLeft((v) => !v)}
          className="glass px-2.5 py-1.5 text-xs flex items-center gap-1.5 hover:bg-white/10"
          title={showLeft ? 'Hide controls' : 'Show controls'}
        >
          {showLeft ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
          {showLeft ? 'Hide panel' : 'Show panel'}
        </button>
        <button
          onClick={() => setShowAgent((v) => !v)}
          className="glass px-2.5 py-1.5 text-xs flex items-center gap-1.5 hover:bg-white/10"
          title={showAgent ? 'Hide agent feed' : 'Show agent feed'}
        >
          <Bot size={14} />
          {showAgent ? 'Hide agents' : 'Show agents'}
        </button>
        {setShowLabels && (
          <button
            onClick={() => setShowLabels((v: boolean) => !v)}
            className="glass px-2.5 py-1.5 text-xs flex items-center gap-1.5 hover:bg-white/10"
            title={showLabels ? 'Hide 3D labels' : 'Show 3D labels'}
          >
            {showLabels ? <EyeOff size={14} /> : <Eye size={14} />}
            {showLabels ? 'Hide labels' : 'Show labels'}
          </button>
        )}
      </div>

      {/* Left control panel */}
      {showLeft && (
        <div className="absolute left-3 bottom-3 glass p-3 w-[340px] max-w-[92vw] text-sm z-20">
          <div className="flex gap-1 mb-2">
            {(['demo', 'live'] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1 rounded-lg text-xs ${
                  mode === m ? 'bg-emerald-500 text-black' : 'bg-white/10'
                }`}
              >
                {m === 'demo' ? 'Demo scenarios' : 'Live Wokwi'}
              </button>
            ))}
          </div>

          {mode === 'live' ? (
            <div className="text-xs opacity-80 mb-2">
              {liveOk
                ? 'Streaming live from Wokwi ESP32 ✔'
                : 'Waiting for Wokwi data (showing defaults)…'}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1 mb-2">
              {Object.keys(SCEN_LABEL).map((k) => (
                <button
                  key={k}
                  onClick={() => setScen(k)}
                  className={`px-2 py-1.5 rounded-lg text-xs text-left ${
                    scen === k ? 'bg-emerald-500 text-black' : 'bg-white/10 hover:bg-white/20'
                  }`}
                >
                  {SCEN_LABEL[k]}
                </button>
              ))}
            </div>
          )}

          <div className="text-[10px] opacity-60 mb-1 mt-1">Weather (demo override)</div>
          <div className="grid grid-cols-3 gap-1 mb-2">
            {(['sunny', 'humid', 'rain'] as Weather[]).map((w) => {
              const Icon = weatherIcon(w);
              return (
                <button
                  key={w}
                  onClick={() => setWeather(w)}
                  className={`px-2 py-1.5 rounded-lg text-xs flex items-center justify-center gap-1 ${
                    weather === w ? 'bg-sky-500 text-black' : 'bg-white/10 hover:bg-white/20'
                  }`}
                >
                  <Icon size={12} />
                  {w === 'sunny' ? 'Sunny' : w === 'humid' ? 'Humid' : 'Rain'}
                </button>
              );
            })}
          </div>

          <div className="text-[10px] opacity-50 mb-2 leading-tight">
            Vision inference is <b>simulated / stubbed</b>. Cameras map FOV → field blocks & zones.
          </div>

          <button
            onClick={() => setGt(true)}
            className="w-full bg-indigo-500/80 rounded-lg py-1.5 text-xs flex items-center justify-center gap-1"
          >
            <Swords size={14} />
            Game Theory Panel
          </button>
        </div>
      )}

      {/* Right agent feed */}
      {showAgent && (
        <div className="absolute right-3 bottom-3 top-24 glass p-3 w-[360px] max-w-[92vw] flex flex-col z-20">
          <div className="flex items-center gap-2 mb-2 text-sm font-semibold">
            <Bot size={16} />
            4-Agent Pipeline
            <span className="ml-auto text-xs opacity-70">Risk {e.risk}/100</span>
            <button
              onClick={() => setShowAgent(false)}
              className="ml-1 opacity-60 hover:opacity-100"
              title="Hide"
            >
              <X size={14} />
            </button>
          </div>
          <div className="overflow-y-auto text-xs space-y-2 flex-1">
            {feed.map((l, i) => (
              <div key={i} className="border-l-2 border-emerald-400/60 pl-2">
                <div className="opacity-50">
                  {l.ts} · Agent {l.a} — {l.n}
                </div>
                <div>{l.m}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Selected node card */}
      {node && (
        <div className="absolute top-24 left-3 glass p-3 w-64 text-sm z-20">
          <div className="flex">
            <b className="flex items-center gap-1">
              {selected?.startsWith('CAM-') && <Camera size={14} />}
              {node.label}
            </b>
            <X size={16} className="ml-auto cursor-pointer" onClick={() => onSelect(null)} />
          </div>
          <div className="mt-1 text-emerald-300">{nodeVal[selected]}</div>
          {node.coverage && (
            <div className="text-[11px] opacity-70 mt-1">Coverage: {node.coverage}</div>
          )}
          <div className="text-[11px] opacity-60 mt-1">
            Live card · updates with telemetry · vision is simulated
          </div>
        </div>
      )}

      {/* Game Theory Modal – high z-index so 3D Html labels never appear on top */}
      {gt && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-[100]"
          onClick={() => setGt(false)}
        >
          <div
            className="glass p-5 w-[640px] max-w-full relative"
            onClick={(ev) => ev.stopPropagation()}
            style={{ zIndex: 101 }}
          >
            <div className="flex mb-3">
              <b>Game Theory: Information Asymmetry & Chemical Cost</b>
              <X className="ml-auto cursor-pointer" onClick={() => setGt(false)} />
            </div>
            <div className="text-xs opacity-70 mb-1">
              Payoff matrix (You , Neighbour) — anonymous mesh makes “Share” the dominant strategy.
            </div>
            <table className="w-full text-xs mb-4 border-collapse">
              <thead>
                <tr>
                  <th />
                  <th className="p-1 border border-white/10">Neighbour: Share</th>
                  <th className="p-1 border border-white/10">Neighbour: Hide</th>
                </tr>
              </thead>
              <tbody>
                {e.game.matrix.map((r: string[], i: number) => (
                  <tr key={i}>
                    {r.map((c, j) => (
                      <td key={j} className="p-1 border border-white/10">
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-xs opacity-70 mb-2">
              Fungicide cost index: blanket vs targeted (≈{e.game.saving}% reduction, zero crop loss)
            </div>
            <div style={{ height: 160 }}>
              <ResponsiveContainer>
                <BarChart data={chart}>
                  <XAxis dataKey="n" stroke="#9ca3af" fontSize={11} />
                  <YAxis stroke="#9ca3af" fontSize={11} />
                  <Tooltip />
                  <Bar dataKey="v">
                    {chart.map((_, i) => (
                      <Cell key={i} fill={i ? '#34d399' : '#f87171'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </>
  );
}