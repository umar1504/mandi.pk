'use client';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Html, Sparkles, Sky } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import { T, evaluate, Weather } from '@/lib/engine';

const RX = (i: number) => (i - 2.5) * 1.8;
const PZ = (j: number) => j - 5.5;

/** Zone cameras + legacy device nodes */
export const NODES: Record<
  string,
  { label: string; pos: [number, number, number]; zone?: string; coverage?: string }
> = {
  // Zone Edge-AI cameras
  'CAM-Z1A': {
    label: 'CAM-Z1A · Rows 1–2 Zone A',
    pos: [RX(0.5), 3.05, -2.2],
    zone: 'Zone A',
    coverage: 'Rows 1–2 · Zone A',
  },
  'CAM-Z4B': {
    label: 'CAM-Z4B · Row 4 Zone B',
    pos: [RX(3), 3.15, 1.8],
    zone: 'Zone B',
    coverage: 'Row 4 · Zone B (high-risk)',
  },
  'CAM-Z6C': {
    label: 'CAM-Z6C · Rows 5–6 Zone C',
    pos: [RX(4.5), 3.05, 3.6],
    zone: 'Zone C',
    coverage: 'Rows 5–6 · Zone C',
  },
  // Legacy / shared devices
  dht: { label: 'DHT22 Climate Node', pos: [-1.8, 1.6, -3] },
  soil: { label: 'Soil Probe', pos: [RX(1), 0.45, 2] },
  fan: { label: 'Exhaust Fan', pos: [0, 2, 7.1] },
  sprayer: { label: 'Spot-Sprayer', pos: [RX(3), 2.3, 3] },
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

/* ---------------- Crops (instanced) ---------------- */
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
    let sd = 7;
    const r = () => {
      sd = (sd * 16807) % 2147483647;
      return sd / 2147483647;
    };
    const L: any[] = [],
      R: any[] = [],
      F: any[] = [],
      S: any[] = [];
    for (let i = 0; i < 6; i++)
      for (let j = 0; j < 12; j++) {
        const px = RX(i) + (r() - 0.5) * 0.1,
          pz = PZ(j),
          bad = i === 3 && j >= 6,
          h = 1.5 + r() * 0.35;
        S.push({ x: px, z: pz, h });
        for (let n = 0; n < 7; n++) {
          const y = 0.35 + (n * (h - 0.35)) / 7,
            a = r() * 6.28,
            d = 0.35 - n * 0.07 - r() * 0.25,
            len = 0.5 - n * 0.02 + r() * 0.1;
          R.push({ x: px, y, z: pz, a, d, len });
          const dx = Math.cos(a) * Math.cos(d),
            dy = Math.sin(d),
            dz = Math.sin(a) * Math.cos(d);
          for (let q = 0; q < 5; q++) {
            const s = len * (0.3 + q * 0.17),
              side = q === 4 ? 0 : q % 2 ? 1 : -1;
            L.push({
              x: px + dx * s,
              y: y + dy * s,
              z: pz + dz * s,
              ya: a + side * 0.9,
              d: d - 0.15 + (r() - 0.5) * 0.3,
              sc: 0.2 + r() * 0.06 + (q === 4 ? 0.05 : 0),
              roll: -Math.PI / 2 + (r() - 0.5) * 0.5,
              bad,
              rr: r(),
            });
          }
        }
        for (let f = 0; f < 4; f++)
          F.push({
            x: px + (r() - 0.5) * 0.35,
            y: 0.5 + r() * (h - 0.8),
            z: pz + (r() - 0.5) * 0.35,
            sc: 0.07 + r() * 0.04,
            c: r(),
          });
      }
    return { L, R, F, S };
  }, []);

  useEffect(() => {
    const o = new THREE.Object3D(),
      up = new THREE.Vector3(0, 1, 0);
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
      o.scale.set(0.012, l.len, 0.012);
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
      o.scale.set(0.03, s.h, 0.03);
      o.updateMatrix();
      st.current.setMatrixAt(k, o.matrix);
      o.position.set(s.x + 0.13, 1.1, s.z);
      o.scale.set(0.025, 2.2, 0.025);
      o.updateMatrix();
      sk.current.setMatrixAt(k, o.matrix);
    });
    [lf, rc, fr, st, sk].forEach((m) => {
      m.current.instanceMatrix.needsUpdate = true;
    });
    fr.current.instanceColor!.needsUpdate = true;
  }, [D]);

  useEffect(() => {
    const c = new THREE.Color(),
      g = ['#2e7d32', '#388e3c', '#43a047', '#2f6b2a'],
      b = ['#a8862f', '#7a4a1f', '#b5651d', '#5a3a1a'];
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
      <instancedMesh ref={st} args={[undefined, undefined, 72]} castShadow>
        <cylinderGeometry args={[1, 1.3, 1, 6]} />
        <M c="#6b8f3a" />
      </instancedMesh>
      <instancedMesh ref={sk} args={[undefined, undefined, 72]}>
        <cylinderGeometry args={[1, 1, 1, 5]} />
        <M c="#8b6a3e" />
      </instancedMesh>
      <instancedMesh ref={fr} args={[undefined, undefined, D.F.length]} castShadow>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial roughness={0.35} />
      </instancedMesh>
    </group>
  );
}

