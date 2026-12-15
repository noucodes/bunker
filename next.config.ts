import type { NextConfig } from "next";

// Dev server blocks its JS for non-localhost origins; allow LAN machines (192.168.x.x).
// Only affects `next dev`; `next start` has no such check.
const config: NextConfig = { allowedDevOrigins: ["192.168.*.*"] };
export default config;
