// 《疯狂捉英鱼 / Crazy EngFish》— Breath of the Wild World-Space Painterly Terrain Shader
// Injects procedural Nintendo watercolor brushwork, drifting cloud shadows, mossy stratified cliffs,
// and sun-rippled coastal sand directly onto existing vertex-colored terrain materials via onBeforeCompile.
// Zero extra texture bytes, zero UV seams, 100% Web & WeChat compatible.

import * as THREE from "three";
import { STYLIZED_TIME, injectStylizedLighting } from "../world/stylizedMaterials.js";

const TERRAIN_MARKER = "ZELDA_BOTW_TERRAIN_V2";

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
`;

const FRAG_BODY = /* glsl */ `
{
  vec3 zN = normalize( vZNorm );
  float zUp = clamp( zN.y, 0.0, 1.0 );
  vec2 zXZ = vZPos.xz;

  // Classify surface organically by slope + elevation + base greenness (works seamlessly on continuous rolling hills!)
  float isGreen = smoothstep( 0.03, 0.16, diffuseColor.g - max( diffuseColor.r * 0.92, diffuseColor.b ) );
  float isGrassTop = smoothstep( 0.62, 0.86, zUp ) * isGreen;
  float isCliffWall = ( 1.0 - smoothstep( 0.52, 0.82, zUp ) ) * smoothstep( 1.05, 2.05, vZPos.y );
  float isBeachSand = smoothstep( 0.62, 0.88, zUp ) * ( 1.0 - isGreen ) * ( 1.0 - smoothstep( 1.45, 2.35, vZPos.y ) );
  float isDirtTrail = smoothstep( 0.72, 0.92, zUp ) * ( 1.0 - isGreen ) * smoothstep( 1.85, 2.55, vZPos.y );

  // 1. Breath-of-the-Wild Painterly Meadow Brushstrokes + Elevation Sunlight + Rolling Cloud Shadows!
  if ( isGrassTop > 0.01 ) {
    float broadPatch = zFbm( zXZ * 0.075 );
    vec2 strokeUV = vec2( zXZ.x * 0.36 + zXZ.y * 0.24, zXZ.y * 0.12 - zXZ.x * 0.09 );
    float brush = zNoise( strokeUV * 2.0 ) * 0.65 + zNoise( zXZ * 0.95 ) * 0.35;
    float elevWarm = smoothstep( 2.2, 8.8, vZPos.y );
    vec3 shadowLush = diffuseColor.rgb * vec3( 0.84, 0.95, 0.87 );
    vec3 sunlitLush = diffuseColor.rgb * mix( vec3( 1.12, 1.10, 0.86 ), vec3( 1.20, 1.14, 0.82 ), elevWarm );
    vec3 paintedGrass = mix( shadowLush, sunlitLush, smoothstep( 0.24, 0.82, broadPatch * 0.74 + brush * 0.26 ) );
    // Subtle moving Hyrule drifting cloud-shadow bands across the rolling hills!
    float cloudDrift = zFbm( zXZ * 0.025 + vec2( uZTime * 0.032, uZTime * 0.018 ) );
    float cloudShadow = mix( 0.89, 1.05, smoothstep( 0.36, 0.68, cloudDrift ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, paintedGrass * cloudShadow, isGrassTop * 0.82 );
  }

  // 2. Hyrule Stratified Coastal Limestone Cliffs + Organic Slope-Driven Mossy Crests (NO fixed-height rings!)
  if ( isCliffWall > 0.01 ) {
    float warp = ( zNoise( zXZ * 0.18 ) - 0.5 ) * 1.15;
    float strata = sin( ( vZPos.y + warp ) * 3.1 ) * 0.5 + 0.5;
    float crack = zNoise( vec2( ( zXZ.x + zXZ.y ) * 0.48, vZPos.y * 1.05 ) );
    vec3 rockDark = vec3( 0.58, 0.49, 0.38 );
    vec3 rockLight = vec3( 0.90, 0.80, 0.65 );
    vec3 cliffCol = mix( rockDark, rockLight, smoothstep( 0.22, 0.80, strata * 0.64 + crack * 0.36 ) );
    // Organic lush mossy overhang lip wherever steep rock rolls smoothly into meadow crest (zUp 0.58..0.82)
    float crestBand = smoothstep( 0.54, 0.78, zUp ) * smoothstep( 1.65, 2.65, vZPos.y );
    float mossMask = clamp( crestBand * ( 0.45 + 0.75 * zNoise( zXZ * 0.38 ) ), 0.0, 1.0 );
    cliffCol = mix( cliffCol, vec3( 0.44, 0.74, 0.32 ), mossMask * 0.75 );
    diffuseColor.rgb = mix( diffuseColor.rgb, cliffCol, isCliffWall * 0.84 );
  }

  // 3. Soft Sunlit Beach Sand Ripples + Wet Shoreline Sheen
  if ( isBeachSand > 0.01 ) {
    float ripple = sin( length( zXZ ) * 2.2 + zNoise( zXZ * 0.32 ) * 4.2 ) * 0.5 + 0.5;
    float grain = zNoise( zXZ * 1.4 ) * 0.5 + 0.5;
    vec3 sandMod = mix( vec3( 0.95, 0.92, 0.87 ), vec3( 1.04, 1.02, 0.98 ), ripple * 0.58 + grain * 0.42 );
    float wet = 1.0 - smoothstep( 0.12, 0.68, vZPos.y );
    sandMod *= mix( vec3( 1.0 ), vec3( 0.84, 0.80, 0.74 ), wet );
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * sandMod, isBeachSand * 0.78 );
  }

  // 4. Clean Warm Sunlit Compacted Earth Village Footpaths (soft painterly variation, zero dirty noise!)
  if ( isDirtTrail > 0.01 ) {
    float pathVar = zFbm( zXZ * 0.24 );
    vec3 pathCol = diffuseColor.rgb * mix( vec3( 0.95, 0.91, 0.85 ), vec3( 1.05, 1.02, 0.96 ), smoothstep( 0.25, 0.78, pathVar ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, pathCol, isDirtTrail * 0.58 );
  }
}
`;

/**
 * Patches a vertex-colored terrain material with Breath-of-the-Wild world-space painterly brushwork,
 * drifting cloud shadows, mossy stratified cliffs & beach sand ripples, then chains unified cel lighting.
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
