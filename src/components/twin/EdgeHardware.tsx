'use client';

import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useEffect, useRef } from 'react';
import type { ZoneTelemetry } from './CropZoneInstanced';

function ExhaustFan({ active }: { active: boolean }) {
  const blades = useRef<THREE.Group>(null!);
  useFrame((_, delta) => {
    if (blades.current && active) blades.current.rotation.z += delta * 8;
  });
  return (
    <group>
      <mesh>
        <torusGeometry args={[0.72, 0.075, 10, 32]} />
        <meshStandardMaterial color="#75817e" metalness={0.78} roughness={0.32} />
      </mesh>
      <mesh>
        <circleGeometry args={[0.67, 32]} />
        <meshStandardMaterial color="#202b2a" roughness={0.72} side={THREE.DoubleSide} />
      </mesh>
      <group ref={blades}>
        {[0, 1, 2, 3].map((i) => (
          <mesh key={i} position={[0, 0.29, 0.045]} rotation={[0, 0, (i * Math.PI) / 2 + 0.28]}>
            <boxGeometry args={[0.19, 0.68, 0.06]} />
            <meshStandardMaterial color={active ? '#bdc9c3' : '#87918b'} metalness={0.64} roughness={0.36} />
          </mesh>
        ))}
        <mesh position={[0, 0, 0.1]}>
          <cylinderGeometry args={[0.14, 0.14, 0.14, 16]} />
          <meshStandardMaterial color="#46514c" metalness={0.78} roughness={0.33} />
        </mesh>
      </group>
      {[-0.52, -0.26, 0, 0.26, 0.52].map((x) => (
        <mesh key={x} position={[x, 0, 0.13]}>
          <boxGeometry args={[0.025, 1.24, 0.035]} />
          <meshStandardMaterial color="#8c9792" metalness={0.78} roughness={0.32} />
        </mesh>
      ))}
    </group>
  );
}

function StatusLed({ color }: { color: string }) {
  const material = useRef<THREE.MeshStandardMaterial>(null!);
  useFrame(({ clock }) => {
    if (material.current) material.current.emissiveIntensity = 1.4 + (Math.sin(clock.elapsedTime * 4) + 1) * 0.65;
  });
  return (
    <mesh>
      <sphereGeometry args={[0.045, 10, 8]} />
      <meshStandardMaterial
        ref={material}
        color="#151b17"
        emissive={color}
        emissiveIntensity={1.6}
        toneMapped={false}
      />
    </mesh>
  );
}

