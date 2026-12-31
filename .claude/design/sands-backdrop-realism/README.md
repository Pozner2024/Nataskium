# Sands of Time · offline backdrop refinement

The checked-in WebP plates are generated from the existing Blender plates (baseline `a8b956a`) using the exact terrain and projection cameras. The offline WebGL pass adds irregular world-space wind ripples, fine sand grain, aerial perspective, and subtle high-altitude cloud wisps. It does not change scene geometry, lighting direction, the runtime shaders, timing, audio, or playback costs.

From the repository root with dependencies installed, run:

```sh
export OUTPUT_DIR=/tmp/nataskium-sands-backdrop
# Optional for isolated worktrees: export NODE_MODULES=/path/to/Nataskium/node_modules
# Optional: export CHROME_PATH=/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome
node .claude/design/sands-backdrop-realism/bake.cjs
node .claude/design/sands-backdrop-realism/run.cjs
node .claude/design/sands-backdrop-realism/preview.cjs
node .claude/design/sands-backdrop-realism/run-preview.cjs
```

The first two steps export six replacement plates. The last two render actual scene snapshots with 200,000 grains at several timeline positions in both orientations. The `wide-1600-0.webp` and `tall-900-0.webp` are matching first-frame posters. Preview and picker images are derived from the wide poster (480×270 and 402×302 respectively, center-cropped). No files in the application are overwritten by the scripts.
