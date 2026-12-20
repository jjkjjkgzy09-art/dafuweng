import type { AvatarId, TileKind } from "../../../shared/types";
import { getCharacterAvatarImage, getCharacterImage, getFacilityImage } from "./assets";
import { rasterSprite } from "./pixels";

const OUT = "#3b2414";

const CHAR_PAL: Record<string, string> = {
  k: OUT,
  w: "#fff8ee",
  W: "#ffffff",
  n: "#2b2118",
  e: "#1a120c",
  p: "#f4a6b8",
  g: "#7dce6a",
  G: "#3d8c3a",
  o: "#f0a04a",
  O: "#d4782a",
  y: "#f6d36a",
  r: "#e85d4c",
  b: "#6eb6e8",
  c: "#f3c98a",
  C: "#c9843a",
  f: "#f08a3a",
  F: "#c45c1a",
  m: "#ffe8c8",
  d: "#5a3a22",
  s: "#f7d7c4",
  t: "#8fd4a0",
  u: "#4aa36a",
};

const PANDA = [
  "................",
  "...kk......kk...",
  "..kwwk....kwwk..",
  ".kwwwwkkkkwwwwk.",
  ".kwwkkwwwwkkwwk.",
  "kwwkewwwwwwkewwk",
  "kwwwwwwppwwwwwwk",
  "kwwwwwkppkwwwwwk",
  ".kwwwwwwwwwwwwk.",
  "..kwwwwwwwwwwk..",
  "...kkwwwwwwkk...",
  "..kwwwwwwwwwwk..",
  ".kwwkwwwwwwkwwk.",
  ".kwwkwwwwwwkwwk.",
  "..kk.kkkkkk.kk..",
  "................",
];

const CAT = [
  "................",
  "..kk........kk..",
  ".kook......kook.",
  ".koookkkkkkoook.",
  "kooooooooooooo k".replace(" ", "o"),
  "kooeoooooooeoook",
  "koooooyyoooooo k".replace(" ", "o"),
  "kooooookkkkooo k".replace(" ", "o"),
  ".kooooooooooook.",
  "..kooooooooook..",
  "...kkoooooookk..",
  "..koooooooooook.",
  ".kookooooookook.",
  ".kookooooookook.",
  "..kk.kkkkkk.kk..",
  "................",
];

const FOX = [
  "................",
  "..kk........kk..",
  ".kffk......kffk.",
  ".kfffkkkkkkfffk.",
  "kfffffffffffffk.",
  "kffefffffffeffk.",
  "kfffffmmmfffffk.",
  "kfffffkmmkffffk.",
  ".kffffmmmmffffk.",
  "..kffffffffffk..",
  "...kkffffffkk...",
  "..kffffffffffk..",
  ".kffkffffffkffk.",
  ".kffkffffffkffk.",
  "..kk.kkkkkk.kk..",
  "................",
];

const SHIBA = [
  "................",
  "..kk........kk..",
  ".kcck......kcck.",
  ".kccckkkkkkccck.",
  "kccccccccccccck.",
  "kccecccccccceck.",
  "kcccccmmmccccck.",
  "kccccckmmkcccck.",
  ".kccccmmmmcccck.",
  "..kcccccccccck..",
  "...kkcccccckk...",
  "..kcccccccccck..",
  ".kcckcccccckcck.",
  ".kcckcccccckcck.",
  "..kk.kkkkkk.kk..",
  "................",
];

const RABBIT = [
  "....kk....kk....",
  "...kppk..kppk...",
  "...kppk..kppk...",
  "...kwwk..kwwk...",
  "..kwwwwkkwwwwk..",
  ".kwwwwwwwwwwwwk.",
  "kwwkewwwwwwkewwk",
  "kwwwwwppppwwwwwk",
  "kwwwwwkppkwwwwwk",
  ".kwwwwwwwwwwwwk.",
  "..kwwwwwwwwwwk..",
  "...kkwwwwwwkk...",
  "..kwwwwwwwwwwk..",
  ".kwwkwwwwwwkwwk.",
  "..kk.kkkkkk.kk..",
  "................",
];

