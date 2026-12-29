// Pure WGSL shader modules for Shimu's minimal WebGPU FFI executor.
//
// Uniform control-flow rule (strictly enforced across every fragment shader):
// ALL textureSample*, textureSampleCompare*, textureSampleLevel*, and
// fwidth/dpdx/dpdy calls MUST execute at top-level uniform control flow, never
// inside per-fragment if/else branches or non-uniform loops.

export const SHADER_STRIDES = Object.freeze({
  PARTICLE_FLOATS: 12,
  PARTICLE_BYTES: 48,
  RIBBON_VERT_FLOATS: 9,
  RIBBON_VERT_BYTES: 36,
  DECAL_FLOATS: 8,
  DECAL_BYTES: 32,
  JOINT_FLOATS: 16,
  JOINT_BYTES: 64,
  MAX_DYNAMIC_LIGHTS: 8,
  MAX_JOINTS: 128,
  MAX_PARTICLES: 1024,
  MAX_RIBBONS: 4,
  MAX_RIBBON_PTS: 16,
  MAX_RIBBON_VERTS: 360,
  MAX_DECALS: 32,
  // ContactInk instanced point-sprite stride (12 f32 = 48B):
  // vec4(x, y, z, pixelSize), vec4(r, g, b, alpha), vec4(motif, 0, 0, 0)
  CONTACT_INK_FLOATS: 12,
  CONTACT_INK_BYTES: 48,
  MAX_CONTACT_INKS: 64,
  CONTACT_INK_FRAME_BYTES: 96,
  // GPU-resident Foundry compute embers (256 instances, zero per-frame CPU uploads)
  EMBER_COUNT: 256,
  EMBER_BYTES: 32,
  EMBER_WORKGROUP_SIZE: 64,
  EMBER_UNIFORM_BYTES: 32,
  // FoundryFilm uniform packing order (12 floats = 48 bytes):
  // [strength, shockCenterX, shockCenterY, shockRadius, shockStrength,
  //  beastPulse, beastTintR, beastTintG, beastTintB, speedLines, impactFlash, heatTime]
  FOUNDRY_FILM_FLOATS: 12,
  // Scene/Post uniform block sizes (16-byte aligned).
  FRAME_UNIFORM_BYTES: 768, // 64 floats header + 8 * 16 floats lights = 192 floats
  MODEL_UNIFORM_BYTES: 224,
  SURGE_UNIFORM_BYTES: 256, // 3*mat4 + 4*vec4 = 64 floats
  POST_UNIFORM_BYTES: 112,
  BLOOM_UNIFORM_BYTES: 32,
  FXAA_UNIFORM_BYTES: 32,
  ARENA_FLOOR_UNIFORM_BYTES: 224,
});

// ---------------------------------------------------------------------------
// 1. Depth-only shadow pass (depth32float), static + skinned
// ---------------------------------------------------------------------------
export const SHADOW_WGSL = /* wgsl */ `
struct ShadowFrame {
  lightViewProj : mat4x4<f32>,
};
// Must match PBR_WGSL ModelUniforms byte-for-byte so skinMeta.x sits at byte 192 (float[48]).
struct ModelUniforms {
  model           : mat4x4<f32>, // offset 0
  normalMat       : mat4x4<f32>, // offset 64
  baseColor       : vec4<f32>,   // offset 128
  emissiveHit     : vec4<f32>,   // offset 144
  pbrParams       : vec4<f32>,   // offset 160
  rimColorFlags   : vec4<f32>,   // offset 176
  skinMeta        : vec4<u32>,   // offset 192: x = jointOffset, y = skinned, z = pad, w = pad
};

@group(0) @binding(0) var<uniform> uFrame : ShadowFrame;
@group(1) @binding(0) var<uniform> uModel : ModelUniforms;
@group(1) @binding(1) var<storage, read> uJoints : array<mat4x4<f32>>;

struct StaticIn {
  @location(0) pos : vec3<f32>,
};

struct SkinnedIn {
  @location(0) pos     : vec3<f32>,
  @location(3) joints  : vec4<u32>,
  @location(4) weights : vec4<f32>,
};

@vertex
fn vs_static(in : StaticIn) -> @builtin(position) vec4<f32> {
  return uFrame.lightViewProj * uModel.model * vec4<f32>(in.pos, 1.0);
}

@vertex
fn vs_skinned(in : SkinnedIn) -> @builtin(position) vec4<f32> {
  let wSum = in.weights.x + in.weights.y + in.weights.z + in.weights.w;
  let invW = select(1.0, 1.0 / wSum, wSum > 0.0001);
  let w = in.weights * invW;
  let base = uModel.skinMeta.x;
  let skinMat =
    uJoints[base + in.joints.x] * w.x +
    uJoints[base + in.joints.y] * w.y +
    uJoints[base + in.joints.z] * w.z +
    uJoints[base + in.joints.w] * w.w;
  let worldPos = uModel.model * skinMat * vec4<f32>(in.pos, 1.0);
  return uFrame.lightViewProj * worldPos;
}
`;

