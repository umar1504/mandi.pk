'use client';

import * as THREE from 'three';
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { fbm, makeNoiseTexture, rng, smoothstep } from './textures';

/** Ground height shared by terrain, trees, rocks and buildings. The farm area (r < 38) is flat. */
export function terrainHeight(x: number, z: number) {
  const d = Math.hypot(x, z);
  const flat = smoothstep(38, 78, d);
  const rolling = (fbm(x * 0.028, z * 0.028) - 0.45) * 5.2;
  const hills = smoothstep(100, 152, d) * (7 + fbm(x * 0.018 + 9, z * 0.018 - 4) * 24);
  return flat * rolling + hills;
}

function Terrain() {
  const detail = useMemo(
    () => makeNoiseTexture({ stops: [[0, '#b9bba9'], [0.5, '#e2e4d4'], [1, '#ffffff']], repeat: 70, seed: 21, speckle: 0.12 }),
    []
  );
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(330, 330, 170, 170);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const grass = new THREE.Color('#587b34');
    const lush = new THREE.Color('#6f9440');
    const dry = new THREE.Color('#9a9358');
    const forest = new THREE.Color('#3d5c33');
    const rock = new THREE.Color('#7b7a68');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = -pos.getY(i);
      const h = terrainHeight(x, z);
      pos.setZ(i, h);
      const n = fbm(x * 0.05 + 3, z * 0.05 - 1);
      const dryness = smoothstep(0.55, 0.72, fbm(x * 0.017 - 7, z * 0.017 + 2));
      c.copy(grass).lerp(lush, n).lerp(dry, dryness * 0.75);
      const d = Math.hypot(x, z);
      c.lerp(forest, smoothstep(95, 140, d) * 0.7);
      c.lerp(rock, smoothstep(14, 26, h) * 0.55);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, []);
  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <meshStandardMaterial vertexColors map={detail} roughness={0.96} />
    </mesh>
  );
}

function GrassTufts() {
  const ref = useRef<THREE.InstancedMesh>(null!);
  const count = 3200;
  const { matrices, colors } = useMemo(() => {
    const random = rng(311);
    const dummy = new THREE.Object3D();
    const palette = ['#4f7a2e', '#628a35', '#779a41', '#8e9a52', '#43692a'].map((h) => new THREE.Color(h));
    const m: THREE.Matrix4[] = [];
    const col: THREE.Color[] = [];
    let n = 0;
    while (n < count) {
      const x = (random() - 0.5) * 120;
      const z = (random() - 0.5) * 120;
      if (Math.abs(x) < 20 && Math.abs(z) < 27) continue; // not on the farm bed
      const y = terrainHeight(x, z);
      const s = 0.6 + random() * 1.1;
      dummy.position.set(x, y + 0.2 * s, z);
      dummy.rotation.set((random() - 0.5) * 0.35, random() * Math.PI, (random() - 0.5) * 0.35);
      dummy.scale.set(s, s * (0.8 + random() * 0.8), s);
      dummy.updateMatrix();
      m.push(dummy.matrix.clone());
      col.push(palette[Math.floor(random() * palette.length)].clone().offsetHSL(0, 0, (random() - 0.5) * 0.06));
      n++;
    }
    return { matrices: m, colors: col };
  }, []);
  return (
    <instancedMesh
      ref={(mesh) => {
        if (!mesh) return;
        ref.current = mesh;
        matrices.forEach((m, i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, colors[i]); });
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }}
      args={[undefined, undefined, count]}
      receiveShadow
    >
      <coneGeometry args={[0.07, 0.5, 4, 1]} />
      <meshStandardMaterial color="#ffffff" roughness={0.9} />
    </instancedMesh>
  );
}

