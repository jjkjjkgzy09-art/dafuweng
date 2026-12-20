export const NICKNAME_MAX_LEN = 12;

/** Playful Monopoly-themed Chinese nicknames. Keep each entry within NICKNAME_MAX_LEN. */
export const NICKNAME_POOL = [
  "暴富小能手",
  "招财进宝",
  "收租大户",
  "地产大亨",
  "股海锦鲤",
  "躺赢富婆",
  "满仓梭哈",
  "快乐包租公",
  "夜市霸主",
  "高铁狂人",
  "钞能力玩家",
  "一夜暴富",
  "金币收割机",
  "过路费刺客",
  "空手套白狼",
  "稳赚不赔",
  "财神爷本爷",
  "金库管理员",
  "楼市狙击手",
  "彩票锦鲤王",
  "银行VIP",
  "利息收割者",
  "破产边缘人",
  "咸鱼翻身中",
  "今天也要买地",
  "全图插旗",
  "租金永动机",
  "现金奶牛",
  "黄金周旅客",
  "夜市暴击王",
  "杠杆冲浪手",
  "抄底小能手",
  "分红收租婆",
  "地契收藏家",
  "起点打卡王",
  "黑市常客",
  "奇遇欧皇",
  "商业鬼才",
  "补贴收割机",
  "退税小锦鲤",
  "包租婆本婆",
  "首富预备役",
  "现金流战士",
  "垄断进行时",
  "豪宅开发商",
  "夜市摊主",
  "高铁列车长",
  "股市冲浪鸭",
  "红包收割机",
  "金元宝本宝",
] as const;

export const BOT_NICKNAMES = ["团子酱", "喵掌柜", "狐小闹", "柴柴总", "兔斯基", "龙小宝"] as const;

export function sanitizeNickname(name: string): string {
  const n = String(name ?? "").trim().slice(0, NICKNAME_MAX_LEN);
  return n || "无名富翁";
}

export function nicknameKey(name: string): string {
  return sanitizeNickname(name).toLocaleLowerCase("zh-CN");
}

export function nicknamesEqual(a: string, b: string): boolean {
  return nicknameKey(a) === nicknameKey(b);
}

export function duplicateNicknameError(name: string): string {
  return `昵称「${sanitizeNickname(name)}」已被房间内其他玩家使用，请换一个或点随机昵称`;
}

export function takenNicknameKeys(names: Iterable<string>): Set<string> {
  const taken = new Set<string>();
  for (const name of names) taken.add(nicknameKey(name));
  return taken;
}

export function isNicknameTaken(name: string, taken: Iterable<string>, except?: string): boolean {
  const key = nicknameKey(name);
  const skip = except ? nicknameKey(except) : "";
  for (const item of taken) {
    const other = nicknameKey(item);
    if (other === key && other !== skip) return true;
  }
  return false;
}

export function pickRandomNickname(current: string, takenNames: Iterable<string> = []): string {
  const currentKey = nicknameKey(current || "");
  const taken = takenNicknameKeys(takenNames);
  taken.add(currentKey);
  const available = NICKNAME_POOL.filter((name) => !taken.has(nicknameKey(name)));
  if (available.length) {
    return available[Math.floor(Math.random() * available.length)]!;
  }
  for (let i = 2; i < 1000; i++) {
    const suffix = String(i);
    const base = (NICKNAME_POOL[Math.floor(Math.random() * NICKNAME_POOL.length)] ?? "暴富玩家").slice(
      0,
      Math.max(1, NICKNAME_MAX_LEN - suffix.length),
    );
    const candidate = `${base}${suffix}`.slice(0, NICKNAME_MAX_LEN);
    if (!taken.has(nicknameKey(candidate)) && nicknameKey(candidate) !== currentKey) return candidate;
  }
  return `富翁${Date.now().toString(36).slice(-4)}`.slice(0, NICKNAME_MAX_LEN);
}

export function pickUniqueNickname(preferred: string, takenNames: Iterable<string>): string {
  const clean = sanitizeNickname(preferred);
  if (!isNicknameTaken(clean, takenNames)) return clean;
  return pickRandomNickname(clean, takenNames);
}