function MistingNozzles({ centerX, centerZ }: { centerX: number; centerZ: number }) {
  const heads = useRef<THREE.InstancedMesh>(null!);
  const outlets = useRef<THREE.InstancedMesh>(null!);
  useEffect(() => {
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 9; i++) {
      const z = -16 + i * 4;
      dummy.position.set(0, 0, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      heads.current.setMatrixAt(i, dummy.matrix);
      dummy.position.set(0, -0.18, z);
      dummy.rotation.z = Math.PI;
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      outlets.current.setMatrixAt(i, dummy.matrix);
    }
    heads.current.instanceMatrix.needsUpdate = true;
    outlets.current.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <group position={[centerX, 4.65, centerZ]}>
      <instancedMesh ref={heads} args={[undefined, undefined, 9]}>
        <cylinderGeometry args={[0.045, 0.045, 0.12, 10]} />
        <meshStandardMaterial color="#b77c37" metalness={0.78} roughness={0.25} />
      </instancedMesh>
      <instancedMesh ref={outlets} args={[undefined, undefined, 9]}>
        <coneGeometry args={[0.07, 0.3, 10]} />
        <meshStandardMaterial color="#a97943" metalness={0.7} roughness={0.28} />
      </instancedMesh>
    </group>
  );
}

export default function EdgeHardware({
  zones,
  selected,
  onSelect,
  showLabels,
  fanZones,
}: {
  zones: ZoneTelemetry[];
  selected: string | null;
  onSelect: (id: string | null) => void;
  showLabels: boolean;
  fanZones: string[];
}) {
  return (
    <group>
      {zones.map((zone, index) => {
        const cameraId = ['CAM-Z1A', 'CAM-Z4B', 'CAM-Z6C'][index];
        const led = zone.blight ? '#ef4444' : zone.risk > 68 ? '#f59e0b' : '#22c55e';
        const nodeX = 10.55;
        const nodeZ = [-12, 0, 12][index];
        const fanActive = fanZones.includes(zone.id);
        return (
          <group key={zone.id}>
            <mesh position={[zone.centerX, 4.65, zone.centerZ]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.035, 0.035, 34, 8]} />
              <meshStandardMaterial color="#aeb6ae" metalness={0.78} roughness={0.34} />
            </mesh>
            <group position={[nodeX, 2.85, nodeZ]}>
              <mesh position={[0, -0.8, 0]}>
                <cylinderGeometry args={[0.035, 0.04, 1.7, 8]} />
                <meshStandardMaterial color="#78827d" metalness={0.7} roughness={0.34} />
              </mesh>
              <mesh castShadow>
                <boxGeometry args={[0.64, 0.58, 0.26]} />
                <meshStandardMaterial color="#c7ccc5" roughness={0.42} metalness={0.12} />
              </mesh>
              <mesh position={[0, 0, 0.142]}>
                <boxGeometry args={[0.46, 0.4, 0.018]} />
                <meshStandardMaterial color="#aeb7af" roughness={0.5} />
              </mesh>
              {[-0.23, 0.23].map((x) => (
                <mesh key={x} position={[x, -0.34, 0]}>
                  <cylinderGeometry args={[0.052, 0.052, 0.09, 10]} />
                  <meshStandardMaterial color="#555e59" metalness={0.42} roughness={0.55} />
                </mesh>
              ))}
              <group position={[0, -0.34, 0.17]}>
                <StatusLed color={led} />
              </group>
              <mesh position={[0.25, 0.14, -0.02]}>
                <cylinderGeometry args={[0.055, 0.055, 0.1, 10]} />
                <meshStandardMaterial color="#57645f" metalness={0.35} roughness={0.52} />
              </mesh>
              <mesh position={[0.25, 0.14, 0.08]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.028, 0.034, 0.025, 12]} />
                <meshPhysicalMaterial color="#9ab4c2" roughness={0.14} metalness={0.3} clearcoat={1} />
              </mesh>
              <mesh position={[-0.24, 0.38, 0]} rotation={[0, 0, -0.12]}>
                <cylinderGeometry args={[0.016, 0.016, 0.52, 6]} />
                <meshStandardMaterial color="#3e4a46" metalness={0.65} roughness={0.38} />
              </mesh>
            </group>

            <group position={[nodeX - 0.5, 1.85, nodeZ + 0.9]}>
              {[0, 1, 2, 3, 4].map((i) => (
                <mesh key={i} position={[0, (i - 2) * 0.12, 0]}>
                  <cylinderGeometry args={[0.16 - Math.abs(i - 2) * 0.012, 0.16 - Math.abs(i - 2) * 0.012, 0.035, 16]} />
                  <meshStandardMaterial color="#e2e5df" roughness={0.82} />
                </mesh>
              ))}
              <mesh position={[0, 0.43, 0]}>
                <sphereGeometry args={[0.075, 12, 8]} />
                <meshStandardMaterial color="#c8d6cf" roughness={0.55} />
              </mesh>
            </group>

            <mesh position={[zone.centerX - 1.8, 0.23, nodeZ + 0.2]} rotation={[0.12, 0, 0]}>
              <boxGeometry args={[0.22, 0.12, 0.18]} />
              <meshStandardMaterial color="#df7b31" roughness={0.55} />
            </mesh>
            <mesh position={[zone.centerX - 1.8, -0.02, nodeZ + 0.2]} rotation={[0.18, 0, 0]}>
              <cylinderGeometry args={[0.018, 0.018, 0.55, 6]} />
              <meshStandardMaterial color="#b4bdb5" metalness={0.83} roughness={0.32} />
            </mesh>

            <MistingNozzles centerX={zone.centerX} centerZ={zone.centerZ} />

            <group
              position={[nodeX + 0.65, 3.55, nodeZ]}
              onClick={(event) => {
                event.stopPropagation();
                onSelect(cameraId);
              }}
            >
              <mesh castShadow>
                <boxGeometry args={[0.42, 0.3, 0.5]} />
                <meshStandardMaterial color="#d5d9d2" roughness={0.42} metalness={0.16} />
              </mesh>
              <mesh position={[0, 0, 0.27]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.115, 0.12, 0.13, 16]} />
                <meshStandardMaterial color="#172126" metalness={0.8} roughness={0.2} />
              </mesh>
              <mesh position={[0, 0, 0.34]} rotation={[Math.PI / 2, 0, 0]}>
                <circleGeometry args={[0.073, 20]} />
                <meshPhysicalMaterial color="#92b9c9" roughness={0.1} metalness={0.25} clearcoat={1} />
              </mesh>
              <group position={[0.16, 0.1, 0.22]} scale={0.78}>
                <StatusLed color={led} />
              </group>
              {showLabels && (
                <Html center distanceFactor={17} position={[0, 0.58, 0]}>
                  <button
                    onClick={() => onSelect(cameraId)}
                    style={{
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      padding: '4px 9px',
                      fontSize: 10,
                      color: '#e5f5ee',
                      background: 'rgba(10,25,22,.86)',
                      border: `1px solid ${selected === cameraId ? '#34d399' : 'rgba(110,231,183,.42)'}`,
                      borderRadius: 8,
                    }}
                  >
                    {zone.label} · {zone.blight ? 'anomaly' : 'edge node'}
                  </button>
                </Html>
              )}
            </group>

            <group position={[11.8, 3.35, nodeZ]} rotation={[0, Math.PI / 2, 0]}>
              <ExhaustFan active={fanActive} />
            </group>
          </group>
        );
      })}
      <mesh position={[0, 6.85, 0]}>
        <cylinderGeometry args={[0.055, 0.055, 41, 10]} />
        <meshStandardMaterial color="#9caaa3" metalness={0.82} roughness={0.32} />
      </mesh>
    </group>
  );
}