function Trees() {
  const trunkCount = 56;
  const { trunks, crowns } = useMemo(() => {
    const t = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.26, 1, 7),
      new THREE.MeshStandardMaterial({ color: '#5a4630', roughness: 0.96 }),
      trunkCount
    );
    const c = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 2),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.92, flatShading: true }),
      trunkCount * 4
    );
    const random = rng(187);
    const dummy = new THREE.Object3D();
    const greens = ['#3d6a32', '#4a7a3a', '#5a8a40', '#35602d', '#6a8f3e'].map((h) => new THREE.Color(h));
    for (let i = 0; i < trunkCount; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (44 + random() * 26);
      const z = -52 + (i % 28) * 3.8 + random() * 2;
      const y = terrainHeight(x, z);
      const s = 0.8 + random() * 0.85;
      const trunkH = 3.8 * s;
      dummy.position.set(x, y + trunkH / 2, z);
      dummy.rotation.set(0, 0, (random() - 0.5) * 0.06);
      dummy.scale.set(s, trunkH, s);
      dummy.updateMatrix();
      t.setMatrixAt(i, dummy.matrix);
      const base = greens[Math.floor(random() * greens.length)];
      for (let k = 0; k < 4; k++) {
        dummy.position.set(x + (random() - 0.5) * 2.4 * s, y + trunkH + k * 0.5 * s + random() * 0.4, z + (random() - 0.5) * 2.4 * s);
        dummy.scale.set((1.8 - k * 0.22) * s, (1.6 - k * 0.15) * s, (1.8 - k * 0.22) * s);
        dummy.rotation.set(random() * 0.4, random() * Math.PI, random() * 0.4);
        dummy.updateMatrix();
        c.setMatrixAt(i * 4 + k, dummy.matrix);
        c.setColorAt(i * 4 + k, base.clone().offsetHSL((random() - 0.5) * 0.02, 0, (random() - 0.5) * 0.07 + k * 0.012));
      }
    }
    t.instanceMatrix.needsUpdate = true;
    c.instanceMatrix.needsUpdate = true;
    if (c.instanceColor) c.instanceColor.needsUpdate = true;
    t.castShadow = c.castShadow = true;
    return { trunks: t, crowns: c };
  }, []);
  return (
    <group>
      <primitive object={trunks} />
      <primitive object={crowns} />
    </group>
  );
}

function Rocks() {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1, 0),
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true }),
      46
    );
    const random = rng(901);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 46; i++) {
      let x = (random() - 0.5) * 110, z = (random() - 0.5) * 110;
      if (Math.abs(x) < 22 && Math.abs(z) < 29) { x += x < 0 ? -24 : 24; }
      const s = 0.18 + random() * 0.5;
      dummy.position.set(x, terrainHeight(x, z) + s * 0.25, z);
      dummy.rotation.set(random() * 3, random() * 3, random() * 3);
      dummy.scale.set(s * 1.3, s * 0.7, s);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      m.setColorAt(i, new THREE.Color().setHSL(0.1, 0.07, 0.38 + random() * 0.18));
    }
    m.castShadow = m.receiveShadow = true;
    return m;
  }, []);
  return <primitive object={mesh} />;
}

function WaterChannel() {
  const water = useMemo(
    () => makeNoiseTexture({ stops: [[0, '#3f5e55'], [0.5, '#587a6c'], [1, '#8aa592']], repeat: 2, seed: 5, size: 256, octaves: [3, 6, 12] }),
    []
  );
  const material = useRef<THREE.MeshPhysicalMaterial>(null!);
  useFrame((_, delta) => {
    const map = material.current?.map;
    if (map) map.offset.y = (map.offset.y - delta * 0.03) % 1;
  });
  return (
    <group position={[-19, 0.06, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1.9, 58]} />
        <meshStandardMaterial color="#5e4b35" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.25, 58]} />
        <meshPhysicalMaterial ref={material} map={water} roughness={0.12} metalness={0.05} clearcoat={1} clearcoatRoughness={0.08} envMapIntensity={1.6} />
      </mesh>
      {[-0.95, 0.95].map((x) => (
        <mesh key={x} position={[x, 0.12, 0]} receiveShadow>
          <boxGeometry args={[0.2, 0.26, 58]} />
          <meshStandardMaterial color="#8a7f68" roughness={0.97} />
        </mesh>
      ))}
    </group>
  );
}

