'use client';

import * as THREE from 'three';
import { useMemo } from 'react';

const WIDTH = 24;
const LENGTH = 42;

function makeNormalMap(seed: number, repeat: [number, number]) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D context is unavailable for tunnel material textures.');
  context.fillStyle = 'rgb(128,128,255)';
  context.fillRect(0, 0, 256, 256);
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 520; i++) {
    context.strokeStyle = `rgba(${112 + Math.round(random() * 32)},${118 + Math.round(random() * 24)},255,${0.1 + random() * 0.25})`;
    context.lineWidth = 0.4 + random() * 0.8;
    context.beginPath();
    const x = random() * 256;
    const y = random() * 256;
    context.moveTo(x, y);
    context.lineTo(x + 2 + random() * 25, y + (random() - 0.5) * 2);
    context.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = 4;
  return texture;
}

function mergeTubeGeometries(paths: THREE.Vector3[][], radius: number) {
  const sourceGeometries = paths.map((path) =>
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), Math.max(12, path.length * 3), radius, 8, false)
  );
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;
  for (const geometry of sourceGeometries) {
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < position.count; i++) {
      positions.push(position.getX(i), position.getY(i), position.getZ(i));
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      uvs.push(uv.getX(i), uv.getY(i));
    }
    const index = geometry.index;
    if (index) {
      for (let i = 0; i < index.count; i++) indices.push(index.getX(i) + vertexOffset);
    }
    vertexOffset += position.count;
    geometry.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

function archPoint(theta: number, z: number) {
  return new THREE.Vector3((WIDTH / 2) * Math.sin(theta), 0.32 + 7.2 * Math.cos(theta), z);
}

function BaseFootings({ steel }: { steel: THREE.Material }) {
  const footings = useMemo(() => {
    const mesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#a8a597', roughness: 0.9 }),
      30
    );
    const plates = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      steel,
      30
    );
    const bolts = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.035, 0.035, 0.025, 8),
      steel,
      120
    );
    const dummy = new THREE.Object3D();
    let footingIndex = 0;
    let boltIndex = 0;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 15; i++) {
        const x = side * 11.85;
        const z = -21 + i * 3;
        dummy.position.set(x, 0.2, z);
        dummy.scale.set(0.55, 0.38, 0.55);
        dummy.updateMatrix();
        mesh.setMatrixAt(footingIndex, dummy.matrix);
        dummy.position.set(x, 0.42, z);
        dummy.scale.set(0.48, 0.12, 0.48);
        dummy.updateMatrix();
        plates.setMatrixAt(footingIndex, dummy.matrix);
        footingIndex++;
        for (const [boltX, boltZ] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) {
          dummy.position.set(x + boltX, 0.49, z + boltZ);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          bolts.setMatrixAt(boltIndex++, dummy.matrix);
        }
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    plates.instanceMatrix.needsUpdate = true;
    bolts.instanceMatrix.needsUpdate = true;
    return { mesh, plates, bolts };
  }, [steel]);
  return (
    <group>
      <primitive object={footings.mesh} receiveShadow />
      <primitive object={footings.plates} castShadow />
      <primitive object={footings.bolts} />
    </group>
  );
}