// ---------------------------------------------------------------------------
// 2. Static + Skinned PBR + IBL + 2 Shadow Maps + 8 Dynamic Lights + Rim/Emissive
// ---------------------------------------------------------------------------
export const PBR_WGSL = /* wgsl */ `
struct LightData {
  // posKind.xyz = world position, posKind.w = kind (0 dir, 1 point, 2 spot)
  posKind : vec4<f32>,
  // dirRange.xyz = direction, dirRange.w = range
  dirRange : vec4<f32>,
  // colorIntensity.rgb = linear RGB, colorIntensity.w = intensity
  colorIntensity : vec4<f32>,
  // extra.x = cosCone (spot), extra.y = fogHeightFalloff (slot 0), extra.z = fogStart (slot 0), extra.w = reserved
  extra : vec4<f32>,
};

struct FrameUniforms {
  viewProj      : mat4x4<f32>,
  shadowVP0     : mat4x4<f32>,
  shadowVP1     : mat4x4<f32>,
  cameraPos     : vec4<f32>, // xyz = pos, w = time
  ambientEnv    : vec4<f32>, // rgb = ambient, w = envIntensity
  fogParams     : vec4<f32>, // rgb = fogColor, w = fogDensity
  lightCounts   : vec4<u32>, // x = count (<=8), y = shadowCount, z = shadowIdx0, w = shadowIdx1
  lights        : array<LightData, 8>,
};

struct ModelUniforms {
  model           : mat4x4<f32>,
  normalMat       : mat4x4<f32>, // upper 3x3 used
  baseColor       : vec4<f32>,   // rgba
  emissiveHit     : vec4<f32>,   // rgb = emissive, w = hitstop/hitFlash
  pbrParams       : vec4<f32>,   // x = metallic, y = roughness, z = opacity, w = rimGain
  rimColorFlags   : vec4<f32>,   // rgb = rimColor, w = texFlags (bit0 base, bit1 mr, bit2 normal, bit3 emissive)
  skinMeta        : vec4<u32>,   // x = jointOffset, y = skinned, z = morphDissolveBits (f32), w = morphPulseBits (f32)
};

@group(0) @binding(0) var<uniform> uFrame     : FrameUniforms;
@group(0) @binding(1) var sLinear             : sampler;
@group(0) @binding(2) var sShadow             : sampler_comparison;
@group(0) @binding(3) var tShadow0            : texture_depth_2d;
@group(0) @binding(4) var tShadow1            : texture_depth_2d;
@group(0) @binding(5) var tBrdfLut            : texture_2d<f32>;
@group(0) @binding(6) var tIrradiance         : texture_cube<f32>;
@group(0) @binding(7) var tRadiance           : texture_cube<f32>;

@group(1) @binding(0) var<uniform> uModel     : ModelUniforms;
@group(1) @binding(1) var<storage, read> uJoints : array<mat4x4<f32>>;
@group(1) @binding(2) var tBaseColor          : texture_2d<f32>;
@group(1) @binding(3) var tMetalRough         : texture_2d<f32>;
@group(1) @binding(4) var tNormal             : texture_2d<f32>;
@group(1) @binding(5) var tEmissive           : texture_2d<f32>;

struct StaticVertex {
  @location(0) pos    : vec3<f32>,
  @location(1) normal : vec3<f32>,
  @location(2) uv     : vec2<f32>,
};

struct SkinnedVertex {
  @location(0) pos     : vec3<f32>,
  @location(1) normal  : vec3<f32>,
  @location(2) uv      : vec2<f32>,
  @location(3) joints  : vec4<u32>,
  @location(4) weights : vec4<f32>,
};

struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) worldPos  : vec3<f32>,
  @location(1) worldNrm  : vec3<f32>,
  @location(2) uv        : vec2<f32>,
};

@vertex
fn vs_static(in : StaticVertex) -> VSOut {
  var out : VSOut;
  let wp = uModel.model * vec4<f32>(in.pos, 1.0);
  out.worldPos = wp.xyz;
  out.worldNrm = (uModel.normalMat * vec4<f32>(in.normal, 0.0)).xyz;
  out.uv = in.uv;
  out.pos = uFrame.viewProj * wp;
  return out;
}

@vertex
fn vs_skinned(in : SkinnedVertex) -> VSOut {
  let wSum = in.weights.x + in.weights.y + in.weights.z + in.weights.w;
  let invW = select(1.0, 1.0 / wSum, wSum > 0.0001);
  let w = in.weights * invW;
  let base = uModel.skinMeta.x;
  let skinMat =
    uJoints[base + in.joints.x] * w.x +
    uJoints[base + in.joints.y] * w.y +
    uJoints[base + in.joints.z] * w.z +
    uJoints[base + in.joints.w] * w.w;
  let localPos = skinMat * vec4<f32>(in.pos, 1.0);
  let localNrm = (skinMat * vec4<f32>(in.normal, 0.0)).xyz;
  let wp = uModel.model * localPos;
  var out : VSOut;
  out.worldPos = wp.xyz;
  out.worldNrm = (uModel.normalMat * vec4<f32>(localNrm, 0.0)).xyz;
  out.uv = in.uv;
  out.pos = uFrame.viewProj * wp;
  return out;
}

const PI : f32 = 3.14159265359;

fn safeNormalize3(v : vec3<f32>) -> vec3<f32> {
  let l2 = dot(v, v);
  return select(vec3<f32>(0.0, 1.0, 0.0), v * inverseSqrt(max(l2, 1e-8)), l2 > 1e-8);
}

fn distributionGGX(ndh : f32, rough : f32) -> f32 {
  let a = rough * rough;
  let a2 = a * a;
  let d = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / max(PI * d * d, 1e-5);
}

fn geometrySchlickGGX(ndv : f32, rough : f32) -> f32 {
  let r = rough + 1.0;
  let k = (r * r) * 0.125;
  return ndv / max(ndv * (1.0 - k) + k, 1e-5);
}

fn fresnelSchlickRoughness(cosTheta : f32, f0 : vec3<f32>, rough : f32) -> vec3<f32> {
  return f0 + (max(vec3<f32>(1.0 - rough), f0) - f0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

fn vogelDiskSample(idx : u32, count : u32, phi : f32) -> vec2<f32> {
  let goldenAngle = 2.39996323;
  let r = sqrt((f32(idx) + 0.5) / f32(count));
  let theta = f32(idx) * goldenAngle + phi;
  return vec2<f32>(cos(theta), sin(theta)) * r;
}

fn sampleShadowPCF(tex : texture_depth_2d, vp : mat4x4<f32>, wp : vec3<f32>, bias : f32) -> f32 {
  let clip = vp * vec4<f32>(wp, 1.0);
  let ndc = clip.xyz / max(clip.w, 1e-5);
  let uv = vec2<f32>(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  let inBounds =
    f32(uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0 && ndc.z >= 0.0 && ndc.z <= 1.0);
  let z = clamp(ndc.z - bias, 0.0, 1.0);
  // 9-tap rotated Vogel-disk soft PCF (strictly uniform loop, textureSampleCompareLevel).
  let phi = fract(sin(dot(wp.xz, vec2<f32>(12.9898, 78.233))) * 43758.5453) * 6.28318531;
  let radius = 2.25 / 1024.0;
  var sum = 0.0;
  for (var t = 0u; t < 9u; t = t + 1u) {
    let off = vogelDiskSample(t, 9u, phi) * radius;
    let suv = clamp(uv + off, vec2<f32>(0.0), vec2<f32>(1.0));
    sum += textureSampleCompareLevel(tex, sShadow, suv, z);
  }
  return mix(1.0, sum / 9.0, inBounds);
}

@fragment
fn fs_main(in : VSOut, @builtin(front_facing) frontFacing : bool) -> @location(0) vec4<f32> {
  // ALL texture samples remain strictly at top-level uniform control flow.
  let texBase = textureSample(tBaseColor, sLinear, in.uv);
  let texMR   = textureSample(tMetalRough, sLinear, in.uv);
  let texNrm  = textureSample(tNormal, sLinear, in.uv);
  let texEmis = textureSample(tEmissive, sLinear, in.uv);

  let flags = u32(uModel.rimColorFlags.w + 0.5);
  let hasBase = f32((flags & 1u) != 0u);
  let hasMR   = f32((flags & 2u) != 0u);
  let hasEmis = f32((flags & 8u) != 0u);

  let baseSample = mix(vec4<f32>(1.0, 1.0, 1.0, 1.0), texBase, hasBase);
  let albedo = baseSample.rgb * uModel.baseColor.rgb;
  let alpha = clamp(baseSample.a * uModel.baseColor.a * uModel.pbrParams.z, 0.0, 1.0);

  let mrSample = mix(vec4<f32>(1.0, 1.0, 1.0, 1.0), texMR, hasMR);
  let metallic = clamp(uModel.pbrParams.x * mrSample.b, 0.0, 1.0);
  let roughness = clamp(uModel.pbrParams.y * mrSample.g, 0.045, 1.0);

  // Screen-space cotangent TBN (Schüler method) strictly in top-level uniform control flow.
  let dp1 = dpdx(in.worldPos);
  let dp2 = dpdy(in.worldPos);
  let duv1 = dpdx(in.uv);
  let duv2 = dpdy(in.uv);
  let nGeom = safeNormalize3(select(-in.worldNrm, in.worldNrm, frontFacing));
  let dp2perp = cross(dp2, nGeom);
  let dp1perp = cross(nGeom, dp1);
  let tVec = dp2perp * duv1.x + dp1perp * duv2.x;
  let bVec = dp2perp * duv1.y + dp1perp * duv2.y;
  let maxTB = max(dot(tVec, tVec), dot(bVec, bVec));
  let invMaxTB = inverseSqrt(max(maxTB, 1e-8));
  let tangentN = safeNormalize3(texNrm.xyz * 2.0 - vec3<f32>(1.0, 1.0, 1.0));
  let nMapped = safeNormalize3(tVec * (invMaxTB * tangentN.x) + bVec * (invMaxTB * tangentN.y) + nGeom * tangentN.z);
  let hasNrm = f32((flags & 4u) != 0u) * f32(maxTB > 1e-8);
  let n = safeNormalize3(mix(nGeom, nMapped, hasNrm));

  let v = safeNormalize3(uFrame.cameraPos.xyz - in.worldPos);
  let ndv = clamp(dot(n, v), 0.001, 1.0);
  let refl = reflect(-v, n);

  // Uniform IBL samples (always executed).
  let brdfSample = textureSampleLevel(tBrdfLut, sLinear, vec2<f32>(ndv, roughness), 0.0).rg;
  let irrSample  = textureSampleLevel(tIrradiance, sLinear, n, 0.0).rgb;
  let radLod     = roughness * 6.0;
  let radSample  = textureSampleLevel(tRadiance, sLinear, refl, radLod).rgb;

  // Uniform shadow PCF taps.
  let sh0 = sampleShadowPCF(tShadow0, uFrame.shadowVP0, in.worldPos, 0.0018);
  let sh1 = sampleShadowPCF(tShadow1, uFrame.shadowVP1, in.worldPos, 0.0022);

  let f0 = mix(vec3<f32>(0.04), albedo, metallic);
  let kS = fresnelSchlickRoughness(ndv, f0, roughness);
  let kD = (vec3<f32>(1.0) - kS) * (1.0 - metallic);

  let envIntensity = uFrame.ambientEnv.w;
  // Balanced cool-sky / warm-furnace hemisphere ambient floor.
  let hemi = mix(vec3<f32>(0.22, 0.12, 0.07), vec3<f32>(0.20, 0.30, 0.48), clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
  var color = (irrSample * envIntensity + uFrame.ambientEnv.rgb + hemi * 0.28) * kD * albedo;
  color += radSample * (kS * brdfSample.x + brdfSample.y) * envIntensity;

  // Up to 8 dynamic lights (uniform loop bound) with subsurface skin/fur wrap & clearcoat sheen.
  let lCount = min(uFrame.lightCounts.x, 8u);
  let coatRough = 0.16;
  let coatF0 = 0.04;
  for (var i = 0u; i < 8u; i = i + 1u) {
    let isActive = f32(i < lCount);
    let Ldata = uFrame.lights[i];
    let kind = u32(Ldata.posKind.w + 0.5);
    let isDir = f32(kind == 0u);
    let isSpot = f32(kind == 2u);

    let toLight = Ldata.posKind.xyz - in.worldPos;
    let dist = max(length(toLight), 0.001);
    let lDirPos = toLight / dist;
    let lDirDir = safeNormalize3(-Ldata.dirRange.xyz);
    let lDir = safeNormalize3(mix(lDirPos, lDirDir, isDir));

    let range = max(Ldata.dirRange.w, 0.001);
    let rangeFade = clamp(1.0 - pow(dist / range, 4.0), 0.0, 1.0);
    let distAtt = (rangeFade * rangeFade) / (1.0 + dist * dist * 0.35);

    let spotDir = safeNormalize3(Ldata.dirRange.xyz);
    let cosTheta = dot(-lDirPos, spotDir);
    let cosCone = Ldata.extra.x;
    let spotAtt = smoothstep(cosCone - 0.15, cosCone + 0.05, cosTheta);

    let att = mix(mix(distAtt, distAtt * spotAtt, isSpot), 1.0, isDir);
    let shadowVis = select(select(1.0, sh1, i == uFrame.lightCounts.w), sh0, i == uFrame.lightCounts.z);

    let rawNdl = dot(n, lDir);
    let ndl = max(rawNdl, 0.0);
    let h = safeNormalize3(v + lDir);
    let ndh = max(dot(n, h), 0.0);
    let hdv = max(dot(h, v), 0.0);
    let dTerm = distributionGGX(ndh, roughness);
    let gTerm = geometrySchlickGGX(ndv, roughness) * geometrySchlickGGX(max(ndl, 0.001), roughness);
    let fTerm = fresnelSchlickRoughness(hdv, f0, roughness);
    let spec = (dTerm * gTerm * fTerm) / max(4.0 * ndv * max(ndl, 0.001), 0.001);
    let diff = (vec3<f32>(1.0) - fTerm) * (1.0 - metallic) * albedo / PI;
    // Subsurface skin/fur wrap scattering (dielectrics only).
    let wrap = clamp((rawNdl + 0.35) / 1.35, 0.0, 1.0);
    let sss = albedo * vec3<f32>(0.95, 0.42, 0.24) * (max(wrap - ndl, 0.0) * (1.0 - metallic) * 0.22);
    // Subtle dielectric clearcoat sheen for crisp armor/sweat specular highlights.
    let coatD = distributionGGX(ndh, coatRough);
    let coatG = geometrySchlickGGX(ndv, coatRough) * geometrySchlickGGX(max(ndl, 0.001), coatRough);
    let coatF = coatF0 + (1.0 - coatF0) * pow(1.0 - hdv, 5.0);
    let coatSpec = vec3<f32>(1.0) * ((coatD * coatG * coatF) / max(4.0 * ndv * max(ndl, 0.001), 0.001)) * (0.24 * (1.0 - roughness * 0.5));
    let radiance = Ldata.colorIntensity.rgb * Ldata.colorIntensity.w * att * shadowVis * isActive;
    color += (diff + spec + coatSpec) * radiance * ndl + sss * radiance;
  }

  // Fresnel hero rim light & emissive / hitstop flash.
  let fresRim = pow(1.0 - ndv, 3.0);
  color += uModel.rimColorFlags.rgb * (fresRim * uModel.pbrParams.w * (0.85 + 0.30 * clamp(n.y * 0.5 + 0.5, 0.0, 1.0)));
  let emisTex = mix(vec3<f32>(1.0), texEmis.rgb, hasEmis);
  color += uModel.emissiveHit.rgb * emisTex;
  let hitFlash = clamp(abs(uModel.emissiveHit.w) * 18.0, 0.0, 1.0);
  color = mix(color, vec3<f32>(1.0, 0.92, 0.78), hitFlash * 0.42);

  // Exponential height + depth atmospheric fog driven by KIND_ATMOSPHERE.
  let fogStart = max(uFrame.lights[0].extra.z, 0.0);
  let fogHeightFalloff = max(uFrame.lights[0].extra.y, 0.0);
  let camDist = max(length(in.worldPos - uFrame.cameraPos.xyz) - fogStart, 0.0);
  let fogDensity = uFrame.fogParams.w;
  let heightFactor = exp(-max(in.worldPos.y, 0.0) * fogHeightFalloff);
  let fogArg = camDist * fogDensity * mix(1.0, heightFactor, step(0.0001, fogHeightFalloff));
  let fogAmt = 1.0 - exp(-(fogArg * fogArg));
  color = mix(color, uFrame.fogParams.rgb, clamp(fogAmt, 0.0, 0.85));

  // GPU morph-dissolve & molten-vein mutation (skinMeta.zw packed as f32 bits).
  // Executes strictly in top-level uniform control flow after all samples/derivatives.
  let morphDissolve = clamp(bitcast<f32>(uModel.skinMeta.z), 0.0, 1.0);
  let morphPulse = clamp(bitcast<f32>(uModel.skinMeta.w), 0.0, 1.0);
  let morphActive = step(0.001, max(morphDissolve, morphPulse));
  let veinField = 0.5 + 0.5 * sin(in.worldPos.y * 14.0 + sin(in.worldPos.x * 19.0 + uFrame.cameraPos.w * 4.5) * 1.8);
  let veinNoise = 0.5 + 0.5 * cos(in.worldPos.z * 16.0 - in.worldPos.y * 9.0 + uFrame.cameraPos.w * 2.8);
  let veinVal = veinField * 0.55 + veinNoise * 0.45;
  let veinMask = smoothstep(0.74, 0.96, veinVal);
  let rimLuma = max(uModel.rimColorFlags.r, max(uModel.rimColorFlags.g, uModel.rimColorFlags.b));
  let veinTint = select(vec3<f32>(1.0, 0.36, 0.08), uModel.rimColorFlags.rgb, rimLuma > 0.04);
  let morphVein = veinTint * (veinMask * (morphPulse * 1.35 + morphDissolve * 0.9));
  let dissolveEdge = smoothstep(morphDissolve - 0.14, morphDissolve + 0.06, veinVal);
  let dissolveRim = 1.0 - smoothstep(0.0, 0.10, abs(veinVal - morphDissolve));
  color += (morphVein + vec3<f32>(1.0, 0.72, 0.24) * (dissolveRim * morphDissolve * 1.8)) * morphActive;
  if (morphDissolve > 0.001 && veinVal < morphDissolve) {
    discard;
  }
  let outAlpha = alpha * mix(1.0, dissolveEdge, step(0.001, morphDissolve));

  return vec4<f32>(color, outAlpha);
}
`;