/* ---------------- Fan ---------------- */
function Fan({ on, z }: { on: boolean; z: number }) {
  const r = useRef<THREE.Group>(null!);
  useFrame((_, dt) => {
    if (on) r.current.rotation.z += dt * 14;
  });
  return (
    <group position={[0, 2, z]}>
      {[[0, 1.05], [0, -1.05]].map((p, i) => (
        <mesh key={'h' + i} position={[0, p[1], 0]}>
          <boxGeometry args={[2.2, 0.12, 0.25]} />
          <M c="#9aa5b1" m={0.8} r={0.4} />
        </mesh>
      ))}
      {[-1.05, 1.05].map((x) => (
        <mesh key={x} position={[x, 0, 0]}>
          <boxGeometry args={[0.12, 2.2, 0.25]} />
          <M c="#9aa5b1" m={0.8} r={0.4} />
        </mesh>
      ))}
      <mesh>
        <torusGeometry args={[0.9, 0.05, 8, 28]} />
        <M c="#475569" m={0.7} />
      </mesh>
      <mesh position={[0, 0, 0.02]}>
        <circleGeometry args={[0.9, 24]} />
        <meshBasicMaterial color="#0b1215" transparent opacity={0.55} />
      </mesh>
      <group ref={r}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} rotation={[0, 0, (i * Math.PI * 2) / 5]} position={[0, 0, 0.05]}>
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
        <sphereGeometry args={[0.2]} />
        <meshBasicMaterial color={c} />
      </mesh>
      <pointLight ref={l} color={c} distance={6} />
    </group>
  );
}

/* ---------------- Camera focus rig ---------------- */
function Rig({ selected }: { selected: string | null }) {
  const { camera, controls } = useThree() as any;
  const n = useRef(0);
  useEffect(() => {
    n.current = 100;
  }, [selected]);
  useFrame(() => {
    if (n.current <= 0 || !controls) return;
    n.current--;
    const tp = selected
      ? new THREE.Vector3(...NODES[selected].pos)
      : new THREE.Vector3(0, 1, 0);
    const cp = selected
      ? tp.clone().add(new THREE.Vector3(2.8, 1.4, 3.6))
      : new THREE.Vector3(16, 10, 20);
    controls.target.lerp(tp, 0.08);
    camera.position.lerp(cp, 0.08);
    controls.update();
  });
  return null;
}

