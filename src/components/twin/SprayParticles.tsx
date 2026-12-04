'use client';

import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';

export default function SprayParticles({ active, centerX, centerZ }: {
  active: boolean;
  centerX: number;
  centerZ: number;
}) {
  const points = useRef<THREE.Points>(null!);
  const count = 280;
  const velocities = useMemo(() => {
    let seed = 59 + Math.round((centerX + 10) * 10);
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const velocity = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      velocity[i * 3] = (random() - 0.5) * 0.7;
      velocity[i * 3 + 1] = -0.25 - random() * 0.5;
      velocity[i * 3 + 2] = (random() - 0.5) * 1.15;
    }
    return velocity;
  }, [centerX]);
  const positions = useMemo(() => {
    let seed = 193 + Math.round((centerZ + 20) * 7);
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const initial = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      initial[i * 3] = (random() - 0.5) * 0.42;
      initial[i * 3 + 1] = random() * 3.2 + 0.6;
      initial[i * 3 + 2] = (random() - 0.5) * 0.7;
    }
    return initial;
  }, [centerZ]);

  useFrame((_, delta) => {
    if (!active || !points.current) return;
    const position = points.current.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < count; i++) {
      const base = i * 3;
      position.array[base] += velocities[base] * delta;
      position.array[base + 1] += velocities[base + 1] * delta;
      position.array[base + 2] += velocities[base + 2] * delta;
      if (position.array[base + 1] < 0.45) {
        position.array[base] = velocities[base] * -0.5;
        position.array[base + 1] = 3.8 + (i % 7) * 0.04;
        position.array[base + 2] = velocities[base + 2] * 0.4;
      }
    }
    position.needsUpdate = true;
  });

  if (!active) return null;
  return (
    <points ref={points} position={[centerX, 0.4, centerZ]}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} count={count} itemSize={3} />
      </bufferGeometry>
      <pointsMaterial color="#d9f3f5" size={0.075} transparent opacity={0.62} depthWrite={false} sizeAttenuation />
    </points>
  );
}
