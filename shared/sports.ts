export type SportsSide = "A" | "B";

export interface SportsRivalry {
  id: string;
  teamA: string;
  teamB: string;
  sport: "football" | "basketball";
}

export const SPORTS_RIVALRIES: SportsRivalry[] = [
  { id: "elclasico", teamA: "皇家马德里", teamB: "巴塞罗那", sport: "football" },
  { id: "mancity-arsenal", teamA: "曼城", teamB: "阿森纳", sport: "football" },
  { id: "liverpool-manutd", teamA: "利物浦", teamB: "曼联", sport: "football" },
  { id: "bayern-dortmund", teamA: "拜仁慕尼黑", teamB: "多特蒙德", sport: "football" },
  { id: "lakers-warriors", teamA: "湖人", teamB: "勇士", sport: "basketball" },
  { id: "celtics-nuggets", teamA: "凯尔特人", teamB: "掘金", sport: "basketball" },
  { id: "argentina-france", teamA: "阿根廷", teamB: "法国", sport: "football" },
  { id: "brazil-germany", teamA: "巴西", teamB: "德国", sport: "football" },
  { id: "milan-inter", teamA: "AC米兰", teamB: "国际米兰", sport: "football" },
  { id: "psg-chelsea", teamA: "巴黎圣日耳曼", teamB: "切尔西", sport: "football" },
  { id: "china-japan", teamA: "中国队", teamB: "日本队", sport: "football" },
  { id: "heat-knicks", teamA: "热火", teamB: "尼克斯", sport: "basketball" },
];

export function pickSportsRivalry(rng: () => number = Math.random): SportsRivalry {
  return SPORTS_RIVALRIES[Math.floor(rng() * SPORTS_RIVALRIES.length)]!;
}

export function sportsMatchScore(sport: SportsRivalry["sport"], winner: SportsSide, rng: () => number = Math.random): string {
  if (sport === "basketball") {
    const loser = 92 + Math.floor(rng() * 18);
    const margin = 2 + Math.floor(rng() * 16);
    const win = loser + margin;
    return winner === "A" ? `${win}-${loser}` : `${loser}-${win}`;
  }
  const loser = Math.floor(rng() * 3);
  const margin = 1 + Math.floor(rng() * 3);
  const win = loser + margin;
  return winner === "A" ? `${win}-${loser}` : `${loser}-${win}`;
}

export function sportsEligiblePlayers<T extends { id: string; bankrupt: boolean }>(players: T[]): T[] {
  return players.filter((p) => !p.bankrupt);
}
