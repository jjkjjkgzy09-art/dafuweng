import { Html, OrbitControls, RoundedBox, ContactShadows } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { BOARD_HALF, TILES, isCorner, tileWorldPosition } from "../../shared/board";
import type { ClientGameView, PlayerState } from "../../shared/types";
import { AvatarMesh } from "./avatars";
import { PropertyBuilding } from "./Buildings";
import { Scenery } from "./Scenery";
import { sfx } from "../audio";
import { propertyLabel } from "../../shared/properties";
import { ensureLabelFont, makeDieTexture, makeNameTexture, makeTileTexture, tileLabelYaw } from "./labelTextures";

const PLAYER_COLORS = ["#ff6b6b", "#4dabf7", "#51cf66", "#fcc419", "#cc5de8", "#ff922b"];

function Trap({ kind }: { kind: "roadblock" | "bomb" }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    if (kind === "bomb") {
      const s = 1 + Math.sin(clock.elapsedTime * 6) * 0.12;
      ref.current.scale.setScalar(s);
    }
  });
  if (kind === "roadblock") {
    return (
      <group ref={ref} position={[0, 0.28, 0]}>
        <mesh rotation={[0, 0, 0.2]} castShadow>
          <boxGeometry args={[0.7, 0.12, 0.12]} />
          <meshStandardMaterial color="#fa5252" />
        </mesh>
        <mesh position={[0, 0.1, 0]} rotation={[0, 0, -0.2]}>
          <boxGeometry args={[0.7, 0.12, 0.12]} />
          <meshStandardMaterial color="#fff" />
        </mesh>
        <mesh position={[-0.28, -0.12, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.28, 6]} />
          <meshStandardMaterial color="#495057" />
        </mesh>
        <mesh position={[0.28, -0.12, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.28, 6]} />
          <meshStandardMaterial color="#495057" />
        </mesh>
      </group>
    );
  }
  return (
    <group ref={ref} position={[0, 0.38, 0]}>
      <mesh castShadow>
        <sphereGeometry args={[0.16, 14, 14]} />
        <meshStandardMaterial color="#212529" emissive="#fa5252" emissiveIntensity={0.7} />
      </mesh>
      <mesh position={[0.08, 0.16, 0]}>
        <cylinderGeometry args={[0.02, 0.02, 0.12, 6]} />
        <meshStandardMaterial color="#fcc419" />
      </mesh>
    </group>
  );
}

function TileMesh({
  index,
  state,
  selected,
  onSelect,
}: {
  index: number;
  state: ClientGameView;
  selected: boolean;
  onSelect?: (id: number) => void;
}) {
  const def = TILES[index]!;
  const rt = state.tiles[index]!;
  const pos = tileWorldPosition(index);
  const corner = isCorner(index);
  const owner = rt.ownerId ? state.players.find((p) => p.id === rt.ownerId) : null;
  const h = corner ? 0.36 : 0.28;
  const size = corner ? 1.08 : 0.96;
  const outward =
    pos.side === 0 ? { x: 0, z: 0.16 } : pos.side === 1 ? { x: -0.16, z: 0 } : pos.side === 2 ? { x: 0, z: -0.16 } : { x: 0.16, z: 0 };
  const inward = { x: -outward.x * 0.7, z: -outward.z * 0.7 };
  const badge = rt.propertyType && rt.level > 0 ? propertyLabel(rt.propertyType, def.name, rt.level) : undefined;
  const ownerColor = owner ? PLAYER_COLORS[owner.seat] : undefined;
  const texture = useMemo(
    () =>
      makeTileTexture({
        title: def.kind === "jail" ? "监狱" : def.kind === "rest" ? "停车区" : def.kind === "city" ? def.name : def.short,
        price: def.price,
        badge,
        selected,
        tint: def.color ?? "#ff8fab",
        ownerColor,
      }),
    [def.kind, def.name, def.short, def.price, badge, selected, ownerColor],
  );
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group position={[pos.x, 0, pos.z]}>
      <RoundedBox
        args={[size, h, size]}
        radius={0.08}
        smoothness={4}
        position={[0, h / 2, 0]}
        castShadow
        receiveShadow
        onClick={(e) => {
          e.stopPropagation();
          onSelect?.(index);
        }}
      >
        <meshStandardMaterial
          color={selected ? "#ffe066" : def.color ?? "#fff"}
          roughness={0.42}
          metalness={0.05}
        />
      </RoundedBox>
      <group
        position={[outward.x * 0.22, h + 0.035, outward.z * 0.22]}
        rotation={[0, tileLabelYaw(pos.side), 0]}
      >
        <mesh rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
          <planeGeometry args={[size * 0.96, size * 0.96]} />
          <meshBasicMaterial map={texture} toneMapped={false} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      </group>
      {def.kind === "city" && rt.ownerId && (
        <group position={[inward.x, 0.08, inward.z]}>
          <PropertyBuilding city={def.name} level={rt.level} kind={rt.propertyType} color={def.color ?? "#fff"} />
        </group>
      )}
      {rt.trap && <Trap kind={rt.trap} />}
    </group>
  );
}

