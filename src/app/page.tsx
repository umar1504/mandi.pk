'use client';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { SCEN, T } from '@/lib/engine';
import DashboardHUD from '@/components/DashboardHUD';

const FarmTwin3D = dynamic(() => import('@/components/FarmTwin3D'), { ssr: false });

export default function Page() {
  const [mode, setMode] = useState<'demo' | 'live'>('demo');
  const [scen, setScen] = useState('normal');
  const [live, setLive] = useState<T | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useState(true);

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

  const t: T = mode === 'live' ? live || SCEN.normal : SCEN[scen];

  return (
    <main className="relative w-screen h-screen">
      <FarmTwin3D t={t} selected={sel} onSelect={setSel} showLabels={showLabels} />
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