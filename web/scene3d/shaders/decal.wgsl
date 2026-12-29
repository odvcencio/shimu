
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
