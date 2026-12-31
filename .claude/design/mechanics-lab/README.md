# Mechanics laboratory backdrop

Original Blender scene, generated procedurally using `render_lab.py`. The shipped WebP uses the softer EEVEE variant, with a subdued oscilloscope trace:

```sh
blender -b lab.blend --python variant.py
cwebp -q 82 lab-v2.png -o ../../../apps/web/src/entities/intro-theme/mechanics/lab.webp
```

Run from this directory. The background contains no third-party artwork.