// ---------------------------------------------------------------------------
// 3. FoundrySteel procedural brushed-steel deck (port of foundry-steel.sel)
// ---------------------------------------------------------------------------
export const FOUNDRY_STEEL_WGSL = /* wgsl */ `
struct LightData {
  posKind        : vec4<f32>,
  dirRange       : vec4<f32>,
  colorIntensity : vec4<f32>,
  extra          : vec4<f32>,
};
struct FrameUniforms {
  viewProj    : mat4x4<f32>,
  shadowVP0   : mat4x4<f32>,
  shadowVP1   : mat4x4<f32>,
  cameraPos   : vec4<f32>,
  ambientEnv  : vec4<f32>,
  fogParams   : vec4<f32>,
  lightCounts : vec4<u32>,
  lights      : array<LightData, 8>,
};
struct ModelUniforms {
  model     : mat4x4<f32>,
  normalMat : mat4x4<f32>,
  baseColor : vec4<f32>,
};

@group(0) @binding(0) var<uniform> uFrame : FrameUniforms;
@group(0) @binding(2) var sShadow         : sampler_comparison;
@group(0) @binding(3) var tShadow0        : texture_depth_2d;
@group(0) @binding(4) var tShadow1        : texture_depth_2d;
@group(1) @binding(0) var<uniform> uModel : ModelUniforms;

struct VSIn {
  @location(0) pos    : vec3<f32>,
  @location(1) normal : vec3<f32>,
  @location(2) uv     : vec2<f32>,
};
struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) worldPos  : vec3<f32>,
  @location(1) worldNrm  : vec3<f32>,
};

@vertex
fn vs_steel(in : VSIn) -> VSOut {
  var out : VSOut;
  let wp = uModel.model * vec4<f32>(in.pos, 1.0);
  out.worldPos = wp.xyz;
  out.worldNrm = (uModel.normalMat * vec4<f32>(in.normal, 0.0)).xyz;
  out.pos = uFrame.viewProj * wp;
  return out;
}

fn shadowTap(tex : texture_depth_2d, vp : mat4x4<f32>, wp : vec3<f32>) -> f32 {
  let clip = vp * vec4<f32>(wp, 1.0);
  let ndc = clip.xyz / max(clip.w, 1e-5);
  let uv = vec2<f32>(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  let inside = f32(uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0 && ndc.z >= 0.0 && ndc.z <= 1.0);
  let s = textureSampleCompareLevel(tex, sShadow, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), clamp(ndc.z - 0.002, 0.0, 1.0));
  return mix(1.0, s, inside);
}

@fragment
fn fs_steel(in : VSOut) -> @location(0) vec4<f32> {
  let p = in.worldPos;
  let dist = length(p.xz);
  // fwidth strictly in top-level uniform control flow.
  let fw = max(length(fwidth(p.xz * 0.52)), 0.001);
  let grainAA = clamp(1.0 - fw * 1.4, 0.0, 1.0);
  let rawGrain = 0.5 + 0.5 * sin(p.x * 22.0 + sin(p.z * 6.0) * 1.4);
  let grain = mix(0.5, rawGrain, (1.0 - smoothstep(4.0, 9.0, dist)) * grainAA);

  let apronDark = 1.0 - 0.72 * smoothstep(4.6, 11.2, dist);
  let sheet = fract((p.x + 0.38 * p.z) * 0.54);
  let sheetDist = min(sheet, 1.0 - sheet);
  let seam = smoothstep(0.0, 0.016, sheetDist);
  let seamBevel = (1.0 - smoothstep(0.010, 0.042, sheetDist)) * smoothstep(0.002, 0.012, sheetDist) * (1.0 - smoothstep(4.0, 9.0, dist));

  let oilMask = clamp(0.5 + 0.35 * sin(p.x * 1.9 + p.z * 1.4) + 0.25 * cos(p.z * 2.6 - p.x * 1.1), 0.0, 1.0);
  let n = normalize(in.worldNrm + vec3<f32>(0.0, 0.0001, 0.0));
  let v = normalize(uFrame.cameraPos.xyz - p + vec3<f32>(0.0, 0.0, 0.0001));
  let edge = 1.0 - smoothstep(0.06, 0.29, abs(n.y));
  let steel = mix(vec3<f32>(0.068, 0.094, 0.108), vec3<f32>(0.142, 0.174, 0.188), grain * 0.72 + oilMask * 0.28);
  let forgedBronze = vec3<f32>(0.135, 0.096, 0.064);
  let albedo = mix(steel, forgedBronze, clamp(edge * 0.52 + (1.0 - seam) * 0.35, 0.0, 0.78)) * (0.74 + 0.26 * seam) * apronDark;

  let sh0 = shadowTap(tShadow0, uFrame.shadowVP0, p);
  let sh1 = shadowTap(tShadow1, uFrame.shadowVP1, p);

  let archDelta = p.xz - vec2<f32>(0.0, -2.45);
  let archGlow = exp(-dot(archDelta, archDelta) * 0.085) * (0.55 + 0.45 * oilMask);
  let grateX = 1.0 - smoothstep(0.18, 0.62, abs(abs(p.x) - 4.2));
  let grateZ = smoothstep(-3.0, -2.55, p.z) * (1.0 - smoothstep(1.45, 2.05, p.z));
  let grateGlow = grateX * grateZ * (0.72 + 0.28 * sin(p.z * 9.424778)) * (0.55 + 0.45 * oilMask) * (0.45 + 0.55 * seam) * apronDark;

  var lit = uFrame.ambientEnv.rgb * albedo * 1.08 +
    vec3<f32>(0.42, 0.14, 0.03) * archGlow * (0.4 + 0.6 * seam) +
    vec3<f32>(0.30, 0.088, 0.018) * grateGlow;

  let lCount = min(uFrame.lightCounts.x, 8u);
  for (var i = 0u; i < 8u; i = i + 1u) {
    let isActive = f32(i < lCount);
    let L = uFrame.lights[i];
    let isDir = f32(u32(L.posKind.w + 0.5) == 0u);
    let toL = L.posKind.xyz - p;
    let d = max(length(toL), 0.001);
    let ld = normalize(mix(toL / d, -L.dirRange.xyz, isDir));
    let rf = clamp(1.0 - d / max(L.dirRange.w, 0.001), 0.0, 1.0);
    let att = mix(rf * rf, 1.0, isDir);
    let sh = select(select(1.0, sh1, i == uFrame.lightCounts.w), sh0, i == uFrame.lightCounts.z);
    lit += albedo * L.colorIntensity.rgb * (L.colorIntensity.w * max(dot(n, ld), 0.0) * att * sh * isActive);
  }

  let sunDir = normalize(vec3<f32>(0.46, 0.87, 0.54));
  let h = normalize(v + sunDir);
  let ndh = max(dot(n, h), 0.0);
  let brushDir = normalize(vec3<f32>(-0.38, 0.0, 1.0));
  let specAniso = pow(ndh, 36.0) * (1.0 - abs(dot(h, brushDir)) * 0.62) * (0.045 + 0.055 * grain);
  let specBevel = pow(ndh, 128.0) * 0.095 * seamBevel;
  let specTight = pow(ndh, 76.0) * (0.105 + 0.085 * grain);
  let spec = vec3<f32>(1.0, 0.90, 0.78) * ((specTight + specAniso + specBevel) * sh0) * apronDark;

  let camDist = length(p - uFrame.cameraPos.xyz);
  let fogAmt = clamp(1.0 - exp(-pow(camDist * uFrame.fogParams.w, 2.0)), 0.0, 0.85);
  return vec4<f32>(mix(lit + spec, uFrame.fogParams.rgb, fogAmt), 1.0);
}
`;

// ---------------------------------------------------------------------------
// 4. Procedural SurgeVortex / SurgeRing / FurnaceShaft (from surge-vortex.sel)
// ---------------------------------------------------------------------------
export const SURGE_VFX_WGSL = /* wgsl */ `
struct SurgeUniforms {
  viewProj  : mat4x4<f32>,
  model     : mat4x4<f32>,
  normalMat : mat4x4<f32>,
  cameraPos : vec4<f32>, // xyz = pos, w = pad
  baseColor : vec4<f32>, // rgb = base/glow color, w = phase
  coreColor : vec4<f32>, // rgb = core color, w = intensity
  extra     : vec4<f32>, // x = ringMode / shaftSeed, yzw = reserved
};

@group(0) @binding(0) var<uniform> u : SurgeUniforms;

struct VSIn {
  @location(0) pos    : vec3<f32>,
  @location(1) normal : vec3<f32>,
  @location(2) uv     : vec2<f32>,
};

struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
  @location(1) worldNrm  : vec3<f32>,
  @location(2) worldPos  : vec3<f32>,
};

@vertex
fn vs_vfx(in : VSIn) -> VSOut {
  var out : VSOut;
  let wp = u.model * vec4<f32>(in.pos, 1.0);
  out.uv = in.uv;
  out.worldNrm = (u.normalMat * vec4<f32>(in.normal, 0.0)).xyz;
  out.worldPos = wp.xyz;
  out.pos = u.viewProj * wp;
  return out;
}

fn safeLen2(p : vec2<f32>) -> f32 {
  let m = max(abs(p.x), abs(p.y));
  let s = p / select(1.0, m, m > 0.0);
  return m * sqrt(dot(s, s));
}

fn energyPulse(coord : f32, phase : f32, speed : f32, period : f32, sharpness : f32) -> f32 {
  let p = select(1.0, period, abs(period) > 0.0001);
  let t = (coord - phase * speed) / p;
  let w = 0.5 + 0.5 * cos(6.28318530718 * t);
  return pow(clamp(w, 0.0, 1.0), max(sharpness, 0.0001));
}

fn fresnelRim(n : vec3<f32>, v : vec3<f32>, power : f32, bias : f32) -> f32 {
  let ndv = clamp(dot(normalize(n + vec3<f32>(0.0, 1e-5, 0.0)), normalize(v + vec3<f32>(0.0, 1e-5, 0.0))), 0.0, 1.0);
  let b = clamp(bias, 0.0, 1.0);
  return clamp(b + (1.0 - b) * pow(1.0 - ndv, max(power, 0.0001)), 0.0, 1.0);
}

@fragment
fn fs_surge_vortex(in : VSOut) -> @location(0) vec4<f32> {
  let phase = u.baseColor.w;
  let intensity = u.coreColor.w;
  let rim = fresnelRim(in.worldNrm, u.cameraPos.xyz - in.worldPos, 4.2, 0.04);
  let rimEdge = rim * rim;

  let hARaw = energyPulse(in.uv.y * 1.85 + in.uv.x * 3.0, phase, 3.6, 0.22, 6.4);
  let hBRaw = energyPulse(in.uv.y * 1.85 - in.uv.x * 3.0, phase, -3.1, 0.22, 6.4);
  let helixA = hARaw * (0.55 + 0.45 * hARaw);
  let helixB = hBRaw * (0.55 + 0.45 * hBRaw);
  let crossArc = energyPulse(in.uv.y * 2.8 + in.uv.x * 6.0, phase, 4.8, 0.14, 7.2);
  let hotCross = clamp(helixA * helixB * 2.0, 0.0, 1.0);
  let bands = clamp(helixA * 0.62 + helixB * 0.58 + crossArc * 0.42, 0.0, 1.0);

  let vFade = smoothstep(0.0, 0.14, in.uv.y) * (1.0 - smoothstep(0.68, 1.0, in.uv.y));
  let shell = clamp(rim * 0.26 + rimEdge * 0.30, 0.0, 0.45);
  let heat = clamp(bands * 0.72 + shell * 0.24 + hotCross * 0.38, 0.0, 1.0);

  let whiteGold = vec3<f32>(1.0, 0.96, 0.80);
  let midTint = mix(u.baseColor.rgb, u.coreColor.rgb, smoothstep(0.32, 0.82, heat));
  let coreFactor = smoothstep(0.68, 0.96, max(hotCross * 0.95, crossArc * 0.65));
  let tint = mix(midTint, whiteGold, coreFactor * 0.72);
  let alpha = clamp((bands * 0.44 + shell * 0.20 + hotCross * 0.26) * vFade * intensity, 0.0, 0.56);
  let gain = 0.68 + hotCross * 0.28;
  return vec4<f32>(tint * (alpha * gain), alpha);
}

@fragment
fn fs_surge_ring(in : VSOut) -> @location(0) vec4<f32> {
  let phase = u.baseColor.w;
  let intensity = u.coreColor.w;
  let ringMode = u.extra.x;
  let p = in.uv * 2.0 - vec2<f32>(1.0, 1.0);
  let radius = safeLen2(p);
  // fwidth strictly in top-level uniform control flow.
  let aa = max(fwidth(radius), 0.008);
  let angle = atan2(p.y, p.x);

  // Mode 0: dual-front expanding shockwave.
  let waveAge = clamp(fract(phase), 0.02, 0.98);
  let frontArc = 0.80 + 0.20 * sin(angle * 12.0 + phase * 6.8);
  let leadShock = 1.0 - smoothstep(0.032 - aa, 0.032 + aa, abs(radius - waveAge));
  let trailShock = 1.0 - smoothstep(0.020 - aa, 0.020 + aa, abs(radius - waveAge * 0.68));
  let modeZero = clamp((leadShock * 1.20 + trailShock * 0.82) * frontArc, 0.0, 1.0);

  // Mode 1: counter-rotating segmented rune rings.
  let outerBand = 1.0 - smoothstep(0.009, 0.038 + aa, abs(radius - 0.79));
  let outerSeg = smoothstep(-0.08, 0.38, sin(angle * 12.0 + phase * 3.8));
  let outerCore = 1.0 - smoothstep(0.004, 0.014 + aa, abs(radius - 0.79));
  let outerTick = smoothstep(0.76, 0.94, sin(angle * 24.0 + phase * 3.8));
  let outerRing = outerBand * (0.28 + 0.72 * outerSeg + outerTick * 0.52) + outerCore * outerSeg * 0.45;

  let innerBand = 1.0 - smoothstep(0.008, 0.030 + aa, abs(radius - 0.53));
  let innerSeg = smoothstep(-0.10, 0.42, sin(angle * 8.0 - phase * 4.8));
  let innerDash = smoothstep(0.62, 0.90, sin(angle * 16.0 - phase * 4.8));
  let innerRing = innerBand * (0.24 + 0.76 * innerSeg + innerDash * 0.36);

  let haloBand = 1.0 - smoothstep(0.008, 0.026 + aa, abs(radius - 0.66));
  let haloDots = smoothstep(0.78, 0.96, sin(angle * 16.0 + phase * 2.4));
  let haloRing = haloBand * haloDots * 0.55;

  let spokeBand = smoothstep(0.49, 0.55, radius) * (1.0 - smoothstep(0.75, 0.80, radius));
  let spokes = smoothstep(0.89, 0.98, abs(sin(angle * 4.0 - phase * 1.9))) * spokeBand * 0.52;
  let sigilPulse = 0.78 + 0.22 * sin(phase * 5.2);
  let modeOne = clamp((outerRing + innerRing * 0.92 + haloRing + spokes) * sigilPulse, 0.0, 1.0);

  let shape = mix(modeZero, modeOne, step(0.5, ringMode));
  let edgeClip = 1.0 - smoothstep(0.89, 1.0, radius);
  let alpha = clamp(shape * edgeClip * intensity, 0.0, 1.0);
  let core = smoothstep(0.44, 0.88, shape);
  let tint = mix(u.baseColor.rgb, vec3<f32>(1.0, 0.97, 0.86), core * 0.84);
  return vec4<f32>(tint * (alpha * 1.78), alpha);
}

@fragment
fn fs_furnace_shaft(in : VSOut) -> @location(0) vec4<f32> {
  let phase = u.baseColor.w;
  let intensity = u.coreColor.w;
  let seed = u.extra.x;
  let su = clamp(in.uv.x, 0.0, 1.0);
  let sv = clamp(in.uv.y, 0.0, 1.0);
  let edgeX = sin(su * 3.14159265);
  let beamX = edgeX * edgeX * edgeX;
  let rise = smoothstep(0.0, 0.18, sv) * (1.0 - smoothstep(0.28, 1.0, sv));
  let rayA = 0.64 + 0.36 * sin(su * 18.8495 + seed * 6.2831 + phase * 1.15);
  let rayB = 0.76 + 0.24 * sin(su * 31.4159 - seed * 9.4247 + sv * 2.4 - phase * 1.65);
  let shimmer = 0.90 + 0.10 * sin(sv * 10.472 - phase * 2.15 + seed * 4.1887 + su * 3.14159265);
  let breathe = 0.92 + 0.08 * sin(phase * 0.85 + seed * 3.14159265);
  let streaks = clamp(rayA * rayB * shimmer, 0.0, 1.0);
  let falloff = beamX * rise * (0.40 + 0.60 * streaks) * breathe;
  let hot = smoothstep(0.08, 0.46, falloff) * (1.0 - smoothstep(0.0, 0.65, sv));
  let tint = mix(u.baseColor.rgb, u.coreColor.rgb, hot);
  let alpha = clamp(falloff * intensity, 0.0, 1.0);
  return vec4<f32>(tint * alpha, alpha);
}
`;