function Pawn({
  player,
  state,
  bubble,
  holdHop,
}: {
  player: PlayerState;
  state: ClientGameView;
  bubble?: string;
  holdHop: boolean;
}) {
  const group = useRef<THREE.Group>(null);
  const [animPos, setAnimPos] = useState(player.position);
  const hop = useRef(0);
  const pathRef = useRef<number[] | null>(null);
  const pendingPath = useRef<number[] | null>(null);
  const tRef = useRef(0);

  useEffect(() => {
    if (state.lastMove && state.lastMove.playerId === player.id && state.lastMove.path.length) {
      pendingPath.current = [...state.lastMove.path];
      pathRef.current = null;
      tRef.current = 0;
    } else if (!pathRef.current && !pendingPath.current) {
      setAnimPos(player.position);
    }
  }, [state.lastMove, player.id, player.position]);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (!holdHop && pendingPath.current) {
      pathRef.current = pendingPath.current;
      pendingPath.current = null;
      tRef.current = 0;
    }
    const path = pathRef.current;
    if (path && path.length) {
      tRef.current += dt * 3.2;
      const idx = Math.min(path.length - 1, Math.floor(tRef.current));
      const next = path[idx]!;
      if (next !== animPos) {
        setAnimPos(next);
        hop.current = 1;
        sfx.hop();
      }
      if (tRef.current >= path.length) {
        pathRef.current = null;
        setAnimPos(player.position);
      }
    }
    hop.current = Math.max(0, hop.current - dt * 3);
    const bounce = Math.sin((1 - hop.current) * Math.PI) * hop.current * 0.45;
    const world = tileWorldPosition(pathRef.current || pendingPath.current ? animPos : player.position);
    const others = state.players.filter((p) => !p.bankrupt && p.position === player.position);
    const slot = Math.max(0, others.findIndex((p) => p.id === player.id));
    const ox = ((slot % 3) - 1) * 0.22;
    const oz = (Math.floor(slot / 3) - 0.5) * 0.22;
    g.position.lerp(new THREE.Vector3(world.x + ox, 0.22 + bounce, world.z + oz), 0.25);
  });

  const nameTex = useMemo(
    () => makeNameTexture(player.name, PLAYER_COLORS[player.seat] ?? "#ff8fab"),
    [player.name, player.seat],
  );
  useEffect(() => () => nameTex.dispose(), [nameTex]);

  if (player.bankrupt) return null;
  return (
    <group ref={group}>
      <AvatarMesh avatar={player.avatar} scale={0.95} />
      <sprite position={[0, 1.28, 0]} scale={[1.05, 0.32, 1]}>
        <spriteMaterial map={nameTex} transparent depthTest depthWrite={false} />
      </sprite>
      {bubble ? (
        <Html center position={[0, 1.62, 0]} distanceFactor={10} zIndexRange={[8, 1]} style={{ pointerEvents: "none" }}>
          <div className="speech-bubble">{bubble}</div>
        </Html>
      ) : null}
    </group>
  );
}

function Dice3D({ dice, rolling }: { dice: [number, number] | null; rolling: boolean }) {
  const a = useRef<THREE.Group>(null);
  const b = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    if (rolling) {
      if (a.current) {
        a.current.rotation.x += dt * 12;
        a.current.rotation.y += dt * 10;
      }
      if (b.current) {
        b.current.rotation.x += dt * 11;
        b.current.rotation.z += dt * 13;
      }
    }
  });
  const show = dice ?? [1, 1];
  return (
    <group position={[0, 1.55, 0]} scale={1.15}>
      <Die value={show[0]} innerRef={a} x={-0.72} />
      {show[1] !== 0 && <Die value={show[1]} innerRef={b} x={0.72} />}
    </group>
  );
}

function Die({ value, innerRef, x }: { value: number; innerRef: RefObject<THREE.Group | null>; x: number }) {
  const texture = useMemo(() => makeDieTexture(value), [value]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <group ref={innerRef} position={[x, 0, 0]}>
      <RoundedBox args={[0.98, 0.98, 0.98]} radius={0.12} castShadow>
        <meshStandardMaterial color="#fff5f5" map={texture} />
      </RoundedBox>
    </group>
  );
}

function desiredRig(overview: boolean, portrait: boolean, pawn: { x: number; z: number } | null) {
  if (overview || !pawn) {
    return portrait
      ? { pos: new THREE.Vector3(0, 19.8, 17.4), look: new THREE.Vector3(0, 0.2, 1.05), fov: 45 }
      : { pos: new THREE.Vector3(0, 14.4, 12.8), look: new THREE.Vector3(0, 0.2, 1.8), fov: 40 };
  }
  const look = new THREE.Vector3(pawn.x * 0.42, 0.25, pawn.z * 0.42);
  const pos = new THREE.Vector3(look.x + 1.2, portrait ? 16.2 : 11.2, look.z + (portrait ? 12.2 : 8.8));
  return { pos, look, fov: portrait ? 46 : 40 };
}

