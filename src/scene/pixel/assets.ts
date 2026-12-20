import type { AvatarId, PropertyKind, TileKind } from "../../../shared/types";

export type SpriteImage = HTMLImageElement;

const BUILDING_LEVELS = [0, 1, 2, 3, 4] as const;
const TYPED_BUILDING_LEVELS = [1, 2, 3, 4] as const;
const PROPERTY_KINDS: PropertyKind[] = ["residential", "resort", "nightmarket", "signature"];
const TYPED_BUILDING_KINDS = ["residential", "resort", "nightmarket"] as const;
const AVATAR_IDS: AvatarId[] = ["panda", "cat", "fox", "shiba", "rabbit", "dino"];
const FACILITY_FILES: Record<string, string> = {
  start: "start",
  jail: "jail",
  rest: "parking",
  parking: "parking",
  hospital: "hospital",
  stock: "stock",
  chance: "chance",
  swan: "event",
  event: "event",
  market: "blackmarket",
  blackmarket: "blackmarket",
  tax: "tax",
  lottery: "lottery",
  rail: "rail",
  bank: "bank",
};

const images = new Map<string, SpriteImage>();
let loading: Promise<void> | null = null;
let loaded = false;

function loadImage(src: string): Promise<SpriteImage> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to load ${src}`));
    img.src = src;
  });
}

export function pixelAssetUrl(path: string): string {
  return `/assets/sprites/${path}`;
}

export function loadPixelAssets(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (loading) return loading;
  const paths = [
    ...BUILDING_LEVELS.map((lv) => `buildings/lv${lv}.png`),
    ...TYPED_BUILDING_KINDS.flatMap((kind) => TYPED_BUILDING_LEVELS.map((lv) => `buildings/${kind}_lv${lv}.png`)),
    ...PROPERTY_KINDS.map((kind) => `buildings/${kind}.png`),
    ...Object.values(FACILITY_FILES).map((name) => `facilities/${name}.png`),
    ...AVATAR_IDS.map((id) => `characters/${id}.png`),
    ...AVATAR_IDS.map((id) => `characters/avatars/${id}.png`),
    "ui/flag.png",
    "ui/dice.png",
  ];
  loading = Promise.all(
    [...new Set(paths)].map(async (path) => {
      const img = await loadImage(pixelAssetUrl(path));
      images.set(path, img);
    }),
  ).then(() => {
    loaded = true;
  });
  return loading;
}

export function pixelAssetsReady(): boolean {
  return loaded;
}

export function getPixelAsset(path: string): SpriteImage | null {
  return images.get(path) ?? null;
}

function isTypedBuildingKind(kind: string | null | undefined): kind is (typeof TYPED_BUILDING_KINDS)[number] {
  return kind === "residential" || kind === "resort" || kind === "nightmarket";
}

export function getBuildingImage(level: number, buildingType?: PropertyKind | string | null): SpriteImage | null {
  const lv = Math.max(0, Math.min(4, Math.floor(level)));
  if (lv === 0) return getPixelAsset("buildings/lv0.png");
  if (isTypedBuildingKind(buildingType)) {
    return getPixelAsset(`buildings/${buildingType}_lv${lv}.png`) ?? getPixelAsset(`buildings/lv${lv}.png`);
  }
  return getPixelAsset(`buildings/lv${lv}.png`);
}

export function getPropertyBadge(kind: PropertyKind | null | undefined): SpriteImage | null {
  if (!kind) return null;
  return getPixelAsset(`buildings/${kind}.png`);
}

export function facilityFileOf(kind: TileKind | string): string | null {
  return FACILITY_FILES[kind] ?? null;
}

export function getFacilityImage(kind: TileKind | string): SpriteImage | null {
  const file = facilityFileOf(kind);
  return file ? getPixelAsset(`facilities/${file}.png`) : null;
}

export function getCharacterImage(id: AvatarId | string): SpriteImage | null {
  return getPixelAsset(`characters/${id}.png`);
}

export function getCharacterAvatarImage(id: AvatarId | string): SpriteImage | null {
  return getPixelAsset(`characters/avatars/${id}.png`);
}

export function getCharacterAvatarUrl(id: AvatarId | string): string {
  return pixelAssetUrl(`characters/avatars/${id}.png`);
}

export function getFlagImage(): SpriteImage | null {
  return getPixelAsset("ui/flag.png");
}

export function getDiceImage(): SpriteImage | null {
  return getPixelAsset("ui/dice.png");
}

export function characterSrc(id: AvatarId | string): string {
  return pixelAssetUrl(`characters/${id}.png`);
}
