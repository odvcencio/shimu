
struct SparkRenderFrame {
  viewProj : mat4x4<f32>,
  camRight : vec4<f32>,
  camUp    : vec4<f32>,
};
struct Spark {
  posLife : vec4<f32>,
  velHeat : vec4<f32>,
};
@group(0) @binding(0) var<uniform> uFrame : SparkRenderFrame;
@group(0) @binding(1) var<storage, read> sparks : array<Spark>;

struct VSOut {
  @builtin(position) pos : vec4<f32>,
  @location(0) uv        : vec2<f32>,
  @location(1) color     : vec4<f32>,
};

const SPARK_CORNERS = array<vec2<f32>, 6>(
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5, -0.5),
  vec2<f32>( 0.5,  0.5),
  vec2<f32>(-0.5,  0.5),
);

@vertex
fn vs_spark(@builtin(vertex_index) vid : u32, @builtin(instance_index) iid : u32) -> VSOut {
  var out : VSOut;
  let e = sparks[iid];
  let corner = SPARK_CORNERS[vid];
  let life = clamp(e.posLife.w, 0.0, 1.0);
  let fadeIn = smoothstep(0.0, 0.12, life);
  let fadeOut = 1.0 - smoothstep(0.68, 1.0, life);
  let sz = mix(0.055, 0.022, life) * (0.75 + 0.35 * clamp(e.velHeat.w, 0.0, 1.5));
  let wp = e.posLife.xyz + uFrame.camRight.xyz * (corner.x * sz) + uFrame.camUp.xyz * (corner.y * sz);
  out.pos = uFrame.viewProj * vec4<f32>(wp, 1.0);
  out.uv = corner + vec2<f32>(0.5, 0.5);
  let hotCol = vec3<f32>(1.0, 0.88, 0.42);
  let coolCol = vec3<f32>(0.96, 0.24, 0.06);
  let col = mix(hotCol, coolCol, smoothstep(0.15, 0.92, life));
  let alpha = clamp(fadeIn * fadeOut * e.velHeat.w * 0.58, 0.0, 1.0);
  out.color = vec4<f32>(col, alpha);
  return out;
}

@fragment
fn fs_spark(in : VSOut) -> @location(0) vec4<f32> {
  let p = in.uv * 2.0 - vec2<f32>(1.0, 1.0);
  let r = length(p);
  let glow = 1.0 - smoothstep(0.06, 1.0, r);
  let core = 1.0 - smoothstep(0.0, 0.30, r);
  let rgb = mix(in.color.rgb, vec3<f32>(1.0, 0.97, 0.85), core * 0.6);
  let alpha = clamp(glow * in.color.a, 0.0, 1.0);
  return vec4<f32>(rgb * (alpha * 1.65), alpha);
}
