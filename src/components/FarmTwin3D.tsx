'use client';

import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdaptiveDpr, Html, OrbitControls, Sky } from '@react-three/drei';
import {
  Bloom,
  BrightnessContrast,
  EffectComposer,
  HueSaturation,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useEffect, useMemo, useRef, useState } from 'react';
import { T, evaluate, Weather } from '@/lib/engine';
import CropZoneInstanced, { ZoneTelemetry } from './twin/CropZoneInstanced';
import EdgeHardware from './twin/EdgeHardware';
import FarmEnvironment from './twin/FarmEnvironment';
import SprayParticles from './twin/SprayParticles';
import { BLIGHT_SPOT } from './twin/blightSpot';
import TunnelStructure from './twin/TunnelStructure';

const ZONE_SETUP = [
  { id: 'zone-1', label: 'Zone 1 · North Bed', centerX: -7.5, centerZ: 0, camera: 'CAM-Z1A' },
  { id: 'zone-2', label: 'Zone 2 · Central Block', centerX: 0, centerZ: 0, camera: 'CAM-Z4B' },
  { id: 'zone-3', label: 'Zone 3 · South Bed', centerX: 7.5, centerZ: 0, camera: 'CAM-Z6C' },
] as const;

export const NODES: Record<
  string,
  { label: string; pos: [number, number, number]; zone?: string; coverage?: string }
> = {
  'CAM-Z1A': {
    label: 'CAM-Z1A · North Block A',
    pos: [11.2, 3.55, -12],
    zone: 'Zone 1',
    coverage: 'Rows 1–4 · North Block',
  },
  'CAM-Z4B': {
    label: 'CAM-Z4B · Central Block B',
    pos: [11.2, 3.55, 0],
    zone: 'Zone 2',
    coverage: 'Rows 5–8 · Central Block',
  },
  'CAM-Z6C': {
    label: 'CAM-Z6C · South Block C',
    pos: [11.2, 3.55, 12],
    zone: 'Zone 3',
    coverage: 'Rows 9–12 · South Block',
  },
  dht: { label: 'DHT22 Climate Station', pos: [10.55, 2.85, -12] },
  soil: { label: 'Soil Moisture Probe', pos: [-9.3, 0.4, 0] },
  fan: { label: 'Zone Exhaust Fans', pos: [11.8, 3.35, 0] },
  sprayer: { label: 'Zone Misting Manifold', pos: [0, 4.65, 0] },
};

export type TwinAction = 'spray' | 'fan';
export type TwinActuation = {
  sprayZones: string[];
  fanZones: string[];
};

const PRESETS = [
  { id: 'overview', label: 'Overview' },
  { id: 'zone-1', label: 'Zone 1' },
  { id: 'zone-2', label: 'Zone 2' },
  { id: 'zone-3', label: 'Zone 3' },
  { id: 'sensor', label: 'Sensor close-up' },
  { id: 'walkthrough', label: 'Walk-through' },
] as const;

type Preset = (typeof PRESETS)[number]['id'];

const VIEWS: Record<Preset, { camera: [number, number, number]; target: [number, number, number] }> = {
  overview: { camera: [28, 19, 34], target: [0, 1.4, 0] },
  'zone-1': { camera: [-1, 7.8, -20], target: [-7.5, 2, -12] },
  'zone-2': { camera: [8.8, 7.5, 6], target: [0, 2, 0] },
  'zone-3': { camera: [17, 7.8, 22], target: [7.5, 2, 12] },
  sensor: { camera: [6, 5, -6], target: [1.1, 2.85, -12] },
  walkthrough: { camera: [0, 2.3, -18], target: [0, 2.4, 4] },
};

/**
 * Cinematic fly-to for presets / selected devices.
 * Key fix: the animation only runs until it arrives OR until the user touches the controls,
 * so it never fights mouse / trackpad navigation (the old rig lerped the camera every frame).
 */
type SpotFocus = { pos: [number, number, number]; side: 1 | -1; nonce: number };

