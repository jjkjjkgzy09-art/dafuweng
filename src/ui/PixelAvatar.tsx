import type { AvatarId } from "../../shared/types";
import { getCharacterAvatarUrl } from "../scene/pixel/assets";

export function PixelAvatar({
  id,
  className,
  title,
}: {
  id: AvatarId | string;
  className?: string;
  title?: string;
}) {
  return (
    <img
      className={`pixel-avatar ${className ?? ""}`}
      src={getCharacterAvatarUrl(id)}
      alt=""
      title={title}
      draggable={false}
    />
  );
}
