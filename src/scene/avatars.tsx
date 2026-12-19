import { useMemo } from "react";
import type { AvatarId } from "../../shared/types";

const PALETTE: Record<AvatarId, { body: string; accent: string; belly: string }> = {
  panda: { body: "#f8f9fa", accent: "#212529", belly: "#ffffff" },
  cat: { body: "#fff4d6", accent: "#f59f00", belly: "#fff9db" },
  fox: { body: "#ff922b", accent: "#fff4e6", belly: "#ffe8cc" },
  shiba: { body: "#e8b86d", accent: "#fff3bf", belly: "#ffe8cc" },
  rabbit: { body: "#fff0f6", accent: "#faa2c1", belly: "#ffffff" },
  dino: { body: "#69db7c", accent: "#2b8a3e", belly: "#d3f9d8" },
};

export function AvatarMesh({ avatar, scale = 1.15 }: { avatar: AvatarId; scale?: number }) {
  const c = PALETTE[avatar];
  const ears = useMemo(() => avatar, [avatar]);
  return (
    <group scale={scale}>
      <mesh position={[0, 0.38, 0]} castShadow>
        <sphereGeometry args={[0.28, 18, 18]} />
        <meshStandardMaterial color={c.body} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.72, 0.02]} castShadow>
        <sphereGeometry args={[0.26, 18, 18]} />
        <meshStandardMaterial color={c.body} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.34, 0.16]}>
        <sphereGeometry args={[0.16, 12, 12]} />
        <meshStandardMaterial color={c.belly} />
      </mesh>
      {ears === "panda" && (
        <>
          <mesh position={[-0.18, 0.92, 0]} castShadow>
            <sphereGeometry args={[0.1, 12, 12]} />
            <meshStandardMaterial color={c.accent} />
          </mesh>
          <mesh position={[0.18, 0.92, 0]} castShadow>
            <sphereGeometry args={[0.1, 12, 12]} />
            <meshStandardMaterial color={c.accent} />
          </mesh>
          <mesh position={[-0.09, 0.74, 0.22]}>
            <sphereGeometry args={[0.07, 10, 10]} />
            <meshStandardMaterial color={c.accent} />
          </mesh>
          <mesh position={[0.09, 0.74, 0.22]}>
            <sphereGeometry args={[0.07, 10, 10]} />
            <meshStandardMaterial color={c.accent} />
          </mesh>
        </>
      )}
      {ears === "cat" && (
        <>
          <mesh position={[-0.16, 0.94, 0]} rotation={[0, 0, 0.4]} castShadow>
            <coneGeometry args={[0.09, 0.2, 8]} />
            <meshStandardMaterial color={c.body} />
          </mesh>
          <mesh position={[0.16, 0.94, 0]} rotation={[0, 0, -0.4]} castShadow>
            <coneGeometry args={[0.09, 0.2, 8]} />
            <meshStandardMaterial color={c.body} />
          </mesh>
          <mesh position={[0.22, 0.42, 0.1]}>
            <torusGeometry args={[0.08, 0.025, 8, 16]} />
            <meshStandardMaterial color="#fcc419" metalness={0.6} roughness={0.3} />
          </mesh>
        </>
      )}
      {ears === "fox" && (
        <>
          <mesh position={[-0.16, 0.96, 0]} rotation={[0, 0, 0.35]} castShadow>
            <coneGeometry args={[0.1, 0.26, 8]} />
            <meshStandardMaterial color={c.body} />
          </mesh>
          <mesh position={[0.16, 0.96, 0]} rotation={[0, 0, -0.35]} castShadow>
            <coneGeometry args={[0.1, 0.26, 8]} />
            <meshStandardMaterial color={c.body} />
          </mesh>
          <mesh position={[0, 0.66, 0.22]}>
            <sphereGeometry args={[0.08, 10, 10]} />
            <meshStandardMaterial color={c.accent} />
          </mesh>
        </>
      )}
      {ears === "shiba" && (
        <>
          <mesh position={[-0.16, 0.94, 0]} rotation={[0.2, 0, 0.5]} castShadow>
            <coneGeometry args={[0.09, 0.22, 8]} />
            <meshStandardMaterial color={c.body} />
          </mesh>
          <mesh position={[0.16, 0.94, 0]} rotation={[0.2, 0, -0.5]} castShadow>
            <coneGeometry args={[0.09, 0.22, 8]} />
            <meshStandardMaterial color={c.body} />
          </mesh>
          <mesh position={[0, 0.66, 0.2]}>
            <sphereGeometry args={[0.09, 10, 10]} />
            <meshStandardMaterial color={c.accent} />
          </mesh>
        </>
      )}
      {ears === "rabbit" && (
        <>
          <mesh position={[-0.1, 1.08, 0]} castShadow>
            <capsuleGeometry args={[0.05, 0.28, 4, 8]} />
            <meshStandardMaterial color={c.body} />
          </mesh>
          <mesh position={[0.1, 1.08, 0]} castShadow>
            <capsuleGeometry args={[0.05, 0.28, 4, 8]} />
            <meshStandardMaterial color={c.body} />
          </mesh>
          <mesh position={[-0.1, 1.08, 0.03]}>
            <capsuleGeometry args={[0.025, 0.2, 4, 8]} />
            <meshStandardMaterial color={c.accent} />
          </mesh>
          <mesh position={[0.1, 1.08, 0.03]}>
            <capsuleGeometry args={[0.025, 0.2, 4, 8]} />
            <meshStandardMaterial color={c.accent} />
          </mesh>
        </>
      )}
      {ears === "dino" && (
        <>
          <mesh position={[0, 0.98, -0.02]} castShadow>
            <coneGeometry args={[0.08, 0.18, 6]} />
            <meshStandardMaterial color={c.accent} />
          </mesh>
          <mesh position={[0, 0.55, -0.22]} rotation={[0.6, 0, 0]} castShadow>
            <coneGeometry args={[0.08, 0.28, 6]} />
            <meshStandardMaterial color={c.body} />
          </mesh>
        </>
      )}
      <mesh position={[-0.08, 0.76, 0.22]}>
        <sphereGeometry args={[0.035, 8, 8]} />
        <meshStandardMaterial color="#212529" />
      </mesh>
      <mesh position={[0.08, 0.76, 0.22]}>
        <sphereGeometry args={[0.035, 8, 8]} />
        <meshStandardMaterial color="#212529" />
      </mesh>
      <mesh position={[-0.07, 0.78, 0.245]}>
        <sphereGeometry args={[0.012, 6, 6]} />
        <meshStandardMaterial color="#fff" />
      </mesh>
      <mesh position={[0.09, 0.78, 0.245]}>
        <sphereGeometry args={[0.012, 6, 6]} />
        <meshStandardMaterial color="#fff" />
      </mesh>
    </group>
  );
}