export default function TunnelStructure({
  scale = 1,
  position = [0, 0, 0],
  frameOnly = false,
}: {
  scale?: number | [number, number, number];
  position?: [number, number, number];
  frameOnly?: boolean;
}) {
  const ribPoints = useMemo(() => Array.from({ length: 15 }, (_, i) => {
    const z = -LENGTH / 2 + i * (LENGTH / 14);
    return Array.from({ length: 33 }, (_, j) => archPoint(-Math.PI / 2 + (Math.PI * j) / 32, z));
  }), []);
  const purlinPoints = useMemo(() => [-1.25, -0.92, -0.58, -0.25, 0, 0.25, 0.58, 0.92, 1.25].map((theta) =>
    Array.from({ length: 18 }, (_, i) => archPoint(theta, -LENGTH / 2 + (LENGTH * i) / 17))
  ), []);
  const bracePoints = useMemo(() => [-1, 1].flatMap((side) =>
    [-14, 14].map((z) => [
      new THREE.Vector3(side * 10.9, 0.35, z - 5),
      new THREE.Vector3(side * 10.9, 3.2, z + 5),
    ])
  ), []);
  const steelNormal = useMemo(() => makeNormalMap(207, [18, 12]), []);
  const filmNormal = useMemo(() => makeNormalMap(91, [22, 16]), []);
  const steel = useMemo(() => new THREE.MeshStandardMaterial({
    color: '#c3c9c6',
    metalness: 0.92,
    roughness: 0.36,
    normalMap: steelNormal,
    normalScale: new THREE.Vector2(0.12, 0.12),
  }), [steelNormal]);
  const ribGeometry = useMemo(() => mergeTubeGeometries(ribPoints, 0.075), [ribPoints]);
  const purlinGeometry = useMemo(() => mergeTubeGeometries(purlinPoints, 0.065), [purlinPoints]);
  const braceGeometry = useMemo(() => mergeTubeGeometries(bracePoints, 0.04), [bracePoints]);
  const poly = useMemo(() => {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const across = 48;
    const along = 12;
    for (let j = 0; j <= along; j++) {
      const z = -LENGTH / 2 + (LENGTH * j) / along;
      for (let i = 0; i <= across; i++) {
        const theta = -Math.PI / 2 + (Math.PI * i) / across;
        const p = archPoint(theta, z);
        positions.push(p.x, p.y, p.z);
        uvs.push(i / across, j / along);
      }
    }
    for (let j = 0; j < along; j++) {
      for (let i = 0; i < across; i++) {
        const a = j * (across + 1) + i;
        const b = a + across + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }, []);
  const film = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: '#e9f2ee',
    roughness: 0.14,
    metalness: 0,
    ior: 1.45,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    clearcoat: 0.7,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.5,
    normalMap: filmNormal,
    normalScale: new THREE.Vector2(0.06, 0.06),
  }), [filmNormal]);
  // closed gable end wall (arched outline with a walk-in door opening)
  const gable = useMemo(() => {
    const shape = new THREE.Shape();
    const pts: THREE.Vector2[] = [];
    for (let j = 0; j <= 40; j++) {
      const p = archPoint(-Math.PI / 2 + (Math.PI * j) / 40, 0);
      pts.push(new THREE.Vector2(p.x, p.y));
    }
    shape.moveTo(pts[0].x, pts[0].y);
    pts.slice(1).forEach((p) => shape.lineTo(p.x, p.y));
    shape.closePath();
    const door = new THREE.Path();
    door.moveTo(-1.6, 0.32);
    door.lineTo(-1.6, 3.4);
    door.lineTo(1.6, 3.4);
    door.lineTo(1.6, 0.32);
    door.closePath();
    shape.holes.push(door);
    return new THREE.ShapeGeometry(shape, 8);
  }, []);

  return (
    <group position={position} scale={scale}>
      <mesh geometry={ribGeometry} material={steel} castShadow receiveShadow />
      <mesh geometry={purlinGeometry} material={steel} castShadow receiveShadow />
      <mesh geometry={braceGeometry} material={steel} castShadow receiveShadow />
      <BaseFootings steel={steel} />

      {!frameOnly && (
        <>
          <mesh geometry={poly} material={film} receiveShadow />
          {[-1, 1].map((side) => (
            <group key={side} position={[side * 11.92, 2.1, 0]}>
              <mesh position={[0, 0, 0]} rotation={[0, 0, side * 0.04]}>
                <boxGeometry args={[0.035, 3.25, 39]} />
                <meshPhysicalMaterial color="#e9f2ee" transparent opacity={0.16} roughness={0.14} clearcoat={0.6} side={THREE.DoubleSide} depthWrite={false} />
              </mesh>
              <mesh position={[0, -0.18, 0]}>
                <cylinderGeometry args={[0.085, 0.085, 39, 10]} />
                <meshStandardMaterial color="#b4b8ad" metalness={0.78} roughness={0.34} />
              </mesh>
            </group>
          ))}
          <mesh geometry={gable} material={film} position={[0, 0, 20.95]} />
          {[-1.6, 1.6].map((x) => (
            <mesh key={x} position={[x, 1.86, 20.95]} castShadow>
              <boxGeometry args={[0.1, 3.16, 0.12]} />
              <meshStandardMaterial color="#b9bfbb" metalness={0.85} roughness={0.38} />
            </mesh>
          ))}
          <mesh position={[0, 3.4, 20.95]} castShadow>
            <boxGeometry args={[3.3, 0.1, 0.12]} />
            <meshStandardMaterial color="#b9bfbb" metalness={0.85} roughness={0.38} />
          </mesh>
          <mesh position={[0, 0.18, -20.95]}>
            <boxGeometry args={[23.8, 0.16, 0.25]} />
            <meshStandardMaterial color="#9aa5a0" metalness={0.8} roughness={0.34} />
          </mesh>
        </>
      )}

      {[-11.8, 11.8].map((x) => (
        <mesh key={x} position={[x, 2.2, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 40, 8]} />
          <meshStandardMaterial color="#d4d7d1" metalness={0.82} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}