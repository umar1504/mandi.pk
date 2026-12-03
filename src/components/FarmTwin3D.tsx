'use client';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, Sparkles, Sky } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import { T, evaluate, Weather } from '@/lib/engine';

const RX = (i: number) => (i - 5.5) * 2.55;
const PZ = (j: number) => j - 10.5;

export const NODES: Record<
  string,
  { label: string; pos: [number, number, number]; zone?: string; coverage?: string }
> = {
  'CAM-Z1A': {
    label: 'CAM-Z1A · North Block A',
    pos: [RX(2), 4.6, -9],
    zone: 'Zone A',
    coverage: 'Rows 1–4 · North Block',
  },
  'CAM-Z4B': {
    label: 'CAM-Z4B · Central Block B',
    pos: [RX(6), 4.8, 1.5],
    zone: 'Zone B',
    coverage: 'Rows 5–8 · Central (high-risk)',
  },
  'CAM-Z6C': {
    label: 'CAM-Z6C · South Block C',
    pos: [RX(9), 4.6, 10],
    zone: 'Zone C',
    coverage: 'Rows 9–12 · South Block',
  },
  dht: { label: 'DHT22 Climate Station', pos: [-9, 1.9, -6] },
  soil: { label: 'Soil Moisture Probe', pos: [RX(3), 0.38, 4] },
  fan: { label: 'Field Circulation Fan', pos: [0, 2.6, 15] },
  sprayer: { label: 'Spot-Sprayer Boom', pos: [RX(6), 2.2, 3] },
};

