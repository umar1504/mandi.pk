'use client';

import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { makeNoiseTexture } from './textures';
import { BLIGHT_RADIUS, BLIGHT_SPOT } from './blightSpot';

export type ZoneTelemetry = {
  id: string;
  label: string;
  centerX: number;
  centerZ: number;
  risk: number;
  blight: boolean;
  humidity: number;
  temperature: number;
};

/**
 * Tomato compound (pinnate) leaf: one terminal leaflet + three lateral pairs with serrated
 * edges, cupped and drooping slightly. Built once, shared by every instance.
 */
function makeCompoundLeafGeometry() {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const leaflets: [number, number, number, number][] = [
    // [offset along rachis, rotation, length, half-width]
    [0.5, 0, 0.27, 0.1],
    [0.13, 1.2, 0.17, 0.06], [0.13, -1.2, 0.17, 0.06],
    [0.26, 1.0, 0.22, 0.078], [0.26, -1.0, 0.22, 0.078],
    [0.39, 0.82, 0.21, 0.074], [0.39, -0.82, 0.21, 0.074],
  ];
  const N = 9;
  for (const [ox, rot, len, wid] of leaflets) {
    const outline: [number, number][] = [];
    for (let i = 1; i <= N; i++) {
      const t = i / N;
      const half = Math.sin(Math.PI * Math.pow(t, 0.78)) * wid * (i % 2 ? 1.14 : 0.94); // serration
      outline.push([t * len, half]);
    }
    for (let i = N - 1; i >= 1; i--) {
      const t = i / N;
      const half = Math.sin(Math.PI * Math.pow(t, 0.78)) * wid * (i % 2 ? 0.94 : 1.14);
      outline.push([t * len, -half]);
    }
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const place = (x: number, y: number): [number, number, number] => {
      const cup = 0.55 * (y / (wid || 1)) ** 2 * wid * 0.45; // cupped across the blade
      const droop = -0.16 * (x / (len || 1)) ** 2 * len; // drooping tip
      return [ox + x * cos - y * sin, x * sin + y * cos, cup + droop];
    };
    const base = place(0, 0);
    for (let k = 0; k < outline.length - 1; k++) {
      const a = place(outline[k][0], outline[k][1]);
      const b = place(outline[k + 1][0], outline[k + 1][1]);
      for (const [p, shade] of [[base, 0.72], [a, 1.0], [b, 1.0]] as [[number, number, number], number][]) {
        positions.push(p[0], p[1], p[2]);
        normals.push(0, 0, 1);
        colors.push(shade, shade, shade);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

function ZoneHumidity({ active }: { active: boolean }) {
  const points = useRef<THREE.Points>(null!);
  const count = 36;
  const positions = useMemo(() => {
    const values = new Float32Array(count * 3);
    let seed = 73;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      values[i * 3] = (random() - 0.5) * 4.2;
      values[i * 3 + 1] = random() * 2.8 + 0.6;
      values[i * 3 + 2] = (random() - 0.5) * 8;
    }
    return values;
  }, []);
  useFrame((state, delta) => {
    if (!active || !points.current) return;
    const position = points.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      position.array[i * 3 + 1] += delta * (0.08 + (i % 5) * 0.015);
      if (position.array[i * 3 + 1] > 4) position.array[i * 3 + 1] = 0.6;
      position.array[i * 3] += Math.sin(state.clock.elapsedTime + i) * delta * 0.025;
    }
    position.needsUpdate = true;
  });
  if (!active) return null;
  return (
    <points ref={points}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} count={count} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial color="#e3ede0" size={0.34} transparent opacity={0.12} depthWrite={false} sizeAttenuation />
    </points>
  );
}

/** Pulsing marker + label so the infected patch is unmistakable. */
function BlightBeacon({ active }: { active: boolean }) {
  const ring = useRef<THREE.Mesh>(null!);
  const column = useRef<THREE.Mesh>(null!);
  const light = useRef<THREE.PointLight>(null!);
  useFrame(({ clock }) => {
    const p = 0.5 + 0.5 * Math.sin(clock.elapsedTime * 3.2);
    if (ring.current) {
      ring.current.scale.setScalar(1 + 0.12 * p);
      (ring.current.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.4 * p;
    }
    if (column.current) (column.current.material as THREE.MeshBasicMaterial).opacity = 0.08 + 0.1 * p;
    if (light.current) light.current.intensity = active ? 6 + 10 * p : 0;
  });
  return (
    <group position={[BLIGHT_SPOT.x, 0.36, BLIGHT_SPOT.z]} visible={active}>
      <mesh ref={ring} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[BLIGHT_RADIUS * 0.46, BLIGHT_RADIUS * 0.5, 64]} />
        <meshBasicMaterial color="#ff3b30" transparent opacity={0.5} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <mesh ref={column} position={[0, 2.2, 0]}>
        <cylinderGeometry args={[0.55, 1.5, 4.4, 24, 1, true]} />
        <meshBasicMaterial color="#ff4d3d" transparent opacity={0.12} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
      <pointLight ref={light} position={[0, 2.2, 0]} color="#ff3b30" distance={9} />
      {active && (
        <Html position={[0, 4.7, 0]} center distanceFactor={16} zIndexRange={[20, 0]}>
          <div style={{
            whiteSpace: 'nowrap', padding: '5px 10px', borderRadius: 8,
            background: 'rgba(120,12,12,.88)', color: '#ffe5e2', fontSize: 11, fontWeight: 600,
            border: '1px solid rgba(255,120,110,.7)', pointerEvents: 'none',
          }}>
            ⚠ Early blight detected · conf 0.94
          </div>
        </Html>
      )}
    </group>
  );
}

const HEALTHY = ['#3f7a30', '#4a8736', '#386f2c', '#559340', '#437d33'];

export default function CropZoneInstanced({ zone, fanActive, wet }: {
  zone: ZoneTelemetry;
  fanActive: boolean;
  wet: boolean;
}) {
  const leaves = useRef<THREE.InstancedMesh>(null!);
  const stems = useRef<THREE.InstancedMesh>(null!);
  const fruits = useRef<THREE.InstancedMesh>(null!);
  const twines = useRef<THREE.InstancedMesh>(null!);
  const emitters = useRef<THREE.InstancedMesh>(null!);
  const leafMaterial = useRef<THREE.MeshStandardMaterial>(null!);
  const riskLevel = useRef(0); // diffuse, zone-wide humidity risk
  const spotLevel = useRef(0); // localised blight patch
  const appliedRisk = useRef(-1);
  const appliedSpot = useRef(-1);
  const blendedColor = useMemo(() => new THREE.Color(), []);

  const soilMap = useMemo(
    () => makeNoiseTexture({ stops: [[0, '#47321f'], [0.5, '#664a31'], [1, '#86684a']], repeat: 1, seed: 90, octaves: [6, 14, 40], speckle: 0.14, size: 256 }),
    []
  );

  const data = useMemo(() => {
    const zoneSeed = [...zone.id].reduce((sum, character) => sum + character.charCodeAt(0), 0);
    let seed = 113 + zoneSeed * 9;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const plants: { x: number; z: number; h: number; bend: number; phase: number }[] = [];
    const leafData: { x: number; y: number; z: number; angle: number; pitch: number; roll: number; size: number; level: number; green: number }[] = [];
    const stemData: { x: number; y: number; z: number; length: number; bend: number }[] = [];
    const fruitData: { x: number; y: number; z: number; color: string; scale: number }[] = [];
    for (let row = 0; row < 2; row++) {
      for (let index = 0; index < 26; index++) {
        const x = (row ? 0.78 : -0.78) + (random() - 0.5) * 0.16;
        const z = -14.8 + index * 1.16 + (random() - 0.5) * 0.16;
        const h = 1.7 + random() * 0.45;
        const bend = (random() - 0.5) * 0.22;
        plants.push({ x, z, h, bend, phase: random() * Math.PI * 2 });
        for (let segment = 0; segment < 4; segment++) {
          const y = 0.34 + (segment + 0.5) * (h / 4);
          stemData.push({ x: x + bend * (y / h), y, z, length: h / 4 + 0.025, bend });
          for (let side = 0; side < 4; side++) {
            const angle = (side * Math.PI * 2) / 4 + random() * 0.7 + segment * 0.9;
            const level = segment / 3;
            leafData.push({
              x: x + bend * (y / h) + Math.cos(angle) * 0.03,
              y: y + (random() - 0.5) * 0.14,
              z: z + Math.sin(angle) * 0.03,
              angle,
              pitch: -0.32 + random() * 0.5,
              roll: (random() - 0.5) * 0.7,
              size: 0.62 + random() * 0.32,
              level,
              green: random(),
            });
          }
        }
        // truss clusters: green → orange → red going up the plant, with natural variation
        for (let cluster = 0; cluster < 5; cluster++) {
          const y = 0.55 + cluster * 0.27 + random() * 0.1;
          const palette = cluster < 1
            ? ['#d12f1f', '#c22a1c', '#b8281a']
            : cluster === 1
              ? ['#d9552a', '#cf4222', '#dd6a2d']
              : cluster === 2
                ? ['#a9b83f', '#b7c04a', '#d98a2e']
                : ['#6e9f38', '#78a83e', '#5f9034'];
          for (let f = 0; f < 2; f++) {
            fruitData.push({
              x: x + (random() - 0.5) * 0.3,
              y: y - f * 0.06,
              z: z + (random() - 0.5) * 0.3,
              color: palette[Math.floor(random() * palette.length)],
              scale: 0.058 + random() * 0.026,
            });
          }
        }
      }
    }
    return { plants, leafData, stemData, fruitData };
  }, [zone.centerX, zone.centerZ, zone.id]);

  const leafGeometry = useMemo(makeCompoundLeafGeometry, []);
  const leafTargets = useMemo(() => data.leafData.map((leaf) => {
    const color = new THREE.Color(HEALTHY[Math.floor(leaf.green * HEALTHY.length) % HEALTHY.length]);
    color.offsetHSL(0, 0, (leaf.green - 0.5) * 0.07 + leaf.level * 0.025);
    // early blight: yellow halo then brown necrotic lesions on older (lower) leaves
    const necrotic = new THREE.Color(leaf.green > 0.5 ? '#9c7a2e' : '#5e4026');
    const d = Math.hypot((leaf.x - BLIGHT_SPOT.x) * 0.6, leaf.z - BLIGHT_SPOT.z);
    const k = Math.min(1, Math.max(0, 1 - d / BLIGHT_RADIUS));
    return { healthy: color, blighted: necrotic, level: leaf.level, spot: k * k * (3 - 2 * k) };
  }), [data.leafData]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    dummy.rotation.order = 'YZX';
    data.leafData.forEach((leaf, i) => {
      dummy.position.set(leaf.x, leaf.y, leaf.z);
      dummy.rotation.set(leaf.roll, -leaf.angle, leaf.pitch);
      dummy.scale.setScalar(leaf.size);
      dummy.updateMatrix();
      leaves.current.setMatrixAt(i, dummy.matrix);
      leaves.current.setColorAt(i, leafTargets[i].healthy);
    });
    dummy.rotation.order = 'XYZ';
    data.stemData.forEach((stem, i) => {
      dummy.position.set(stem.x, stem.y, stem.z);
      dummy.quaternion.setFromUnitVectors(up, new THREE.Vector3(stem.bend * 0.2, 1, 0).normalize());
      dummy.scale.set(0.024, stem.length, 0.024);
      dummy.updateMatrix();
      stems.current.setMatrixAt(i, dummy.matrix);
    });
    data.fruitData.forEach((fruit, i) => {
      dummy.position.set(fruit.x, fruit.y, fruit.z);
      dummy.rotation.set(fruit.z * 0.2, fruit.x * 0.1, 0.12);
      dummy.scale.set(fruit.scale, fruit.scale * 0.92, fruit.scale);
      dummy.updateMatrix();
      fruits.current.setMatrixAt(i, dummy.matrix);
      fruits.current.setColorAt(i, new THREE.Color(fruit.color));
    });
    data.plants.forEach((plant, i) => {
      dummy.quaternion.identity();
      dummy.position.set(plant.x + plant.bend * 0.5, 1.45, plant.z);
      dummy.scale.set(0.006, 2.2, 0.006);
      dummy.updateMatrix();
      twines.current.setMatrixAt(i, dummy.matrix);
    });
    for (let i = 0; i < 26; i++) {
      dummy.quaternion.identity();
      dummy.position.set(-0.24, 0.4, -16.5 + i * 1.32);
      dummy.scale.setScalar(0.04);
      dummy.updateMatrix();
      emitters.current.setMatrixAt(i, dummy.matrix);
    }
    leaves.current.instanceMatrix.needsUpdate = true;
    stems.current.instanceMatrix.needsUpdate = true;
    fruits.current.instanceMatrix.needsUpdate = true;
    twines.current.instanceMatrix.needsUpdate = true;
    emitters.current.instanceMatrix.needsUpdate = true;
    if (leaves.current.instanceColor) leaves.current.instanceColor.needsUpdate = true;
    if (fruits.current.instanceColor) fruits.current.instanceColor.needsUpdate = true;
    appliedRisk.current = -1; // force colour pass after rebuild
    appliedSpot.current = -1;
  }, [data, leafTargets]);

  useFrame((state, delta) => {
    // wind / fan sway + leaf gloss
    if (leafMaterial.current) {
      leafMaterial.current.roughness = THREE.MathUtils.lerp(0.62, 0.3, wet ? 0.8 : zone.humidity > 82 ? 0.35 : 0);
      const shader = leafMaterial.current.userData.shader;
      if (shader) shader.uniforms.uTime.value = state.clock.elapsedTime * (fanActive ? 2.4 : 0.65);
    }
    if (!leaves.current?.instanceColor) return;
    const diffuseTarget = zone.risk > 68 ? 0.48 : 0;
    const spotTarget = zone.blight ? 1 : 0;
    riskLevel.current += (diffuseTarget - riskLevel.current) * (1 - Math.exp(-delta * 1.05));
    spotLevel.current += (spotTarget - spotLevel.current) * (1 - Math.exp(-delta * 0.9));
    // only re-colour while a blend is actually changing (big smoothness win)
    if (Math.abs(riskLevel.current - appliedRisk.current) < 0.002 && Math.abs(spotLevel.current - appliedSpot.current) < 0.002) return;
    appliedRisk.current = riskLevel.current;
    appliedSpot.current = spotLevel.current;
    const colorAttribute = leaves.current.instanceColor;
    for (let i = 0; i < leafTargets.length; i++) {
      const target = leafTargets[i];
      const lowerLeafFactor = Math.max(0, 1 - target.level * 1.45);
      const diffuse = riskLevel.current * lowerLeafFactor;
      const patch = spotLevel.current * target.spot * (0.6 + 0.4 * lowerLeafFactor);
      blendedColor.copy(target.healthy).lerp(target.blighted, Math.min(1, Math.max(diffuse, patch)));
      colorAttribute.setXYZ(i, blendedColor.r, blendedColor.g, blendedColor.b);
    }
    colorAttribute.needsUpdate = true;
  });

  const hazeActive = zone.risk > 68 || zone.blight || zone.humidity > 86;
  const bedColor = wet ? '#3a2b1d' : '#ffffff';

  return (
    <group position={[zone.centerX, 0, zone.centerZ]}>
      {/* raised soil bed */}
      <mesh position={[0, 0.17, 0]} receiveShadow>
        <boxGeometry args={[4.4, 0.34, 36]} />
        <meshStandardMaterial map={soilMap} color={bedColor} roughness={wet ? 0.5 : 0.97} />
      </mesh>
      {/* black plastic mulch film strips under each plant line */}
      {[-0.78, 0.78].map((x) => (
        <mesh key={x} position={[x, 0.345, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[1.15, 35.2]} />
          <meshStandardMaterial color="#17191a" roughness={wet ? 0.16 : 0.34} metalness={0.12} />
        </mesh>
      ))}
      {/* drip line + emitters */}
      <mesh position={[-0.24, 0.37, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.014, 0.014, 34.8, 8]} />
        <meshStandardMaterial color="#111412" roughness={0.6} />
      </mesh>
      <instancedMesh ref={emitters} args={[undefined, undefined, 26]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color="#1c1f1b" roughness={0.6} />
      </instancedMesh>
      {/* trellis: wooden posts + overhead wire per plant line */}
      {[-0.78, 0.78].map((x) => (
        <group key={`trellis-${x}`}>
          {[0, 1, 2, 3, 4].map((k) => (
            <mesh key={k} position={[x, 1.2, -14.6 + k * 7.3]} castShadow>
              <cylinderGeometry args={[0.03, 0.036, 2.4, 6]} />
              <meshStandardMaterial color="#8d6b45" roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[x, 2.38, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.005, 0.005, 29.2, 4]} />
            <meshStandardMaterial color="#9aa09c" metalness={0.8} roughness={0.35} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={twines} args={[undefined, undefined, data.plants.length]}>
        <cylinderGeometry args={[1, 1, 1, 4]} />
        <meshStandardMaterial color="#d6c8a8" roughness={0.95} />
      </instancedMesh>
      <instancedMesh ref={stems} args={[undefined, undefined, data.stemData.length]} castShadow>
        <cylinderGeometry args={[1, 1.15, 1, 7]} />
        <meshStandardMaterial color="#6a8a3c" roughness={0.8} />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[leafGeometry, undefined, data.leafData.length]} castShadow receiveShadow>
        <meshStandardMaterial
          ref={leafMaterial}
          side={THREE.DoubleSide}
          vertexColors
          roughness={0.62}
          onBeforeCompile={(shader) => {
            shader.uniforms.uTime = { value: 0 };
            shader.vertexShader = shader.vertexShader.replace(
              '#include <common>',
              '#include <common>\nuniform float uTime;'
            );
            shader.vertexShader = shader.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\ntransformed.z += sin(uTime + position.x * 4.0 + position.y * 2.3 + instanceMatrix[3][2]) * 0.02 * position.x;'
            );
            leafMaterial.current.userData.shader = shader;
          }}
        />
      </instancedMesh>
      <instancedMesh ref={fruits} args={[undefined, undefined, data.fruitData.length]} castShadow>
        <sphereGeometry args={[1, 14, 12]} />
        <meshPhysicalMaterial roughness={0.28} clearcoat={0.55} clearcoatRoughness={0.25} />
      </instancedMesh>
      <ZoneHumidity active={hazeActive} />
      <BlightBeacon active={zone.blight} />
    </group>
  );
}