// ---------------------------------------------------------------------------
// 5. Ribbon triangle strips (9 f32/vertex from shimu/scene3d/particles)
// ---------------------------------------------------------------------------
export const RIBBON_WGSL = /* wgsl */ `
struct RibbonFrame {
  viewProj : mat4x4<f32>,
};
@group(0) @binding(0) var<uniform> uFrame : RibbonFrame;

struct VSIn {
  @location(0) pos   : vec3<f32>,
  @location(1) uv    : vec2<f32>,
  @location(2) color : vec4<f32>,
};
struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
  @location(1) color     : vec4<f32>,
};

@vertex
fn vs_ribbon(in : VSIn) -> VSOut {
  var out : VSOut;
  out.pos = uFrame.viewProj * vec4<f32>(in.pos, 1.0);
  out.uv = in.uv;
  out.color = in.color;
  return out;
}

@fragment
fn fs_ribbon(in : VSOut) -> @location(0) vec4<f32> {
  // Soft edge feather across ribbon width (u in 0..1) + bright hot spine.
  let across = abs(in.uv.x * 2.0 - 1.0);
  let edge = 1.0 - smoothstep(0.35, 1.0, across);
  let core = 1.0 - smoothstep(0.0, 0.32, across);
  let tailFade = 1.0 - smoothstep(0.75, 1.0, in.uv.y);
  let tint = mix(in.color.rgb, vec3<f32>(1.0, 0.97, 0.88), core * 0.65);
  let alpha = clamp(in.color.a * edge * (0.65 + 0.35 * tailFade), 0.0, 1.0);
  return vec4<f32>(tint * (alpha * 1.65), alpha);
}
`;

// ---------------------------------------------------------------------------
// 6. Instanced particle billboards (12 f32/instance from shimu/scene3d/particles)
// ---------------------------------------------------------------------------
export const PARTICLE_WGSL = /* wgsl */ `
struct ParticleFrame {
  viewProj     : mat4x4<f32>,
  camRight     : vec4<f32>, // xyz = right, w = passAdditive (0 or 1)
  camUp        : vec4<f32>, // xyz = up, w = pad
};
@group(0) @binding(0) var<uniform> uFrame : ParticleFrame;

struct InstIn {
  @builtin(vertex_index) vid : u32,
  @location(0) posSize       : vec4<f32>, // xyz = world pos, w = size
  @location(1) rgbAlpha      : vec4<f32>, // rgb = color, w = alpha
  @location(2) partMeta      : vec4<f32>, // x = additive, y = lifeFrac, zw = pad
};

struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
  @location(1) color     : vec4<f32>,
  @location(2) partMeta  : vec2<f32>,
};

const QUAD_CORNERS = array<vec2<f32>, 6>(
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5,  0.5),
);

@vertex
fn vs_particle(in : InstIn) -> VSOut {
  var out : VSOut;
  let corner = QUAD_CORNERS[in.vid];
  let matchPass = f32(abs(in.partMeta.x - uFrame.camRight.w) < 0.5);
  let sz = in.posSize.w * matchPass;
  let worldPos = in.posSize.xyz + uFrame.camRight.xyz * (corner.x * sz) + uFrame.camUp.xyz * (corner.y * sz);
  out.pos = uFrame.viewProj * vec4<f32>(worldPos, 1.0);
  out.uv = corner + vec2<f32>(0.5, 0.5);
  out.color = in.rgbAlpha * matchPass;
  out.partMeta = in.partMeta.xy;
  return out;
}

@fragment
fn fs_particle(in : VSOut) -> @location(0) vec4<f32> {
  let p = in.uv * 2.0 - vec2<f32>(1.0, 1.0);
  let r = length(p);
  let glow = 1.0 - smoothstep(0.08, 1.0, r);
  let core = 1.0 - smoothstep(0.0, 0.34, r);
  let alpha = clamp(glow * in.color.a, 0.0, 1.0);
  let hot = mix(in.color.rgb, vec3<f32>(1.0, 0.96, 0.84), core * 0.55);
  let isAdd = step(0.5, in.partMeta.x);
  let rgbOut = mix(hot, hot * alpha * 1.45, isAdd);
  return vec4<f32>(rgbOut, alpha);
}
`;

// ---------------------------------------------------------------------------
// 7. Instanced floor decals (8 f32/decal from shimu/scene3d/particles, 2x2 atlas)
// ---------------------------------------------------------------------------
export const DECAL_WGSL = /* wgsl */ `
struct DecalFrame {
  viewProj : mat4x4<f32>,
  params   : vec4<f32>, // x = columns (2), y = rows (2), z = emissiveIntensity, w = pad
};
@group(0) @binding(0) var<uniform> uFrame : DecalFrame;
@group(0) @binding(1) var sLinear         : sampler;
@group(0) @binding(2) var tAlbedo         : texture_2d<f32>;
@group(0) @binding(3) var tEmissive       : texture_2d<f32>;

struct DecalIn {
  @builtin(vertex_index) vid : u32,
  @location(0) posSize       : vec4<f32>, // xyz = world pos, w = size
  @location(1) rotFrameOpPad : vec4<f32>, // x = rot, y = frame, z = opacity, w = pad
};

struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) localUV   : vec2<f32>,
  @location(1) atlasUV   : vec2<f32>,
  @location(2) opacity   : f32,
};

const FLOOR_QUAD = array<vec2<f32>, 6>(
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5,  0.5),
);

@vertex
fn vs_decal(in : DecalIn) -> VSOut {
  var out : VSOut;
  let c = FLOOR_QUAD[in.vid];
  let sz = in.posSize.w;
  let cs = cos(in.rotFrameOpPad.x);
  let sn = sin(in.rotFrameOpPad.x);
  let r = vec2<f32>(c.x * cs - c.y * sn, c.x * sn + c.y * cs) * sz;
  let wp = vec3<f32>(in.posSize.x + r.x, in.posSize.y + 0.012, in.posSize.z + r.y);
  out.pos = uFrame.viewProj * vec4<f32>(wp, 1.0);
  let uv = c + vec2<f32>(0.5, 0.5);
  out.localUV = uv;

  let cols = max(uFrame.params.x, 1.0);
  let rows = max(uFrame.params.y, 1.0);
  let idx = floor(max(in.rotFrameOpPad.y, 0.0)) % (cols * rows);
  let col = idx % cols;
  let row = floor(idx / cols);
  out.atlasUV = vec2<f32>((col + uv.x) / cols, (row + uv.y) / rows);
  out.opacity = clamp(in.rotFrameOpPad.z, 0.0, 1.0);
  return out;
}

@fragment
fn fs_decal(in : VSOut) -> @location(0) vec4<f32> {
  // Uniform control flow texture samples.
  let albedo = textureSample(tAlbedo, sLinear, in.atlasUV);
  let emissive = textureSample(tEmissive, sLinear, in.atlasUV).rgb;
  let edgeDist = min(min(in.localUV.x, 1.0 - in.localUV.x), min(in.localUV.y, 1.0 - in.localUV.y));
  let edgeFade = smoothstep(0.0, 0.08, edgeDist);
  let alpha = clamp(albedo.a * in.opacity * edgeFade, 0.0, 1.0);
  let color = albedo.rgb * 0.45 + emissive * (uFrame.params.z * 0.85);
  return vec4<f32>(color, alpha);
}
`;

