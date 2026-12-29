
struct SurgeUniforms {
  viewProj  : mat4x4<f32>,
  model     : mat4x4<f32>,
  normalMat : mat4x4<f32>,
  cameraPos : vec4<f32>,
  baseColor : vec4<f32>, // w = opacity
  coreColor : vec4<f32>, // w = fallback opacity
  extra     : vec4<f32>, // x = softness (0..1)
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
};

@vertex
fn vs_contact_shadow(in : VSIn) -> VSOut {
  var out : VSOut;
  let wp = u.model * vec4<f32>(in.pos, 1.0);
  out.pos = u.viewProj * wp;
  out.uv = in.uv;
  return out;
}

fn csSafeLen2(p : vec2<f32>) -> f32 {
  let m = max(abs(p.x), abs(p.y));
  let s = p / select(1.0, m, m > 0.0);
  return m * sqrt(dot(s, s));
}

@fragment
fn fs_contact_shadow(in : VSOut) -> @location(0) vec4<f32> {
  let opacity = clamp(u.baseColor.w, 0.0, 1.0);
  let softness = clamp(u.extra.x, 0.0, 1.0);
  let p = in.uv * 2.0 - vec2<f32>(1.0, 1.0);
  let dist = csSafeLen2(p);
  let inner = clamp(0.18 + (1.0 - softness) * 0.42, 0.05, 0.75);
  let core = 1.0 - smoothstep(inner, 0.98, dist);
  let alpha = clamp(core * core * opacity, 0.0, 0.88);
  return vec4<f32>(0.02, 0.02, 0.03, alpha);
}
