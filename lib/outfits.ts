// Office character options, shared by the server (validation) and the client (picker + rendering).
export const CHARACTERS = ["adam", "alex", "amelia", "bob"];
export const PETS = ["none", "cat", "dog", "bunny", "duck", "frog"]; // sprites: scripts/make_fun.py
export const HATS = ["none", "santa", "beanie", "cap", "antlers", "crown"];
/** "" = keep the character's original colour */
export const COLORS: Record<string, string> = {
  original: "",
  red: "#c8373c",
  green: "#2f8f5b",
  navy: "#2c3e66",
  sky: "#5b9bd5",
  white: "#ebe6da",
  black: "#2b2b33",
  gold: "#d9a520",
  pink: "#dc77a2",
  brown: "#8b5a2b",
  grey: "#8a8f98",
  purple: "#7b5bb5",
  orange: "#e07b39",
  teal: "#2a9d9a",
};
/** Hair and skin use the same mask recolouring ("" = the character's own). */
export const HAIR: Record<string, string> = {
  original: "",
  black: "#3a3540",
  brown: "#7a5236",
  auburn: "#a0472e",
  blonde: "#e2c06a",
  silver: "#c9c9d3",
  pink: "#e58fb5",
  blue: "#5b86d6",
  green: "#5aa56a",
};
export const SKIN: Record<string, string> = {
  original: "",
  fair: "#ffd9c2",
  light: "#f2c4a0",
  tan: "#d9a27a",
  brown: "#a8714f",
  deep: "#6e4632",
};
export type Outfit = { hat: string; shirt: string; pants: string; shoes: string; hair: string; skin: string };
export const DEFAULT_OUTFIT: Outfit = { hat: "none", shirt: "original", pants: "original", shoes: "original", hair: "original", skin: "original" };

/** Keep only known values; anything else falls back to the default. */
export function cleanOutfit(v: unknown): Outfit {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const pick = (k: keyof Outfit, ok: string[]) => (ok.includes(String(o[k])) ? String(o[k]) : DEFAULT_OUTFIT[k]);
  const colors = Object.keys(COLORS);
  return {
    hat: pick("hat", HATS),
    shirt: pick("shirt", colors),
    pants: pick("pants", colors),
    shoes: pick("shoes", colors),
    hair: pick("hair", Object.keys(HAIR)),
    skin: pick("skin", Object.keys(SKIN)),
  };
}
