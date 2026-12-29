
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
