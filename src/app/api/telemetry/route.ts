import { NextResponse } from 'next/server';
import { SCEN, T, evaluate, Weather } from '@/lib/engine';

const g: any = globalThis as any;
if (!g.__tel) g.__tel = { t: null, ts: 0 };

const H = { 'Cache-Control': 'no-store' };

function normalizeWeather(v: any): Weather | undefined {
  if (v === 'sunny' || v === 'humid' || v === 'rain') return v;
  return undefined;
}

export async function GET() {
  const { t, ts } = g.__tel;
  const age = Date.now() - ts;
  return NextResponse.json(
    { t, ts, fresh: !!t && age < 10000, eval: t ? evaluate(t) : null },
    { headers: H }
  );
}

export async function POST(req: Request) {
  try {
    const b = await req.json();

    if (b.scenario && SCEN[b.scenario]) {
      g.__tel = { t: { ...SCEN[b.scenario] }, ts: Date.now() };
    } else {
      const weather = normalizeWeather(b.weather);
      const cameraZone =
        typeof b.cameraZone === 'string' || b.cameraZone === null
          ? b.cameraZone
          : undefined;

      const next: T = {
        temp: +b.temp,
        hum: +b.hum,
        soil: +b.soil,
        blight: !!b.blight,
        battery: +(b.battery ?? 90),
        offline: !!b.offline,
        ...(weather ? { weather } : {}),
        ...(cameraZone !== undefined ? { cameraZone } : {}),
      };

      // Preserve previous weather / cameraZone if not sent (backward compatible)
      const prev: T | null = g.__tel?.t;
      if (prev) {
        if (!weather && prev.weather) next.weather = prev.weather;
        if (cameraZone === undefined && prev.cameraZone !== undefined) {
          next.cameraZone = prev.cameraZone;
        }
      }

      g.__tel = { t: next, ts: Date.now() };
    }

    return NextResponse.json(
      { ok: true, eval: evaluate(g.__tel.t) },
      { headers: H }
    );
  } catch {
    return NextResponse.json({ ok: false, error: 'bad json' }, { status: 400 });
  }
}