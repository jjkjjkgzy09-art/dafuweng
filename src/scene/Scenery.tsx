import { useMemo } from "react";

function Tree({ x, z, s = 1 }: { x: number; z: number; s?: number }) {
  return (
    <group position={[x, 0, z]} scale={s}>
      <mesh position={[0, 0.28, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.08, 0.5, 8]} />
        <meshStandardMaterial color="#a47148" />
      </mesh>
      <mesh position={[0, 0.7, 0]} castShadow>
        <sphereGeometry args={[0.32, 12, 12]} />
        <meshStandardMaterial color="#51cf66" />
      </mesh>
      <mesh position={[0.12, 0.82, 0.05]}>
        <sphereGeometry args={[0.2, 10, 10]} />
        <meshStandardMaterial color="#8ce99a" />
      </mesh>
    </group>
  );
}

function Cloud({ x, y, z, s = 1 }: { x: number; y: number; z: number; s?: number }) {
  return (
    <group position={[x, y, z]} scale={s}>
      <mesh>
        <sphereGeometry args={[0.35, 12, 12]} />
        <meshStandardMaterial color="#ffffff" transparent opacity={0.92} />
      </mesh>
      <mesh position={[0.28, -0.04, 0]}>
        <sphereGeometry args={[0.26, 12, 12]} />
        <meshStandardMaterial color="#f8f9fa" transparent opacity={0.9} />
      </mesh>
      <mesh position={[-0.26, -0.02, 0.04]}>
        <sphereGeometry args={[0.22, 12, 12]} />
        <meshStandardMaterial color="#ffffff" transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

export function Scenery() {
  const mountains = useMemo(
    () => [
      { x: -1.6, z: -1.4, h: 1.6, c: "#b197fc" },
      { x: -0.6, z: -1.8, h: 2.1, c: "#91a7ff" },
      { x: 0.5, z: -1.5, h: 1.4, c: "#74c0fc" },
    ],
    [],
  );
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} receiveShadow>
        <circleGeometry args={[4.6, 40]} />
        <meshStandardMaterial color="#b2f2bb" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0.4]} position={[0.2, 0.03, 0.4]} receiveShadow>
        <planeGeometry args={[5.2, 0.7]} />
        <meshStandardMaterial color="#4dabf7" />
      </mesh>
      {mountains.map((m) => (
        <mesh key={m.x} position={[m.x, m.h / 2, m.z]} castShadow>
          <coneGeometry args={[0.9, m.h, 7]} />
          <meshStandardMaterial color={m.c} />
        </mesh>
      ))}
      <mesh position={[-0.6, 2.15, -1.8]}>
        <coneGeometry args={[0.28, 0.35, 7]} />
        <meshStandardMaterial color="#fff" />
      </mesh>
      <group position={[1.5, 0, -0.6]}>
        <mesh position={[0, 0.35, 0]} castShadow>
          <cylinderGeometry args={[0.38, 0.46, 0.7, 8]} />
          <meshStandardMaterial color="#ff8787" />
        </mesh>
        <mesh position={[0, 0.85, 0]} castShadow>
          <cylinderGeometry args={[0.3, 0.36, 0.4, 8]} />
          <meshStandardMaterial color="#ffa8a8" />
        </mesh>
        <mesh position={[0, 1.2, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.28, 0.35, 8]} />
          <meshStandardMaterial color="#ffc9c9" />
        </mesh>
        <mesh position={[0, 1.5, 0]} castShadow>
          <coneGeometry args={[0.42, 0.4, 8]} />
          <meshStandardMaterial color="#c92a2a" />
        </mesh>
        <mesh position={[0, 1.78, 0]}>
          <sphereGeometry args={[0.08, 10, 10]} />
          <meshStandardMaterial color="#fcc419" metalness={0.5} />
        </mesh>
      </group>
      <Tree x={-2.2} z={1.4} />
      <Tree x={-1.5} z={2.1} s={0.8} />
      <Tree x={2.3} z={1.6} s={1.1} />
      <Tree x={2.6} z={0.4} s={0.7} />
      <Tree x={-2.6} z={-0.2} s={0.9} />
      <Tree x={0.8} z={2.3} s={0.75} />
      <Cloud x={-1.2} y={2.8} z={1.2} />
      <Cloud x={1.8} y={3.1} z={-0.4} s={0.8} />
      <Cloud x={0.2} y={3.4} z={1.8} s={0.7} />
      <mesh position={[0, 0.12, 1.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.35, 0.55, 20]} />
        <meshStandardMaterial color="#ffe066" />
      </mesh>
    </group>
  );
}
