'use client';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, Sparkles, Sky } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import { T, evaluate, Weather } from '@/lib/engine';

const RX = (i: number) => (i - 3.5) * 2.4;   // wider row spacing for open field
const PZ = (j: number) => j - 7;

/** Zone cameras + field devices */
export const NODES: Record<
  string,
  { label: string; pos: [number, number, number]; zone?: string; coverage?: string }
> = {
  // Zone Edge-AI cameras (tall poles across the field)
  'CAM-Z1A': {
    label: 'CAM-Z1A · North Block A',
    pos: [RX(1), 4.2, -6],
    zone: 'Zone A',
    coverage: 'Rows 1–3 · North Block',
  },
  'CAM-Z4B': {
    label: 'CAM-Z4B · Central Block B',
    pos: [RX(4), 4.4, 1],
    zone: 'Zone B',
    coverage: 'Rows 4–5 · Central (high-risk)',
  },
  'CAM-Z6C': {
    label: 'CAM-Z6C · South Block C',
    pos: [RX(6), 4.2, 7],
    zone: 'Zone C',
    coverage: 'Rows 6–8 · South Block',
  },
  // Field devices
  dht: { label: 'DHT22 Climate Station', pos: [-6.5, 1.8, -4] },
  soil: { label: 'Soil Moisture Probe', pos: [RX(2), 0.35, 3] },
  fan: { label: 'Field Circulation Fan', pos: [0, 2.4, 11] },
  sprayer: { label: 'Spot-Sprayer Boom', pos: [RX(4), 2.1, 2.5] },
};