function CameraRig({ preset, selected, nonce, spot }: { preset: Preset; selected: string | null; nonce: number; spot: SpotFocus | null }) {
  const { camera } = useThree();
  const controls = useThree((state) => state.controls) as any;
  const destination = useRef(new THREE.Vector3(...VIEWS.overview.camera));
  const targetDestination = useRef(new THREE.Vector3(...VIEWS.overview.target));
  const animating = useRef(false);
  const lastSpot = useRef(0);

  useEffect(() => {
    if (spot && spot.nonce !== lastSpot.current) {
      // fly straight to the infected patch
      lastSpot.current = spot.nonce;
      const focus = new THREE.Vector3(spot.pos[0], 1.0, spot.pos[2]);
      targetDestination.current.copy(focus);
      destination.current.copy(focus).add(new THREE.Vector3(5.2 * spot.side, 2.4, 5.4));
    } else if (selected && NODES[selected]) {
      const point = new THREE.Vector3(...NODES[selected].pos);
      targetDestination.current.copy(point);
      destination.current.copy(point).add(new THREE.Vector3(3.1, 2.3, 4.8));
    } else {
      const view = VIEWS[preset];
      destination.current.set(...view.camera);
      targetDestination.current.set(...view.target);
    }
    animating.current = true;
  }, [preset, selected, nonce, spot]);

  useEffect(() => {
    if (!controls) return;
    const cancel = () => { animating.current = false; };
    controls.addEventListener('start', cancel);
    return () => controls.removeEventListener('start', cancel);
  }, [controls]);

  useFrame((_, delta) => {
    if (!controls) return;
    if (animating.current) {
      const k = 1 - Math.exp(-delta * 3.4); // frame-rate independent easing
      camera.position.lerp(destination.current, k);
      controls.target.lerp(targetDestination.current, k);
      if (
        camera.position.distanceTo(destination.current) < 0.04 &&
        controls.target.distanceTo(targetDestination.current) < 0.04
      ) {
        animating.current = false;
      }
    }
    // keep the orbit pivot inside the farm so users can never get "lost"
    const t = controls.target as THREE.Vector3;
    t.x = THREE.MathUtils.clamp(t.x, -55, 55);
    t.z = THREE.MathUtils.clamp(t.z, -55, 55);
    t.y = THREE.MathUtils.clamp(t.y, 0.3, 9);
  });
  return null;
}

function ProceduralEnvironment() {
  const { scene } = useThree();
  const environment = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context is unavailable for the reflection environment.');
    const sky = context.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#7896b3');
    sky.addColorStop(0.42, '#c2d1d1');
    sky.addColorStop(0.67, '#e8d2a3');
    sky.addColorStop(0.74, '#78885f');
    sky.addColorStop(1, '#475840');
    context.fillStyle = sky;
    context.fillRect(0, 0, 512, 256);
    const glow = context.createRadialGradient(114, 78, 4, 114, 78, 68);
    glow.addColorStop(0, 'rgba(255,235,191,0.95)');
    glow.addColorStop(0.16, 'rgba(255,221,167,0.55)');
    glow.addColorStop(1, 'rgba(255,221,167,0)');
    context.fillStyle = glow;
    context.fillRect(40, 4, 150, 150);
    for (let i = 0; i < 13; i++) {
      const x = (i * 83 + 31) % 512;
      const y = 172 + (i % 4) * 13;
      context.fillStyle = i % 3 ? 'rgba(43,65,41,0.46)' : 'rgba(87,104,64,0.42)';
      context.fillRect(x, y, 22 + (i % 5) * 8, 84 - (i % 3) * 12);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
  }, []);

  useEffect(() => {
    const previous = scene.environment;
    scene.environment = environment;
    return () => {
      if (scene.environment === environment) scene.environment = previous;
      environment.dispose();
    };
  }, [environment, scene]);
  return null;
}

function Rain({ active }: { active: boolean }) {
  const points = useRef<THREE.Points>(null!);
  const count = 500;
  const positions = useMemo(() => {
    const values = new Float32Array(count * 3);
    let seed = 103;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      values[i * 3] = (random() - 0.5) * 55;
      values[i * 3 + 1] = random() * 22 + 1;
      values[i * 3 + 2] = (random() - 0.5) * 58;
    }
    return values;
  }, []);
  useFrame((_, delta) => {
    if (!active || !points.current) return;
    const position = points.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      position.array[i * 3 + 1] -= delta * 11;
      if (position.array[i * 3 + 1] < 0) position.array[i * 3 + 1] = 20;
    }
    position.needsUpdate = true;
  });
  if (!active) return null;
  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} count={count} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial color="#c5dbe3" size={0.075} transparent opacity={0.42} depthWrite={false} />
    </points>
  );
}