function NeighbourFields() {
  const rows = Array.from({ length: 18 }, (_, i) => i);
  const mound = '#6b4f33';
  return (
    <group>
      {rows.map((i) => {
        const x = 34 + (i % 6) * 1.25;
        const z = -42 + Math.floor(i / 6) * 15;
        const green = i % 5 === 0 ? '#7d9340' : '#4f7f30';
        return (
          <group key={i} position={[x, 0, z]}>
            <mesh position={[0, 0.1, 0]} receiveShadow>
              <boxGeometry args={[0.7, 0.2, 13]} />
              <meshStandardMaterial color={mound} roughness={0.98} />
            </mesh>
            <mesh position={[0, 0.34, 0]} castShadow>
              <boxGeometry args={[0.52, 0.34, 12.6]} />
              <meshStandardMaterial color={green} roughness={0.9} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function Farmhouse() {
  const y = terrainHeight(-32, -12);
  return (
    <group position={[-32, y, -12]} rotation={[0, 0.12, 0]}>
      <mesh position={[0, 1.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[5.2, 2.6, 4.4]} />
        <meshStandardMaterial color="#cdbf9f" roughness={0.94} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.37, 3.15, 0]} rotation={[0, 0, -s * 0.5]} castShadow>
          <boxGeometry args={[3.2, 0.1, 5.0]} />
          <meshStandardMaterial color="#8a5a45" roughness={0.6} metalness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, 0.95, 2.21]}>
        <boxGeometry args={[1.1, 1.9, 0.08]} />
        <meshStandardMaterial color="#4a3a2c" roughness={0.8} />
      </mesh>
      <mesh position={[1.7, 1.5, 2.21]}>
        <boxGeometry args={[0.9, 0.8, 0.06]} />
        <meshPhysicalMaterial color="#8fb0c4" roughness={0.1} metalness={0.2} clearcoat={1} />
      </mesh>
      {/* water tank */}
      <mesh position={[4.6, 1.05, 0.6]} castShadow>
        <cylinderGeometry args={[0.85, 0.85, 2.1, 20]} />
        <meshStandardMaterial color="#27465c" roughness={0.45} />
      </mesh>
    </group>
  );
}

export default function FarmEnvironment({ rainy = false }: { rainy?: boolean }) {
  const soil = useMemo(
    () => makeNoiseTexture({ stops: [[0, '#4d3723'], [0.5, '#6b4e33'], [1, '#8b6c47']], repeat: 9, seed: 33, octaves: [3, 6, 14, 32], speckle: 0.12 }),
    []
  );
  const soilBump = useMemo(
    () => makeNoiseTexture({ stops: [[0, '#555555'], [1, '#d8d8d8']], repeat: 9, seed: 34, octaves: [6, 14, 32, 64], speckle: 0.2, srgb: false }),
    []
  );
  const gravel = useMemo(
    () => makeNoiseTexture({ stops: [[0, '#7c705c'], [0.5, '#a39478'], [1, '#c9bb9a']], repeat: 5, seed: 8, octaves: [8, 24, 64], speckle: 0.25 }),
    []
  );

  return (
    <group>
      <Terrain />
      <GrassTufts />
      {/* tilled farmyard */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.045, 0]} receiveShadow>
        <planeGeometry args={[40, 54]} />
        <meshStandardMaterial map={soil} bumpMap={soilBump} bumpScale={0.9} roughness={rainy ? 0.55 : 0.97} color={rainy ? '#8d8070' : '#ffffff'} />
      </mesh>
      {/* walking aisles between the zone beds */}
      {[-3.75, 3.75].map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.06, 0]} receiveShadow>
          <planeGeometry args={[2.5, 46]} />
          <meshStandardMaterial map={gravel} roughness={rainy ? 0.5 : 0.95} color={rainy ? '#9a8e7c' : '#ffffff'} />
        </mesh>
      ))}
      <WaterChannel />
      <NeighbourFields />
      <Trees />
      <Rocks />
      <Farmhouse />
    </group>
  );
}