function tex(base: string, sp: string[], rep: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  g.globalAlpha = 0.4;
  for (let i = 0; i < 2500; i++) {
    g.fillStyle = sp[i % sp.length];
    g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 2 + Math.random() * 4);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const M = ({ c, m = 0, r = 0.7, ...p }: any) => (
  <meshStandardMaterial color={c} metalness={m} roughness={r} {...p} />
);

/* ---------------- Crops (instanced, denser open field) ---------------- */
function Crop({ blight }: { blight: boolean }) {
  const lf = useRef<THREE.InstancedMesh>(null!);
  const rc = useRef<THREE.InstancedMesh>(null!);
  const fr = useRef<THREE.InstancedMesh>(null!);
  const st = useRef<THREE.InstancedMesh>(null!);
  const sk = useRef<THREE.InstancedMesh>(null!);

  const leaf = useMemo(() => {
    const s = new THREE.Shape();
    const n = 14;
    const a: number[][] = [];
    const b: number[][] = [];
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      const w = Math.sin(Math.PI * Math.pow(u, 0.8)) * 0.32 * (k % 2 ? 1.18 : 0.95);
      a.push([u, w]);
      b.push([u, -w]);
    }
    s.moveTo(0, 0);
    a.forEach((p) => s.lineTo(p[0], p[1]));
    b.reverse().forEach((p) => s.lineTo(p[0], p[1]));
    return new THREE.ShapeGeometry(s);
  }, []);

  const D = useMemo(() => {
    let sd = 11;
    const r = () => {
      sd = (sd * 16807) % 2147483647;
      return sd / 2147483647;
    };
    const L: any[] = [], R: any[] = [], F: any[] = [], S: any[] = [];
    // 8 rows × 16 plants – proper open field scale
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 16; j++) {
        const px = RX(i) + (r() - 0.5) * 0.18;
        const pz = PZ(j) + (r() - 0.5) * 0.15;
        const bad = i === 3 || i === 4 ? j >= 9 && j <= 13 : false; // blight zone
        const h = 1.35 + r() * 0.45;
        S.push({ x: px, z: pz, h });
        for (let n = 0; n < 6; n++) {
          const y = 0.3 + (n * (h - 0.3)) / 6;
          const a = r() * 6.28;
          const d = 0.32 - n * 0.06 - r() * 0.2;
          const len = 0.48 - n * 0.02 + r() * 0.1;
          R.push({ x: px, y, z: pz, a, d, len });
          const dx = Math.cos(a) * Math.cos(d);
          const dy = Math.sin(d);
          const dz = Math.sin(a) * Math.cos(d);
          for (let q = 0; q < 5; q++) {
            const s = len * (0.28 + q * 0.16);
            const side = q === 4 ? 0 : q % 2 ? 1 : -1;
            L.push({
              x: px + dx * s,
              y: y + dy * s,
              z: pz + dz * s,
              ya: a + side * 0.9,
              d: d - 0.12 + (r() - 0.5) * 0.28,
              sc: 0.19 + r() * 0.06 + (q === 4 ? 0.04 : 0),
              roll: -Math.PI / 2 + (r() - 0.5) * 0.45,
              bad,
              rr: r(),
            });
          }
        }
        for (let f = 0; f < 3; f++)
          F.push({
            x: px + (r() - 0.5) * 0.32,
            y: 0.45 + r() * (h - 0.7),
            z: pz + (r() - 0.5) * 0.32,
            sc: 0.065 + r() * 0.035,
            c: r(),
          });
      }
    return { L, R, F, S };
  }, []);

  useEffect(() => {
    const o = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    D.L.forEach((l: any, k: number) => {
      o.position.set(l.x, l.y, l.z);
      o.rotation.set(l.roll, -l.ya, l.d, 'YZX');
      o.scale.setScalar(l.sc);
      o.updateMatrix();
      lf.current.setMatrixAt(k, o.matrix);
    });
    D.R.forEach((l: any, k: number) => {
      const dir = new THREE.Vector3(
        Math.cos(l.a) * Math.cos(l.d),
        Math.sin(l.d),
        Math.sin(l.a) * Math.cos(l.d)
      );
      o.position.set(l.x + (dir.x * l.len) / 2, l.y + (dir.y * l.len) / 2, l.z + (dir.z * l.len) / 2);
      o.quaternion.setFromUnitVectors(up, dir);
      o.scale.set(0.011, l.len, 0.011);
      o.updateMatrix();
      rc.current.setMatrixAt(k, o.matrix);
    });
    const c = new THREE.Color();
    D.F.forEach((f: any, k: number) => {
      o.position.set(f.x, f.y, f.z);
      o.rotation.set(0, 0, 0);
      o.scale.set(f.sc, f.sc * 0.9, f.sc);
      o.updateMatrix();
      fr.current.setMatrixAt(k, o.matrix);
      c.set(f.c < 0.4 ? '#d62f1f' : f.c < 0.6 ? '#ef7d22' : f.c < 0.8 ? '#c0281c' : '#6aa84f');
      fr.current.setColorAt(k, c);
    });
    D.S.forEach((s: any, k: number) => {
      o.rotation.set(0, 0, 0);
      o.position.set(s.x, s.h / 2, s.z);
      o.scale.set(0.028, s.h, 0.028);
      o.updateMatrix();
      st.current.setMatrixAt(k, o.matrix);
      o.position.set(s.x + 0.12, 1.05, s.z);
      o.scale.set(0.022, 2.0, 0.022);
      o.updateMatrix();
      sk.current.setMatrixAt(k, o.matrix);
    });
    [lf, rc, fr, st, sk].forEach((m) => {
      m.current.instanceMatrix.needsUpdate = true;
    });
    fr.current.instanceColor!.needsUpdate = true;
  }, [D]);

  useEffect(() => {
    const c = new THREE.Color();
    const g = ['#2e7d32', '#388e3c', '#43a047', '#2f6b2a'];
    const b = ['#a8862f', '#7a4a1f', '#b5651d', '#5a3a1a'];
    D.L.forEach((l: any, k: number) => {
      c.set(blight && l.bad ? (l.rr < 0.8 ? b[k % 4] : '#4c7f2c') : g[k % 4]);
      c.offsetHSL(0, 0, (l.rr - 0.5) * 0.06);
      lf.current.setColorAt(k, c);
    });
    lf.current.instanceColor!.needsUpdate = true;
  }, [blight, D]);

  return (
    <group>
      <instancedMesh ref={lf} args={[leaf, undefined, D.L.length]} castShadow receiveShadow>
        <meshStandardMaterial side={THREE.DoubleSide} roughness={0.55} />
      </instancedMesh>
      <instancedMesh ref={rc} args={[undefined, undefined, D.R.length]}>
        <cylinderGeometry args={[1, 1, 1, 5]} />
        <M c="#5f8f3a" />
      </instancedMesh>
      <instancedMesh ref={st} args={[undefined, undefined, 128]} castShadow>
        <cylinderGeometry args={[1, 1.3, 1, 6]} />
        <M c="#6b8f3a" />
      </instancedMesh>
      <instancedMesh ref={sk} args={[undefined, undefined, 128]}>
        <cylinderGeometry args={[1, 1, 1, 5]} />
        <M c="#8b6a3e" />
      </instancedMesh>
      <instancedMesh ref={fr} args={[undefined, undefined, D.F.length]} castShadow>
        <sphereGeometry args={[1, 10, 8]} />
        <meshStandardMaterial roughness={0.35} />
      </instancedMesh>
    </group>
  );
}

