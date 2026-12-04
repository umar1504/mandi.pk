'use client';

import * as THREE from 'three';
import { useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';

function makeTexture(base: string, colors: string[], repeat: number, colorMap = true) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D context is unavailable for farm textures.');
  context.fillStyle = base;
  context.fillRect(0, 0, 256, 256);
  let seed = 41;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 3600; i++) {
    context.globalAlpha = 0.16 + random() * 0.28;
    context.fillStyle = colors[Math.floor(random() * colors.length)];
    const size = 1 + random() * 4;
    context.fillRect(random() * 256, random() * 256, size, size * (1 + random()));
  }
  context.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = colorMap ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function Terrain() {
  const geometry = useMemo(() => {
    const result = new THREE.PlaneGeometry(240, 240, 80, 80);
    const positions = result.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      positions.setZ(i, Math.sin(x * 0.045) * 0.65 + Math.cos(y * 0.038) * 0.45);
    }
    positions.needsUpdate = true;
    result.computeVertexNormals();
    return result;
  }, []);

  return (
    <mesh geometry={geometry} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <meshStandardMaterial color="#668353" roughness={1} />
    </mesh>
  );
}

function PerimeterTrees() {
  const trunks = useMemo(() => new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.12, 0.22, 4.8, 7),
    new THREE.MeshStandardMaterial({ color: '#58452d', roughness: 0.95 }),
    42
  ), []);
  const crowns = useMemo(() => new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 2),
    new THREE.MeshStandardMaterial({ color: '#527847', roughness: 0.94, flatShading: true }),
    126
  ), []);

  useMemo(() => {
    const dummy = new THREE.Object3D();
    let seed = 187;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < 42; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (44 + random() * 20);
      const z = -44 + (i % 21) * 4.5;
      const scale = 0.8 + random() * 0.65;
      dummy.position.set(x, 2.4 * scale, z);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      for (let c = 0; c < 3; c++) {
        dummy.position.set(x + (random() - 0.5) * 2.2, 4.7 * scale + c * 0.55, z + (random() - 0.5) * 2.2);
        dummy.scale.set(1.7 * scale, 2.1 * scale, 1.6 * scale);
        dummy.rotation.set(random() * 0.25, random() * Math.PI, random() * 0.25);
        dummy.updateMatrix();
        crowns.setMatrixAt(i * 3 + c, dummy.matrix);
      }
    }
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
  }, [trunks, crowns]);

  return (
    <group>
      <primitive object={trunks} castShadow />
      <primitive object={crowns} castShadow />
    </group>
  );
}

function WaterChannel() {
  const water = useMemo(() => makeTexture('#526c5b', ['#9bb2a0', '#344e45', '#d2d6bd'], 2), []);
  const material = useRef<THREE.MeshPhysicalMaterial>(null!);
  useFrame((_, delta) => {
    const map = material.current?.map;
    if (map) map.offset.x = (map.offset.x + delta * 0.012) % 1;
  });
  return (
    <group position={[-19, 0.08, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1.8, 58]} />
        <meshStandardMaterial color="#66533b" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.25, 58]} />
        <meshPhysicalMaterial
          ref={material}
          map={water}
          color="#7f9b88"
          roughness={0.18}
          metalness={0.12}
          clearcoat={0.9}
        />
      </mesh>
      {[-0.9, 0.9].map((x) => (
        <mesh key={x} position={[x, 0.18, 0]}>
          <boxGeometry args={[0.14, 0.32, 58]} />
          <meshStandardMaterial color="#8b8069" roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

function FieldRows() {
  const cropRows = Array.from({ length: 18 }, (_, i) => i);
  return (
    <group>
      {cropRows.map((i) => (
        <mesh key={i} position={[34 + (i % 6) * 1.1, 0.12, -42 + Math.floor(i / 6) * 15]} receiveShadow>
          <boxGeometry args={[0.42, 0.24, 13]} />
          <meshStandardMaterial color={i % 3 === 0 ? '#758749' : '#987b4e'} roughness={0.98} />
        </mesh>
      ))}
      {[-24, 24].map((x) =>
        Array.from({ length: 17 }, (_, i) => (
          <group key={`${x}-${i}`} position={[x, 0, -25 + i * 3.1]}>
            <mesh position={[0, 0.72, 0]} castShadow>
              <cylinderGeometry args={[0.075, 0.1, 1.44, 6]} />
              <meshStandardMaterial color="#765a39" roughness={0.9} />
            </mesh>
            <mesh position={[x < 0 ? 12 : -12, 0.82, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.025, 0.025, 24, 6]} />
              <meshStandardMaterial color="#6a5034" roughness={0.9} />
            </mesh>
          </group>
        ))
      )}
    </group>
  );
}

export default function FarmEnvironment({ rainy = false }: { rainy?: boolean }) {
  const grass = useMemo(() => makeTexture('#627a4d', ['#405f37', '#81905a', '#a09862'], 48), []);
  const soil = useMemo(() => makeTexture('#51402a', ['#2d2419', '#836744', '#403523'], 13), []);
  const grassSurface = useMemo(() => makeTexture('#858585', ['#626262', '#b3b3b3', '#777777'], 48, false), []);
  const soilSurface = useMemo(() => makeTexture('#858585', ['#626262', '#b3b3b3', '#777777'], 13, false), []);

  return (
    <group>
      <Terrain />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} receiveShadow>
        <planeGeometry args={[170, 170]} />
        <meshStandardMaterial map={grass} roughnessMap={grassSurface} bumpMap={grassSurface} bumpScale={0.035} roughness={0.96} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.055, 0]} receiveShadow>
        <planeGeometry args={[38, 52]} />
        <meshStandardMaterial
          map={soil}
          roughnessMap={soilSurface}
          bumpMap={soilSurface}
          bumpScale={0.055}
          roughness={rainy ? 0.6 : 0.98}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.07, 0]}>
        <planeGeometry args={[2.6, 48]} />
        <meshStandardMaterial color={rainy ? '#51412d' : '#9d8661'} roughness={rainy ? 0.55 : 0.94} />
      </mesh>
      <WaterChannel />
      <FieldRows />
      <PerimeterTrees />
      <mesh position={[-32, 0.65, -12]}>
        <boxGeometry args={[4.5, 1.3, 5]} />
        <meshStandardMaterial color="#a59172" roughness={0.96} />
      </mesh>
      <mesh position={[-32, 1.55, -12]} rotation={[0, 0, Math.PI / 2]}>
        <coneGeometry args={[3.5, 2.1, 4]} />
        <meshStandardMaterial color="#785441" roughness={0.93} />
      </mesh>
    </group>
  );
}
