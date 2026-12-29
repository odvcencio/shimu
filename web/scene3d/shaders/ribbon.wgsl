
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
