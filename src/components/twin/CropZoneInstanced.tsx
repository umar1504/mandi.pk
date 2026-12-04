'use client';

import * as THREE from 'three';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';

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

function makeLeafGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.02, 0);
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const x = t * 1.12;
    const half = Math.sin(Math.PI * t) * 0.28;
    shape.lineTo(x, half * (i % 2 ? 1.04 : 0.82));
  }
  for (let i = 16; i >= 0; i--) {
    const t = i / 16;
    const x = t * 1.12;
    const half = Math.sin(Math.PI * t) * 0.28;
    shape.lineTo(x, -half * (i % 2 ? 0.82 : 1.04));
  }
  shape.closePath();
  const geometry = new THREE.ShapeGeometry(shape, 2);
  geometry.computeVertexNormals();
  return geometry;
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
      <pointsMaterial color="#dce9d5" size={0.34} transparent opacity={0.12} depthWrite={false} sizeAttenuation />
    </points>
  );
}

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
  const riskLevel = useRef(0);
  const blendedColor = useMemo(() => new THREE.Color(), []);

  const data = useMemo(() => {
    const zoneSeed = [...zone.id].reduce((sum, character) => sum + character.charCodeAt(0), 0);
    let seed = 113 + zoneSeed * 9;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const plants: { x: number; z: number; h: number; bend: number; phase: number }[] = [];
    const leafData: { x: number; y: number; z: number; angle: number; pitch: number; size: number; level: number; green: number }[] = [];
    const stemData: { x: number; y: number; z: number; length: number; bend: number }[] = [];
    const fruitData: { x: number; y: number; z: number; color: string; scale: number }[] = [];
    for (let row = 0; row < 2; row++) {
      for (let index = 0; index < 26; index++) {
        const x = (row ? 0.78 : -0.78) + (random() - 0.5) * 0.18;
        const z = -14.8 + index * 1.16 + (random() - 0.5) * 0.16;
        const h = 1.65 + random() * 0.4;
        const bend = (random() - 0.5) * 0.22;
        plants.push({ x, z, h, bend, phase: random() * Math.PI * 2 });
        for (let segment = 0; segment < 4; segment++) {
          const y = 0.32 + (segment + 0.5) * (h / 4);
          stemData.push({ x: x + bend * (y / h), y, z, length: h / 4 + 0.025, bend });
          for (let side = 0; side < 3; side++) {
            const angle = (side * Math.PI * 2) / 3 + random() * 0.5 + segment * 0.42;
            const level = segment / 3;
            const reach = 0.28 + random() * 0.13;
            leafData.push({
              x: x + Math.cos(angle) * reach + bend * (y / h),
              y: y + (random() - 0.5) * 0.16,
              z: z + Math.sin(angle) * reach,
              angle,
              pitch: -0.35 + random() * 0.55,
              size: 0.6 + random() * 0.28,
              level,
              green: random(),
            });
          }
        }
        for (let cluster = 0; cluster < 4; cluster++) {
          const y = 0.62 + cluster * 0.31 + random() * 0.12;
          const color = cluster < 1 ? '#6d9c38' : cluster === 1 ? '#d87a2d' : '#b83226';
          fruitData.push({
            x: x + (random() - 0.5) * 0.26,
            y,
            z: z + (random() - 0.5) * 0.26,
            color,
            scale: 0.075 + random() * 0.035,
          });
        }
      }
    }
    return { plants, leafData, stemData, fruitData };
  }, [zone.centerX, zone.centerZ, zone.id]);

  const leafGeometry = useMemo(makeLeafGeometry, []);
  const leafTargets = useMemo(() => data.leafData.map((leaf) => {
    const color = new THREE.Color(['#2f6d35', '#3e8040', '#4b8b43', '#397338'][Math.floor(leaf.green * 4)]);
    color.offsetHSL(0, 0, (leaf.green - 0.5) * 0.06);
    const necrotic = new THREE.Color(leaf.green > 0.56 ? '#956d32' : '#65482a');
    return { healthy: color, blighted: necrotic, level: leaf.level };
  }), [data.leafData]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(1, 0, 0);
    data.leafData.forEach((leaf, i) => {
      dummy.position.set(leaf.x, leaf.y, leaf.z);
      dummy.rotation.set(leaf.pitch, leaf.angle, (leaf.level - 0.45) * 0.55);
      dummy.scale.set(leaf.size, leaf.size, leaf.size);
      dummy.updateMatrix();
      leaves.current.setMatrixAt(i, dummy.matrix);
      leaves.current.setColorAt(i, leafTargets[i].healthy);
    });
    data.stemData.forEach((stem, i) => {
      dummy.position.set(stem.x, stem.y, stem.z);
      dummy.quaternion.setFromUnitVectors(up, new THREE.Vector3(stem.bend * 0.2, 1, 0).normalize());
      dummy.scale.set(0.026, stem.length, 0.026);
      dummy.updateMatrix();
      stems.current.setMatrixAt(i, dummy.matrix);
    });
    data.fruitData.forEach((fruit, i) => {
      dummy.position.set(fruit.x, fruit.y, fruit.z);
      dummy.rotation.set(fruit.z * 0.2, fruit.x * 0.1, 0.12);
      dummy.scale.set(fruit.scale * 0.9, fruit.scale * 1.15, fruit.scale * 0.9);
      dummy.updateMatrix();
      fruits.current.setMatrixAt(i, dummy.matrix);
      fruits.current.setColorAt(i, new THREE.Color(fruit.color));
    });
    data.plants.forEach((plant, i) => {
      dummy.position.set(plant.x + plant.bend * 0.5, 1.42, plant.z);
      dummy.scale.set(0.008, 2.16, 0.008);
      dummy.updateMatrix();
      twines.current.setMatrixAt(i, dummy.matrix);
    });
    for (let i = 0; i < 26; i++) {
      dummy.position.set(-0.24, 0.41, -16.5 + i * 1.32);
      dummy.scale.setScalar(0.045);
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
  }, [data, leafTargets]);

  useFrame((state, delta) => {
    if (!leaves.current?.instanceColor) return;
    const targetRisk = zone.blight ? 1 : zone.risk > 68 ? 0.48 : 0;
    riskLevel.current += (targetRisk - riskLevel.current) * (1 - Math.exp(-delta * 1.05));
    const colorAttribute = leaves.current.instanceColor;
    for (let i = 0; i < leafTargets.length; i++) {
      const lowerLeafFactor = Math.max(0, 1 - leafTargets[i].level * 1.45);
      const severity = riskLevel.current * lowerLeafFactor;
      blendedColor.copy(leafTargets[i].healthy).lerp(leafTargets[i].blighted, severity);
      colorAttribute.setXYZ(i, blendedColor.r, blendedColor.g, blendedColor.b);
    }
    colorAttribute.needsUpdate = true;
    if (leafMaterial.current) {
      leafMaterial.current.roughness = THREE.MathUtils.lerp(0.58, 0.28, wet ? 0.8 : zone.humidity > 82 ? 0.35 : 0);
      const shader = leafMaterial.current.userData.shader;
      if (shader) shader.uniforms.uTime.value = state.clock.elapsedTime * (fanActive ? 2.4 : 0.65);
    }
  });

  const hazeActive = zone.risk > 68 || zone.blight || zone.humidity > 86;
  const bedColor = wet ? '#392b1e' : '#58432d';

  return (
    <group position={[zone.centerX, 0, zone.centerZ]}>
      <mesh position={[0, 0.17, 0]} receiveShadow>
        <boxGeometry args={[4.4, 0.34, 36]} />
        <meshStandardMaterial color={bedColor} roughness={0.96} />
      </mesh>
      <mesh position={[-0.24, 0.37, 0]}>
        <cylinderGeometry args={[0.035, 0.035, 34.8, 8]} />
        <meshStandardMaterial color="#161a16" roughness={0.68} />
      </mesh>
      <instancedMesh ref={emitters} args={[undefined, undefined, 26]}>
        <sphereGeometry args={[1, 8, 6]} />
        <meshStandardMaterial color="#20231d" roughness={0.65} />
      </instancedMesh>
      <instancedMesh ref={twines} args={[undefined, undefined, data.plants.length]}>
        <cylinderGeometry args={[1, 1, 1, 5]} />
        <meshStandardMaterial color="#d9cbb0" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={stems} args={[undefined, undefined, data.stemData.length]} castShadow>
        <cylinderGeometry args={[1, 1.1, 1, 7]} />
        <meshStandardMaterial color="#63833d" roughness={0.78} />
      </instancedMesh>
      <instancedMesh ref={leaves} args={[leafGeometry, undefined, data.leafData.length]} castShadow receiveShadow>
        <meshStandardMaterial
          ref={leafMaterial}
          side={THREE.DoubleSide}
          vertexColors
          roughness={0.58}
          onBeforeCompile={(shader) => {
            shader.uniforms.uTime = { value: 0 };
            shader.vertexShader = shader.vertexShader.replace(
              '#include <common>',
              '#include <common>\nuniform float uTime;'
            );
            shader.vertexShader = shader.vertexShader.replace(
              '#include <begin_vertex>',
              '#include <begin_vertex>\ntransformed.z += sin(uTime + position.x * 3.0 + position.y * 1.7 + instanceMatrix[3][2]) * 0.018;'
            );
            leafMaterial.current.userData.shader = shader;
          }}
        />
      </instancedMesh>
      <instancedMesh ref={fruits} args={[undefined, undefined, data.fruitData.length]} castShadow>
        <sphereGeometry args={[1, 12, 10]} />
        <meshStandardMaterial roughness={0.34} metalness={0.02} />
      </instancedMesh>
      <mesh position={[0, 0.39, 0]}>
        <cylinderGeometry args={[0.018, 0.018, 35.2, 6]} />
        <meshStandardMaterial color="#171b17" roughness={0.7} />
      </mesh>
      <ZoneHumidity active={hazeActive} />
    </group>
  );
}
