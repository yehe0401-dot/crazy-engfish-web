// 《疯狂捉英鱼 / Crazy EngFish》— Breath of the Wild × Mediterranean World-Space Painterly Terrain Shader (V3)
// Injects procedural sunlit watercolor grass brushwork, warm Mediterranean cobblestone paving on plazas/roads,
// warm golden rippled coastal sand (never blinding flat white!), drifting cloud shadows & stratified ochre cliffs.
// Zero extra texture bytes, zero UV seams, 100% Web & WeChat compatible.

import * as THREE from "three";
import { STYLIZED_TIME, injectStylizedLighting } from "../world/stylizedMaterials.js";

const TERRAIN_MARKER = "ZELDA_MEDITERRANEAN_TERRAIN_V3";

const VERT_DECL = /* glsl */ `
varying vec3 vZPos;
varying vec3 vZNorm;
`;

const VERT_BODY = /* glsl */ `
{
  vec4 zW = modelMatrix * vec4( transformed, 1.0 );
  vZPos = zW.xyz;
  vZNorm = normalize( mat3( modelMatrix ) * objectNormal );
}
`;

const FRAG_DECL = /* glsl */ `
// ${TERRAIN_MARKER}
uniform float uZTime;
varying vec3 vZPos;
varying vec3 vZNorm;

float zHash( vec2 p ) {
  p = fract( p * vec2( 123.34, 456.21 ) );
  p += dot( p, p + 45.32 );
  return fract( p.x * p.y );
}

float zNoise( vec2 p ) {
  vec2 i = floor( p );
  vec2 f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix(
    mix( zHash( i ), zHash( i + vec2( 1.0, 0.0 ) ), f.x ),
    mix( zHash( i + vec2( 0.0, 1.0 ) ), zHash( i + vec2( 1.0, 1.0 ) ), f.x ),
    f.y
  );
}

float zFbm( vec2 p ) {
  float v = 0.0;
  v += 0.55 * zNoise( p );
  v += 0.30 * zNoise( p * 2.13 + vec2( 4.1, 1.7 ) );
  v += 0.15 * zNoise( p * 4.41 + vec2( 8.3, 5.2 ) );
  return v;
}

// Warm rounded Nintendo Link's Awakening / Animal Crossing cobblestone plaza & lane tiles
float zCobble( vec2 p ) {
  vec2 g = p * 1.12;
  float row = floor( g.y );
  g.x += mod( row, 2.0 ) * 0.5;
  vec2 cell = floor( g );
  vec2 f = fract( g ) - 0.5;
  float wob = ( zHash( cell ) - 0.5 ) * 0.08;
  // Softly rounded pillowed cobblestone corners (like Link's Awakening Mabe Village!)
  vec2 q = abs( f ) - vec2( 0.34 + wob, 0.33 - wob );
  float sd = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 );
  float stoneMask = 1.0 - smoothstep( 0.02, 0.09, sd );
  float bevelHi = smoothstep( 0.09, -0.08, sd );
  float tint = 0.90 + 0.18 * zHash( cell + vec2( 17.3, 9.1 ) );
  return mix( 0.68, tint * ( 0.92 + 0.12 * bevelHi ), stoneMask );
}
`;

