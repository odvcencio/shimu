struct VSOut { @builtin(position) pos: vec4<f32>, @location(0) col: vec4<f32>, @location(1) uv: vec2<f32> };
struct Uniforms { aspect: f32, pad0: f32, pad1: f32, pad2: f32 };
@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var<storage, read> posBuf: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> colBuf: array<vec4<f32>>;
@vertex fn vs(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VSOut {
  var corners = array<vec2<f32>, 6>(vec2(-1.0,-1.0),vec2(1.0,-1.0),vec2(1.0,1.0),vec2(-1.0,-1.0),vec2(1.0,1.0),vec2(-1.0,1.0));
  let p = posBuf[iid]; let c = colBuf[iid];
  let persp = 26.0 / (26.0 + p.z + 8.0); let s = p.w * 0.044 * persp;
  let off = corners[vid] * s; var out: VSOut;
  out.pos = vec4((p.x * 0.068 * persp + off.x) / u.aspect, p.y * 0.068 * persp + off.y + 0.04, 0.0, 1.0);
  out.col = vec4(c.rgb, c.a * clamp(persp, 0.35, 1.0)); out.uv = corners[vid]; return out;
}
@fragment fn fs(in: VSOut) -> @location(0) vec4<f32> {
  let d = length(in.uv); let glow = exp(-d * d * 3.8);
  return vec4(in.col.rgb * glow, in.col.a * glow);
}