function DeviceLabel({ id, selected, showLabels, onSelect }: {
  id: 'dht' | 'soil' | 'fan' | 'sprayer';
  selected: string | null;
  showLabels: boolean;
  onSelect: (id: string | null) => void;
}) {
  if (!showLabels) return null;
  const node = NODES[id];
  return (
    <Html position={node.pos} center distanceFactor={17}>
      <button
        onClick={() => onSelect(id)}
        style={{
          whiteSpace: 'nowrap',
          borderRadius: 8,
          padding: '4px 8px',
          background: 'rgba(10,25,22,.86)',
          color: '#e5f5ee',
          border: `1px solid ${selected === id ? '#34d399' : 'rgba(110,231,183,.4)'}`,
          fontSize: 10,
          cursor: 'pointer',
        }}
      >
        {node.label}
      </button>
    </Html>
  );
}

function TwinScene({
  t,
  zones,
  actuation,
  selected,
  showLabels,
  preset,
  nonce,
  spot,
  onSelect,
}: {
  t: T;
  zones: ZoneTelemetry[];
  actuation: TwinActuation;
  selected: string | null;
  showLabels: boolean;
  preset: Preset;
  nonce: number;
  spot: SpotFocus | null;
  onSelect: (id: string | null) => void;
}) {
  const weather: Weather = evaluate(t).weather;
  const sunny = weather === 'sunny';
  const sunPosition: [number, number, number] = [95, 31, 74];
  const ambient = sunny ? 0.52 : weather === 'humid' ? 0.7 : 0.48;

  return (
    <>
      <color attach="background" args={['#cfd9d2']} />
      <Sky
        sunPosition={sunPosition}
        turbidity={sunny ? 3.2 : weather === 'humid' ? 7 : 11}
        rayleigh={sunny ? 1.55 : 0.8}
        mieCoefficient={weather === 'rain' ? 0.018 : 0.005}
        mieDirectionalG={0.82}
      />
      <fog attach="fog" args={['#cfd9d2', 70, 215]} />
      <ambientLight intensity={ambient} />
      <hemisphereLight args={['#bcd6f0', '#5d6b3d', 0.55]} />
      <directionalLight
        position={sunPosition}
        color={sunny ? '#fff0d2' : '#e0e9e3'}
        intensity={sunny ? 2.15 : weather === 'humid' ? 1.05 : 0.68}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-32}
        shadow-camera-right={32}
        shadow-camera-top={27}
        shadow-camera-bottom={-27}
        shadow-camera-near={1}
        shadow-camera-far={120}
        shadow-bias={-0.00018}
        shadow-normalBias={0.025}
      />
      <ProceduralEnvironment />
      <FarmEnvironment rainy={weather === 'rain'} />
      <group position={[0, 0, 0]}>
        <TunnelStructure />
      </group>
      <TunnelStructure position={[-34, 0, -13]} scale={[0.52, 0.55, 0.68]} frameOnly />
      <TunnelStructure position={[35, 0, -21]} scale={[0.42, 0.43, 0.55]} frameOnly />

      {zones.map((zone) => (
        <CropZoneInstanced
          key={zone.id}
          zone={zone}
          fanActive={actuation.fanZones.includes(zone.id)}
          wet={actuation.sprayZones.includes(zone.id)}
        />
      ))}
      <EdgeHardware
        zones={zones}
        selected={selected}
        onSelect={onSelect}
        showLabels={showLabels}
        fanZones={actuation.fanZones}
      />
      {zones.map((zone) => (
        <SprayParticles
          key={`spray-${zone.id}`}
          active={actuation.sprayZones.includes(zone.id)}
          centerX={zone.blight ? zone.centerX + BLIGHT_SPOT.x : zone.centerX}
          centerZ={zone.blight ? zone.centerZ + BLIGHT_SPOT.z : zone.centerZ}
        />
      ))}

      {(['dht', 'soil', 'fan', 'sprayer'] as const).map((id) => (
        <DeviceLabel key={id} id={id} selected={selected} showLabels={showLabels} onSelect={onSelect} />
      ))}
      <Rain active={weather === 'rain'} />
      <OrbitControls
        makeDefault
        regress
        enableDamping
        dampingFactor={0.07}
        rotateSpeed={0.55}
        zoomSpeed={0.65}
        panSpeed={0.75}
        screenSpacePanning
        minPolarAngle={0.12}
        maxPolarAngle={Math.PI / 2.05}
        minDistance={3}
        maxDistance={115}
        target={[0, 1.4, 0]}
      />
      <CameraRig preset={preset} selected={selected} nonce={nonce} spot={spot} />
      <AdaptiveDpr pixelated={false} />
      <EffectComposer multisampling={4}>
        <Bloom mipmapBlur luminanceThreshold={1.1} intensity={0.3} />
        <HueSaturation saturation={0.1} />
        <BrightnessContrast brightness={0.0} contrast={0.07} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette eskil={false} offset={0.2} darkness={0.22} />
      </EffectComposer>
    </>
  );
}