// ---------------------------------------------------------------------------
// 8. HDR Bloom (threshold + separable Gaussian blur)
// ---------------------------------------------------------------------------
export const BLOOM_WGSL = /* wgsl */ `
struct BloomUniforms {
  texelDir  : vec4<f32>, // xy = texelSize * dir, z = threshold, w = knee
};
@group(0) @binding(0) var tInput  : texture_2d<f32>;
@group(0) @binding(1) var sLinear : sampler;
@group(0) @binding(2) var<uniform> u : BloomUniforms;

struct FSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
};

const FULL_POS = array<vec2<f32>, 3>(
  vec2<f32>(-1.0, -1.0),
  vec2<f32>( 3.0, -1.0),
  vec2<f32>(-1.0,  3.0),
);
const FULL_UV = array<vec2<f32>, 3>(
  vec2<f32>(0.0, 1.0),
  vec2<f32>(2.0, 1.0),
  vec2<f32>(0.0, -1.0),
);

@vertex
fn vs_full(@builtin(vertex_index) vid : u32) -> FSOut {
  var out : FSOut;
  out.pos = vec4<f32>(FULL_POS[vid], 0.0, 1.0);
  out.uv = FULL_UV[vid];
  return out;
}

@fragment
fn fs_threshold(in : FSOut) -> @location(0) vec4<f32> {
  let c = textureSample(tInput, sLinear, clamp(in.uv, vec2<f32>(0.0), vec2<f32>(1.0))).rgb;
  let lum = max(max(c.r, c.g), c.b);
  let thresh = max(u.texelDir.z, 0.0);
  let knee = max(u.texelDir.w, 0.001);
  // Smooth quadratic soft-knee bloom preserving saturated highlights without hard cutoffs.
  let softRaw = clamp(lum - thresh + knee, 0.0, 2.0 * knee);
  let soft = (softRaw * softRaw) / (4.0 * knee);
  let contrib = max(soft, lum - thresh);
  let gain = contrib / max(lum, 0.0001);
  return vec4<f32>(c * clamp(gain, 0.0, 4.0), 1.0);
}

@fragment
fn fs_blur(in : FSOut) -> @location(0) vec4<f32> {
  let step = u.texelDir.xy;
  let uv = clamp(in.uv, vec2<f32>(0.0), vec2<f32>(1.0));
  var sum = textureSample(tInput, sLinear, uv).rgb * 0.227027;
  sum += textureSample(tInput, sLinear, clamp(uv + step * 1.384615, vec2<f32>(0.0), vec2<f32>(1.0))).rgb * 0.316216;
  sum += textureSample(tInput, sLinear, clamp(uv - step * 1.384615, vec2<f32>(0.0), vec2<f32>(1.0))).rgb * 0.316216;
  sum += textureSample(tInput, sLinear, clamp(uv + step * 3.230769, vec2<f32>(0.0), vec2<f32>(1.0))).rgb * 0.070270;
  sum += textureSample(tInput, sLinear, clamp(uv - step * 3.230769, vec2<f32>(0.0), vec2<f32>(1.0))).rgb * 0.070270;
  return vec4<f32>(sum, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 9. Post-FX: HDR Bloom + AgX + ColorGrade + Vignette + FoundryFilm + Dither
// ---------------------------------------------------------------------------
export const POST_WGSL = /* wgsl */ `
struct PostUniforms {
  // x=bloomStrength, y=exposure, z=contrast, w=saturation
  grade0      : vec4<f32>,
  // x=vignette, y=strength (FoundryFilm), z=shockRadius, w=shockStrength
  film0       : vec4<f32>,
  // xy=shockCenter, z=beastPulse, w=speedLines
  film1       : vec4<f32>,
  // xyz=beastTint, w=impactFlash
  film2       : vec4<f32>,
  // x=heatTime, y=width, z=height, w=bloomThresh
  film3       : vec4<f32>,
};

@group(0) @binding(0) var tScene  : texture_2d<f32>;
@group(0) @binding(1) var tBloom  : texture_2d<f32>;
@group(0) @binding(2) var sLinear : sampler;
@group(0) @binding(3) var<uniform> u : PostUniforms;

struct FSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
};

const FULL_POS = array<vec2<f32>, 3>(
  vec2<f32>(-1.0, -1.0),
  vec2<f32>( 3.0, -1.0),
  vec2<f32>(-1.0,  3.0),
);
const FULL_UV = array<vec2<f32>, 3>(
  vec2<f32>(0.0, 1.0),
  vec2<f32>(2.0, 1.0),
  vec2<f32>(0.0, -1.0),
);

@vertex
fn vs_full(@builtin(vertex_index) vid : u32) -> FSOut {
  var out : FSOut;
  out.pos = vec4<f32>(FULL_POS[vid], 0.0, 1.0);
  out.uv = FULL_UV[vid];
  return out;
}

fn safeLen2(p : vec2<f32>) -> f32 {
  let m = max(abs(p.x), abs(p.y));
  let s = p / select(1.0, m, m > 0.0);
  return m * sqrt(dot(s, s));
}

fn luma709(c : vec3<f32>) -> f32 {
  return dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
}

// AgX tonemap approximation (Troy Sobotka AgX inset/sigmoid/outset).
fn agxTonemap(linearCol : vec3<f32>) -> vec3<f32> {
  let x = max(linearCol, vec3<f32>(0.0));
  let inset = mat3x3<f32>(
    vec3<f32>(0.84247906, 0.04232824, 0.04237565),
    vec3<f32>(0.07843360, 0.87846864, 0.07843360),
    vec3<f32>(0.07922375, 0.07916613, 0.87914297),
  );
  let outset = mat3x3<f32>(
    vec3<f32>( 1.19687900, -0.05289685, -0.05297163),
    vec3<f32>(-0.09802088,  1.15190313, -0.09804345),
    vec3<f32>(-0.09902975, -0.09896118,  1.15107368),
  );
  var v = inset * x;
  v = clamp((log2(max(v, vec3<f32>(1e-6))) + 12.47393) / 16.5, vec3<f32>(0.0), vec3<f32>(1.0));
  let x2 = v * v;
  let x4 = x2 * x2;
  v = 15.5 * x4 * x2 - 40.14 * x4 * v + 31.96 * x4 - 6.868 * x2 * v + 0.4298 * x2 + 0.1191 * v - 0.00232;
  // Subtle AgX Punch look preserving saturated fire/gold/cyan highlights without clipping.
  let punchPow = pow(max(v, vec3<f32>(0.0)), vec3<f32>(1.12));
  let punchLum = luma709(punchPow);
  let punched = max(mix(vec3<f32>(punchLum), punchPow, 1.18), vec3<f32>(0.0));
  return clamp(outset * punched, vec3<f32>(0.0), vec3<f32>(1.0));
}

fn gradeScene(hdr : vec3<f32>, bloom : vec3<f32>, uv : vec2<f32>) -> vec3<f32> {
  let bloomStr = u.grade0.x;
  let exposure = u.grade0.y;
  let contrast = u.grade0.z;
  let saturation = u.grade0.w;
  let vigInt = u.film0.x;

  let exposed = (hdr + bloom * bloomStr) * exposure;
  var c = agxTonemap(exposed);
  let pivot = vec3<f32>(0.5);
  c = max(pivot + (c - pivot) * contrast, vec3<f32>(0.0));
  let l = luma709(c);
  c = max(mix(vec3<f32>(l), c, saturation), vec3<f32>(0.0));
  let d = length((uv - vec2<f32>(0.5)) * vec2<f32>(1.0, 1.05));
  let vig = 1.0 - smoothstep(0.42, 0.96, d) * vigInt;
  return clamp(c * vig, vec3<f32>(0.0), vec3<f32>(1.0));
}

fn dither8(c : vec3<f32>, px : vec2<f32>) -> vec3<f32> {
  let n = fract(sin(dot(px, vec2<f32>(12.9898, 78.233))) * 43758.5453) - 0.5;
  return clamp(c + vec3<f32>(n / 255.0), vec3<f32>(0.0), vec3<f32>(1.0));
}

