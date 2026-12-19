import { signatureOf } from "../../shared/properties";
import type { PropertyKind } from "../../shared/types";

function Flag({ color }: { color: string }) {
  return (
    <group position={[0, 0.22, 0]}>
      <mesh position={[0, 0.18, 0]} castShadow>
        <cylinderGeometry args={[0.02, 0.02, 0.36, 6]} />
        <meshStandardMaterial color="#868e96" />
      </mesh>
      <mesh position={[0.1, 0.3, 0]} castShadow>
        <boxGeometry args={[0.2, 0.12, 0.02]} />
        <meshStandardMaterial color={color} />
      </mesh>
    </group>
  );
}

function Residential({ level }: { level: number }) {
  const h = 0.28 + level * 0.16;
  return (
    <group position={[0, 0.22, 0]} scale={1.2}>
      <mesh position={[0, h / 2, 0]} castShadow>
        <boxGeometry args={[0.42, h, 0.38]} />
        <meshStandardMaterial color="#fff4d6" />
      </mesh>
      <mesh position={[0, h + 0.08, 0]} castShadow>
        <boxGeometry args={[0.5, 0.1, 0.46]} />
        <meshStandardMaterial color="#e67700" metalness={0.35} roughness={0.4} />
      </mesh>
      {level >= 3 && (
        <mesh position={[0, h + 0.28, 0]}>
          <sphereGeometry args={[0.08, 10, 10]} />
          <meshStandardMaterial color="#fcc419" emissive="#fab005" emissiveIntensity={0.5} />
        </mesh>
      )}
      <mesh position={[-0.16, 0.12, 0.2]}>
        <cylinderGeometry args={[0.03, 0.03, 0.24, 8]} />
        <meshStandardMaterial color="#ffe8cc" />
      </mesh>
      <mesh position={[0.16, 0.12, 0.2]}>
        <cylinderGeometry args={[0.03, 0.03, 0.24, 8]} />
        <meshStandardMaterial color="#ffe8cc" />
      </mesh>
    </group>
  );
}

function Commercial({ level }: { level: number }) {
  const h = 0.32 + level * 0.18;
  return (
    <group position={[0, 0.22, 0]} scale={1.2}>
      <mesh position={[0, h / 2, 0]} castShadow>
        <boxGeometry args={[0.5, h, 0.4]} />
        <meshStandardMaterial color="#ffdeeb" />
      </mesh>
      <mesh position={[0, h + 0.06, 0.02]} castShadow>
        <boxGeometry args={[0.54, 0.1, 0.18]} />
        <meshStandardMaterial color="#f06595" emissive="#f06595" emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[0.28, h * 0.7, 0]}>
        <boxGeometry args={[0.04, 0.22, 0.28]} />
        <meshStandardMaterial color="#fa5252" />
      </mesh>
    </group>
  );
}

function Resort({ level }: { level: number }) {
  const h = 0.3 + level * 0.14;
  return (
    <group position={[0, 0.22, 0]} scale={1.2}>
      <mesh position={[0, h / 2, 0]} castShadow>
        <boxGeometry args={[0.46, h, 0.34]} />
        <meshStandardMaterial color="#d0ebff" />
      </mesh>
      <mesh position={[0, 0.04, 0.28]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.16, 16]} />
        <meshStandardMaterial color="#4dabf7" />
      </mesh>
      <mesh position={[0.22, 0.28, 0.18]} castShadow>
        <cylinderGeometry args={[0.02, 0.03, 0.4, 6]} />
        <meshStandardMaterial color="#2b8a3e" />
      </mesh>
      <mesh position={[0.22, 0.5, 0.18]}>
        <sphereGeometry args={[0.1, 8, 8]} />
        <meshStandardMaterial color="#51cf66" />
      </mesh>
    </group>
  );
}

function Workshop({ level }: { level: number }) {
  return (
    <group position={[0, 0.22, 0]} scale={1.2}>
      <mesh position={[0, 0.18, 0]} castShadow>
        <boxGeometry args={[0.44, 0.32 + level * 0.06, 0.36]} />
        <meshStandardMaterial color="#495057" />
      </mesh>
      <mesh position={[0.16, 0.42 + level * 0.04, -0.08]} castShadow>
        <cylinderGeometry args={[0.05, 0.06, 0.28, 8]} />
        <meshStandardMaterial color="#212529" />
      </mesh>
      <mesh position={[-0.18, 0.1, 0.2]}>
        <boxGeometry args={[0.12, 0.1, 0.12]} />
        <meshStandardMaterial color="#868e96" />
      </mesh>
    </group>
  );
}

