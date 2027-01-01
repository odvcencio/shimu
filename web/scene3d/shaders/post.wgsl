
struct PostUniforms {
  // x=bloomStrength, y=exposure, z=contrast, w=saturation
  grade0      : vec4<f32>,
  // x=vignette, y=strength (StageFilm), z=shockRadius, w=shockStrength
  film0       : vec4<f32>,
  // xy=shockCenter, z=accentPulse, w=speedLines
  film1       : vec4<f32>,
  // xyz=accentTint, w=impactFlash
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
  let accentPulse   = u.film1.z;
  let speedLines    = u.film1.w;
  let accentTint    = u.film2.xyz;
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
  let heatBoost = 1.0 + clamp(accentPulse, 0.0, 1.0) * 0.72;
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
  let ringGlow = mix(accentTint, vec3<f32>(1.0, 0.96, 0.88), clamp(ripple, 0.0, 1.0)) * collar;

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

  // Anamorphic warm stage flare lift.
  let flareHoriz = smoothstep(0.16, 0.40, uv.y) * (1.0 - smoothstep(0.54, 0.78, uv.y));
  let flareLum = luma709(max((flareL + flareR) * 0.5 - vec3<f32>(0.58), vec3<f32>(0.0)));
  let anamorphicLift = vec3<f32>(1.0, 0.54, 0.18) * (flareLum * flareHoriz * 0.16);

  let bloomKey = max(microBase - vec3<f32>(0.68), vec3<f32>(0.0));
  let halation = bloomKey * vec3<f32>(1.0, 0.62, 0.30) * 0.26;
  let filmVig = 1.0 - smoothstep(0.24, 0.95, safeLen2((uv - vec2<f32>(0.5)) * vec2<f32>(1.0, 1.15))) * 0.24;

  // Directional corner accent aura + flash edge glow.
  let cornerVec = (uv - vec2<f32>(0.5)) * vec2<f32>(1.0, 1.22);
  let cornerDist = safeLen2(cornerVec);
  let cornerAngle = atan2(cornerVec.y, cornerVec.x);
  let edgeMask = smoothstep(0.28, 0.88, cornerDist);
  let cornerWave = 0.86 + 0.14 * sin(cornerAngle * 3.0 + heatTime * 7.5);
  let accentAura = accentTint * (edgeMask * clamp(accentPulse, 0.0, 1.0) * cornerWave * 0.26);
  let impactEdgeGlow = mix(accentTint, vec3<f32>(1.0, 0.90, 0.68), 0.45) * (edgeMask * clamp(impactFlash, 0.0, 1.0) * 0.22 * impactActive);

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
    let streakTint = mix(accentTint, vec3<f32>(1.0, 0.96, 0.88), 0.55);
    streakGlow = streakTint * (streakPattern * radialMask * speedLines * 0.52);
  }

  let halated = microBase * split + halation + anamorphicLift + ringGlow;
  let graded = clamp(halated * filmVig + accentAura + impactEdgeGlow + streakGlow, vec3<f32>(0.0), vec3<f32>(1.0));
  let dithered = dither8(graded, uv * res);
  let result = mix(source, dithered, clamp(strength, 0.0, 1.0));
  return vec4<f32>(result, 1.0);
}
