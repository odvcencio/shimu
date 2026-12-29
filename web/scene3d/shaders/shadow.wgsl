
struct ShadowFrame {
  lightViewProj : mat4x4<f32>,
};
// Must match PBR_WGSL ModelUniforms byte-for-byte so skinMeta.x sits at byte 192 (float[48]).
struct ModelUniforms {
  model           : mat4x4<f32>, // offset 0
  normalMat       : mat4x4<f32>, // offset 64
  baseColor       : vec4<f32>,   // offset 128
  emissiveHit     : vec4<f32>,   // offset 144
  pbrParams       : vec4<f32>,   // offset 160
  rimColorFlags   : vec4<f32>,   // offset 176
  skinMeta        : vec4<u32>,   // offset 192: x = jointOffset, y = skinned, z = pad, w = pad
};

@group(0) @binding(0) var<uniform> uFrame : ShadowFrame;
@group(1) @binding(0) var<uniform> uModel : ModelUniforms;
@group(1) @binding(1) var<storage, read> uJoints : array<mat4x4<f32>>;

struct StaticIn {
  @location(0) pos : vec3<f32>,
};

struct SkinnedIn {
  @location(0) pos     : vec3<f32>,
  @location(3) joints  : vec4<u32>,
  @location(4) weights : vec4<f32>,
};

@vertex
fn vs_static(in : StaticIn) -> @builtin(position) vec4<f32> {
  return uFrame.lightViewProj * uModel.model * vec4<f32>(in.pos, 1.0);
}

@vertex
fn vs_skinned(in : SkinnedIn) -> @builtin(position) vec4<f32> {
  let wSum = in.weights.x + in.weights.y + in.weights.z + in.weights.w;
  let invW = select(1.0, 1.0 / wSum, wSum > 0.0001);
  let w = in.weights * invW;
  let base = uModel.skinMeta.x;
  let skinMat =
    uJoints[base + in.joints.x] * w.x +
    uJoints[base + in.joints.y] * w.y +
    uJoints[base + in.joints.z] * w.z +
    uJoints[base + in.joints.w] * w.w;
  let worldPos = uModel.model * skinMat * vec4<f32>(in.pos, 1.0);
  return uFrame.lightViewProj * worldPos;
}