function tex(base: string, sp: string[], rep: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  g.globalAlpha = 0.42;
  for (let i = 0; i < 2800; i++) {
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

/* ---------------- Dense open-field crops ---------------- */
function Crop({ blight }: { blight: boolean }) {
  const lf = useRef<THREE.InstancedMesh>(null!);
  const rc = useRef<THREE.InstancedMesh>(null!);
  const fr = useRef<THREE.InstancedMesh>(null!);
  const st = useRef<THREE.InstancedMesh>(null!);
  const sk = useRef<THREE.InstancedMesh>(null!);

  const leaf = useMemo(() => {
    const s = new THREE.Shape();
    const n = 12;
    const a: number[][] = [], b: number[][] = [];
    for (let k = 0; k <= n; k++) {
      const u = k / n;
      const w = Math.sin(Math.PI * Math.pow(u, 0.8)) * 0.3 * (k % 2 ? 1.15 : 0.95);
      a.push([u, w]);
      b.push([u, -w]);
    }
    s.moveTo(0, 0);
    a.forEach((p) => s.lineTo(p[0], p[1]));
    b.reverse().forEach((p) => s.lineTo(p[0], p[1]));
    return new THREE.ShapeGeometry(s);
  }, []);

  const D = useMemo(() => {
    let sd = 13;
    const r = () => {
      sd = (sd * 16807) % 2147483647;
      return sd / 2147483647;
    };
    const L: any[] = [], R: any[] = [], F: any[] = [], S: any[] = [];
    // 12 rows × 22 plants
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 22; j++) {
        const px = RX(i) + (r() - 0.5) * 0.2;
        const pz = PZ(j) + (r() - 0.5) * 0.18;
        const bad = (i === 5 || i === 6) && j >= 12 && j <= 17;
        const h = 1.3 + r() * 0.5;
        S.push({ x: px, z: pz, h });
        for (let n = 0; n < 6; n++) {
          const y = 0.28 + (n * (h - 0.28)) / 6;
          const a = r() * 6.28;
          const d = 0.3 - n * 0.055 - r() * 0.18;
          const len = 0.46 - n * 0.018 + r() * 0.09;
          R.push({ x: px, y, z: pz, a, d, len });
          const dx = Math.cos(a) * Math.cos(d);
          const dy = Math.sin(d);
          const dz = Math.sin(a) * Math.cos(d);
          for (let q = 0; q < 4; q++) {
            const s = len * (0.3 + q * 0.18);
            const side = q === 3 ? 0 : q % 2 ? 1 : -1;
            L.push({
              x: px + dx * s,
              y: y + dy * s,
              z: pz + dz * s,
              ya: a + side * 0.85,
              d: d - 0.1 + (r() - 0.5) * 0.25,
              sc: 0.18 + r() * 0.055 + (q === 3 ? 0.04 : 0),
              roll: -Math.PI / 2 + (r() - 0.5) * 0.4,
              bad,
              rr: r(),
            });
          }
        }
        for (let f = 0; f < 3; f++)
          F.push({
            x: px + (r() - 0.5) * 0.3,
            y: 0.42 + r() * (h - 0.65),
            z: pz + (r() - 0.5) * 0.3,
            sc: 0.06 + r() * 0.032,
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
      o.scale.set(0.01, l.len, 0.01);
      o.updateMatrix();
      rc.current.setMatrixAt(k, o.matrix);
    });
    const c = new THREE.Color();
    D.F.forEach((f: any, k: number) => {
      o.position.set(f.x, f.y, f.z);
      o.scale.set(f.sc, f.sc * 0.9, f.sc);
      o.updateMatrix();
      fr.current.setMatrixAt(k, o.matrix);
      c.set(f.c < 0.4 ? '#d62f1f' : f.c < 0.6 ? '#ef7d22' : f.c < 0.8 ? '#c0281c' : '#6aa84f');
      fr.current.setColorAt(k, c);
    });
    D.S.forEach((s: any, k: number) => {
      o.position.set(s.x, s.h / 2, s.z);
      o.scale.set(0.026, s.h, 0.026);
      o.updateMatrix();
      st.current.setMatrixAt(k, o.matrix);
      o.position.set(s.x + 0.11, 1.0, s.z);
      o.scale.set(0.02, 1.9, 0.02);
      o.updateMatrix();
      sk.current.setMatrixAt(k, o.matrix);
    });
    [lf, rc, fr, st, sk].forEach((m) => (m.current.instanceMatrix.needsUpdate = true));
    fr.current.instanceColor!.needsUpdate = true;
  }, [D]);

  useEffect(() => {
    const c = new THREE.Color();
    const g = ['#2e7d32', '#388e3c', '#43a047', '#2f6b2a'];
    const b = ['#a8862f', '#7a4a1f', '#b5651d', '#5a3a1a'];
    D.L.forEach((l: any, k: number) => {
      c.set(blight && l.bad ? (l.rr < 0.78 ? b[k % 4] : '#4c7f2c') : g[k % 4]);
      c.offsetHSL(0, 0, (l.rr - 0.5) * 0.05);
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
      <instancedMesh ref={st} args={[undefined, undefined, 264]} castShadow>
        <cylinderGeometry args={[1, 1.25, 1, 6]} />
        <M c="#6b8f3a" />
      </instancedMesh>
      <instancedMesh ref={sk} args={[undefined, undefined, 264]}>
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

function Fan({ on, z }: { on: boolean; z: number }) {
  const r = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    if (on) r.current.rotation.z += dt * 11;
  });
  return (
    <group position={[0, 2.4, z]}>
      <mesh position={[0, -1.2, 0]}>
        <cylinderGeometry args={[0.09, 0.11, 2.4, 8]} />
        <M c="#64748b" m={0.7} />
      </mesh>
      <mesh>
        <torusGeometry args={[0.9, 0.05, 8, 28]} />
        <M c="#475569" m={0.7} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <circleGeometry args={[0.9, 24]} />
        <meshBasicMaterial color="#0b1215" transparent opacity={0.5} />
      </mesh>
      <group ref={r}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI) / 2]} position={[0, 0, 0.05]}>
            <boxGeometry args={[0.22, 0.8, 0.02]} />
            <M c={on ? '#38bdf8' : '#64748b'} />
          </mesh>
        ))}
        <mesh>
          <cylinderGeometry args={[0.1, 0.1, 0.12, 12]} />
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

function Rig({ selected }: { selected: string | null }) {
  const { camera, controls } = useThree() as any;
  const n = useRef(0);
  useEffect(() => {
    n.current = 90;
  }, [selected]);
  useFrame(() => {
    if (n.current <= 0 || !controls) return;
    n.current--;
    const tp = selected ? new THREE.Vector3(...NODES[selected].pos) : new THREE.Vector3(0, 1.2, 0);
    const cp = selected
      ? tp.clone().add(new THREE.Vector3(5, 2.8, 6))
      : new THREE.Vector3(28, 18, 34);
    controls.target.lerp(tp, 0.07);
    camera.position.lerp(cp, 0.07);
    controls.update();
  });
  return null;
}

function Tree({ p, s }: { p: number[]; s: number }) {
  return (
    <group position={p as any} scale={s}>
      <mesh position={[0, 1.4, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.3, 2.8, 6]} />
        <M c="#5b3d24" />
      </mesh>
      {[
        [0, 3.6, 0, 1.8, '#2f6b2f'],
        [0.6, 4.5, 0.3, 1.3, '#3a7d36'],
        [-0.55, 4.2, -0.35, 1.4, '#2a5f2c'],
        [0.2, 5.1, -0.2, 1.1, '#347a32'],
      ].map((b: any, i) => (
        <mesh key={i} position={[b[0], b[1], b[2]]} castShadow>
          <icosahedronGeometry args={[b[3], 1]} />
          <M c={b[4]} flatShading r={0.9} />
        </mesh>
      ))}
    </group>
  );
}

function ZoneCamera({
  id,
  selected,
  onSelect,
  statusColor,
  showCone,
  lastTs,
  showLabels,
}: {
  id: string;
  selected: string | null;
  onSelect: (k: string | null) => void;
  statusColor: string;
  showCone: boolean;
  lastTs: string;
  showLabels: boolean;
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
      <mesh position={[0, -2.3, 0]}>
        <cylinderGeometry args={[0.05, 0.06, 4.6, 8]} />
        <M c="#64748b" m={0.7} r={0.35} />
      </mesh>
      <mesh position={[0.4, 0.1, 0]} rotation={[0, 0, 0.12]}>
        <boxGeometry args={[0.8, 0.07, 0.07]} />
        <M c="#94a3b8" m={0.6} />
      </mesh>

      <group position={[0.8, 0.1, 0]} rotation={[0.2, -0.35, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.38, 0.26, 0.5]} />
          <M c="#e5e7eb" m={0.3} r={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.32]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.09, 0.105, 0.15, 16]} />
          <M c="#0b0f14" m={0.9} r={0.1} />
        </mesh>
        <mesh position={[0.13, 0.14, -0.1]}>
          <sphereGeometry args={[0.038]} />
          <meshBasicMaterial color={statusColor} />
        </mesh>
        {showCone && (
          <mesh position={[0, 0, 3.6]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[2.8, 7, 20, 1, true]} />
            <meshBasicMaterial
              color={statusColor}
              transparent
              opacity={statusColor === '#ef4444' ? 0.14 : 0.055}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      {isSel && (
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0.35, 0.15, 0]}>
          <torusGeometry args={[0.75, 0.03, 8, 36]} />
          <meshBasicMaterial color="#34d399" />
        </mesh>
      )}

      {showLabels && (
        <Html center distanceFactor={18} position={[0.5, 1.25, 0]}>
          <div
            onClick={() => onSelect(id)}
            style={{
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              padding: '4px 10px',
              fontSize: 11,
              color: '#e5f5ee',
              background: 'rgba(10,25,22,.85)',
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
      )}
    </group>
  );
}

function Rain({ active }: { active: boolean }) {
  const ref = useRef<THREE.Points>(null!);
  const count = 1400;
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 70;
      arr[i * 3 + 1] = Math.random() * 22 + 2;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 70;
    }
    return arr;
  }, []);

  useFrame((_, dt) => {
    if (!active || !ref.current) return;
    const pos = ref.current.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < count; i++) {
      pos[i * 3 + 1] -= 15 * dt;
      if (pos[i * 3 + 1] < 0) {
        pos[i * 3 + 1] = 20 + Math.random() * 6;
        pos[i * 3] = (Math.random() - 0.5) * 70;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 70;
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
      <pointsMaterial color="#a5d8ff" size={0.1} transparent opacity={0.55} depthWrite={false} sizeAttenuation />
    </points>
  );
}

export default function FarmTwin3D({
  t,
  selected,
  onSelect,
  showLabels = true,
}: {
  t: T;
  selected: string | null;
  onSelect: (k: string | null) => void;
  showLabels?: boolean;
}) {
  const e = useMemo(() => evaluate(t), [t]);
  const weather: Weather = e.weather;
  const grass = useMemo(() => tex('#4f7a34', ['#3f6a2a', '#5e8a3c', '#6f9a45'], 80), []);
  const soil = useMemo(() => tex('#3a2616', ['#2a1a0e', '#4b3220', '#5a3d26'], 10), []);
  const wetSoil = useMemo(() => tex('#2a1f18', ['#1a120c', '#3a2a1c', '#4a3824'], 10), []);

  const trees = useMemo(
    () =>
      Array.from({ length: 55 }, (_, i) => {
        const a = i * 1.65;
        const r = 58 + ((i * 13) % 28);
        return { p: [Math.cos(a) * r, 0, Math.sin(a) * r], s: 0.95 + (i % 7) * 0.22 };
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
    weather === 'sunny' ? [95, 55, 60] : weather === 'humid' ? [60, 32, 45] : [40, 20, 30];
  const dirIntensity = weather === 'sunny' ? 1.75 : weather === 'humid' ? 0.85 : 0.5;
  const ambIntensity = weather === 'sunny' ? 0.6 : weather === 'humid' ? 0.75 : 0.5;
  const fogColor = weather === 'sunny' ? '#cfe3ee' : weather === 'humid' ? '#b8c9d4' : '#7a8a96';
  const fogNear = weather === 'sunny' ? 65 : weather === 'humid' ? 42 : 28;
  const fogFar = weather === 'sunny' ? 190 : weather === 'humid' ? 135 : 100;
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
          <torusGeometry args={[0.7, 0.03, 8, 36]} />
          <meshBasicMaterial color="#34d399" />
        </mesh>
      )}
      {showLabels && (
        <Html center distanceFactor={16} position={[0, k === 'fan' ? 1.4 : 0.95, 0]}>
          <div
            onClick={() => onSelect(k)}
            style={{
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              padding: '3px 9px',
              fontSize: 11,
              color: '#e5f5ee',
              background: 'rgba(10,25,22,.82)',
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
      )}
    </group>
  );

  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [28, 18, 34], fov: 46 }}
      style={{ position: 'absolute', inset: 0 }}
      onPointerMissed={() => onSelect(null)}
    >
      <Sky
        sunPosition={sunPos}
        turbidity={weather === 'sunny' ? 4 : weather === 'humid' ? 9.5 : 14}
        rayleigh={weather === 'sunny' ? 1.25 : 0.5}
        mieCoefficient={weather === 'rain' ? 0.03 : 0.005}
      />
      <fog attach="fog" args={[fogColor, fogNear, fogFar]} />
      <ambientLight intensity={ambIntensity} />
      <hemisphereLight
        args={[
          weather === 'sunny' ? '#bcd8ff' : '#9aabb8',
          weather === 'rain' ? '#2a3a2a' : '#4a5a2a',
          0.55,
        ]}
      />
      <directionalLight
        position={sunPos}
        intensity={dirIntensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-50}
        shadow-camera-right={50}
        shadow-camera-top={50}
        shadow-camera-bottom={-50}
        shadow-camera-far={140}
      />

      {/* Huge grass field */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[200, 72]} />
        <meshStandardMaterial map={grass} roughness={1} />
      </mesh>

      {/* Main cultivated plot – much larger */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[34, 42]} />
        <meshStandardMaterial map={groundMap} roughness={weather === 'rain' ? 0.35 : 0.95} />
      </mesh>

      {/* Wide central dirt track */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]} receiveShadow>
        <planeGeometry args={[4.2, 46]} />
        <meshStandardMaterial
          color={weather === 'rain' ? '#5a4630' : '#a58b63'}
          roughness={weather === 'rain' ? 0.4 : 0.95}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-1.1, 0.04, 0]}>
        <planeGeometry args={[0.45, 44]} />
        <meshStandardMaterial color="#6b5438" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[1.1, 0.04, 0]}>
        <planeGeometry args={[0.45, 44]} />
        <meshStandardMaterial color="#6b5438" roughness={1} />
      </mesh>

      {/* Side access road */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[20, 0.03, 0]} receiveShadow>
        <planeGeometry args={[3.4, 50]} />
        <meshStandardMaterial color={weather === 'rain' ? '#5a4630' : '#a58b63'} roughness={0.9} />
      </mesh>

      {/* Distant hills */}
      {[
        [-95, -120, '#6f8f7a', 52],
        [15, -140, '#5f8068', 62],
        [110, -105, '#6c8c78', 48],
        [-130, 30, '#6a8a74', 44],
        [125, 60, '#5e7a68', 38],
        [-60, 130, '#678872', 40],
      ].map((h: any, i) => (
        <mesh key={i} position={[h[0], 0, h[1]]} scale={[2, 1, 1]}>
          <sphereGeometry args={[h[3], 28, 14, 0, 6.28, 0, 1.57]} />
          <M c={h[2]} r={1} flatShading />
        </mesh>
      ))}

      {/* Neighbouring fields */}
      {Array.from({ length: 14 }).map((_, i) => (
        <mesh key={'nr' + i} position={[36 + i * 1.7, 0.16, 5]} receiveShadow>
          <boxGeometry args={[1.0, 0.34, 36]} />
          <M c={i % 2 ? '#5c9a3a' : '#6aa84f'} />
        </mesh>
      ))}
      {Array.from({ length: 11 }).map((_, i) => (
        <mesh key={'nl' + i} position={[-36 - i * 1.8, 0.15, -3]} receiveShadow>
          <boxGeometry args={[1.1, 0.32, 34]} />
          <M c={i % 2 ? '#c9b458' : '#d6c46a'} />
        </mesh>
      ))}

      {trees.map((tr, i) => (
        <Tree key={i} p={tr.p} s={tr.s} />
      ))}

      {/* Perimeter */}
      {Array.from({ length: 18 }).map((_, i) =>
        [-24, 24].map((x) => (
          <mesh key={x + '_' + i} position={[x, 0.75, -26 + i * 3.1]} castShadow>
            <boxGeometry args={[0.13, 1.5, 0.13]} />
            <M c="#6b4a2b" />
          </mesh>
        ))
      )}
      {[0.6, 1.25].map((y) => (
        <group key={y}>
          <mesh position={[-24, y, 0]}>
            <boxGeometry args={[0.05, 0.06, 54]} />
            <M c="#8b6a3e" />
          </mesh>
          <mesh position={[24, y, 0]}>
            <boxGeometry args={[0.05, 0.06, 54]} />
            <M c="#8b6a3e" />
          </mesh>
        </group>
      ))}

      {/* Buildings */}
      <group position={[-18, 0, -14]}>
        <mesh position={[0, 1.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[5, 2.8, 4.2]} />
          <M c="#b9a98a" />
        </mesh>
        <mesh position={[0, 3.1, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[2.7, 2.7, 5.2, 3]} />
          <M c="#8a3b2c" />
        </mesh>
        <mesh position={[0, 1.1, 2.12]}>
          <boxGeometry args={[1.2, 2.0, 0.06]} />
          <M c="#4a3524" />
        </mesh>
      </group>

      <group position={[-17, 0, 3]}>
        <mesh position={[0, 1.8, 0]} castShadow>
          <cylinderGeometry args={[1.5, 1.5, 3.6, 22]} />
          <M c="#3b6f8f" m={0.3} r={0.5} />
        </mesh>
        <mesh position={[0, 3.7, 0]}>
          <cylinderGeometry args={[1.55, 1.5, 0.24, 22]} />
          <M c="#2d566f" />
        </mesh>
      </group>

      <group position={[20, 0, -16]}>
        {[-2.6, 0, 2.6].map((x) => (
          <group key={x} position={[x, 1.25, 0]} rotation={[-0.6, 0, 0]}>
            <mesh castShadow>
              <boxGeometry args={[2.3, 0.07, 1.85]} />
              <M c="#13264d" m={0.6} r={0.25} />
            </mesh>
            <mesh position={[0, 0.04, 0]}>
              <boxGeometry args={[2.2, 0.01, 1.75]} />
              <M c="#27408b" m={0.7} r={0.2} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.45, -1.2]} castShadow>
          <boxGeometry args={[1.4, 0.9, 0.8]} />
          <M c="#e2e8f0" />
        </mesh>
        {showLabels && (
          <Html position={[0, 2.2, 0]} center distanceFactor={22}>
            <div
              style={{
                fontSize: 11,
                padding: '3px 9px',
                borderRadius: 8,
                background: 'rgba(10,25,22,.78)',
                color: '#fde68a',
              }}
            >
              ☀ Solar + Battery · {t.battery.toFixed(0)}%
            </div>
          </Html>
        )}
      </group>

      {/* Crop beds */}
      {Array.from({ length: 12 }).map((_, i) => (
        <group key={i}>
          <mesh position={[RX(i), 0.18, 0]} receiveShadow>
            <boxGeometry args={[1.5, 0.36, 32]} />
            <meshStandardMaterial map={groundMap} roughness={1} />
          </mesh>
          <mesh position={[RX(i) - 0.28, 0.38, 0]}>
            <cylinderGeometry args={[0.013, 0.013, 31, 6]} />
            <M c="#111" />
          </mesh>
        </group>
      ))}

      <Crop blight={t.blight} />

      {t.blight && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[RX(5.5), 0.04, 4]}>
          <planeGeometry args={[5.5, 8]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.2} />
        </mesh>
      )}

      {e.fan && (
        <Sparkles
          count={120}
          scale={[18, 3.5, 20]}
          position={[0, 2.2, 0]}
          size={5}
          speed={0.35}
          color="#ffffff"
          opacity={0.28}
        />
      )}

      <Fan on={e.fan} z={15} />

      {(['CAM-Z1A', 'CAM-Z4B', 'CAM-Z6C'] as const).map((id) => (
        <ZoneCamera
          key={id}
          id={id}
          selected={selected}
          onSelect={onSelect}
          statusColor={camStatus(id)}
          showCone={showCones || selected === id}
          lastTs={lastTs}
          showLabels={showLabels}
        />
      ))}

      {Dev('fan', <group><mesh visible={false}><sphereGeometry args={[1.2]} /></mesh></group>)}
      {Dev(
        'dht',
        <group>
          <mesh position={[0, -0.95, 0]}>
            <cylinderGeometry args={[0.045, 0.045, 1.9, 8]} />
            <M c="#64748b" m={0.8} />
          </mesh>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} position={[0, -0.12 + i * 0.07, 0]}>
              <cylinderGeometry args={[0.28, 0.24, 0.03, 16]} />
              <M c="#f8fafc" />
            </mesh>
          ))}
          <mesh position={[0, 0.35, 0]} rotation={[-0.3, 0, 0]}>
            <boxGeometry args={[0.58, 0.03, 0.4]} />
            <M c="#1e3a8a" m={0.6} r={0.25} />
          </mesh>
        </group>
      )}
      {Dev(
        'soil',
        <group>
          {[-0.05, 0.05].map((x) => (
            <mesh key={x} position={[x, -0.12, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 0.42, 6]} />
              <M c="#cbd5e1" m={0.9} />
            </mesh>
          ))}
          <mesh position={[0, 0.12, 0]} castShadow>
            <boxGeometry args={[0.26, 0.17, 0.16]} />
            <M c="#f97316" />
          </mesh>
        </group>
      )}
      {Dev(
        'sprayer',
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 9, 10]} />
            <M c="#2563eb" m={0.4} />
          </mesh>
          <mesh position={[0, 0, -4.5]} castShadow>
            <boxGeometry args={[0.34, 0.26, 0.36]} />
            <M c="#1d4ed8" />
          </mesh>
          {[-2.8, 0, 2.8].map((z) => (
            <group key={z} position={[0, 0, z]}>
              <mesh position={[0, -0.14, 0]}>
                <coneGeometry args={[0.09, 0.18, 10]} />
                <M c="#e2e8f0" m={0.8} />
              </mesh>
              {e.spray && (
                <mesh position={[0, -1.2, 0]}>
                  <coneGeometry args={[1.0, 2.2, 18, 1, true]} />
                  <meshBasicMaterial color="#22d3ee" transparent opacity={0.2} depthWrite={false} />
                </mesh>
              )}
            </group>
          ))}
          {e.spray && (
            <>
              <Pulse c="#ff2a2a" />
              <Sparkles count={80} scale={[1.8, 2.4, 6]} position={[0, -1.1, 0]} size={5} speed={3} color="#67e8f9" />
            </>
          )}
        </group>
      )}

      <Rain active={weather === 'rain'} />

      {showLabels && (
        <Html position={[0, 0.2, 20]} center distanceFactor={26}>
          <button
            onClick={() => setShowCones((v) => !v)}
            style={{
              fontSize: 10,
              padding: '4px 11px',
              borderRadius: 6,
              background: 'rgba(10,25,22,.8)',
              color: '#a7f3d0',
              border: '1px solid rgba(110,231,183,.4)',
              cursor: 'pointer',
            }}
          >
            {showCones ? 'Hide' : 'Show'} vision cones
          </button>
        </Html>
      )}

      <OrbitControls
        makeDefault
        maxPolarAngle={Math.PI / 2.01}
        minDistance={5}
        maxDistance={110}
        enableDamping
        dampingFactor={0.07}
      />
      <Rig selected={selected} />
    </Canvas>
  );
}