const FRAG_BODY = /* glsl */ `
{
  vec3 zN = normalize( vZNorm );
  float zUp = clamp( zN.y, 0.0, 1.0 );
  vec2 zXZ = vZPos.xz;

  // Classify surface cleanly for Link's Awakening × Animal Crossing painted diorama turf!
  float isGreen = smoothstep( 0.02, 0.12, diffuseColor.g - max( diffuseColor.r * 0.90, diffuseColor.b ) );
  float isGoldFarm = smoothstep( 0.10, 0.24, diffuseColor.r - diffuseColor.b )
                   * smoothstep( 0.06, 0.18, diffuseColor.g - diffuseColor.b )
                   * smoothstep( 3.2, 5.2, vZPos.y )
                   * ( 1.0 - isGreen );
  float isGrassTop = smoothstep( 0.56, 0.84, zUp ) * isGreen;
  float isCliffWall = ( 1.0 - smoothstep( 0.48, 0.80, zUp ) ) * smoothstep( 1.2, 2.4, vZPos.y );
  // Crisp cobblestone roads & plazas start right above beach elevation (1.6m+!)
  float isStoneRoad = smoothstep( 0.84, 0.96, zUp ) * ( 1.0 - isGreen ) * ( 1.0 - isGoldFarm ) * smoothstep( 1.55, 2.05, vZPos.y );
  float isBeachSand = smoothstep( 0.60, 0.88, zUp ) * ( 1.0 - isGreen ) * ( 1.0 - isStoneRoad ) * ( 1.0 - smoothstep( 1.95, 2.75, vZPos.y ) );

  // 1. Velvety Animal Crossing × Link's Awakening Painted Meadow Turf (checker-woven clover pattern + sunlit warmth!)
  if ( isGrassTop > 0.01 ) {
    float broadPatch = zFbm( zXZ * 0.065 );
    // Subtle charming Animal Crossing woven lawn bands + tiny clover-tuft stipple (looks plush from 45° diorama angle!)
    float lawnCheck = sin( zXZ.x * 0.55 ) * sin( zXZ.y * 0.55 ) * 0.5 + 0.5;
    float clover = smoothstep( 0.66, 0.88, zNoise( zXZ * 2.2 ) );
    vec3 deepEmerald = diffuseColor.rgb * vec3( 0.78, 0.93, 0.78 );
    vec3 sunlitLime = diffuseColor.rgb * vec3( 1.12, 1.14, 0.76 );
    vec3 paintedGrass = mix( deepEmerald, sunlitLime, smoothstep( 0.18, 0.84, broadPatch * 0.62 + lawnCheck * 0.24 + clover * 0.14 ) );
    // Tiny sunlit pastel daisy dots softly painted into the turf
    float tinyPetal = smoothstep( 0.88, 0.96, zNoise( zXZ * 3.1 ) );
    paintedGrass = mix( paintedGrass, vec3( 1.0, 0.96, 0.72 ), tinyPetal * 0.24 );
    // Soft drifting cloud shadow dapples
    float cloudDrift = zFbm( zXZ * 0.022 + vec2( uZTime * 0.016, uZTime * 0.010 ) );
    float cloudShadow = mix( 0.90, 1.05, smoothstep( 0.32, 0.68, cloudDrift ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, paintedGrass * cloudShadow, isGrassTop * 0.92 );
  }

  // 2. Warm Apricot-Gold Toy Beach Sand + Glossy Wet Shoreline Band (Toronbo Shores!)
  if ( isBeachSand > 0.01 ) {
    float ripple = sin( ( zXZ.x * 0.42 + zXZ.y * 1.15 ) + zNoise( zXZ * 0.35 ) * 3.6 ) * 0.5 + 0.5;
    float grain = zNoise( zXZ * 2.8 ) * 0.5 + 0.5;
    vec3 warmApricot = diffuseColor.rgb * mix( vec3( 0.90, 0.84, 0.74 ), vec3( 1.04, 0.98, 0.86 ), ripple * 0.52 + grain * 0.48 );
    float wet = 1.0 - smoothstep( 0.08, 0.95, vZPos.y );
    warmApricot *= mix( vec3( 1.0 ), vec3( 0.76, 0.68, 0.56 ), wet );
    diffuseColor.rgb = mix( diffuseColor.rgb, warmApricot, isBeachSand * 0.90 );
  }

  // 3. Hand-Laid Cream Cobblestone Plazas & Village Lanes (Mabe Village!)
  if ( isStoneRoad > 0.01 ) {
    float cob = zCobble( zXZ );
    float wear = zFbm( zXZ * 0.22 );
    vec3 cobCol = diffuseColor.rgb * cob * mix( vec3( 0.93, 0.89, 0.82 ), vec3( 1.06, 1.02, 0.94 ), wear );
    diffuseColor.rgb = mix( diffuseColor.rgb, cobCol, isStoneRoad * 0.90 );
  }

  // 4. Golden Tilled Orchard / Wheat Soil
  if ( isGoldFarm > 0.01 ) {
    float furrow = sin( ( zXZ.x * 1.65 + zXZ.y * 0.35 ) ) * 0.5 + 0.5;
    vec3 soilMod = mix( vec3( 0.84, 0.75, 0.56 ), vec3( 1.08, 1.00, 0.76 ), furrow );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * soilMod, isGoldFarm * 0.78 );
  }

  // 5. Link's Awakening Sculpted Terraced Cliff Walls + Lush Overhanging Emerald Moss Lip!
  if ( isCliffWall > 0.01 ) {
    float warp = ( zNoise( zXZ * 0.16 ) - 0.5 ) * 1.4;
    float strata = sin( ( vZPos.y + warp ) * 2.1 ) * 0.5 + 0.5;
    float blockLine = zCobble( vec2( ( zXZ.x + zXZ.y ) * 0.42, vZPos.y * 0.55 ) );
    vec3 rockDark = vec3( 0.62, 0.50, 0.38 );
    vec3 rockLight = vec3( 0.92, 0.82, 0.66 );
    vec3 cliffCol = mix( rockDark, rockLight, smoothstep( 0.20, 0.82, strata * 0.52 + blockLine * 0.48 ) );
    float crestBand = smoothstep( 0.46, 0.76, zUp ) * smoothstep( 1.8, 3.8, vZPos.y );
    cliffCol = mix( cliffCol, vec3( 0.34, 0.76, 0.28 ), crestBand * 0.86 );
    diffuseColor.rgb = mix( diffuseColor.rgb, cliffCol, isCliffWall * 0.90 );
  }
}
`;

/**
 * Patches a vertex-colored terrain material with Breath-of-the-Wild × Mediterranean world-space brushwork,
 * cobblestone streets/plazas, golden rippled sand, drifting cloud shadows & stratified ochre cliffs.
 */
export function enhanceZeldaTerrainMaterial(mat) {
  if (!mat || mat.userData?.__zeldaTerrainPatched) return mat;
  mat.userData.__zeldaTerrainPatched = true;
  mat.onBeforeCompile = function onZeldaTerrainCompile(shader) {
    if (typeof shader.fragmentShader === "string" && !shader.fragmentShader.includes(TERRAIN_MARKER)) {
      shader.uniforms.uZTime = STYLIZED_TIME;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${VERT_DECL}`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n${VERT_BODY}`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${FRAG_DECL}`)
        .replace("#include <color_fragment>", `#include <color_fragment>\n${FRAG_BODY}`);
    }
    injectStylizedLighting(shader, this);
  };
  mat.customProgramCacheKey = () => `${TERRAIN_MARKER}|STY_LIGHT_V1`;
  mat.needsUpdate = true;
  return mat;
}
