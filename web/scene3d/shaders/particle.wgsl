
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
