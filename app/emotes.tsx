/* Chat emote stickers: pixel sprites from public/office/emotes.png (drawn by scripts/make_emotes.py, same order).
   A sticker is sent as a chat message whose whole text is ":e:<name>:", so old clients just show the code. */

export const EMOTES = ["laugh", "cool", "angry", "cry", "shock", "cheeky", "sweat", "sick", "thumbs", "fire", "skull", "crown"];
export const emoteText = (name: string) => `:e:${name}:`;
/** The sticker in a message, if the message is just one sticker. */
export const emoteOf = (text?: string) => {
  const m = text?.match(/^:e:(\w+):$/);
  return m && EMOTES.includes(m[1]) ? m[1] : null;
};

/** Quick chat lines, one tap each. */
export const QUICK = ["Good luck!", "Well played!", "Nice one!", "Oops!", "Thanks!", "So close!", "Hurry up!", "Too easy 🥱", "Have mercy 🙏", "Rematch?"];

export function Emote({ name, size = 32, className = "" }: { name: string; size?: number; className?: string }) {
  const i = EMOTES.indexOf(name);
  return (
    <span
      role="img"
      aria-label={name}
      className={`inline-block shrink-0 ${className}`}
      style={{
        width: size,
        height: size,
        backgroundImage: "url(/office/emotes.png)",
        backgroundSize: `${EMOTES.length * size}px ${size}px`,
        backgroundPosition: `${-i * size}px 0`,
        imageRendering: "pixelated",
      }}
    />
  );
}
