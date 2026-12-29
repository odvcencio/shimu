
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
