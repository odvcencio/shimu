# Changelog

## v0.7.0 (2026-12-29)

Pure-Kuda web, 3D, animation, audio, physics, game, and asset-pipeline milestone release. Zero `.go`, `.sh`, or `Makefile` files.

### Highlights
- **Web & Typography (`web/font`, `web/app`, `web/shell`):** zero-alloc `@font-face` CSS and `<link rel="preload">` HTML generators with strict descriptor sanitization, RFC 3629 `CollectCodepoints` / `FormatUnicodeRange`, web app runtime, and hardened `CueRecord16` / `rAF` shell decoding.
- **Scene3D & Selena (`scene3d/text`, `scene3d/shaders/text_msdf.sel`, `scene3d/stage`, `scene3d/camera`, `scene3d/vfx`, `scene3d/destruct`, `scene3d/gltf`, `web/scene3d`):** GPU MSDF text quad builder and Selena shader, Selena fibers/volumetrics/RayBVH bridge, AgX Punch tone mapping, Vogel shadows, atmospheric fog, procedural IBL fallback, `FxaaPost`, `ArenaFloor`, morph dissolve, dramatic camera + arena orbit, VFX trails/impacts, destructible debris, and Catmull-Rom smooth rotation loops.
- **Game & Netplay (`game/drama`, `game/arena3d`, `game/prove`, `input/actions`, `input/gamepad`, `netplay`):** announcer/drama director with heat clamping, 3D arena boundaries + guard gauge, deterministic replay/diff harness, SOCD-clean motion input + radial deadzone, and hardened WebRTC delay estimator + spectator snapshots.
- **Animation, Audio, Physics & Asset Pipeline (`animation/graph`, `animation/secondary`, `audio/synth`, `audio/score`, `physics/world`, `assetpipe/*`):** FK/IK/aim composer + motion matching, secondary spring chains, clamped synth/score sequencing, Frank-Wolfe GJK distance + warm-started constraints, KTX2 codec, IBL BRDF LUT baker, meshopt quantizer/meshlets, and keyframe motion decimator.

### Verification
- Spartan policy: `0` `.go`, `0` `.sh`, `0` `Makefile`.
- JS/MJS + real `naga` WGSL validation: `34/34` PASS (all 13 WGSL modules valid).
- Native Kuda package suites: `22/22` suites, `159/159` tests PASS.