function NightMarket({ level }: { level: number }) {
  return (
    <group position={[0, 0.22, 0]} scale={1.2}>
      <mesh position={[-0.14, 0.16, 0]} castShadow>
        <boxGeometry args={[0.2, 0.22, 0.2]} />
        <meshStandardMaterial color="#ff922b" />
      </mesh>
      <mesh position={[0.14, 0.16, 0.04]} castShadow>
        <boxGeometry args={[0.2, 0.26, 0.2]} />
        <meshStandardMaterial color="#fcc419" />
      </mesh>
      <mesh position={[0, 0.38 + level * 0.04, 0]}>
        <torusGeometry args={[0.16, 0.03, 8, 16]} />
        <meshStandardMaterial color="#f06595" emissive="#f06595" emissiveIntensity={0.4} />
      </mesh>
      <mesh position={[0, 0.52, 0]}>
        <sphereGeometry args={[0.05, 8, 8]} />
        <meshStandardMaterial color="#ffe066" emissive="#fab005" emissiveIntensity={0.7} />
      </mesh>
    </group>
  );
}

function SignatureMesh({ city, level }: { city: string; level: number }) {
  const sig = signatureOf(city);
  const visual = sig?.visual ?? "lantern";
  const scale = 0.9 + level * 0.08;
  return (
    <group position={[0, 0.22, 0]} scale={scale * 1.15}>
      {visual === "hotpot" && (
        <>
          <mesh position={[0, 0.12, 0]} castShadow>
            <cylinderGeometry args={[0.22, 0.18, 0.16, 16]} />
            <meshStandardMaterial color="#c92a2a" />
          </mesh>
          <mesh position={[0, 0.24, 0]}>
            <cylinderGeometry args={[0.2, 0.2, 0.06, 16]} />
            <meshStandardMaterial color="#ff6b6b" emissive="#fa5252" emissiveIntensity={0.4} />
          </mesh>
          <mesh position={[0.08, 0.38, 0]}>
            <sphereGeometry args={[0.06, 8, 8]} />
            <meshStandardMaterial color="#fff" transparent opacity={0.7} />
          </mesh>
        </>
      )}
      {visual === "seafood" && (
        <>
          <mesh position={[0, 0.1, 0]} castShadow>
            <boxGeometry args={[0.46, 0.12, 0.3]} />
            <meshStandardMaterial color="#212529" />
          </mesh>
          <mesh position={[0, 0.2, 0]}>
            <boxGeometry args={[0.4, 0.04, 0.24]} />
            <meshStandardMaterial color="#fa5252" emissive="#ff922b" emissiveIntensity={0.5} />
          </mesh>
          <mesh position={[0.12, 0.28, 0]} rotation={[0, 0, 0.6]}>
            <sphereGeometry args={[0.08, 8, 8]} />
            <meshStandardMaterial color="#ff8787" />
          </mesh>
        </>
      )}
      {visual === "shaobing" && (
        <>
          <mesh position={[0, 0.16, 0]} castShadow>
            <boxGeometry args={[0.4, 0.28, 0.32]} />
            <meshStandardMaterial color="#ffe8cc" />
          </mesh>
          <mesh position={[0, 0.34, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.12, 0.05, 8, 16]} />
            <meshStandardMaterial color="#e67700" />
          </mesh>
        </>
      )}
      {visual === "tea" && (
        <>
          <mesh position={[0, 0.16, 0]} castShadow>
            <cylinderGeometry args={[0.2, 0.24, 0.28, 10]} />
            <meshStandardMaterial color="#d3f9d8" />
          </mesh>
          <mesh position={[0, 0.36, 0]}>
            <sphereGeometry args={[0.12, 10, 10]} />
            <meshStandardMaterial color="#69db7c" />
          </mesh>
          <mesh position={[0.18, 0.42, 0.1]}>
            <torusGeometry args={[0.07, 0.015, 8, 16]} />
            <meshStandardMaterial color="#fcc419" />
          </mesh>
        </>
      )}
      {visual === "hotspring" && (
        <>
          <mesh position={[0, 0.16, 0]} castShadow>
            <boxGeometry args={[0.42, 0.26, 0.34]} />
            <meshStandardMaterial color="#a47148" />
          </mesh>
          <mesh position={[0, 0.36, 0]} rotation={[0, Math.PI / 4, 0]}>
            <coneGeometry args={[0.3, 0.2, 4]} />
            <meshStandardMaterial color="#f8f9fa" />
          </mesh>
          <mesh position={[0.16, 0.1, 0.2]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.1, 12]} />
            <meshStandardMaterial color="#74c0fc" />
          </mesh>
        </>
      )}
      {visual === "duck" && (
        <>
          <mesh position={[0, 0.14, 0]} castShadow>
            <boxGeometry args={[0.46, 0.22, 0.4]} />
            <meshStandardMaterial color="#c92a2a" />
          </mesh>
          <mesh position={[0, 0.32, 0]}>
            <boxGeometry args={[0.5, 0.08, 0.44]} />
            <meshStandardMaterial color="#fcc419" />
          </mesh>
        </>
      )}
      {visual === "finance" && (
        <>
          <mesh position={[0, 0.4, 0]} castShadow>
            <boxGeometry args={[0.28, 0.8, 0.28]} />
            <meshStandardMaterial color="#74c0fc" metalness={0.4} roughness={0.25} />
          </mesh>
          <mesh position={[0, 0.84, 0]}>
            <boxGeometry args={[0.12, 0.12, 0.12]} />
            <meshStandardMaterial color="#ffe066" emissive="#fab005" emissiveIntensity={0.5} />
          </mesh>
        </>
      )}
      {visual === "tech" && (
        <>
          <mesh position={[0, 0.38, 0]} castShadow>
            <boxGeometry args={[0.3, 0.76, 0.3]} />
            <meshStandardMaterial color="#364fc7" />
          </mesh>
          <mesh position={[0, 0.84, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.2, 6]} />
            <meshStandardMaterial color="#adb5bd" />
          </mesh>
        </>
      )}
      {visual === "casino" && (
        <>
          <mesh position={[0, 0.2, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.26, 0.36, 12]} />
            <meshStandardMaterial color="#fcc419" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0.44, 0]}>
            <sphereGeometry args={[0.1, 10, 10]} />
            <meshStandardMaterial color="#fff3bf" emissive="#fab005" emissiveIntensity={0.6} />
          </mesh>
        </>
      )}
      {visual === "ice" && (
        <>
          <mesh position={[0, 0.28, 0]} castShadow>
            <coneGeometry args={[0.26, 0.56, 6]} />
            <meshStandardMaterial color="#d0ebff" transparent opacity={0.9} />
          </mesh>
        </>
      )}
      {visual === "beer" && (
        <>
          <mesh position={[0, 0.2, 0]} castShadow>
            <cylinderGeometry args={[0.14, 0.16, 0.36, 12]} />
            <meshStandardMaterial color="#ffe066" />
          </mesh>
          <mesh position={[0, 0.4, 0]}>
            <cylinderGeometry args={[0.15, 0.15, 0.08, 12]} />
            <meshStandardMaterial color="#fff" />
          </mesh>
        </>
      )}
      {visual === "milktea" && (
        <>
          <mesh position={[0, 0.22, 0]} castShadow>
            <cylinderGeometry args={[0.12, 0.16, 0.4, 12]} />
            <meshStandardMaterial color="#f8c291" />
          </mesh>
          <mesh position={[0.04, 0.46, 0]}>
            <cylinderGeometry args={[0.015, 0.015, 0.18, 6]} />
            <meshStandardMaterial color="#fa5252" />
          </mesh>
        </>
      )}
      {visual === "lantern" && (
        <>
          <mesh position={[0, 0.28, 0]} castShadow>
            <cylinderGeometry args={[0.16, 0.18, 0.4, 10]} />
            <meshStandardMaterial color="#c92a2a" />
          </mesh>
          <mesh position={[0.2, 0.4, 0]}>
            <sphereGeometry args={[0.08, 8, 8]} />
            <meshStandardMaterial color="#ff6b6b" emissive="#fa5252" emissiveIntensity={0.6} />
          </mesh>
        </>
      )}
      {visual === "dutyfree" && (
        <>
          <mesh position={[0, 0.22, 0]} castShadow>
            <boxGeometry args={[0.48, 0.36, 0.34]} />
            <meshStandardMaterial color="#fff3bf" />
          </mesh>
          <mesh position={[0, 0.44, 0]}>
            <boxGeometry args={[0.5, 0.08, 0.36]} />
            <meshStandardMaterial color="#15aabf" />
          </mesh>
        </>
      )}
      {visual === "inn" && (
        <>
          <mesh position={[0, 0.16, 0]} castShadow>
            <boxGeometry args={[0.4, 0.26, 0.32]} />
            <meshStandardMaterial color="#fff4e6" />
          </mesh>
          <mesh position={[0, 0.36, 0]}>
            <coneGeometry args={[0.28, 0.18, 4]} />
            <meshStandardMaterial color="#e03131" />
          </mesh>
        </>
      )}
      {![
        "hotpot",
        "seafood",
        "shaobing",
        "tea",
        "hotspring",
        "duck",
        "finance",
        "tech",
        "casino",
        "ice",
        "beer",
        "milktea",
        "lantern",
        "dutyfree",
        "inn",
      ].includes(visual) && (
        <>
          <mesh position={[0, 0.2, 0]} castShadow>
            <boxGeometry args={[0.4, 0.34, 0.34]} />
            <meshStandardMaterial color="#ffe8cc" />
          </mesh>
          <mesh position={[0, 0.42, 0]}>
            <boxGeometry args={[0.44, 0.08, 0.2]} />
            <meshStandardMaterial color="#fa5252" />
          </mesh>
        </>
      )}
    </group>
  );
}

export function PropertyBuilding({
  city,
  level,
  kind,
  color,
}: {
  city: string;
  level: number;
  kind: PropertyKind | null;
  color: string;
}) {
  if (level <= 0 || !kind) return <Flag color={color} />;
  if (kind === "residential") return <Residential level={level} />;
  if (kind === "commercial") return <Commercial level={level} />;
  if (kind === "resort") return <Resort level={level} />;
  if (kind === "workshop") return <Workshop level={level} />;
  if (kind === "nightmarket") return <NightMarket level={level} />;
  return <SignatureMesh city={city} level={level} />;
}
