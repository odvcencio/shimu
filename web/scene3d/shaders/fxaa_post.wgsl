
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
