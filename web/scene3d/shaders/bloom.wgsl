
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