export default function FarmTwin3D({
  t,
  selected,
  onSelect,
  showLabels = true,
  actuation = { sprayZones: [], fanZones: [] },
  onApproveAction,
}: {
  t: T;
  selected: string | null;
  onSelect: (id: string | null) => void;
  showLabels?: boolean;
  actuation?: TwinActuation;
  onApproveAction?: (zoneId: string, action: TwinAction) => void;
}) {
  const [preset, setPreset] = useState<Preset>('overview');
  const [nonce, setNonce] = useState(0);
  const [spot, setSpot] = useState<SpotFocus | null>(null);
  const spotCounter = useRef(0);
  const prevBlightZone = useRef<string | null>(null);
  const [pendingSpray, setPendingSpray] = useState<string | null>(null);
  const evaluation = useMemo(() => evaluate(t), [t]);
  const zones = useMemo(() => {
    const risk = evaluation.risk;
    const flaggedCamera = t.cameraZone ?? (t.blight ? 'CAM-Z4B' : null);
    return ZONE_SETUP.map((setup): ZoneTelemetry => ({
      id: setup.id,
      label: setup.label,
      centerX: setup.centerX,
      centerZ: setup.centerZ,
      risk,
      humidity: t.hum,
      temperature: t.temp,
      blight: Boolean(t.blight && flaggedCamera === setup.camera),
    }));
  }, [evaluation.risk, t.blight, t.cameraZone, t.hum, t.temp]);

  const blightZone = zones.find((zone) => zone.blight) ?? null;
  const flyToBlight = (zone: ZoneTelemetry) => {
    setSpot({
      pos: [zone.centerX + BLIGHT_SPOT.x, 0.4, zone.centerZ + BLIGHT_SPOT.z],
      side: zone.centerX >= 6 ? -1 : 1,
      nonce: ++spotCounter.current,
    });
    onSelect(null);
  };
  // when blight appears (simulation button or Wokwi), automatically fly to it
  useEffect(() => {
    const id = blightZone?.id ?? null;
    if (id && prevBlightZone.current !== id && blightZone) flyToBlight(blightZone);
    prevBlightZone.current = id;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blightZone?.id]);

  const usePreset = (next: Preset) => {
    setPreset(next);
    setNonce((value) => value + 1); // re-fly even when the same preset is clicked again
    onSelect(null);
  };
  const approveSpray = (zoneId: string) => {
    onApproveAction?.(zoneId, 'spray');
    setPendingSpray(null);
  };
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <Canvas
        shadows="soft"
        dpr={[1, 1.5]}
        performance={{ min: 0.55 }}
        camera={{ position: [28, 19, 34], fov: 43, near: 0.1, far: 380 }}
        gl={{ antialias: false, powerPreference: 'high-performance' }}
        style={{ position: 'absolute', inset: 0 }}
        onPointerMissed={() => onSelect(null)}
      >
        <TwinScene
          t={t}
          zones={zones}
          actuation={actuation}
          selected={selected}
          showLabels={showLabels}
          preset={preset}
          nonce={nonce}
          spot={spot}
          onSelect={onSelect}
        />
      </Canvas>

      <div
        style={{
          position: 'absolute',
          left: 12,
          bottom: 14,
          padding: '5px 9px',
          borderRadius: 8,
          background: 'rgba(10,25,22,.7)',
          color: '#bdcbc3',
          fontSize: 10,
          pointerEvents: 'none',
        }}
      >
        Drag: orbit · Right-drag / two-finger drag: pan · Scroll / pinch: zoom
      </div>

      <div
        style={{
          position: 'absolute',
          top: 76,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: 5,
          maxWidth: 'min(760px, 94vw)',
          pointerEvents: 'auto',
        }}
      >
        {PRESETS.map((item) => (
          <button
            key={item.id}
            onClick={() => usePreset(item.id)}
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid rgba(110,231,183,.34)',
              color: '#e5f5ee',
              background: preset === item.id ? 'rgba(16,185,129,.72)' : 'rgba(10,25,22,.78)',
              fontSize: 11,
              cursor: 'pointer',
              backdropFilter: 'blur(7px)',
            }}
          >
            {item.label}
          </button>
        ))}
        {blightZone && (
          <button
            onClick={() => flyToBlight(blightZone)}
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid rgba(248,113,113,.7)',
              color: '#ffe5e2',
              background: 'rgba(185,28,28,.8)',
              fontSize: 11,
              cursor: 'pointer',
              backdropFilter: 'blur(7px)',
            }}
          >
            ⚠ Go to blight
          </button>
        )}
      </div>

      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: 14,
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: 6,
          maxWidth: 'min(900px, 96vw)',
          padding: 8,
          border: '1px solid rgba(110,231,183,.22)',
          borderRadius: 12,
          background: 'rgba(10,25,22,.84)',
          backdropFilter: 'blur(10px)',
          pointerEvents: 'auto',
        }}
      >
        {ZONE_SETUP.map((zone) => {
          const isFanOn = actuation.fanZones.includes(zone.id);
          const zoneData = zones.find((item) => item.id === zone.id);
          return (
            <div key={zone.id} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <button
                onClick={() => setPendingSpray(zone.id)}
                style={actionButton(false)}
              >
                Spray {zone.id.replace('zone-', '')}
              </button>
              <button
                onClick={() => onApproveAction?.(zone.id, 'fan')}
                style={actionButton(isFanOn)}
              >
                Fan {zone.id.replace('zone-', '')}: {isFanOn ? 'On' : 'Off'}
              </button>
              {zoneData?.blight && <span style={{ color: '#fca5a5', fontSize: 10 }}>blight risk</span>}
            </div>
          );
        })}
        <span style={{ color: '#bdcbc3', fontSize: 10, padding: '0 4px' }}>
          Visual actuation only
        </span>
      </div>

      {pendingSpray && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm zone spray"
          style={{
            position: 'absolute',
            inset: 0,
            display: 'grid',
            placeItems: 'center',
            background: 'rgba(0,0,0,.4)',
            zIndex: 50,
          }}
        >
          <div style={{
            width: 'min(360px, 90vw)',
            padding: 18,
            border: '1px solid rgba(110,231,183,.34)',
            borderRadius: 14,
            background: 'rgba(10,25,22,.96)',
            color: '#e5f5ee',
            boxShadow: '0 20px 70px rgba(0,0,0,.4)',
          }}>
            <strong>Approve targeted spray?</strong>
            <p style={{ fontSize: 12, lineHeight: 1.5, opacity: 0.8 }}>
              This previews a short mist effect in {ZONE_SETUP.find((zone) => zone.id === pendingSpray)?.label}. It does not send an API or hardware command.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button onClick={() => setPendingSpray(null)} style={actionButton(false)}>Cancel</button>
              <button onClick={() => approveSpray(pendingSpray)} style={actionButton(true)}>Approve preview</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function actionButton(active: boolean): React.CSSProperties {
  return {
    padding: '5px 8px',
    borderRadius: 7,
    border: '1px solid rgba(110,231,183,.26)',
    color: '#e5f5ee',
    background: active ? 'rgba(16,185,129,.54)' : 'rgba(255,255,255,.07)',
    fontSize: 10,
    cursor: 'pointer',
  };
}