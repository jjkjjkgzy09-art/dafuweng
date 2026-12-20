import type { AvatarId } from "../../shared/types";
import { characterSrc } from "../scene/pixel/assets";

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
      src={characterSrc(id)}
      alt=""
      title={title}
      draggable={false}
    />
  );
}
