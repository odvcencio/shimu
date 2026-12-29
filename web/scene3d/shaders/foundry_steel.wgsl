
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