const DINO = [
  "................",
  "......kkkk......",
  ".....kuuuuk.....",
  "....kuuuuuuk.kk.",
  "...kuuuuuuuukutk",
  "..kuueuuuuueuuk.",
  "..kuuuuyyyuuuuk.",
  "..kuuuukykkuuuk.",
  "...kuuuuuuuuuk..",
  "....kkuuuuukk...",
  "...kuuuuuuuuuk..",
  "..kuukuuuuukuuk.",
  "..kuukuuuuukuuk.",
  "...kk.kkkkkk.kk.",
  "................",
  "................",
];

const AVATAR_ROWS: Record<AvatarId, string[]> = {
  panda: PANDA,
  cat: CAT,
  fox: FOX,
  shiba: SHIBA,
  rabbit: RABBIT,
  dino: DINO,
};

function icon(rows: string[], pal: Record<string, string>) {
  return rasterSprite(rows, { k: OUT, ...pal }, 1);
}

const ICONS: Record<string, HTMLCanvasElement> = {};

function ensureIcons() {
  if (ICONS.start) return;
  ICONS.start = icon(
    [
      "................",
      "....kkkkkkkk....",
      "...krrrrrrrrk...",
      "..krrwwwwwwrrk..",
      ".krrwwkkkkwwrrk.",
      ".krwwk....kwwrk.",
      ".krwwk.kk.kwwrk.",
      ".krwwk.kk.kwwrk.",
      ".krwwk....kwwrk.",
      ".krrwwkkkkwwrrk.",
      "..krrwwwwwwrrk..",
      "...krrrrrrrrk...",
      "....kkkkkkkk....",
      "......k..k......",
      ".....kk..kk.....",
      "................",
    ],
    { r: "#e85d4c", w: "#fff4d6" },
  );
  ICONS.chance = icon(
    [
      "................",
      "....kkkkkkkk....",
      "...kyyyyyyyyk...",
      "..kyywwwwwwyyk..",
      ".kyywkkkkkkwyyk.",
      ".kywwk....kwwyk.",
      ".kywwk.kk.kwwyk.",
      ".kywwk.k..kwwyk.",
      ".kywwk....kwwyk.",
      ".kyywwk..kwwyyk.",
      "..kyywwwwwwyyk..",
      "...kyyyyyyyyk...",
      "....kkkkkkkk....",
      "................",
      "................",
      "................",
    ],
    { y: "#f0c14a", w: "#fff8e0" },
  );
  ICONS.sports = icon(
    [
      "................",
      "....kkkkkkkk....",
      "...kwwwwwwwwk...",
      "..kwwkwwwwkwwk..",
      ".kwwwwkkkkwwwwk.",
      ".kwkwwkwwkwwkwk.",
      ".kwwwwkkkkwwwwk.",
      ".kwkwwkwwkwwkwk.",
      ".kwwwwkkkkwwwwk.",
      "..kwwkwwwwkwwk..",
      "...kwwwwwwwwk...",
      "....kkkkkkkk....",
      "................",
      "................",
      "................",
      "................",
    ],
    { w: "#f4f1ea" },
  );
  ICONS.stock = icon(
    [
      "................",
      "..kkkkkkkkkkkk..",
      ".krrrrrrrrrrrrk.",
      ".krwwwwwwwwwwrk.",
      ".krwkkkkkkkwwrk.",
      ".krwk.....kwwrk.",
      ".krwk.kk..kwwrk.",
      ".krwk.k.k.kwwrk.",
      ".krwk.k..kkwwrk.",
      ".krwkkkkkkkwwrk.",
      ".krwwwwwwwwwwrk.",
      ".krrrrrrrrrrrrk.",
      "..kkkkkkkkkkkk..",
      "................",
      "................",
      "................",
    ],
    { r: "#d64545", w: "#fff4d6" },
  );
  ICONS.lottery = icon(
    [
      "................",
      "....kkkkkkkk....",
      "...kyyyyyyyyk...",
      "..kyywwwwwwyyk..",
      ".kyywkkkkkkwyyk.",
      ".kywwk.yy.kwwyk.",
      ".kywwkyyyywkwwyk",
      ".kywwk.yy.kwwyk.",
      ".kyywwkkkkwwyyk.",
      "..kyywwwwwwyyk..",
      "...kyykkkkyyk...",
      "....kk....kk....",
      "................",
      "................",
      "................",
      "................",
    ],
    { y: "#f0b429", w: "#fff6d0" },
  );
  ICONS.market = icon(
    [
      "................",
      "...kkkkkkkkkk...",
      "..kddddddddddk..",
      ".kdwwwwwwwwwwdk.",
      ".kdwkkkkkkkkwdk.",
      ".kdwk.rr.rr.kdk.",
      ".kdwk.......kdk.",
      ".kdwwwwwwwwwwdk.",
      ".kdwwkkkkkkwwdk.",
      ".kdwwk....kwwdk.",
      ".kddddddddddddk.",
      "..kkkkkkkkkkkk..",
      "................",
      "................",
      "................",
      "................",
    ],
    { d: "#5a4636", w: "#efe0c4", r: "#c44536" },
  );
  ICONS.tax = icon(
    [
      "................",
      "....kkkkkkkk....",
      "...krrrrrrrrk...",
      "..krrwwwwwwrrk..",
      ".krrwkkkkkkwwrk.",
      ".krwwk.rr.kwwrk.",
      ".krwwkrrrrkwwrk.",
      ".krwwk.rr.kwwrk.",
      ".krrwkkkkkkwwrk.",
      "..krrwwwwwwrrk..",
      "...krrrrrrrrk...",
      "....kkkkkkkk....",
      "................",
      "................",
      "................",
      "................",
    ],
    { r: "#c44536", w: "#fff1d6" },
  );
  ICONS.hospital = icon(
    [
      "................",
      "....kkkkkkkk....",
      "...kwwwwwwwwk...",
      "..kwwrrrrrrwwk..",
      ".kwwrrwwwwrrwwk.",
      ".kwwww.rr.wwwwk.",
      ".kwwwwrrrrwwwwk.",
      ".kwwww.rr.wwwwk.",
      ".kwwrrwwwwrrwwk.",
      "..kwwrrrrrrwwk..",
      "...kwwwwwwwwk...",
      "....kkkkkkkk....",
      "................",
      "................",
      "................",
      "................",
    ],
    { r: "#e85d4c", w: "#fff8ee" },
  );
  ICONS.jail = icon(
    [
      "................",
      "..kkkkkkkkkkkk..",
      ".kwwkwwkwwkwwkk.",
      ".kwwkwwkwwkwwkk.",
      ".kwwkwwkwwkwwkk.",
      ".kwwkwwkwwkwwkk.",
      ".kwwkwwkwwkwwkk.",
      ".kwwkwwkwwkwwkk.",
      ".kwwkwwkwwkwwkk.",
      ".kwwkwwkwwkwwkk.",
      ".kwwkwwkwwkwwkk.",
      "..kkkkkkkkkkkk..",
      "................",
      "................",
      "................",
      "................",
    ],
    { w: "#c5c0b4" },
  );
  ICONS.rest = icon(
    [
      "................",
      "....kkkkkkkk....",
      "...kbbbbbbbbk...",
      "..kbbwwwwwwbbk..",
      ".kbbwkkkkkkwwbk.",
      ".kbwwk.bb.kwwbk.",
      ".kbwwkbbbbkwwbk.",
      ".kbwwk.bb.kwwbk.",
      ".kbbwkkkkkkwwbk.",
      "..kbbwwwwwwbbk..",
      "...kbbkkkkbbk...",
      "....kk....kk....",
      "................",
      "................",
      "................",
      "................",
    ],
    { b: "#2f9e8a", w: "#e8fff6" },
  );
  ICONS.rail = icon(
    [
      "................",
      "...kkkkkkkkkk...",
      "..kppppppppppk..",
      ".kppwwwwwwwwppk.",
      ".kpwwkkkkkkwwpk.",
      ".kpwwk.ww.kwwpk.",
      ".kpwwkwwwwkwwpk.",
      ".kppwwwwwwwwppk.",
      ".kppkkkkkkkkppk.",
      "..kppk....kppk..",
      "...kk......kk...",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { p: "#7b5ea7", w: "#f3e9ff" },
  );
  ICONS.swan = icon(
    [
      "................",
      "......kkkk......",
      ".....kyyyyk.....",
      "....kyyyyyyk....",
      "...kyykyykyyk...",
      "..kyyyyyyyyyyk..",
      ".kyyyyyyyyyyyyk.",
      "kyyyyyyyyyyyyyyk",
      ".kkyyyyyyyyyykk.",
      "...kkyyyyyykk...",
      ".....kkkkkk.....",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { y: "#f6d36a" },
  );
  ICONS.roadblock = icon(
    [
      "................",
      "................",
      "..kkkkkkkkkkkk..",
      ".krrwwrrwwrrwwk.",
      ".kwwrrwwrrwwrrk.",
      "..kkkkkkkkkkkk..",
      "...k........k...",
      "...k........k...",
      "...k........k...",
      "..kkk......kkk..",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { r: "#e85d4c", w: "#fff8ee" },
  );
  ICONS.bomb = icon(
    [
      "................",
      ".........kk.....",
      "........kyk.....",
      ".......kyk......",
      ".....kkkkk......",
      "....knnnnnk.....",
      "...knnnnnnnk....",
      "...knnwnnwnnk...",
      "...knnnnnnnk....",
      "....knnnnnk.....",
      ".....kkkkk......",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { n: "#2b2b2b", w: "#f0c14a", y: "#f0c14a" },
  );
  ICONS.tree = icon(
    [
      "......kkkk......",
      "....kkggggkk....",
      "...kggGgggGgk...",
      "..kggggGgggggk..",
      ".kggGgggggGgggk.",
      ".kgggggGggggggk.",
      "..kggGggggGggk..",
      "...kkggggggkk...",
      ".....kkddkk.....",
      "......kddk......",
      "......kddk......",
      ".....kkddkk.....",
      "................",
      "................",
      "................",
      "................",
    ],
    { g: "#5aaa45", G: "#3d8c3a", d: "#8a5a32" },
  );
  ICONS.pine = icon(
    [
      ".......kk.......",
      "......kGGk......",
      ".....kGGGGk.....",
      "....kGGggGGk....",
      "...kGGggggGGk...",
      "..kGGggGGggGGk..",
      ".kGGggggggggGGk.",
      "..kkGGggggGGkk..",
      "....kGggggGk....",
      ".....kkddkk.....",
      "......kddk......",
      "......kddk......",
      "................",
      "................",
      "................",
      "................",
    ],
    { g: "#4f9a4a", G: "#2f6e38", d: "#7a4e2a" },
  );
  ICONS.peach = icon(
    [
      "......kkkk......",
      "....kkppppkk....",
      "...kppPppPppk...",
      "..kppppppppppk..",
      ".kppPppwwppPppk.",
      ".kppppppppppppk.",
      "..kppPppppPppk..",
      "...kkppppppkk...",
      ".....kkddkk.....",
      "......kddk......",
      "......kddk......",
      ".....kkddkk.....",
      "................",
      "................",
      "................",
      "................",
    ],
    { p: "#f4a0b5", P: "#e07890", w: "#ffe0ea", d: "#8a5a32" },
  );
  ICONS.bamboo = icon(
    [
      "....k..k...k....",
      "...kgk.kgk.kgk..",
      "...kgk.kgk.kgk..",
      "..kGgk.kGk.kGk..",
      "...kgk.kgk.kgk..",
      "...kgk.kgk.kgk..",
      "..kGgk.kGk.kGk..",
      "...kgk.kgk.kgk..",
      "...kgk.kgk.kgk..",
      "..kGgk.kGk.kGk..",
      "...kgk.kgk.kgk..",
      "...kkk.kkk.kkk..",
      "................",
      "................",
      "................",
      "................",
    ],
    { g: "#6fbf55", G: "#3d8c3a" },
  );
  ICONS.lantern = icon(
    [
      ".......kk.......",
      "......kddk......",
      ".....kkrrkk.....",
      "....krrrrrrk....",
      "....kryyyyrrk...",
      "....krryyyrrk...",
      "....krrrrrrk....",
      ".....kkrrkk.....",
      "......krrk......",
      ".......kk.......",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { r: "#e23b3b", y: "#f6d36a", d: "#8a5a32" },
  );
  ICONS.stonelantern = icon(
    [
      "......kkkk......",
      ".....kssssk.....",
      "....kksssskk....",
      "....kswwwwsk....",
      "....kswyywsk....",
      "....kswwwwsk....",
      ".....kssssk.....",
      "......kssk......",
      ".....kksskk.....",
      "....kssssssk....",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { s: "#9a9488", w: "#efe6d2", y: "#f6d36a" },
  );
  ICONS.pagoda = icon(
    [
      ".......kk.......",
      "......kyyk......",
      ".....kkrrkk.....",
      "....krrrrrrk....",
      "...kkkkkkkkkk...",
      "....kwwwwwwk....",
      "...kkrrrrrrkk...",
      "..krrrrrrrrrrk..",
      ".kkkkkkkkkkkkkk.",
      "...kwwwwwwwwk...",
      "..kkrrrrrrrrkk..",
      ".krrrrrrrrrrrrk.",
      "kkkkkkkkkkkkkkkk",
      "..kwwk....kwwk..",
      "..kwwk.kk.kwwk..",
      "..kkkk.kk.kkkk..",
    ],
    { r: "#c44536", y: "#f6d36a", w: "#f3e0b8" },
  );
  ICONS.stall = icon(
    [
      "................",
      "..kkkkkkkkkkkk..",
      ".krrwwrrwwrrwwk.",
      ".kwwrrwwrrwwrrk.",
      "..kkkkkkkkkkkk..",
      "..kddddddddddk..",
      "..kdwwwwwwwwdk..",
      "..kdwoooooowdk..",
      "..kdwwwwwwwwdk..",
      "..kddddddddddk..",
      "..kk........kk..",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { r: "#e23b3b", w: "#fff4d6", d: "#8a5a32", o: "#f0a04a" },
  );
  ICONS.milktea = icon(
    [
      "................",
      "..kkkkkkkkkkkk..",
      ".kppwwppwwppwwk.",
      ".kwwppwwppwwppk.",
      "..kkkkkkkkkkkk..",
      "..kddddddddddk..",
      "..kdwwwwwwwwdk..",
      "..kdwwbccbwwdk..",
      "..kdwwbccbwwdk..",
      "..kddddddddddk..",
      "..kk........kk..",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { p: "#e89ab0", w: "#fff4d6", d: "#8a5a32", b: "#f3e0b8", c: "#c9843a" },
  );
  ICONS.bridge = icon(
    [
      "................",
      "................",
      "....kkkkkkkk....",
      "...kddddddddk...",
      "..kdwwwwwwwwdk..",
      ".kdwwwwwwwwwwdk.",
      "kdwwwwwwwwwwwwdk",
      "kddddddddddddddk",
      ".k.k........k.k.",
      ".k.k........k.k.",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { d: "#8a5a32", w: "#c9a06a" },
  );
  ICONS.duck = icon(
    [
      "................",
      "................",
      "......kkk.......",
      ".....kyyyk......",
      "....kyyekyk.....",
      "...kyyyyyyk.....",
      "..kyyyyyyyyk....",
      ".kyyyyyyyyyyk...",
      "..kkyyyyyykk....",
      "....kkkkkk......",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { y: "#f0c14a", e: "#1a120c" },
  );
  ICONS.koi = icon(
    [
      "................",
      "................",
      "................",
      "....kkkk........",
      "...krrwwrk......",
      "..krrwwwwrk.kk..",
      ".krrwwwwwwrkkok.",
      "..krrwwwwrk.kk..",
      "...krrwwrk......",
      "....kkkk........",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { r: "#e85d4c", w: "#fff4d6", o: "#f0a04a" },
  );
  ICONS.lily = icon(
    [
      "................",
      "................",
      "....kkkkkk......",
      "...kggGgggk.....",
      "..kggggGgggk....",
      "..kgGggpgggk....",
      "...kgggggk......",
      "....kkkkk.......",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { g: "#5aaa45", G: "#3d8c3a", p: "#f4a0b5" },
  );
  ICONS.flower = icon(
    [
      "................",
      "................",
      "......kk........",
      ".....kppk.......",
      "....kpyypk......",
      ".....kppk.......",
      "......kgk.......",
      "......kgk.......",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { p: "#f4a0b5", y: "#f6d36a", g: "#3d8c3a" },
  );
  ICONS.wheat = icon(
    [
      "................",
      "....k.k.k.k.....",
      "...kykykykyk....",
      "....kykykyk.....",
      ".....kykyk......",
      "......kgk.......",
      "......kgk.......",
      "......kgk.......",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { y: "#e0b84a", g: "#6fbf55" },
  );
  ICONS.tea = icon(
    [
      "................",
      "................",
      "....kkkkkk......",
      "...kggGgggk.....",
      "..kggggGgggk....",
      "...kgggggk......",
      "....kkkkk.......",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { g: "#4f9a4a", G: "#2f6e38" },
  );
  ICONS.cloud = icon(
    [
      "................",
      "................",
      ".....kkkkk......",
      "...kkwwwwwkk....",
      "..kwwwwwwwwwk...",
      ".kwwwwwwwwwwwk..",
      ".kwwwwwwwwwwwk..",
      "..kkkkkkkkkkk...",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { w: "#fffaf0" },
  );
  ICONS.flag = icon(
    [
      "k...............",
      "krrrrrk.........",
      "krrrrrrk........",
      "krrrrrk.........",
      "k...............",
      "k...............",
      "k...............",
      "k...............",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
      "................",
    ],
    { r: "#e85d4c" },
  );
}

const avatarCache = new Map<AvatarId, HTMLCanvasElement>();

export function getAvatarSprite(id: AvatarId): HTMLCanvasElement | HTMLImageElement {
  const png = getCharacterImage(id);
  if (png) return png;
  const hit = avatarCache.get(id);
  if (hit) return hit;
  const sprite = rasterSprite(AVATAR_ROWS[id], CHAR_PAL, 4);
  avatarCache.set(id, sprite);
  return sprite;
}

export function getAvatarPortraitSprite(id: AvatarId): HTMLCanvasElement | HTMLImageElement {
  const png = getCharacterAvatarImage(id);
  if (png) return png;
  return getAvatarSprite(id);
}

export function getIcon(name: string): HTMLCanvasElement | HTMLImageElement {
  const png = getFacilityImage(name);
  if (png) return png;
  ensureIcons();
  return ICONS[name] ?? ICONS.chance!;
}

export function specialIconName(kind: TileKind): string {
  if (kind === "city") return "chance";
  if (kind === "rest") return "parking";
  if (kind === "market") return "blackmarket";
  if (kind === "swan") return "event";
  if (kind === "commerce") return "chance";
  return kind;
}

export function tintFlag(color: string): HTMLCanvasElement {
  const base = getIcon("flag");
  const { canvas, ctx } = (() => {
    const c = document.createElement("canvas");
    c.width = base.width;
    c.height = base.height;
    const x = c.getContext("2d")!;
    x.imageSmoothingEnabled = false;
    return { canvas: c, ctx: x };
  })();
  ctx.drawImage(base, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = OUT;
  ctx.fillRect(0, 0, 1, 8);
  return canvas;
}
