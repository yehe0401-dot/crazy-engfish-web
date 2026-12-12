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

// Warm Mediterranean cobblestone / flagstone tiling pattern for town plazas, markets & roads
float zCobble( vec2 p ) {
  vec2 g = p * 0.78;
  float row = floor( g.y );
  g.x += mod( row, 2.0 ) * 0.5;
  vec2 cell = floor( g );
  vec2 f = fract( g );
  // Organic hand-laid stone edge wobble
  float wob = ( zHash( cell ) - 0.5 ) * 0.10;
  vec2 d = min( f, 1.0 - f );
  float edge = min( d.x, d.y ) + wob * 0.35;
  float mortar = smoothstep( 0.04, 0.12, edge );
  float tint = 0.88 + 0.24 * zHash( cell + vec2( 17.3, 9.1 ) );
  return mix( 0.72, tint, mortar );
}
`;

const FRAG_BODY = /* glsl */ `
{
  vec3 zN = normalize( vZNorm );
  float zUp = clamp( zN.y, 0.0, 1.0 );
  vec2 zXZ = vZPos.xz;

  // Classify surface organically by slope + elevation + vertex color hue
  float isGreen = smoothstep( 0.02, 0.14, diffuseColor.g - max( diffuseColor.r * 0.90, diffuseColor.b ) );
  float isGoldFarm = smoothstep( 0.08, 0.22, diffuseColor.r - diffuseColor.b )
                   * smoothstep( 0.05, 0.18, diffuseColor.g - diffuseColor.b )
                   * smoothstep( 6.0, 11.0, vZPos.y )
                   * ( 1.0 - isGreen );
  float isGrassTop = smoothstep( 0.58, 0.84, zUp ) * isGreen;
  float isCliffWall = ( 1.0 - smoothstep( 0.50, 0.82, zUp ) ) * smoothstep( 1.2, 2.6, vZPos.y );
  float isBeachSand = smoothstep( 0.60, 0.88, zUp ) * ( 1.0 - isGreen ) * ( 1.0 - smoothstep( 1.65, 3.1, vZPos.y ) );
  float isStoneRoad = smoothstep( 0.91, 0.98, zUp ) * ( 1.0 - isGreen ) * ( 1.0 - isGoldFarm ) * smoothstep( 2.4, 3.8, vZPos.y );

  // 1. Lush Sunlit Zelda / Miyazaki Meadow Grass + Drifting Cloud Shadows!
  if ( isGrassTop > 0.01 ) {
    float broadPatch = zFbm( zXZ * 0.032 );
    vec2 strokeUV = vec2( zXZ.x * 0.32 + zXZ.y * 0.20, zXZ.y * 0.12 - zXZ.x * 0.09 );
    float brush = zNoise( strokeUV * 2.2 ) * 0.62 + zNoise( zXZ * 1.15 ) * 0.38;
    float elevWarm = smoothstep( 6.0, 58.0, vZPos.y );
    vec3 deepEmerald = diffuseColor.rgb * vec3( 0.72, 0.90, 0.76 );
    vec3 sunlitLime = diffuseColor.rgb * mix( vec3( 1.12, 1.12, 0.78 ), vec3( 1.16, 1.14, 0.74 ), elevWarm );
    vec3 paintedGrass = mix( deepEmerald, sunlitLime, smoothstep( 0.20, 0.82, broadPatch * 0.66 + brush * 0.34 ) );
    // Tiny sunlit clover/wildflower color flecks baked softly into distant hillside grass
    float fleck = smoothstep( 0.82, 0.94, zNoise( zXZ * 1.65 ) );
    paintedGrass = mix( paintedGrass, vec3( 0.98, 0.93, 0.62 ), fleck * 0.16 );
    // Sweeping drifting cloud shadows gliding over hills
    float cloudDrift = zFbm( zXZ * 0.011 + vec2( uZTime * 0.018, uZTime * 0.012 ) );
    float cloudShadow = mix( 0.86, 1.06, smoothstep( 0.34, 0.68, cloudDrift ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, paintedGrass * cloudShadow, isGrassTop * 0.86 );
  }

  // 2. Warm Golden Sun-Rippled Beach Sand + Caramel Wet Shoreline Band (ZERO blinding white!)
  if ( isBeachSand > 0.01 ) {
    float ripple = sin( ( zXZ.x * 0.45 + zXZ.y * 1.05 ) + zNoise( zXZ * 0.26 ) * 4.2 ) * 0.5 + 0.5;
    float grain = zNoise( zXZ * 2.4 ) * 0.5 + 0.5;
    float shellPebble = smoothstep( 0.78, 0.92, zNoise( zXZ * 3.1 ) );
    vec3 warmGold = diffuseColor.rgb * mix( vec3( 0.88, 0.82, 0.72 ), vec3( 1.03, 0.97, 0.86 ), ripple * 0.55 + grain * 0.45 );
    warmGold = mix( warmGold, vec3( 0.78, 0.68, 0.54 ), shellPebble * 0.22 );
    float wet = 1.0 - smoothstep( 0.08, 0.92, vZPos.y );
    warmGold *= mix( vec3( 1.0 ), vec3( 0.74, 0.66, 0.56 ), wet );
    diffuseColor.rgb = mix( diffuseColor.rgb, warmGold, isBeachSand * 0.90 );
  }

  // 3. Warm Mediterranean Cobblestone & Flagstone Plazas / Town Streets / Switchback Roads
  if ( isStoneRoad > 0.01 ) {
    float cob = zCobble( zXZ );
    float wear = zFbm( zXZ * 0.16 );
    vec3 cobCol = diffuseColor.rgb * cob * mix( vec3( 0.90, 0.85, 0.78 ), vec3( 1.06, 1.01, 0.92 ), wear );
    diffuseColor.rgb = mix( diffuseColor.rgb, cobCol, isStoneRoad * 0.84 );
  }

  // 4. Golden Tilled Farmland Soil & Harvest Furrows beneath Wheat Sea
  if ( isGoldFarm > 0.01 ) {
    float furrow = sin( ( zXZ.x * 1.35 + zXZ.y * 0.45 ) ) * 0.5 + 0.5;
    vec3 soilMod = mix( vec3( 0.82, 0.75, 0.58 ), vec3( 1.08, 1.01, 0.78 ), furrow );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * soilMod, isGoldFarm * 0.75 );
  }

  // 5. Warm Stratified Mediterranean Limestone Sea Cliffs + Lush Mossy Overhangs
  if ( isCliffWall > 0.01 ) {
    float warp = ( zNoise( zXZ * 0.10 ) - 0.5 ) * 2.2;
    float strata = sin( ( vZPos.y + warp ) * 1.45 ) * 0.5 + 0.5;
    float fineStrata = sin( ( vZPos.y + warp * 0.5 ) * 3.8 ) * 0.5 + 0.5;
    float crack = zNoise( vec2( ( zXZ.x + zXZ.y ) * 0.28, vZPos.y * 0.55 ) );
    vec3 rockDark = vec3( 0.58, 0.50, 0.40 );
    vec3 rockLight = vec3( 0.90, 0.83, 0.69 );
    vec3 cliffCol = mix( rockDark, rockLight, smoothstep( 0.18, 0.84, strata * 0.46 + fineStrata * 0.22 + crack * 0.32 ) );
    float crestBand = smoothstep( 0.50, 0.78, zUp ) * smoothstep( 2.4, 6.0, vZPos.y );
    float mossMask = clamp( crestBand * ( 0.45 + 0.65 * zNoise( zXZ * 0.22 ) ), 0.0, 1.0 );
    cliffCol = mix( cliffCol, vec3( 0.34, 0.68, 0.26 ), mossMask * 0.74 );
    diffuseColor.rgb = mix( diffuseColor.rgb, cliffCol, isCliffWall * 0.88 );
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
