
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