/* ---------------- Field fan ---------------- */
function Fan({ on, z }: { on: boolean; z: number }) {
  const r = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    if (on) r.current.rotation.z += dt * 12;
  });
  return (
    <group position={[0, 2.2, z]}>
      <mesh position={[0, -1.1, 0]}>
        <cylinderGeometry args={[0.08, 0.1, 2.2, 8]} />
        <M c="#64748b" m={0.7} />
      </mesh>
      <mesh>
        <torusGeometry args={[0.85, 0.05, 8, 28]} />
        <M c="#475569" m={0.7} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <circleGeometry args={[0.85, 24]} />
        <meshBasicMaterial color="#0b1215" transparent opacity={0.5} />
      </mesh>
      <group ref={r}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI) / 2]} position={[0, 0, 0.05]}>
            <boxGeometry args={[0.2, 0.75, 0.02]} />
            <M c={on ? '#38bdf8' : '#64748b'} />
          </mesh>
        ))}
        <mesh>
          <cylinderGeometry args={[0.09, 0.09, 0.12, 12]} />
          <M c="#1e293b" />
        </mesh>
      </group>
    </group>
  );
}

function Pulse({ c, speed = 6 }: { c: string; speed?: number }) {
  const m = useRef<THREE.Mesh>(null!);
  const l = useRef<THREE.PointLight>(null!);
  useFrame(({ clock }) => {
    const s = 1 + 0.35 * Math.sin(clock.elapsedTime * speed);
    m.current.scale.setScalar(s);
    l.current.intensity = 3 + 2 * Math.sin(clock.elapsedTime * speed);
  });
  return (
    <group>
      <mesh ref={m}>
        <sphereGeometry args={[0.18]} />
        <meshBasicMaterial color={c} />
      </mesh>
      <pointLight ref={l} color={c} distance={5} />
    </group>
  );
}

/* ---------------- Camera focus rig ---------------- */
function Rig({ selected }: { selected: string | null }) {
  const { camera, controls } = useThree() as any;
  const n = useRef(0);
  useEffect(() => {
    n.current = 90;
  }, [selected]);
  useFrame(() => {
    if (n.current <= 0 || !controls) return;
    n.current--;
    const tp = selected
      ? new THREE.Vector3(...NODES[selected].pos)
      : new THREE.Vector3(0, 1.2, 0);
    const cp = selected
      ? tp.clone().add(new THREE.Vector3(4, 2.2, 5))
      : new THREE.Vector3(22, 14, 26);
    controls.target.lerp(tp, 0.07);
    camera.position.lerp(cp, 0.07);
    controls.update();
  });
  return null;
}

