
struct ContactInkFrame {
  viewProj : mat4x4<f32>,
  camRight : vec4<f32>, // xyz = right, w = viewportWidth
  camUp    : vec4<f32>, // xyz = up, w = viewportHeight
};
@group(0) @binding(0) var<uniform> uFrame : ContactInkFrame;

struct InstIn {
  @builtin(vertex_index) vid : u32,
  @location(0) posSize       : vec4<f32>, // xyz = world pos, w = pixelSize
  @location(1) rgba          : vec4<f32>, // rgb = color, a = alpha
  @location(2) motifPad      : vec4<f32>, // x = motif (0..11)
};
struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
  @location(1) color     : vec4<f32>,
  @location(2) params    : vec2<f32>, // x = motif, y = pixelSize
};

const INK_CORNERS = array<vec2<f32>, 6>(
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5,  0.5),
);

@vertex
fn vs_contact_ink(in : InstIn) -> VSOut {
  var out : VSOut;
  let corner = INK_CORNERS[in.vid];
  let centerClip = uFrame.viewProj * vec4<f32>(in.posSize.xyz, 1.0);
  let vp = vec2<f32>(max(uFrame.camRight.w, 1.0), max(uFrame.camUp.w, 1.0));
  let pxSize = max(in.posSize.w, 0.0);
  let ndcOff = (corner * pxSize * 2.0) / vp;
  out.pos = vec4<f32>(centerClip.xy + ndcOff * max(centerClip.w, 0.001), centerClip.z, centerClip.w);
  out.uv = corner + vec2<f32>(0.5, 0.5);
  out.color = in.rgba;
  out.params = vec2<f32>(in.motifPad.x, pxSize);
  return out;
}

@fragment
fn fs_contact_ink(in : VSOut) -> @location(0) vec4<f32> {
  let motif = in.params.x;
  let pointSize = in.params.y;
  let p = in.uv * 2.0 - vec2<f32>(1.0, 1.0);
  let radius = length(p);
  let feather = clamp(1.5 / max(pointSize, 1.0), 0.025, 0.16);
  let axis = vec2<f32>(p.x * 0.90 + p.y * 0.43, p.y * 0.90 - p.x * 0.43);
  let blade = abs(axis.x) + 5.4 * abs(axis.y);
  let barb = 2.3 * abs(axis.y) + 6.0 * abs(axis.x);
  let strike = 1.0 - smoothstep(0.86 - feather, 0.86 + feather, min(blade, barb));

  let ring = abs(radius - 0.66);
  let guardBand = 1.0 - smoothstep(0.08, 0.08 + feather, ring);
  let inner = 1.0 - smoothstep(0.06, 0.06 + feather, abs(radius - 0.37));
  let diamond = 1.0 - smoothstep(0.09, 0.09 + feather, abs(abs(p.x) + abs(p.y) - 0.73));
  let split = smoothstep(0.14, 0.26, abs(axis.y));
  let throwMark = guardBand * split;
  let surge = max(diamond * smoothstep(0.08, 0.24, abs(p.x)), inner);

  let guarded = mix(strike, guardBand, step(0.5, motif));
  let parried = mix(guarded, max(guardBand, inner), step(1.5, motif));
  let plated = mix(parried, diamond, step(2.5, motif));
  let grappled = mix(plated, throwMark, step(3.5, motif));
  let mark = mix(grappled, surge, step(4.5, motif));

  let glow = 1.0 - smoothstep(0.12, 0.98, radius);
  let core = 1.0 - smoothstep(0.12, 0.29 + feather, radius);
  let shock = guardBand * smoothstep(0.08, 0.32, abs(p.y));
  let sphere = max(core, max(shock * 0.83, glow * 0.76));
  let charge = max(sphere, strike * 0.92);
  let moon = abs(length(vec2<f32>(p.x * 0.72, p.y * 1.38)) - 0.61);
  let crescent = max(1.0 - smoothstep(0.09, 0.15 + feather, moon), glow * 0.48);
  let column = abs(p.x) * 1.8 + abs(p.y) * 0.74;
  let quake = max(1.0 - smoothstep(0.48, 0.56 + feather, column), glow * 0.58);
  let strip = 1.0 - smoothstep(0.14, 0.26 + feather, abs(p.y));
  let taper = 1.0 - smoothstep(0.26, 0.98, abs(p.x));
  let fringe = 1.0 - smoothstep(0.1, 0.91, abs(p.y));
  let ray = taper * max(strip, fringe * 0.68);
  let dart = 1.0 - smoothstep(0.78, 0.88 + feather, abs(p.x) + abs(p.y) * 3.7);
  let wave = mix(mix(charge, sphere, step(6.5, motif)), crescent, step(7.5, motif));
  let ground = mix(wave, quake, step(8.5, motif));
  let stream = mix(mix(ground, ray, step(9.5, motif)), dart, step(10.5, motif));
  let energy = step(5.5, motif);
  let filament = step(9.5, motif) * (1.0 - step(10.5, motif));
  let mote = 1.0 - smoothstep(13.0, 24.0, pointSize);
  let sparks = mix(strike, dart, step(6.5, motif));
  let ink = mix(max(mark, glow * 0.27), mix(stream, sparks, mote), energy);
  let hot = (1.0 - smoothstep(0.0, 0.38, radius)) * (1.0 - step(0.5, motif));
  let line = 1.0 - smoothstep(0.055, 0.15 + feather, abs(p.y));
  let white = mix(core, line * taper, filament);
  let tint = mix(in.color.rgb, in.color.rgb * in.color.rgb * in.color.rgb, energy);
  let color = mix(tint, vec3<f32>(1.0, 0.98, 0.87), max(hot, white * energy * 0.86));
  let alpha = clamp(ink * in.color.a, 0.0, 1.0);
  return vec4<f32>(color * (alpha * 1.45), alpha);
}
