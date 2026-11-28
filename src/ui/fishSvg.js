// Finely detailed Hyrule Compendium Fish Illustrations (rich gradients, overlapping scales,
// gill arches, striated fin rays, ink cel-outlines & glossy eye catchlights).

import { hexToCss } from "../utils/utils.js";

let uid = 0;

export function fishSVG(look, extraClass = "") {
  const id = `f${++uid}`;
  const body = hexToCss(look.colorA);
  const accent = hexToCss(look.colorB);
  const fins = hexToCss(look.finColor);
  const shape = look.shape || "standard";
  const glowStyle = look.glow ? `filter: drop-shadow(0 0 8px ${body});` : "";

  let bodyPath = "M7 40 C20 15, 52 13, 73 32 L94 17 L87 40 L94 63 L73 48 C52 67, 20 65, 7 40 Z";
  let dorsalPath = `M33 25 Q47 ${look.tallDorsal ? 2 : 9} 62 24 L56 27 Q45 22 33 25 Z`;
  let ventralPath = "M40 56 Q50 71 60 55 Z";
  let pecPath = "M30 43 Q42 39 48 51 Q37 54 30 43 Z";
  let eyeX = 22;
  let eyeY = 35;

  if (shape === "round") {
    bodyPath = "M10 40 C12 14, 62 12, 74 34 L94 22 L88 40 L94 58 L74 46 C62 68, 12 66, 10 40 Z";
    dorsalPath = "M36 17 Q50 4 64 20 Z";
    ventralPath = "M38 63 Q50 74 62 60 Z";
    eyeX = 24;
    eyeY = 34;
  } else if (shape === "ray") {
    bodyPath = "M12 40 Q34 8 56 12 Q66 26 75 40 Q66 54 56 68 Q34 72 12 40 Z";
    dorsalPath = "M72 40 Q86 43 97 35 L96 38 Q86 45 72 42 Z";
    ventralPath = "";
    pecPath = "M28 40 Q42 26 54 27 Q58 34 62 40 Q58 46 54 53 Q42 54 28 40 Z";
    eyeX = 26;
    eyeY = 34;
  } else if (shape === "long") {
    bodyPath = "M5 40 C16 26, 38 29, 57 35 C74 40, 86 30, 96 38 C87 49, 71 51, 52 46 C34 42, 16 52, 5 40 Z";
    dorsalPath = `M24 31 Q52 ${look.tallDorsal ? 12 : 21} 84 32 L78 36 L24 35 Z`;
    ventralPath = "M36 47 Q62 57 86 46 L76 44 Z";
    pecPath = "M22 43 Q30 41 34 49 Q26 50 22 43 Z";
    eyeX = 15;
    eyeY = 37;
  } else if (shape === "flat") {
    bodyPath = "M8 40 C14 19, 62 17, 75 34 L95 23 L89 40 L95 57 L75 46 C62 63, 14 61, 8 40 Z";
    dorsalPath = "M22 24 Q50 10 75 28 Z";
    ventralPath = "M22 56 Q50 70 75 52 Z";
    eyeX = 20;
    eyeY = 33;
  } else if (shape === "billed") {
    bodyPath = "M3 39 L20 35 C32 21, 56 21, 76 34 L96 15 L89 39 L96 63 L76 44 C56 57, 32 57, 20 42 Z";
    dorsalPath = `M35 27 L46 ${look.tallDorsal ? 4 : 14} L69 29 Z`;
    ventralPath = "M46 52 L56 67 L64 51 Z";
    eyeX = 29;
    eyeY = 35;
  } else if (shape === "slim") {
    bodyPath = "M7 40 C21 21, 54 20, 75 34 L95 19 L88 40 L95 61 L75 46 C54 60, 21 59, 7 40 Z";
    dorsalPath = `M35 27 L48 ${look.tallDorsal ? 6 : 14} L62 27 Z`;
    ventralPath = "M44 52 L53 66 L61 51 Z";
    eyeX = 21;
    eyeY = 36;
  }

  const whiskers = look.whiskers
    ? `<path stroke="${fins}" stroke-width="2" fill="none" stroke-linecap="round" d="M13 43 Q7 48 3 46 M15 45 Q9 54 5 53" />`
    : "";

  return `
  <svg class="fish-svg shape-${shape} ${extraClass}" style="${glowStyle}" viewBox="0 0 100 80" aria-hidden="true">
    <defs>
      <linearGradient id="${id}-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${fins}" />
        <stop offset="32%" stop-color="${body}" />
        <stop offset="76%" stop-color="${accent}" />
        <stop offset="100%" stop-color="#fffdf5" />
      </linearGradient>
      <linearGradient id="${id}-fin" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${accent}" stop-opacity="0.92" />
        <stop offset="100%" stop-color="${fins}" />
      </linearGradient>
      <pattern id="${id}-sc" width="8" height="8" patternUnits="userSpaceOnUse">
        <path d="M0 4 Q4 0 8 4 Q4 8 0 4" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="0.8" />
      </pattern>
      <clipPath id="${id}-clip"><path d="${bodyPath}" /></clipPath>
    </defs>

    <!-- Dorsal & Ventral Fins with fine rays -->
    <path d="${dorsalPath}" fill="url(#${id}-fin)" stroke="#0d1b24" stroke-width="1.4" stroke-linejoin="round" />
    ${ventralPath ? `<path d="${ventralPath}" fill="url(#${id}-fin)" stroke="#0d1b24" stroke-width="1.4" stroke-linejoin="round" />` : ""}

    <!-- Main Body -->
    <path d="${bodyPath}" fill="url(#${id}-bg)" stroke="#0d1b24" stroke-width="1.8" stroke-linejoin="round" />

    <!-- Fine Scales, Dorsal Stripes & Lateral Shimmer clipped to body -->
    <g clip-path="url(#${id}-clip)">
      <rect x="0" y="0" width="100" height="80" fill="url(#${id}-sc)" />
      <path d="M24 20 Q28 32 23 42 M36 18 Q40 31 35 43 M48 18 Q52 31 47 43 M60 22 Q64 33 59 44"
            stroke="rgba(10,20,30,0.22)" stroke-width="3.2" stroke-linecap="round" fill="none" />
      <path d="M16 40 Q46 34 78 40" stroke="rgba(255,255,255,0.45)" stroke-width="1.3" fill="none" />
      <!-- Gill arch -->
      <path d="M${eyeX + 9} ${eyeY - 6} Q${eyeX + 13} ${eyeY + 5} ${eyeX + 8} ${eyeY + 14}"
            stroke="rgba(12,24,34,0.5)" stroke-width="1.6" stroke-linecap="round" fill="none" />
      <!-- Glossy top highlight -->
      <path d="M18 27 Q44 19 67 29" stroke="rgba(255,255,255,0.42)" stroke-width="2" stroke-linecap="round" fill="none" />
    </g>

    <!-- Pectoral Fin -->
    <path d="${pecPath}" fill="url(#${id}-fin)" stroke="#0d1b24" stroke-width="1.2" opacity="0.92" />
    ${whiskers}

    <!-- Expressive glossy eye -->
    <circle cx="${eyeX}" cy="${eyeY}" r="5.2" fill="#f7fbff" stroke="#0d1b24" stroke-width="1.2" />
    <circle cx="${eyeX - 0.5}" cy="${eyeY}" r="3.1" fill="#0b1520" />
    <circle cx="${eyeX - 1.6}" cy="${eyeY - 1.5}" r="1.3" fill="#ffffff" />
  </svg>`;
}