/* ---------------- Simple tree ---------------- */
function Tree({ p, s }: { p: number[]; s: number }) {
  return (
    <group position={p as any} scale={s}>
      <mesh position={[0, 1.3, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.28, 2.6, 6]} />
        <M c="#5b3d24" />
      </mesh>
      {[
        [0, 3.4, 0, 1.7, '#2f6b2f'],
        [0.55, 4.3, 0.25, 1.25, '#3a7d36'],
        [-0.5, 4.0, -0.3, 1.35, '#2a5f2c'],
      ].map((b: any, i) => (
        <mesh key={i} position={[b[0], b[1], b[2]]} castShadow>
          <icosahedronGeometry args={[b[3], 1]} />
          <M c={b[4]} flatShading r={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- Zone camera on tall pole ---------------- */
function ZoneCamera({
  id,
  selected,
  onSelect,
  statusColor,
  showCone,
  lastTs,
}: {
  id: string;
  selected: string | null;
  onSelect: (k: string | null) => void;
  statusColor: string;
  showCone: boolean;
  lastTs: string;
}) {
  const node = NODES[id];
  const isSel = selected === id;

  return (
    <group
      position={node.pos}
      onClick={(ev: any) => {
        ev.stopPropagation();
        onSelect(id);
      }}
    >
      {/* tall pole */}
      <mesh position={[0, -2.1, 0]}>
        <cylinderGeometry args={[0.045, 0.055, 4.2, 8]} />
        <M c="#64748b" m={0.7} r={0.35} />
      </mesh>
      {/* cross arm */}
      <mesh position={[0.35, 0.05, 0]} rotation={[0, 0, 0.15]}>
        <boxGeometry args={[0.7, 0.06, 0.06]} />
        <M c="#94a3b8" m={0.6} />
      </mesh>

      {/* camera body */}
      <group position={[0.7, 0.05, 0]} rotation={[0.25, -0.4, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.36, 0.24, 0.48]} />
          <M c="#e5e7eb" m={0.3} r={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.3]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.085, 0.1, 0.14, 16]} />
          <M c="#0b0f14" m={0.9} r={0.1} />
        </mesh>
        <mesh position={[0.12, 0.13, -0.1]}>
          <sphereGeometry args={[0.035]} />
          <meshBasicMaterial color={statusColor} />
        </mesh>
        {showCone && (
          <mesh position={[0, 0, 3.2]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[2.4, 6.2, 20, 1, true]} />
            <meshBasicMaterial
              color={statusColor}
              transparent
              opacity={statusColor === '#ef4444' ? 0.15 : 0.06}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      {isSel && (
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0.3, 0.1, 0]}>
          <torusGeometry args={[0.7, 0.03, 8, 36]} />
          <meshBasicMaterial color="#34d399" />
        </mesh>
      )}

      <Html center distanceFactor={16} position={[0.4, 1.1, 0]}>
        <div
          onClick={() => onSelect(id)}
          style={{
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            padding: '4px 10px',
            fontSize: 11,
            color: '#e5f5ee',
            background: 'rgba(10,25,22,.82)',
            border: `1px solid ${isSel ? '#34d399' : 'rgba(110,231,183,.45)'}`,
            borderRadius: 8,
            backdropFilter: 'blur(6px)',
          }}
        >
          <b>{node.label}</b>
          <div style={{ fontSize: 10, opacity: 0.85, marginTop: 1 }}>
            {node.coverage} · sim vision
          </div>
          {isSel && (
            <div style={{ fontSize: 10, marginTop: 2, color: '#a7f3d0' }}>
              Last inspect: {lastTs}
            </div>
          )}
        </div>
      </Html>
    </group>
  );
}

/* ---------------- Rain ---------------- */
function Rain({ active }: { active: boolean }) {
  const ref = useRef<THREE.Points>(null!);
  const count = 1100;
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 55;
      arr[i * 3 + 1] = Math.random() * 20 + 2;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 55;
    }
    return arr;
  }, []);

  useFrame((_, dt) => {
    if (!active || !ref.current) return;
    const pos = ref.current.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < count; i++) {
      pos[i * 3 + 1] -= 14 * dt;
      if (pos[i * 3 + 1] < 0) {
        pos[i * 3 + 1] = 18 + Math.random() * 5;
        pos[i * 3] = (Math.random() - 0.5) * 55;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 55;
      }
    }
    ref.current.geometry.attributes.position.needsUpdate = true;
  });

  if (!active) return null;
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} count={count} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial color="#a5d8ff" size={0.09} transparent opacity={0.55} depthWrite={false} sizeAttenuation />
    </points>
  );
}

