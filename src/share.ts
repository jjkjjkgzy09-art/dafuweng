export function inviteUrl(roomCode?: string) {
  const base = `${location.origin}${location.pathname}`;
  return roomCode ? `${base}?room=${roomCode}` : base;
}

export function wechatInviteText(roomCode?: string) {
  const url = inviteUrl(roomCode);
  if (roomCode) {
    return `🐼 来玩《暴富还是破产：中国大富翁 3D》！\n房间码：${roomCode}\n微信里点开就能进：${url}\n六人局，暴富还是破产一夜之间～`;
  }
  return `🐼 来玩《暴富还是破产：中国大富翁 3D》！\n微信里点开就能玩：${url}\n叫上朋友，六人局马上开！`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // WeChat WebView often blocks the async clipboard API.
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "true");
  area.style.position = "fixed";
  area.style.top = "0";
  area.style.left = "-9999px";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.focus();
  area.select();
  area.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}
