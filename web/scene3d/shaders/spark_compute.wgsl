
struct SparkUniforms {
  dt : f32,
  time : f32,
  sparkHeat : f32,
  intensityBoost : f32,
  count : u32,
  _pad0 : u32,
  _pad1 : u32,
  _pad2 : u32,
};

struct Spark {
  posLife : vec4<f32>,
  velHeat : vec4<f32>,
};

@group(0) @binding(0) var<uniform> uSparks : SparkUniforms;
@group(0) @binding(1) var<storage, read_write> sparks : array<Spark>;

@compute @workgroup_size(64)
fn simulateSparks(@builtin(global_invocation_id) gid : vec3<u32>) {
  let i = gid.x;
  if ((i >= uSparks.count)) {
    return;
  }
  let fi = f32(i);
  let seedA = fract((sin(((fi * 12.9898) + 1.37)) * 43758.5453));
  let seedB = fract((sin(((fi * 78.2330) + 2.91)) * 43758.5453));
  let seedC = fract((sin(((fi * 39.4250) + 5.13)) * 43758.5453));
  var e = sparks[i];
  let dt = clamp(uSparks.dt, 0.001, 0.05);
  let heat = clamp(uSparks.sparkHeat, 0.0, 1.0);
  let boost = ((1.0 + (heat * 1.15)) + (clamp(uSparks.intensityBoost, 0.0, 1.0) * 0.85));
  let t = uSparks.time;
  let curlX = (sin((((e.posLife.y * 1.7) + (t * 1.4)) + (seedA * 6.2831853))) * (0.28 + (0.34 * seedB)));
  let curlZ = (cos((((e.posLife.x * 0.9) - (t * 1.1)) + (seedC * 6.2831853))) * (0.14 + (0.18 * seedA)));
  var px = (e.posLife.x + (((e.velHeat.x + curlX) * dt) * boost));
  var py = (e.posLife.y + ((((e.velHeat.y + 0.42) + (heat * 0.55)) * dt) * boost));
  var pz = (e.posLife.z + ((e.velHeat.z + curlZ) * dt));
  var life = (e.posLife.w + (dt * (0.16 + (0.22 * seedC))));
  if ((px < -6.0)) {
    px = 6.0;
  }
  if ((px > 6.0)) {
    px = -6.0;
  }
  if ((pz < -3.5)) {
    pz = 1.5;
  }
  if ((pz > 1.5)) {
    pz = -3.5;
  }
  var respawn : u32 = 0u;
  if ((py > 4.8)) {
    respawn = 1u;
  }
  if ((life >= 1.0)) {
    respawn = 1u;
  }
  if ((respawn == 1u)) {
    px = (-6.0 + (fract(((seedA + (t * 0.071)) + (fi * 0.017))) * 12.0));
    py = (0.1 + (seedB * 0.45));
    pz = (-3.5 + (fract((seedC + (t * 0.043))) * 5.0));
    life = 0.0;
  }
  let shimmer = (0.72 + (0.28 * sin(((t * (6.0 + (seedA * 8.0))) + (fi * 1.9)))));
  let intensity = clamp((((0.55 + (0.95 * heat)) + (0.55 * uSparks.intensityBoost)) * shimmer), 0.2, 2.4);
  e.posLife = vec4<f32>(px, py, pz, life);
  e.velHeat = vec4<f32>(e.velHeat.x, e.velHeat.y, e.velHeat.z, intensity);
  sparks[i] = e;
}