/* ---------------- Main open-field scene ---------------- */
export default function FarmTwin3D({
  t,
  selected,
  onSelect,
}: {
  t: T;
  selected: string | null;
  onSelect: (k: string | null) => void;
}) {
  const e = useMemo(() => evaluate(t), [t]);
  const weather: Weather = e.weather;
  const grass = useMemo(() => tex('#4f7a34', ['#3f6a2a', '#5e8a3c', '#6f9a45'], 70), []);
  const soil = useMemo(() => tex('#3a2616', ['#2a1a0e', '#4b3220', '#5a3d26'], 8), []);
  const wetSoil = useMemo(() => tex('#2a1f18', ['#1a120c', '#3a2a1c', '#4a3824'], 8), []);

  const trees = useMemo(
    () =>
      Array.from({ length: 42 }, (_, i) => {
        const a = i * 1.9;
        const r = 48 + ((i * 11) % 22);
        return { p: [Math.cos(a) * r, 0, Math.sin(a) * r], s: 0.9 + (i % 6) * 0.2 };
      }),
    []
  );

  const [showCones, setShowCones] = useState(true);
  const lastTs = useMemo(() => new Date().toLocaleTimeString(), [t.blight, t.hum, weather]);

  const camStatus = (id: string) => {
    if (t.blight && id === 'CAM-Z4B') return '#ef4444';
    if (t.hum > 85 || weather === 'humid' || weather === 'rain') return '#f59e0b';
    return '#22c55e';
  };

  const sunPos: [number, number, number] =
    weather === 'sunny' ? [90, 50, 55] : weather === 'humid' ? [55, 30, 40] : [35, 18, 28];
  const dirIntensity = weather === 'sunny' ? 1.7 : weather === 'humid' ? 0.8 : 0.48;
  const ambIntensity = weather === 'sunny' ? 0.58 : weather === 'humid' ? 0.72 : 0.48;
  const fogColor = weather === 'sunny' ? '#cfe3ee' : weather === 'humid' ? '#b8c9d4' : '#7a8a96';
  const fogNear = weather === 'sunny' ? 55 : weather === 'humid' ? 38 : 25;
  const fogFar = weather === 'sunny' ? 170 : weather === 'humid' ? 120 : 90;
  const groundMap = weather === 'rain' ? wetSoil : soil;

  const Dev = (k: string, child: any) => (
    <group
      key={k}
      position={NODES[k].pos}
      onClick={(ev: any) => {
        ev.stopPropagation();
        onSelect(k);
      }}
    >
      {child}
      {selected === k && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.65, 0.03, 8, 36]} />
          <meshBasicMaterial color="#34d399" />
        </mesh>
      )}
      <Html center distanceFactor={15} position={[0, k === 'fan' ? 1.3 : 0.9, 0]}>
        <div
          onClick={() => onSelect(k)}
          style={{
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            padding: '3px 9px',
            fontSize: 11,
            color: '#e5f5ee',
            background: 'rgba(10,25,22,.8)',
            border: `1px solid ${
              (k === 'fan' && e.fan) || (k === 'sprayer' && e.spray) || (k === 'dht' && t.hum > 85)
                ? '#f87171'
                : 'rgba(110,231,183,.5)'
            }`,
            borderRadius: 8,
            backdropFilter: 'blur(6px)',
          }}
        >
          <b>{NODES[k].label}</b>
        </div>
      </Html>
    </group>
  );

  return (
    <Canvas
      shadows
      dpr={[1, 1.6]}
      camera={{ position: [22, 14, 26], fov: 48 }}
      style={{ position: 'absolute', inset: 0 }}
      onPointerMissed={() => onSelect(null)}
    >
      <Sky
        sunPosition={sunPos}
        turbidity={weather === 'sunny' ? 4.5 : weather === 'humid' ? 9 : 13}
        rayleigh={weather === 'sunny' ? 1.3 : 0.55}
        mieCoefficient={weather === 'rain' ? 0.025 : 0.005}
      />
      <fog attach="fog" args={[fogColor, fogNear, fogFar]} />
      <ambientLight intensity={ambIntensity} />
      <hemisphereLight
        args={[
          weather === 'sunny' ? '#bcd8ff' : '#9aabb8',
          weather === 'rain' ? '#2a3a2a' : '#4a5a2a',
          0.5,
        ]}
      />
      <directionalLight
        position={sunPos}
        intensity={dirIntensity}
        castShadow
        shadow-mapSize={[1536, 1536]}
        shadow-camera-left={-40}
        shadow-camera-right={40}
        shadow-camera-top={40}
        shadow-camera-bottom={-40}
        shadow-camera-far={120}
      />

      {/* Large grass field */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[160, 64]} />
        <meshStandardMaterial map={grass} roughness={1} />
      </mesh>

      {/* Main cultivated plot */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[22, 28]} />
        <meshStandardMaterial map={groundMap} roughness={weather === 'rain' ? 0.35 : 0.95} />
      </mesh>

      {/* Central dirt access track */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]} receiveShadow>
        <planeGeometry args={[3.6, 32]} />
        <meshStandardMaterial
          color={weather === 'rain' ? '#5a4630' : '#a58b63'}
          roughness={weather === 'rain' ? 0.4 : 0.95}
        />
      </mesh>
      {/* track ruts */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-0.9, 0.04, 0]}>
        <planeGeometry args={[0.4, 30]} />
        <meshStandardMaterial color="#6b5438" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.9, 0.04, 0]}>
        <planeGeometry args={[0.4, 30]} />
        <meshStandardMaterial color="#6b5438" roughness={1} />
      </mesh>

      {/* Side access path */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[14, 0.03, 0]} receiveShadow>
        <planeGeometry args={[2.8, 34]} />
        <meshStandardMaterial color={weather === 'rain' ? '#5a4630' : '#a58b63'} roughness={0.9} />
      </mesh>

      {/* Soft distant hills */}
      {[
        [-80, -100, '#6f8f7a', 45],
        [10, -120, '#5f8068', 55],
        [90, -90, '#6c8c78', 42],
        [-110, 20, '#6a8a74', 38],
        [105, 50, '#5e7a68', 32],
      ].map((h: any, i) => (
        <mesh key={i} position={[h[0], 0, h[1]]} scale={[1.9, 1, 1]}>
          <sphereGeometry args={[h[3], 24, 12, 0, 6.28, 0, 1.57]} />
          <M c={h[2]} r={1} flatShading />
        </mesh>
      ))}

      {/* Neighbouring fields */}
      {Array.from({ length: 12 }).map((_, i) => (
        <mesh key={'nr' + i} position={[26 + i * 1.6, 0.16, 4]} receiveShadow>
          <boxGeometry args={[0.9, 0.32, 30]} />
          <M c={i % 2 ? '#5c9a3a' : '#6aa84f'} />
        </mesh>
      ))}
      {Array.from({ length: 9 }).map((_, i) => (
        <mesh key={'nl' + i} position={[-26 - i * 1.7, 0.15, -2]} receiveShadow>
          <boxGeometry args={[1.0, 0.3, 28]} />
          <M c={i % 2 ? '#c9b458' : '#d6c46a'} />
        </mesh>
      ))}

      {trees.map((tr, i) => (
        <Tree key={i} p={tr.p} s={tr.s} />
      ))}

      {/* Simple perimeter posts + wire */}
      {Array.from({ length: 14 }).map((_, i) =>
        [-18, 18].map((x) => (
          <mesh key={x + '_' + i} position={[x, 0.7, -20 + i * 3.2]} castShadow>
            <boxGeometry args={[0.12, 1.4, 0.12]} />
            <M c="#6b4a2b" />
          </mesh>
        ))
      )}
      {[0.55, 1.15].map((y) => (
        <group key={y}>
          <mesh position={[-18, y, 0]}>
            <boxGeometry args={[0.05, 0.06, 42]} />
            <M c="#8b6a3e" />
          </mesh>
          <mesh position={[18, y, 0]}>
            <boxGeometry args={[0.05, 0.06, 42]} />
            <M c="#8b6a3e" />
          </mesh>
        </group>
      ))}

      {/* Farm buildings */}
      <group position={[-14, 0, -10]}>
        <mesh position={[0, 1.3, 0]} castShadow receiveShadow>
          <boxGeometry args={[4.2, 2.6, 3.6]} />
          <M c="#b9a98a" />
        </mesh>
        <mesh position={[0, 2.85, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[2.3, 2.3, 4.4, 3]} />
          <M c="#8a3b2c" />
        </mesh>
        <mesh position={[0, 1.0, 1.82]}>
          <boxGeometry args={[1.1, 1.9, 0.06]} />
          <M c="#4a3524" />
        </mesh>
      </group>

      {/* Water tank */}
      <group position={[-13, 0, 2]}>
        <mesh position={[0, 1.6, 0]} castShadow>
          <cylinderGeometry args={[1.35, 1.35, 3.2, 20]} />
          <M c="#3b6f8f" m={0.3} r={0.5} />
        </mesh>
        <mesh position={[0, 3.3, 0]}>
          <cylinderGeometry args={[1.4, 1.35, 0.22, 20]} />
          <M c="#2d566f" />
        </mesh>
      </group>

      {/* Solar + battery */}
      <group position={[15, 0, -12]}>
        {[-2.4, 0, 2.4].map((x) => (
          <group key={x} position={[x, 1.15, 0]} rotation={[-0.65, 0, 0]}>
            <mesh castShadow>
              <boxGeometry args={[2.1, 0.06, 1.7]} />
              <M c="#13264d" m={0.6} r={0.25} />
            </mesh>
            <mesh position={[0, 0.04, 0]}>
              <boxGeometry args={[2.0, 0.01, 1.6]} />
              <M c="#27408b" m={0.7} r={0.2} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.4, -1.1]} castShadow>
          <boxGeometry args={[1.3, 0.8, 0.75]} />
          <M c="#e2e8f0" />
        </mesh>
        <Html position={[0, 2.0, 0]} center distanceFactor={20}>
          <div
            style={{
              fontSize: 11,
              padding: '2px 8px',
              borderRadius: 8,
              background: 'rgba(10,25,22,.75)',
              color: '#fde68a',
            }}
          >
            ☀ Solar + Battery · {t.battery.toFixed(0)}%
          </div>
        </Html>
      </group>

      {/* Crop rows beds */}
      {Array.from({ length: 8 }).map((_, i) => (
        <group key={i}>
          <mesh position={[RX(i), 0.18, 0]} receiveShadow>
            <boxGeometry args={[1.35, 0.36, 22]} />
            <meshStandardMaterial map={groundMap} roughness={1} />
          </mesh>
          {/* simple drip line */}
          <mesh position={[RX(i) - 0.25, 0.38, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 21, 6]} />
            <M c="#111" />
          </mesh>
        </group>
      ))}

      <Crop blight={t.blight} />

      {t.blight && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[RX(3.5), 0.04, 3.5]}>
          <planeGeometry args={[4.2, 6]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.22} />
        </mesh>
      )}

      {e.fan && (
        <Sparkles
          count={100}
          scale={[14, 3, 16]}
          position={[0, 2, 0]}
          size={5}
          speed={0.35}
          color="#ffffff"
          opacity={0.3}
        />
      )}

      <Fan on={e.fan} z={11} />

      {/* Zone cameras */}
      {(['CAM-Z1A', 'CAM-Z4B', 'CAM-Z6C'] as const).map((id) => (
        <ZoneCamera
          key={id}
          id={id}
          selected={selected}
          onSelect={onSelect}
          statusColor={camStatus(id)}
          showCone={showCones || selected === id}
          lastTs={lastTs}
        />
      ))}

      {/* Other devices */}
      {Dev(
        'fan',
        <group>
          <mesh visible={false}>
            <sphereGeometry args={[1.1]} />
          </mesh>
        </group>
      )}
      {Dev(
        'dht',
        <group>
          <mesh position={[0, -0.9, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 1.8, 8]} />
            <M c="#64748b" m={0.8} />
          </mesh>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} position={[0, -0.15 + i * 0.07, 0]}>
              <cylinderGeometry args={[0.26, 0.22, 0.03, 16]} />
              <M c="#f8fafc" />
            </mesh>
          ))}
          <mesh position={[0, 0.32, 0]} rotation={[-0.35, 0, 0]}>
            <boxGeometry args={[0.55, 0.03, 0.38]} />
            <M c="#1e3a8a" m={0.6} r={0.25} />
          </mesh>
        </group>
      )}
      {Dev(
        'soil',
        <group>
          {[-0.05, 0.05].map((x) => (
            <mesh key={x} position={[x, -0.15, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 0.45, 6]} />
              <M c="#cbd5e1" m={0.9} />
            </mesh>
          ))}
          <mesh position={[0, 0.1, 0]} castShadow>
            <boxGeometry args={[0.24, 0.16, 0.15]} />
            <M c="#f97316" />
          </mesh>
        </group>
      )}
      {Dev(
        'sprayer',
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 7, 10]} />
            <M c="#2563eb" m={0.4} />
          </mesh>
          <mesh position={[0, 0, -3.6]} castShadow>
            <boxGeometry args={[0.32, 0.24, 0.34]} />
            <M c="#1d4ed8" />
          </mesh>
          {[-2.2, 0, 2.2].map((z) => (
            <group key={z} position={[0, 0, z]}>
              <mesh position={[0, -0.12, 0]}>
                <coneGeometry args={[0.08, 0.16, 10]} />
                <M c="#e2e8f0" m={0.8} />
              </mesh>
              {e.spray && (
                <mesh position={[0, -1.1, 0]}>
                  <coneGeometry args={[0.85, 2.0, 18, 1, true]} />
                  <meshBasicMaterial color="#22d3ee" transparent opacity={0.2} depthWrite={false} />
                </mesh>
              )}
            </group>
          ))}
          {e.spray && (
            <>
              <Pulse c="#ff2a2a" />
              <Sparkles count={70} scale={[1.6, 2.2, 5]} position={[0, -1, 0]} size={5} speed={3} color="#67e8f9" />
            </>
          )}
        </group>
      )}

      <Rain active={weather === 'rain'} />

      {/* Vision cone toggle */}
      <Html position={[0, 0.15, 15]} center distanceFactor={24}>
        <button
          onClick={() => setShowCones((v) => !v)}
          style={{
            fontSize: 10,
            padding: '4px 10px',
            borderRadius: 6,
            background: 'rgba(10,25,22,.78)',
            color: '#a7f3d0',
            border: '1px solid rgba(110,231,183,.4)',
            cursor: 'pointer',
          }}
        >
          {showCones ? 'Hide' : 'Show'} vision cones
        </button>
      </Html>

      <OrbitControls
        makeDefault
        maxPolarAngle={Math.PI / 2.02}
        minDistance={4}
        maxDistance={90}
        enableDamping
        dampingFactor={0.08}
      />
      <Rig selected={selected} />
    </Canvas>
  );
}