function CameraRig({
  state,
  overview,
}: {
  state: ClientGameView;
  overview: boolean;
}) {
  const { camera, size } = useThree();
  const controls = useRef<any>(null);
  const dragging = useRef(false);
  const desiredPos = useRef(new THREE.Vector3(0, 16, 14));
  const desiredLook = useRef(new THREE.Vector3(0, 0, 0));
  const cur = state.players[state.turnIndex];
  const portrait = size.height > size.width * 1.15;

  useFrame((_, dt) => {
    const pawn = cur ? tileWorldPosition(cur.position) : null;
    const rig = desiredRig(overview, portrait, pawn);
    desiredPos.current.copy(rig.pos);
    desiredLook.current.copy(rig.look);
    if (camera instanceof THREE.PerspectiveCamera && camera.fov !== rig.fov) {
      camera.fov = rig.fov;
      camera.updateProjectionMatrix();
    }
    const k = 1 - Math.exp(-dt * 5.4);
    if (controls.current) controls.current.enabled = dragging.current;
    if (!dragging.current) {
      camera.position.lerp(desiredPos.current, k);
      if (controls.current) controls.current.target.copy(desiredLook.current);
      camera.lookAt(desiredLook.current);
      return;
    }
    if (controls.current) {
      const look = controls.current.target as THREE.Vector3;
      const span = BOARD_HALF + 1.4;
      look.x = THREE.MathUtils.clamp(look.x, -span, span);
      look.z = THREE.MathUtils.clamp(look.z, -span, span);
      look.y = THREE.MathUtils.clamp(look.y, 0, 2.2);
      controls.current.update();
    }
  });

  return (
    <OrbitControls
      ref={controls}
      enablePan
      enableDamping={false}
      minDistance={portrait ? 7 : 5}
      maxDistance={portrait ? 42 : 28}
      minPolarAngle={0.42}
      maxPolarAngle={Math.PI / 2.35}
      onStart={() => {
        dragging.current = true;
      }}
      onEnd={() => {
        dragging.current = false;
      }}
    />
  );
}

export function BoardScene({
  state,
  overview,
  selectedTile,
  onSelectTile,
  bubbles,
  holdHop = false,
}: {
  state: ClientGameView;
  overview: boolean;
  selectedTile: number | null;
  onSelectTile?: (id: number) => void;
  bubbles: Record<string, string>;
  holdHop?: boolean;
}) {
  const [rolling, setRolling] = useState(false);
  useEffect(() => {
    if (!state.dice) return;
    sfx.dice();
    setRolling(true);
    const t = setTimeout(() => setRolling(false), 1100);
    return () => clearTimeout(t);
  }, [state.dice?.[0], state.dice?.[1], state.lastMove?.to]);

  const tiles = useMemo(() => TILES.map((t) => t.id), []);
  const [fontTick, setFontTick] = useState(0);
  useEffect(() => {
    void ensureLabelFont().then(() => setFontTick((n) => n + 1));
  }, []);

  return (
    <Canvas
      shadows
      camera={{ position: [0, 19.8, 17.4], fov: 45, near: 0.1, far: 80 }}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: false }}
      style={{ position: "relative", zIndex: 0, touchAction: "none" }}
      onCreated={({ gl }) => {
        gl.domElement.style.touchAction = "none";
      }}
    >
      <color attach="background" args={["#ffe8f0"]} />
      <fog attach="fog" args={["#ffe8f0", 42, 78]} />
      <ambientLight intensity={0.7} />
      <directionalLight
        position={[8, 14, 6]}
        intensity={1.55}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <hemisphereLight args={["#fff0f6", "#b2f2bb", 0.5]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[36, 36]} />
        <meshStandardMaterial color="#ffd6e0" />
      </mesh>
      <RoundedBox args={[BOARD_HALF * 2 + 1.15, 0.18, BOARD_HALF * 2 + 1.15]} radius={0.2} position={[0, 0.02, 0]} receiveShadow>
        <meshStandardMaterial color="#ffd8a8" />
      </RoundedBox>
      <Scenery />
      {tiles.map((id) => (
        <TileMesh key={`${id}-${fontTick}`} index={id} state={state} selected={selectedTile === id} onSelect={onSelectTile} />
      ))}
      {state.players.map((p) => (
        <Pawn key={`${p.id}-${fontTick}`} player={p} state={state} bubble={bubbles[p.id]} holdHop={holdHop} />
      ))}
      <Dice3D dice={state.dice} rolling={rolling} />
      <ContactShadows opacity={0.35} scale={20} blur={2.2} far={8} />
      <CameraRig state={state} overview={overview} />
    </Canvas>
  );
}