@fragment
fn fs_post(in : FSOut) -> @location(0) vec4<f32> {
  let uv = clamp(in.uv, vec2<f32>(0.0), vec2<f32>(1.0));
  let strength      = u.film0.y;
  let shockRadius   = u.film0.z;
  let shockStrength = u.film0.w;
  let shockCenter   = u.film1.xy;
  let beastPulse    = u.film1.z;
  let speedLines    = u.film1.w;
  let beastTint     = u.film2.xyz;
  let impactFlash   = u.film2.w;
  let heatTime      = u.film3.x;
  let res           = vec2<f32>(max(u.film3.y, 1.0), max(u.film3.z, 1.0));

  // CRITICAL: ALL textureSample and fwidth calls stay strictly in uniform control flow.
  let sceneBase  = textureSample(tScene, sLinear, uv).rgb;
  let bloomBase  = textureSample(tBloom, sLinear, uv).rgb;

  // Thermal haze UV
  let hazeY = smoothstep(0.24, 0.33, uv.y) * (1.0 - smoothstep(0.53, 0.63, uv.y));
  let hazeX = smoothstep(0.35, 0.43, uv.x) * (1.0 - smoothstep(0.57, 0.65, uv.x));
  let hazeMask = hazeX * hazeY;
  let waveA = sin(uv.y * 55.0 - heatTime * 6.5 + uv.x * 11.0);
  let waveB = sin(uv.y * 89.0 - heatTime * 9.2 - uv.x * 17.0) * 0.45;
  let heatBoost = 1.0 + clamp(beastPulse, 0.0, 1.0) * 0.72;
  let heatOff = vec2<f32>((waveA + waveB) * 0.0012 * hazeMask * heatBoost, waveB * 0.0005 * hazeMask * heatBoost);
  let hazeUv = clamp(uv + heatOff, vec2<f32>(0.0), vec2<f32>(1.0));
  let sceneHaze = textureSample(tScene, sLinear, hazeUv).rgb;

  // Shockwave refraction + peripheral impact chroma offset
  let shockActive = step(0.0001, abs(shockStrength));
  let impactActive = step(0.0001, impactFlash);
  let sDelta = uv - shockCenter;
  let shockDist = safeLen2(sDelta);
  let sDir = select(vec2<f32>(1.0, 0.0), sDelta / max(shockDist, 1e-6), shockDist > 1e-6);
  let shockBand = 1.0 - smoothstep(0.0, 0.11, abs(shockDist - max(shockRadius, 0.0)));
  let shockOffset = sDir * (shockBand * shockStrength) * shockActive;

  let dir = uv - vec2<f32>(0.5);
  let edgeFactor = smoothstep(0.16, 0.88, safeLen2(dir * vec2<f32>(1.0, 1.15)));
  let chromaOff = dir * (impactFlash * 0.012 * edgeFactor) * impactActive;

  let uvR = clamp(uv + shockOffset * 1.35 + chromaOff, vec2<f32>(0.0), vec2<f32>(1.0));
  let uvG = clamp(uv + shockOffset, vec2<f32>(0.0), vec2<f32>(1.0));
  let uvB = clamp(uv + shockOffset * 0.65 - chromaOff, vec2<f32>(0.0), vec2<f32>(1.0));
  let sceneRefr = vec3<f32>(
    textureSample(tScene, sLinear, uvR).r,
    textureSample(tScene, sLinear, uvG).g,
    textureSample(tScene, sLinear, uvB).b,
  );

  let flareL = textureSample(tScene, sLinear, clamp(uv - vec2<f32>(0.036, 0.0), vec2<f32>(0.0), vec2<f32>(1.0))).rgb;
  let flareR = textureSample(tScene, sLinear, clamp(uv + vec2<f32>(0.036, 0.0), vec2<f32>(0.0), vec2<f32>(1.0))).rgb;

  // fwidth strictly in top-level uniform control flow.
  let rippleAA = max(fwidth(shockDist), 0.008);
  let ringBand = 1.0 - smoothstep(0.0, 0.075, abs(shockDist - shockRadius));
  let ripple = 1.0 - smoothstep(0.022 - rippleAA, 0.022 + rippleAA, abs(shockDist - shockRadius));

  // Grade HDR -> display-referred baseline.
  let source = gradeScene(sceneBase, bloomBase, uv);
  let hazeCol = gradeScene(sceneHaze, bloomBase, hazeUv);
  let refrCol = gradeScene(sceneRefr, bloomBase, uv);

  var base = mix(source, hazeCol, hazeMask * 0.85);
  let waveMix = clamp(ringBand * 0.85 + abs(shockStrength) * 18.0, 0.0, 1.0) * shockActive;
  let chromaMix = clamp(edgeFactor * 0.94, 0.0, 1.0) * impactActive;
  base = mix(base, refrCol, max(waveMix, chromaMix));

  let collar = max(ringBand * 0.36, ripple * 0.56) * clamp(abs(shockStrength) * 28.0, 0.0, 1.0) * shockActive;
  let ringGlow = mix(beastTint, vec3<f32>(1.0, 0.96, 0.88), clamp(ripple, 0.0, 1.0)) * collar;

  // Impact exposure + contrast snap.
  let impactSnap = base * (1.0 + impactFlash * 0.28);
  let impactPivot = vec3<f32>(0.42);
  base = mix(base, max(impactPivot + (impactSnap - impactPivot) * (1.0 + impactFlash * 0.16), vec3<f32>(0.0)), impactActive);

  // Shadow toe + midtone micro-contrast + cool/warm split tone.
  let luma = luma709(base);
  let toeCurve = mix(0.90, 1.0, smoothstep(0.0, 0.24, luma));
  let microBase = max(vec3<f32>(0.40) + (base * toeCurve - vec3<f32>(0.40)) * 1.06, vec3<f32>(0.0));
  let shadow = 1.0 - smoothstep(0.05, 0.48, luma);
  let hot = smoothstep(0.52, 0.94, luma);
  let split = vec3<f32>(1.0) + shadow * vec3<f32>(-0.12, 0.025, 0.11) + hot * vec3<f32>(0.10, 0.03, -0.07);

  // Anamorphic furnace flare lift.
  let flareHoriz = smoothstep(0.16, 0.40, uv.y) * (1.0 - smoothstep(0.54, 0.78, uv.y));
  let flareLum = luma709(max((flareL + flareR) * 0.5 - vec3<f32>(0.58), vec3<f32>(0.0)));
  let anamorphicLift = vec3<f32>(1.0, 0.54, 0.18) * (flareLum * flareHoriz * 0.16);

  let bloomKey = max(microBase - vec3<f32>(0.68), vec3<f32>(0.0));
  let halation = bloomKey * vec3<f32>(1.0, 0.62, 0.30) * 0.26;
  let filmVig = 1.0 - smoothstep(0.24, 0.95, safeLen2((uv - vec2<f32>(0.5)) * vec2<f32>(1.0, 1.15))) * 0.24;

  // Directional corner Beast aura + impact edge glow.
  let cornerVec = (uv - vec2<f32>(0.5)) * vec2<f32>(1.0, 1.22);
  let cornerDist = safeLen2(cornerVec);
  let cornerAngle = atan2(cornerVec.y, cornerVec.x);
  let edgeMask = smoothstep(0.28, 0.88, cornerDist);
  let cornerWave = 0.86 + 0.14 * sin(cornerAngle * 3.0 + heatTime * 7.5);
  let beastAura = beastTint * (edgeMask * clamp(beastPulse, 0.0, 1.0) * cornerWave * 0.26);
  let impactEdgeGlow = mix(beastTint, vec3<f32>(1.0, 0.90, 0.68), 0.45) * (edgeMask * clamp(impactFlash, 0.0, 1.0) * 0.22 * impactActive);

  // Radial edge speed lines (pure math, safe in branch, zero texture/derivative ops).
  var streakGlow = vec3<f32>(0.0);
  if (speedLines > 0.0001) {
    let sVec = (uv - vec2<f32>(0.5)) * vec2<f32>(1.0, 1.18);
    let dist = safeLen2(sVec);
    let radialMask = smoothstep(0.30, 0.92, dist);
    let angle = atan2(sVec.y, sVec.x);
    let sA = clamp(sin(angle * 34.0 + heatTime * 19.0), 0.0, 1.0);
    let sA2 = sA * sA;
    let layerA = sA2 * sA2 * sA2;
    let sB = clamp(sin(angle * 58.0 - heatTime * 27.0 + 1.37), 0.0, 1.0);
    let sB2 = sB * sB;
    let sB4 = sB2 * sB2;
    let layerB = sB4 * sB4;
    let sC = clamp(sin(angle * 21.0 + heatTime * 11.0 + dist * 4.0), 0.0, 1.0);
    let sC2 = sC * sC;
    let layerC = sC2 * sC2 * sC;
    let streakPattern = clamp(layerA * 0.65 + layerB * 0.55 + layerC * 0.40, 0.0, 1.0);
    let streakTint = mix(beastTint, vec3<f32>(1.0, 0.96, 0.88), 0.55);
    streakGlow = streakTint * (streakPattern * radialMask * speedLines * 0.52);
  }

  let halated = microBase * split + halation + anamorphicLift + ringGlow;
  let graded = clamp(halated * filmVig + beastAura + impactEdgeGlow + streakGlow, vec3<f32>(0.0), vec3<f32>(1.0));
  let dithered = dither8(graded, uv * res);
  let result = mix(source, dithered, clamp(strength, 0.0, 1.0));
  return vec4<f32>(result, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 10. Grounded Contact Shadow disc (from vfx-selena.sel ContactShadow)
// ---------------------------------------------------------------------------
export const CONTACT_SHADOW_WGSL = /* wgsl */ `
struct SurgeUniforms {
  viewProj  : mat4x4<f32>,
  model     : mat4x4<f32>,
  normalMat : mat4x4<f32>,
  cameraPos : vec4<f32>,
  baseColor : vec4<f32>, // w = opacity
  coreColor : vec4<f32>, // w = fallback opacity
  extra     : vec4<f32>, // x = softness (0..1)
};
@group(0) @binding(0) var<uniform> u : SurgeUniforms;

struct VSIn {
  @location(0) pos    : vec3<f32>,
  @location(1) normal : vec3<f32>,
  @location(2) uv     : vec2<f32>,
};
struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
};

@vertex
fn vs_contact_shadow(in : VSIn) -> VSOut {
  var out : VSOut;
  let wp = u.model * vec4<f32>(in.pos, 1.0);
  out.pos = u.viewProj * wp;
  out.uv = in.uv;
  return out;
}

fn csSafeLen2(p : vec2<f32>) -> f32 {
  let m = max(abs(p.x), abs(p.y));
  let s = p / select(1.0, m, m > 0.0);
  return m * sqrt(dot(s, s));
}

@fragment
fn fs_contact_shadow(in : VSOut) -> @location(0) vec4<f32> {
  let opacity = clamp(u.baseColor.w, 0.0, 1.0);
  let softness = clamp(u.extra.x, 0.0, 1.0);
  let p = in.uv * 2.0 - vec2<f32>(1.0, 1.0);
  let dist = csSafeLen2(p);
  let inner = clamp(0.18 + (1.0 - softness) * 0.42, 0.05, 0.75);
  let core = 1.0 - smoothstep(inner, 0.98, dist);
  let alpha = clamp(core * core * opacity, 0.0, 0.88);
  return vec4<f32>(0.02, 0.02, 0.03, alpha);
}
`;

// ---------------------------------------------------------------------------
// 11. ContactInk instanced combat motif billboards (from contact.sel)
// Stride 12 f32 (48B): vec4(x,y,z,pixelSize), vec4(r,g,b,alpha), vec4(motif,0,0,0)
// ---------------------------------------------------------------------------
export const CONTACT_INK_WGSL = /* wgsl */ `
struct ContactInkFrame {
  viewProj : mat4x4<f32>,
  camRight : vec4<f32>, // xyz = right, w = viewportWidth
  camUp    : vec4<f32>, // xyz = up, w = viewportHeight
};
@group(0) @binding(0) var<uniform> uFrame : ContactInkFrame;

struct InstIn {
  @builtin(vertex_index) vid : u32,
  @location(0) posSize       : vec4<f32>, // xyz = world pos, w = pixelSize
  @location(1) rgba          : vec4<f32>, // rgb = color, a = alpha
  @location(2) motifPad      : vec4<f32>, // x = motif (0..11)
};
struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
  @location(1) color     : vec4<f32>,
  @location(2) params    : vec2<f32>, // x = motif, y = pixelSize
};

const INK_CORNERS = array<vec2<f32>, 6>(
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5,  0.5),
);

@vertex
fn vs_contact_ink(in : InstIn) -> VSOut {
  var out : VSOut;
  let corner = INK_CORNERS[in.vid];
  let centerClip = uFrame.viewProj * vec4<f32>(in.posSize.xyz, 1.0);
  let vp = vec2<f32>(max(uFrame.camRight.w, 1.0), max(uFrame.camUp.w, 1.0));
  let pxSize = max(in.posSize.w, 0.0);
  let ndcOff = (corner * pxSize * 2.0) / vp;
  out.pos = vec4<f32>(centerClip.xy + ndcOff * max(centerClip.w, 0.001), centerClip.z, centerClip.w);
  out.uv = corner + vec2<f32>(0.5, 0.5);
  out.color = in.rgba;
  out.params = vec2<f32>(in.motifPad.x, pxSize);
  return out;
}

@fragment
fn fs_contact_ink(in : VSOut) -> @location(0) vec4<f32> {
  let motif = in.params.x;
  let pointSize = in.params.y;
  let p = in.uv * 2.0 - vec2<f32>(1.0, 1.0);
  let radius = length(p);
  let feather = clamp(1.5 / max(pointSize, 1.0), 0.025, 0.16);
  let axis = vec2<f32>(p.x * 0.90 + p.y * 0.43, p.y * 0.90 - p.x * 0.43);
  let blade = abs(axis.x) + 5.4 * abs(axis.y);
  let barb = 2.3 * abs(axis.y) + 6.0 * abs(axis.x);
  let strike = 1.0 - smoothstep(0.86 - feather, 0.86 + feather, min(blade, barb));

  let ring = abs(radius - 0.66);
  let guardBand = 1.0 - smoothstep(0.08, 0.08 + feather, ring);
  let inner = 1.0 - smoothstep(0.06, 0.06 + feather, abs(radius - 0.37));
  let diamond = 1.0 - smoothstep(0.09, 0.09 + feather, abs(abs(p.x) + abs(p.y) - 0.73));
  let split = smoothstep(0.14, 0.26, abs(axis.y));
  let throwMark = guardBand * split;
  let surge = max(diamond * smoothstep(0.08, 0.24, abs(p.x)), inner);

  let guarded = mix(strike, guardBand, step(0.5, motif));
  let parried = mix(guarded, max(guardBand, inner), step(1.5, motif));
  let plated = mix(parried, diamond, step(2.5, motif));
  let grappled = mix(plated, throwMark, step(3.5, motif));
  let mark = mix(grappled, surge, step(4.5, motif));

  let glow = 1.0 - smoothstep(0.12, 0.98, radius);
  let core = 1.0 - smoothstep(0.12, 0.29 + feather, radius);
  let shock = guardBand * smoothstep(0.08, 0.32, abs(p.y));
  let sphere = max(core, max(shock * 0.83, glow * 0.76));
  let charge = max(sphere, strike * 0.92);
  let moon = abs(length(vec2<f32>(p.x * 0.72, p.y * 1.38)) - 0.61);
  let crescent = max(1.0 - smoothstep(0.09, 0.15 + feather, moon), glow * 0.48);
  let column = abs(p.x) * 1.8 + abs(p.y) * 0.74;
  let quake = max(1.0 - smoothstep(0.48, 0.56 + feather, column), glow * 0.58);
  let strip = 1.0 - smoothstep(0.14, 0.26 + feather, abs(p.y));
  let taper = 1.0 - smoothstep(0.26, 0.98, abs(p.x));
  let fringe = 1.0 - smoothstep(0.1, 0.91, abs(p.y));
  let ray = taper * max(strip, fringe * 0.68);
  let dart = 1.0 - smoothstep(0.78, 0.88 + feather, abs(p.x) + abs(p.y) * 3.7);
  let wave = mix(mix(charge, sphere, step(6.5, motif)), crescent, step(7.5, motif));
  let ground = mix(wave, quake, step(8.5, motif));
  let stream = mix(mix(ground, ray, step(9.5, motif)), dart, step(10.5, motif));
  let energy = step(5.5, motif);
  let filament = step(9.5, motif) * (1.0 - step(10.5, motif));
  let mote = 1.0 - smoothstep(13.0, 24.0, pointSize);
  let sparks = mix(strike, dart, step(6.5, motif));
  let ink = mix(max(mark, glow * 0.27), mix(stream, sparks, mote), energy);
  let hot = (1.0 - smoothstep(0.0, 0.38, radius)) * (1.0 - step(0.5, motif));
  let line = 1.0 - smoothstep(0.055, 0.15 + feather, abs(p.y));
  let white = mix(core, line * taper, filament);
  let tint = mix(in.color.rgb, in.color.rgb * in.color.rgb * in.color.rgb, energy);
  let color = mix(tint, vec3<f32>(1.0, 0.98, 0.87), max(hot, white * energy * 0.86));
  let alpha = clamp(ink * in.color.a, 0.0, 1.0);
  return vec4<f32>(color * (alpha * 1.45), alpha);
}
`;

// ---------------------------------------------------------------------------
// 12. GPU Compute Embers (verbatim Selena compute emit wgsl from embers.sel)
// ---------------------------------------------------------------------------
export const EMBER_COMPUTE_WGSL = /* wgsl */ `
struct EmberUniforms {
  dt : f32,
  time : f32,
  emberHeat : f32,
  surgeBoost : f32,
  count : u32,
  _pad0 : u32,
  _pad1 : u32,
  _pad2 : u32,
};

struct Ember {
  posLife : vec4<f32>,
  velHeat : vec4<f32>,
};

@group(0) @binding(0) var<uniform> uEmbers : EmberUniforms;
@group(0) @binding(1) var<storage, read_write> embers : array<Ember>;

@compute @workgroup_size(64)
fn simulateEmbers(@builtin(global_invocation_id) gid : vec3<u32>) {
  let i = gid.x;
  if ((i >= uEmbers.count)) {
    return;
  }
  let fi = f32(i);
  let seedA = fract((sin(((fi * 12.9898) + 1.37)) * 43758.5453));
  let seedB = fract((sin(((fi * 78.2330) + 2.91)) * 43758.5453));
  let seedC = fract((sin(((fi * 39.4250) + 5.13)) * 43758.5453));
  var e = embers[i];
  let dt = clamp(uEmbers.dt, 0.001, 0.05);
  let heat = clamp(uEmbers.emberHeat, 0.0, 1.0);
  let boost = ((1.0 + (heat * 1.15)) + (clamp(uEmbers.surgeBoost, 0.0, 1.0) * 0.85));
  let t = uEmbers.time;
  let curlX = (sin((((e.posLife.y * 1.7) + (t * 1.4)) + (seedA * 6.2831853))) * (0.28 + (0.34 * seedB)));
  let curlZ = (cos((((e.posLife.x * 0.9) - (t * 1.1)) + (seedC * 6.2831853))) * (0.14 + (0.18 * seedA)));
  var px = (e.posLife.x + (((e.velHeat.x + curlX) * dt) * boost));
  var py = (e.posLife.y + ((((e.velHeat.y + 0.42) + (heat * 0.55)) * dt) * boost));
  var pz = (e.posLife.z + ((e.velHeat.z + curlZ) * dt));
  var life = (e.posLife.w + (dt * (0.16 + (0.22 * seedC))));
  if ((px < -6.0)) {
    px = 6.0;
  }
  if ((px > 6.0)) {
    px = -6.0;
  }
  if ((pz < -3.5)) {
    pz = 1.5;
  }
  if ((pz > 1.5)) {
    pz = -3.5;
  }
  var respawn : u32 = 0u;
  if ((py > 4.8)) {
    respawn = 1u;
  }
  if ((life >= 1.0)) {
    respawn = 1u;
  }
  if ((respawn == 1u)) {
    px = (-6.0 + (fract(((seedA + (t * 0.071)) + (fi * 0.017))) * 12.0));
    py = (0.1 + (seedB * 0.45));
    pz = (-3.5 + (fract((seedC + (t * 0.043))) * 5.0));
    life = 0.0;
  }
  let shimmer = (0.72 + (0.28 * sin(((t * (6.0 + (seedA * 8.0))) + (fi * 1.9)))));
  let intensity = clamp((((0.55 + (0.95 * heat)) + (0.55 * uEmbers.surgeBoost)) * shimmer), 0.2, 2.4);
  e.posLife = vec4<f32>(px, py, pz, life);
  e.velHeat = vec4<f32>(e.velHeat.x, e.velHeat.y, e.velHeat.z, intensity);
  embers[i] = e;
}
`;

// ---------------------------------------------------------------------------
// 13. GPU Compute Ember Billboard Render (reads compute storage buffer directly)
// ---------------------------------------------------------------------------
export const EMBER_RENDER_WGSL = /* wgsl */ `
struct EmberRenderFrame {
  viewProj : mat4x4<f32>,
  camRight : vec4<f32>,
  camUp    : vec4<f32>,
};
struct Ember {
  posLife : vec4<f32>,
  velHeat : vec4<f32>,
};
@group(0) @binding(0) var<uniform> uFrame : EmberRenderFrame;
@group(0) @binding(1) var<storage, read> embers : array<Ember>;

struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
  @location(1) color     : vec4<f32>,
};

const EMBER_CORNERS = array<vec2<f32>, 6>(
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5,  0.5),
);

@vertex
fn vs_ember(@builtin(vertex_index) vid : u32, @builtin(instance_index) iid : u32) -> VSOut {
  var out : VSOut;
  let e = embers[iid];
  let corner = EMBER_CORNERS[vid];
  let life = clamp(e.posLife.w, 0.0, 1.0);
  let fadeIn = smoothstep(0.0, 0.12, life);
  let fadeOut = 1.0 - smoothstep(0.68, 1.0, life);
  let sz = mix(0.055, 0.022, life) * (0.75 + 0.35 * clamp(e.velHeat.w, 0.0, 1.5));
  let wp = e.posLife.xyz + uFrame.camRight.xyz * (corner.x * sz) + uFrame.camUp.xyz * (corner.y * sz);
  out.pos = uFrame.viewProj * vec4<f32>(wp, 1.0);
  out.uv = corner + vec2<f32>(0.5, 0.5);
  let hotCol = vec3<f32>(1.0, 0.88, 0.42);
  let coolCol = vec3<f32>(0.96, 0.24, 0.06);
  let col = mix(hotCol, coolCol, smoothstep(0.15, 0.92, life));
  let alpha = clamp(fadeIn * fadeOut * e.velHeat.w * 0.58, 0.0, 1.0);
  out.color = vec4<f32>(col, alpha);
  return out;
}

@fragment
fn fs_ember(in : VSOut) -> @location(0) vec4<f32> {
  let p = in.uv * 2.0 - vec2<f32>(1.0, 1.0);
  let r = length(p);
  let glow = 1.0 - smoothstep(0.06, 1.0, r);
  let core = 1.0 - smoothstep(0.0, 0.30, r);
  let rgb = mix(in.color.rgb, vec3<f32>(1.0, 0.97, 0.85), core * 0.6);
  let alpha = clamp(glow * in.color.a, 0.0, 1.0);
  return vec4<f32>(rgb * (alpha * 1.65), alpha);
}
`;

// ---------------------------------------------------------------------------
// 14. FXAA 3.11 post anti-aliasing + subtle dither (matches scene3d/shaders/fxaa_post.sel)
// ---------------------------------------------------------------------------
export const FXAA_POST_WGSL = /* wgsl */ `
struct FxaaUniforms {
  // xy = invResolution, z = subpix (0..1), w = edgeThresh
  params0 : vec4<f32>,
  // x = edgeMin, y = ditherStrength, zw = reserved
  params1 : vec4<f32>,
};
@group(0) @binding(0) var tInput  : texture_2d<f32>;
@group(0) @binding(1) var sLinear : sampler;
@group(0) @binding(2) var<uniform> u : FxaaUniforms;

struct FSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
};

const FXAA_POS = array<vec2<f32>, 3>(
  vec2<f32>(-1.0, -1.0),
  vec2<f32>( 3.0, -1.0),
  vec2<f32>(-1.0,  3.0),
);
const FXAA_UV = array<vec2<f32>, 3>(
  vec2<f32>(0.0, 1.0),
  vec2<f32>(2.0, 1.0),
  vec2<f32>(0.0, -1.0),
);

@vertex
fn vs_fxaa(@builtin(vertex_index) vid : u32) -> FSOut {
  var out : FSOut;
  out.pos = vec4<f32>(FXAA_POS[vid], 0.0, 1.0);
  out.uv = FXAA_UV[vid];
  return out;
}

fn fxaaLuma(c : vec3<f32>) -> f32 {
  return dot(c, vec3<f32>(0.299, 0.587, 0.114));
}

fn fxaaClampUv(uv : vec2<f32>) -> vec2<f32> {
  return clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0));
}

@fragment
fn fs_fxaa(in : FSOut) -> @location(0) vec4<f32> {
  let uv = fxaaClampUv(in.uv);
  let invRes = max(u.params0.xy, vec2<f32>(1.0 / 8192.0));
  let subpix = clamp(u.params0.z, 0.0, 1.0);
  let edgeThresh = max(u.params0.w, 0.0);
  let edgeMin = max(u.params1.x, 0.0);
  let ditherStr = clamp(u.params1.y, 0.0, 0.05);

  // ALL textureSample calls strictly at top-level uniform control flow.
  let cM  = textureSample(tInput, sLinear, uv);
  let cN  = textureSample(tInput, sLinear, fxaaClampUv(uv + vec2<f32>(0.0, -invRes.y))).rgb;
  let cS  = textureSample(tInput, sLinear, fxaaClampUv(uv + vec2<f32>(0.0,  invRes.y))).rgb;
  let cE  = textureSample(tInput, sLinear, fxaaClampUv(uv + vec2<f32>( invRes.x, 0.0))).rgb;
  let cW  = textureSample(tInput, sLinear, fxaaClampUv(uv + vec2<f32>(-invRes.x, 0.0))).rgb;
  let cNW = textureSample(tInput, sLinear, fxaaClampUv(uv + vec2<f32>(-invRes.x, -invRes.y))).rgb;
  let cNE = textureSample(tInput, sLinear, fxaaClampUv(uv + vec2<f32>( invRes.x, -invRes.y))).rgb;
  let cSW = textureSample(tInput, sLinear, fxaaClampUv(uv + vec2<f32>(-invRes.x,  invRes.y))).rgb;
  let cSE = textureSample(tInput, sLinear, fxaaClampUv(uv + vec2<f32>( invRes.x,  invRes.y))).rgb;

  let lM  = fxaaLuma(cM.rgb);
  let lN  = fxaaLuma(cN);
  let lS  = fxaaLuma(cS);
  let lE  = fxaaLuma(cE);
  let lW  = fxaaLuma(cW);
  let lNW = fxaaLuma(cNW);
  let lNE = fxaaLuma(cNE);
  let lSW = fxaaLuma(cSW);
  let lSE = fxaaLuma(cSE);

  let lMin = min(lM, min(min(lN, lS), min(lE, lW)));
  let lMax = max(lM, max(max(lN, lS), max(lE, lW)));
  let lRange = lMax - lMin;
  let thresh = max(edgeMin, lMax * edgeThresh);
  let doEdge = step(thresh, lRange) * step(0.0001, subpix);

  let lAvg = (2.0 * (lN + lS + lE + lW) + (lNW + lNE + lSW + lSE)) / 12.0;
  let subRaw = clamp(abs(lAvg - lM) / max(lRange, 0.0001), 0.0, 1.0);
  let subSmooth = (-2.0 * subRaw + 3.0) * subRaw * subRaw;
  let subBlend = subSmooth * subSmooth * subpix;

  let edgeH = abs(-2.0 * lW + lNW + lSW) + abs(-2.0 * lM + lN + lS) * 2.0 + abs(-2.0 * lE + lNE + lSE);
  let edgeV = abs(-2.0 * lN + lNW + lNE) + abs(-2.0 * lM + lW + lE) * 2.0 + abs(-2.0 * lS + lSW + lSE);
  let isHoriz = step(edgeV, edgeH);

  let edgeCol = mix((cE + cW) * 0.5, (cN + cS) * 0.5, isHoriz);
  let diagCol = (cNW + cNE + cSW + cSE) * 0.25;
  let filtered = mix(edgeCol, diagCol, 0.22);
  var col = mix(cM.rgb, filtered, subBlend * doEdge);

  // Subtle deterministic 8-bit dither finish.
  let grain = (fract(sin(dot(in.pos.xy, vec2<f32>(12.9898, 78.233))) * 43758.5453) - 0.5) * ditherStr;
  col = clamp(col + vec3<f32>(grain), vec3<f32>(0.0), vec3<f32>(1.0));
  return vec4<f32>(col, cM.a);
}
`;

// ---------------------------------------------------------------------------
// 15. AAA ArenaFloor (brushed steel + wet-stone puddles + molten cracks + ring-out chevrons)
// Matches scene3d/shaders/arena_floor.sel & shimu.scene3d.post.PostPackFloorUniforms.
// ---------------------------------------------------------------------------
export const ARENA_FLOOR_WGSL = /* wgsl */ `
struct LightData {
  posKind        : vec4<f32>,
  dirRange       : vec4<f32>,
  colorIntensity : vec4<f32>,
  extra          : vec4<f32>,
};
struct FrameUniforms {
  viewProj    : mat4x4<f32>,
  shadowVP0   : mat4x4<f32>,
  shadowVP1   : mat4x4<f32>,
  cameraPos   : vec4<f32>,
  ambientEnv  : vec4<f32>,
  fogParams   : vec4<f32>,
  lightCounts : vec4<u32>,
  lights      : array<LightData, 8>,
};
struct ArenaFloorUniforms {
  model           : mat4x4<f32>, // offset 0
  normalMat       : mat4x4<f32>, // offset 64
  floorParams     : vec4<f32>,   // offset 128: x=ringRadius, y=wetness, z=crackGlow, w=hazardPulse
  furnaceGlowTime : vec4<f32>,   // offset 144: rgb=furnaceColor, w=time
  hazardColorPad  : vec4<f32>,   // offset 160: rgb=hazardColor, w=0
  steelBasePad    : vec4<f32>,   // offset 176: rgb=steelBase, w=0
  stoneDarkPad    : vec4<f32>,   // offset 192: rgb=stoneDark, w=0
  rimColorPad     : vec4<f32>,   // offset 208: rgb=rimColor, w=0
};

@group(0) @binding(0) var<uniform> uFrame : FrameUniforms;
@group(0) @binding(2) var sShadow         : sampler_comparison;
@group(0) @binding(3) var tShadow0        : texture_depth_2d;
@group(0) @binding(4) var tShadow1        : texture_depth_2d;
@group(1) @binding(0) var<uniform> uModel : ArenaFloorUniforms;

struct VSIn {
  @location(0) pos    : vec3<f32>,
  @location(1) normal : vec3<f32>,
  @location(2) uv     : vec2<f32>,
};
struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) worldPos  : vec3<f32>,
  @location(1) worldNrm  : vec3<f32>,
};

@vertex
fn vs_arena_floor(in : VSIn) -> VSOut {
  var out : VSOut;
  let wp = uModel.model * vec4<f32>(in.pos, 1.0);
  out.worldPos = wp.xyz;
  out.worldNrm = (uModel.normalMat * vec4<f32>(in.normal, 0.0)).xyz;
  out.pos = uFrame.viewProj * wp;
  return out;
}

fn afSafeLen2(p : vec2<f32>) -> f32 {
  let m = max(abs(p.x), abs(p.y));
  let s = p / select(1.0, m, m > 0.0);
  return m * sqrt(dot(s, s));
}

fn afShadowTap(tex : texture_depth_2d, vp : mat4x4<f32>, wp : vec3<f32>) -> f32 {
  let clip = vp * vec4<f32>(wp, 1.0);
  let ndc = clip.xyz / max(clip.w, 1e-5);
  let uv = vec2<f32>(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  let inside = f32(uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0 && ndc.z >= 0.0 && ndc.z <= 1.0);
  let s = textureSampleCompareLevel(tex, sShadow, clamp(uv, vec2<f32>(0.0), vec2<f32>(1.0)), clamp(ndc.z - 0.002, 0.0, 1.0));
  return mix(1.0, s, inside);
}

@fragment
fn fs_arena_floor(in : VSOut) -> @location(0) vec4<f32> {
  let wp = in.worldPos;
  let dist = afSafeLen2(wp.xz);
  // Top-level uniform control flow for fwidth & shadow sampling.
  let fw = max(afSafeLen2(fwidth(wp.xz * 0.65)), 0.001);
  let sh0 = afShadowTap(tShadow0, uFrame.shadowVP0, wp);
  let sh1 = afShadowTap(tShadow1, uFrame.shadowVP1, wp);

  let ringRadius = max(uModel.floorParams.x, 1.5);
  let wetness = clamp(uModel.floorParams.y, 0.0, 1.0);
  let crackGlow = clamp(uModel.floorParams.z, 0.0, 2.0);
  let hazardPulse = clamp(uModel.floorParams.w, 0.0, 2.0);
  let furnaceGlow = uModel.furnaceGlowTime.rgb;
  let time = uModel.furnaceGlowTime.w;
  let hazardColor = uModel.hazardColorPad.rgb;
  let steelBase = uModel.steelBasePad.rgb;
  let stoneDark = uModel.stoneDarkPad.rgb;
  let rimColor = uModel.rimColorPad.rgb;

  let grainAA = clamp(1.0 - fw * 1.45, 0.0, 1.0);
  let nearMask = 1.0 - smoothstep(4.5, 11.5, dist);
  let rawGrain = 0.5 + 0.5 * sin(wp.x * 24.0 + sin(wp.z * 6.5) * 1.3);
  let grain = mix(0.5, rawGrain, nearMask * grainAA);
  let tile = fract((wp.x + 0.32 * wp.z) * 0.52);
  let tileDist = min(tile, 1.0 - tile);
  let seam = smoothstep(0.0, 0.018, tileDist);
  let bevel = (1.0 - smoothstep(0.010, 0.044, tileDist)) * smoothstep(0.002, 0.012, tileDist) * nearMask;

  let puddleField = 0.5 + 0.32 * sin(wp.x * 1.7 + wp.z * 1.3) + 0.24 * cos(wp.z * 2.4 - wp.x * 1.2);
  let puddle = smoothstep(0.48, 0.78, puddleField) * wetness;
  let rough = clamp(mix(0.46 - 0.16 * grain, 0.11, puddle), 0.08, 0.85);

  let crackA = abs(sin(wp.x * 1.85 + sin(wp.z * 2.4) * 1.25));
  let crackB = abs(cos(wp.z * 2.10 - cos(wp.x * 1.65) * 1.15));
  let crackLine = (1.0 - smoothstep(0.0, 0.075, min(crackA, crackB))) * (1.0 - seam * 0.55);
  let crackFlicker = 0.78 + 0.22 * sin(time * 3.8 + dist * 0.65);
  let molten = furnaceGlow * (crackLine * crackFlicker * crackGlow * (0.35 + 0.65 * smoothstep(2.5, max(ringRadius, 3.0), dist)));

  let edgeBand = smoothstep(ringRadius - 1.15, ringRadius - 0.38, dist) * (1.0 - smoothstep(ringRadius - 0.18, ringRadius + 0.08, dist));
  let angle = atan2(wp.z, wp.x);
  let chevron = smoothstep(-0.15, 0.45, sin(angle * 24.0 + dist * 5.2 - time * 2.6));
  let pulse = 0.55 + 0.45 * sin(time * 5.4);
  let hazard = hazardColor * (edgeBand * (0.35 + 0.65 * chevron) * pulse * hazardPulse);

  let n = normalize(in.worldNrm + vec3<f32>(0.0, 0.0001, 0.0));
  let v = normalize(uFrame.cameraPos.xyz - wp + vec3<f32>(0.0, 0.0, 0.0001));
  let bronze = vec3<f32>(0.14, 0.098, 0.064);
  let baseMix = mix(stoneDark, steelBase, 0.38 + 0.42 * grain);
  let wetDark = 1.0 - puddle * 0.28;
  let apron = 1.0 - 0.58 * smoothstep(ringRadius * 0.58, ringRadius + 1.5, dist);
  let albedo = mix(baseMix, bronze, (1.0 - seam) * 0.42) * (0.76 + 0.24 * seam) * wetDark * apron;

  var lit = uFrame.ambientEnv.rgb * albedo * 1.10;
  let lCount = min(uFrame.lightCounts.x, 8u);
  for (var i = 0u; i < lCount; i = i + 1u) {
    let L = uFrame.lights[i];
    let isDir = f32(u32(L.posKind.w + 0.5) == 0u);
    let toL = L.posKind.xyz - wp;
    let d = max(length(toL), 0.001);
    let delta = mix(toL / d, -L.dirRange.xyz, isDir);
    let ld = delta * inverseSqrt(max(dot(delta, delta), 1e-8));
    let rf = clamp(1.0 - d / max(L.dirRange.w, 0.001), 0.0, 1.0);
    let att = mix(rf * rf, 1.0, isDir);
    let sh = select(select(1.0, sh1, i == uFrame.lightCounts.w), sh0, i == uFrame.lightCounts.z);
    lit += albedo * L.colorIntensity.rgb * (L.colorIntensity.w * max(dot(n, ld), 0.0) * att * sh);
  }

  let keyDir = normalize(vec3<f32>(-0.36, 0.86, 0.35));
  let hKey = normalize(v + keyDir);
  let ndh = max(dot(n, hKey), 0.0);
  let brushDir = normalize(vec3<f32>(-0.32, 0.0, 1.0));
  let aniso = 1.0 - abs(dot(hKey, brushDir)) * 0.62;
  let specPow = mix(96.0, 24.0, rough);
  let specKey = pow(ndh, specPow) * aniso * (0.28 + 0.52 * puddle) * (0.7 + 0.3 * grain) * sh0;
  let specBevel = pow(ndh, 128.0) * 0.16 * bevel * sh0;

  let rimDir = normalize(vec3<f32>(0.65, 0.42, -0.62));
  let hRim = normalize(v + rimDir);
  let specRim = pow(max(dot(n, hRim), 0.0), mix(64.0, 18.0, rough)) * (0.14 + 0.28 * puddle);
  let fresnel = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0) * (0.10 + 0.22 * puddle);

  let outLit = lit + vec3<f32>(1.0, 0.72, 0.36) * (specKey + specBevel) + rimColor * (specRim + fresnel) + molten + hazard;
  let camDist = length(wp - uFrame.cameraPos.xyz);
  let fogAmt = clamp(1.0 - exp(-pow(camDist * uFrame.fogParams.w, 2.0)), 0.0, 0.85);
  return vec4<f32>(mix(outLit, uFrame.fogParams.rgb, fogAmt), 1.0);
}
`;

export const SHADERS = Object.freeze({
  shadow: SHADOW_WGSL,
  pbr: PBR_WGSL,
  foundrySteel: FOUNDRY_STEEL_WGSL,
  arenaFloor: ARENA_FLOOR_WGSL,
  surgeVfx: SURGE_VFX_WGSL,
  contactShadow: CONTACT_SHADOW_WGSL,
  contactInk: CONTACT_INK_WGSL,
  emberCompute: EMBER_COMPUTE_WGSL,
  emberRender: EMBER_RENDER_WGSL,
  ribbon: RIBBON_WGSL,
  particle: PARTICLE_WGSL,
  decal: DECAL_WGSL,
  bloom: BLOOM_WGSL,
  post: POST_WGSL,
  fxaaPost: FXAA_POST_WGSL,
});