/* ---------------- Simple tree ---------------- */
function Tree({ p, s }: { p: number[]; s: number }) {
  return (
    <group position={p as any} scale={s}>
      <mesh position={[0, 1.2, 0]} castShadow>
        <cylinderGeometry args={[0.2, 0.3, 2.4, 6]} />
        <M c="#5b3d24" />
      </mesh>
      {[
        [0, 3.2, 0, 1.6, '#2f6b2f'],
        [0.5, 4.2, 0.2, 1.2, '#3a7d36'],
        [-0.5, 3.9, -0.3, 1.3, '#2a5f2c'],
      ].map((b: any, i) => (
        <mesh key={i} position={[b[0], b[1], b[2]]} castShadow>
          <icosahedronGeometry args={[b[3], 1]} />
          <M c={b[4]} flatShading r={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/* ---------------- Zone camera assembly ---------------- */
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
      {/* pole */}
      <mesh position={[0, -1.4, 0]}>
        <cylinderGeometry args={[0.035, 0.04, 2.8, 8]} />
        <M c="#64748b" m={0.75} r={0.35} />
      </mesh>

      {/* housing */}
      <group rotation={[0.35, 0, 0]}>
        <mesh castShadow>
          <boxGeometry args={[0.38, 0.26, 0.52]} />
          <M c="#e5e7eb" m={0.35} r={0.4} />
        </mesh>
        {/* lens barrel */}
        <mesh position={[0, 0, 0.32]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.09, 0.11, 0.16, 16]} />
          <M c="#0b0f14" m={0.9} r={0.1} />
        </mesh>
        {/* status LED */}
        <mesh position={[0.13, 0.14, -0.12]}>
          <sphereGeometry args={[0.038]} />
          <meshBasicMaterial color={statusColor} />
        </mesh>
        {/* subtle vision frustum */}
        {showCone && (
          <mesh position={[0, 0, 2.6]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[1.55, 5.1, 24, 1, true]} />
            <meshBasicMaterial
              color={statusColor}
              transparent
              opacity={statusColor === '#ef4444' ? 0.16 : 0.07}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        )}
      </group>

      {isSel && (
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.1, 0]}>
          <torusGeometry args={[0.65, 0.03, 8, 40]} />
          <meshBasicMaterial color="#34d399" />
        </mesh>
      )}

      <Html center distanceFactor={13} position={[0, 0.95, 0]}>
        <div
          onClick={() => onSelect(id)}
          style={{
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            padding: '3px 9px',
            fontSize: 11,
            color: '#e5f5ee',
            background: 'rgba(10,25,22,.8)',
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

/* ---------------- Rain system (lightweight points) ---------------- */
function Rain({ active }: { active: boolean }) {
  const ref = useRef<THREE.Points>(null!);
  const count = 900;
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 40;
      arr[i * 3 + 1] = Math.random() * 18 + 2;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 40;
    }
    return arr;
  }, []);

  useFrame((_, dt) => {
    if (!active || !ref.current) return;
    const pos = ref.current.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < count; i++) {
      pos[i * 3 + 1] -= 12 * dt;
      if (pos[i * 3 + 1] < 0) {
        pos[i * 3 + 1] = 16 + Math.random() * 4;
        pos[i * 3] = (Math.random() - 0.5) * 40;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 40;
      }
    }
    ref.current.geometry.attributes.position.needsUpdate = true;
  });

  if (!active) return null;
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
          count={count}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        color="#a5d8ff"
        size={0.08}
        transparent
        opacity={0.55}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}

/* ---------------- Main scene ---------------- */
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
  const grass = useMemo(() => tex('#4f7a34', ['#3f6a2a', '#5e8a3c', '#6f9a45'], 60), []);
  const soil = useMemo(() => tex('#3a2616', ['#2a1a0e', '#4b3220', '#5a3d26'], 6), []);
  const wetSoil = useMemo(() => tex('#2a1f18', ['#1a120c', '#3a2a1c', '#4a3824'], 6), []);
  const trees = useMemo(
    () =>
      Array.from({ length: 34 }, (_, i) => {
        const a = i * 2.15;
        const r = 40 + ((i * 7) % 16);
        return { p: [Math.cos(a) * r, 0, Math.sin(a) * r], s: 0.85 + (i % 5) * 0.22 };
      }),
    []
  );

  const [showCones, setShowCones] = useState(true);
  const lastTs = useMemo(() => new Date().toLocaleTimeString(), [t.blight, t.hum, weather]);

  // Camera status colours
  const camStatus = (id: string) => {
    if (t.blight && id === 'CAM-Z4B') return '#ef4444'; // red – blight
    if (t.hum > 85 || weather === 'humid' || weather === 'rain') return '#f59e0b'; // amber
    return '#22c55e'; // green
  };

  // Lighting / sky by weather
  const sunPos: [number, number, number] =
    weather === 'sunny' ? [100, 45, 60] : weather === 'humid' ? [60, 28, 40] : [40, 18, 30];
  const dirIntensity = weather === 'sunny' ? 1.65 : weather === 'humid' ? 0.75 : 0.45;
  const ambIntensity = weather === 'sunny' ? 0.55 : weather === 'humid' ? 0.7 : 0.45;
  const fogColor = weather === 'sunny' ? '#cfe3ee' : weather === 'humid' ? '#b8c9d4' : '#7a8a96';
  const fogNear = weather === 'sunny' ? 50 : weather === 'humid' ? 35 : 22;
  const fogFar = weather === 'sunny' ? 150 : weather === 'humid' ? 110 : 85;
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
          <torusGeometry args={[0.7, 0.03, 8, 40]} />
          <meshBasicMaterial color="#34d399" />
        </mesh>
      )}
      )}
      <Html
        center
        distanceFactor={14}
        position={[0, k === 'fan' ? 1.5 : 0.85, 0]}
      >
        <div
          onClick={() => onSelect(k)}
          style={{
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            padding: '3px 9px',
            fontSize: 11,
            color: '#e5f5ee',
            background: 'rgba(10,25,22,.78)',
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
      camera={{ position: [16, 10, 20], fov: 50 }}
      style={{ position: 'absolute', inset: 0 }}
      onPointerMissed={() => onSelect(null)}
    >
      <Sky
        sunPosition={sunPos}
        turbidity={weather === 'sunny' ? 5 : weather === 'humid' ? 9 : 12}
        rayleigh={weather === 'sunny' ? 1.4 : 0.6}
        mieCoefficient={weather === 'rain' ? 0.02 : 0.005}
      />
      <fog attach="fog" args={[fogColor, fogNear, fogFar]} />
      <ambientLight intensity={ambIntensity} />
      <hemisphereLight
        args={[
          weather === 'sunny' ? '#bcd8ff' : '#9aabb8',
          weather === 'rain' ? '#2a3a2a' : '#4a5a2a',
          0.45,
        ]}
      />
      <directionalLight
        position={sunPos}
        intensity={dirIntensity}
        castShadow
        shadow-mapSize={[1536, 1536]}
        shadow-camera-left={-28}
        shadow-camera-right={28}
        shadow-camera-top={28}
        shadow-camera-bottom={-28}
        shadow-camera-far={100}
      />

      {/* Ground plane – larger rural context */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[140, 56]} />
        <meshStandardMaterial map={grass} roughness={1} />
      </mesh>

      {/* Main tunnel soil bed */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[13.5, 15.5]} />
        <meshStandardMaterial map={groundMap} roughness={weather === 'rain' ? 0.35 : 1} />
      </mesh>

      {/* Dirt access track alongside tunnel */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[9.2, 0.03, 0]} receiveShadow>
        <planeGeometry args={[3.2, 28]} />
        <meshStandardMaterial
          color={weather === 'rain' ? '#5a4630' : '#a58b63'}
          roughness={weather === 'rain' ? 0.4 : 0.95}
        />
      </mesh>
      {/* track ruts */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[8.5, 0.04, 0]}>
        <planeGeometry args={[0.35, 26]} />
        <meshStandardMaterial color="#6b5438" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[9.9, 0.04, 0]}>
        <planeGeometry args={[0.35, 26]} />
        <meshStandardMaterial color="#6b5438" roughness={1} />
      </mesh>

      {/* Distant path continuation */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, -26]} receiveShadow>
        <planeGeometry args={[3, 24]} />
        <M c="#a58b63" r={1} />
      </mesh>

      {/* Soft hills */}
      {[
        [-70, -90, '#6f8f7a', 40],
        [0, -110, '#5f8068', 50],
        [75, -85, '#6c8c78', 38],
        [-100, 10, '#6a8a74', 34],
        [95, 40, '#5e7a68', 28],
      ].map((h: any, i) => (
        <mesh key={i} position={[h[0], 0, h[1]]} scale={[1.8, 1, 1]}>
          <sphereGeometry args={[h[3], 24, 12, 0, 6.28, 0, 1.57]} />
          <M c={h[2]} r={1} flatShading />
        </mesh>
      ))}

      {/* Neighbouring crop strips (right – green) */}
      {Array.from({ length: 10 }).map((_, i) => (
        <mesh key={'r' + i} position={[20 + i * 1.55, 0.18, 2]} receiveShadow>
          <boxGeometry args={[0.85, 0.36, 28]} />
          <M c={i % 2 ? '#5c9a3a' : '#6aa84f'} />
        </mesh>
      ))}

      {/* Neighbouring crop strips (left – wheat-ish) */}
      {Array.from({ length: 8 }).map((_, i) => (
        <mesh key={'l' + i} position={[-20 - i * 1.7, 0.16, -1]} receiveShadow>
          <boxGeometry args={[0.95, 0.32, 26]} />
          <M c={i % 2 ? '#c9b458' : '#d6c46a'} />
        </mesh>
      ))}

      {/* Secondary distant tunnel silhouette */}
      <group position={[32, 0, -18]} scale={[0.7, 0.55, 0.7]} rotation={[0, 0.4, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[5, 5, 11, 32, 1, true, Math.PI / 2, Math.PI]} />
          <meshPhysicalMaterial
            color="#c8dce4"
            transparent
            opacity={0.12}
            roughness={0.1}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        {[-5, -2.5, 0, 2.5, 5].map((z) => (
          <mesh key={z} position={[0, 0, z]}>
            <torusGeometry args={[5, 0.06, 6, 32, Math.PI]} />
            <M c="#94a3b8" m={0.7} r={0.4} />
          </mesh>
        ))}
      </group>

      {trees.map((tr, i) => (
        <Tree key={i} p={tr.p} s={tr.s} />
      ))}

      {/* Perimeter fence */}
      {Array.from({ length: 10 }).map((_, i) =>
        [-15.5, 15.5].map((x) => (
          <mesh key={x + '_' + i} position={[x, 0.65, -18 + i * 4]} castShadow>
            <boxGeometry args={[0.13, 1.3, 0.13]} />
            <M c="#6b4a2b" />
          </mesh>
        ))
      )}
      {Array.from({ length: 9 }).map((_, i) => (
        <mesh key={'b' + i} position={[-15.5 + i * 3.9, 0.65, 18]} castShadow>
          <boxGeometry args={[0.13, 1.3, 0.13]} />
          <M c="#6b4a2b" />
        </mesh>
      ))}
      {[0.6, 1.1].map((y) => (
        <group key={y}>
          <mesh position={[-15.5, y, 0]}>
            <boxGeometry args={[0.06, 0.08, 36]} />
            <M c="#8b6a3e" />
          </mesh>
          <mesh position={[15.5, y, 0]}>
            <boxGeometry args={[0.06, 0.08, 36]} />
            <M c="#8b6a3e" />
          </mesh>
          <mesh position={[0, y, 18]}>
            <boxGeometry args={[31, 0.08, 0.06]} />
            <M c="#8b6a3e" />
          </mesh>
        </group>
      ))}

      {/* Utility / water tank + shed */}
      <group position={[-11, 0, -6]}>
        <mesh position={[0, 1.2, 0]} castShadow receiveShadow>
          <boxGeometry args={[3.4, 2.4, 3]} />
          <M c="#b9a98a" />
        </mesh>
        <mesh position={[0, 2.6, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[1.9, 1.9, 3.6, 3]} />
          <M c="#8a3b2c" />
        </mesh>
        <mesh position={[0, 0.9, 1.51]}>
          <boxGeometry args={[1, 1.8, 0.05]} />
          <M c="#4a3524" />
        </mesh>
      </group>
      <group position={[-11, 0, 3.5]}>
        <mesh position={[0, 1.5, 0]} castShadow>
          <cylinderGeometry args={[1.2, 1.2, 3, 20]} />
          <M c="#3b6f8f" m={0.3} r={0.5} />
        </mesh>
        <mesh position={[0, 3.1, 0]}>
          <cylinderGeometry args={[1.25, 1.2, 0.2, 20]} />
          <M c="#2d566f" />
        </mesh>
      </group>

      {/* Solar array */}
      <group position={[11, 0, -8]}>
        {[-2.2, 0, 2.2].map((x) => (
          <group key={x} position={[x, 1.1, 0]} rotation={[-0.7, 0, 0]}>
            <mesh castShadow>
              <boxGeometry args={[2, 0.06, 1.6]} />
              <M c="#13264d" m={0.6} r={0.25} />
            </mesh>
            <mesh position={[0, 0.04, 0]}>
              <boxGeometry args={[1.9, 0.01, 1.5]} />
              <M c="#27408b" m={0.7} r={0.2} />
            </mesh>
          </group>
        ))}
        <mesh position={[0, 0.4, -1]} castShadow>
          <boxGeometry args={[1.2, 0.8, 0.7]} />
          <M c="#e2e8f0" />
        </mesh>
        <Html position={[0, 1.9, 0]} center distanceFactor={18}>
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

      {/* High tunnel structure */}
      <group scale={[1, 0.7, 1]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[6, 6, 14, 48, 1, true, Math.PI / 2, Math.PI]} />
          <meshPhysicalMaterial
            color={weather === 'rain' ? '#a8c4d0' : '#d6eef5'}
            transparent
            opacity={weather === 'humid' ? 0.2 : 0.14}
            roughness={0.08}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        {[-7, -5, -3, -1, 1, 3, 5, 7].map((z) => (
          <mesh key={z} position={[0, 0, z]}>
            <torusGeometry args={[6, 0.07, 8, 48, Math.PI]} />
            <M c="#aab4be" m={0.9} r={0.3} />
          </mesh>
        ))}
        {[7, -7].map((z) => (
          <mesh key={z} position={[0, 0, z]}>
            <circleGeometry args={[6, 48, 0, Math.PI]} />
            <meshPhysicalMaterial
              color="#e8f4f7"
              transparent
              opacity={0.22}
              side={THREE.DoubleSide}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>

      <mesh position={[0, 0.12, 0]}>
        <boxGeometry args={[0.1, 0.1, 14]} />
        <M c="#94a3b8" m={0.9} />
      </mesh>

      {/* Crop rows */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <group key={i}>
          <mesh position={[RX(i), 0.2, 0]} receiveShadow>
            <boxGeometry args={[1.1, 0.4, 13]} />
            <meshStandardMaterial map={groundMap} roughness={1} />
          </mesh>
          <mesh position={[RX(i) - 0.2, 0.41, 0]}>
            <cylinderGeometry args={[0.012, 0.012, 13, 6]} />
            <M c="#111" />
          </mesh>
          <mesh position={[RX(i), 1.95, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 13, 4]} />
            <M c="#d1d5db" m={0.8} />
          </mesh>
        </group>
      ))}

      <Crop blight={t.blight} />

      {t.blight && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[RX(3), 0.05, 3]}>
          <planeGeometry args={[1.5, 5.3]} />
          <meshBasicMaterial color="#ef4444" transparent opacity={0.28} />
        </mesh>
      )}

      {e.fan && (
        <Sparkles
          count={140}
          scale={[10, 3, 13]}
          position={[0, 1.8, 0]}
          size={6}
          speed={0.4}
          color="#ffffff"
          opacity={0.35}
        />
      )}

      <Fan on={e.fan} z={7.1} />
      <Fan on={e.fan} z={-7.1} />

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
            <sphereGeometry args={[1.2]} />
          </mesh>
        </group>
      )}
      {Dev(
        'dht',
        <group>
          <mesh position={[0, -0.8, 0]}>
            <cylinderGeometry args={[0.035, 0.035, 1.6, 8]} />
            <M c="#64748b" m={0.8} />
          </mesh>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={i} position={[0, -0.12 + i * 0.06, 0]}>
              <cylinderGeometry args={[0.24, 0.2, 0.03, 16]} />
              <M c="#f8fafc" />
            </mesh>
          ))}
          <mesh position={[0, 0.28, 0]} rotation={[-0.4, 0, 0]}>
            <boxGeometry args={[0.5, 0.03, 0.35]} />
            <M c="#1e3a8a" m={0.6} r={0.25} />
          </mesh>
        </group>
      )}
      {Dev(
        'soil',
        <group>
          {[-0.05, 0.05].map((x) => (
            <mesh key={x} position={[x, -0.2, 0]}>
              <cylinderGeometry args={[0.012, 0.012, 0.5, 6]} />
              <M c="#cbd5e1" m={0.9} />
            </mesh>
          ))}
          <mesh position={[0, 0.08, 0]} castShadow>
            <boxGeometry args={[0.22, 0.16, 0.14]} />
            <M c="#f97316" />
          </mesh>
          <mesh position={[0.08, 0.35, 0]}>
            <cylinderGeometry args={[0.008, 0.008, 0.5, 5]} />
            <M c="#111" />
          </mesh>
        </group>
      )}
      {Dev(
        'sprayer',
        <group>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.04, 0.04, 5.3, 10]} />
            <M c="#2563eb" m={0.4} />
          </mesh>
          <mesh position={[0, 0, -2.9]} castShadow>
            <boxGeometry args={[0.28, 0.22, 0.3]} />
            <M c="#1d4ed8" />
          </mesh>
          {[-1.5, 0, 1.5].map((z) => (
            <group key={z} position={[0, 0, z]}>
              <mesh position={[0, -0.1, 0]}>
                <coneGeometry args={[0.07, 0.14, 10]} />
                <M c="#e2e8f0" m={0.8} />
              </mesh>
              {e.spray && (
                <mesh position={[0, -1.05, 0]}>
                  <coneGeometry args={[0.7, 1.8, 20, 1, true]} />
                  <meshBasicMaterial color="#22d3ee" transparent opacity={0.22} depthWrite={false} />
                </mesh>
              )}
            </group>
          ))}
          {e.spray && (
            <>
              <Pulse c="#ff2a2a" />
              <Sparkles
                count={80}
                scale={[1.4, 2, 4.2]}
                position={[0, -1, 0]}
                size={5}
                speed={3}
                color="#67e8f9"
              />
            </>
          )}
        </group>
      )}

      <Rain active={weather === 'rain'} />

      {/* Toggle cones (tiny helper) */}
      <Html position={[0, 0.1, 9.5]} center distanceFactor={22}>
        <button
          onClick={() => setShowCones((v) => !v)}
          style={{
            fontSize: 10,
            padding: '3px 8px',
            borderRadius: 6,
            background: 'rgba(10,25,22,.75)',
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
        maxPolarAngle={Math.PI / 2.05}
        minDistance={3}
        maxDistance={70}
      />
      <Rig selected={selected} />
    </Canvas>
  );
}