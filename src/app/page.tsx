'use client';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { SCEN, T } from '@/lib/engine';
import DashboardHUD from '@/components/DashboardHUD';
import type { TwinAction, TwinActuation } from '@/components/FarmTwin3D';

const FarmTwin3D = dynamic(() => import('@/components/FarmTwin3D'), { ssr: false });

export default function Page() {
  const [mode, setMode] = useState<'demo' | 'live'>('demo');
  const [scen, setScen] = useState('normal');
  const [live, setLive] = useState<T | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState(true);
  const [actuation, setActuation] = useState<TwinActuation>({ sprayZones: [], fanZones: [] });
  const sprayTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    if (mode !== 'live') return;
    const f = async () => {
      try {
        const r = await (await fetch('/api/telemetry', { cache: 'no-store' })).json();
        setLive(r.fresh ? r.t : null);
      } catch {
        setLive(null);
      }
    };
    f();
    const id = setInterval(f, 2000);
    return () => clearInterval(id);
  }, [mode]);

  useEffect(() => () => {
    sprayTimers.current.forEach((timer) => clearTimeout(timer));
    sprayTimers.current.clear();
  }, []);

  const onApproveAction = (zoneId: string, action: TwinAction) => {
    if (action === 'fan') {
      setActuation((current) => ({
        ...current,
        fanZones: current.fanZones.includes(zoneId)
          ? current.fanZones.filter((id) => id !== zoneId)
          : [...current.fanZones, zoneId],
      }));
      return;
    }

    const previousTimer = sprayTimers.current.get(zoneId);
    if (previousTimer) clearTimeout(previousTimer);
    setActuation((current) => ({
      ...current,
      sprayZones: current.sprayZones.includes(zoneId)
        ? current.sprayZones
        : [...current.sprayZones, zoneId],
    }));
    sprayTimers.current.set(zoneId, setTimeout(() => {
      sprayTimers.current.delete(zoneId);
      setActuation((current) => ({
        ...current,
        sprayZones: current.sprayZones.filter((id) => id !== zoneId),
      }));
    }, 8500));
  };

  const t: T = mode === 'live' ? live || SCEN.normal : SCEN[scen];

  return (
    <main className="relative w-screen h-screen">
      <FarmTwin3D
        t={t}
        selected={sel}
        onSelect={setSel}
        showLabels={showLabels}
        actuation={actuation}
        onApproveAction={onApproveAction}
      />
      <DashboardHUD
        t={t}
        mode={mode}
        setMode={setMode}
        scen={scen}
        setScen={setScen}
        liveOk={!!live}
        selected={sel}
        onSelect={setSel}
        showLabels={showLabels}
        setShowLabels={setShowLabels}
      />
    </main>
  );
}