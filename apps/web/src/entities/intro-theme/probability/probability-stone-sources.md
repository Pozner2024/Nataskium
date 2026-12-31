# Probability dark theme: stone maps

The texture `probability-stone-atlas.webp` is a compact **256 × 256 lossless WebP** with two independent luminance maps packed into RGB. Use linear RGBA upload (not sRGB) and `MIRRORED_REPEAT` to avoid seams. The red channel is dark slate and the green channel is pale marble; blue is a neutral constant.

Both assets are freely available from Poly Haven under [CC0](https://polyhaven.com/license):

- [Marble 01](https://polyhaven.com/a/marble_01), Rob Tuytel: [original 2K diffuse](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/marble_01/marble_01_diff_2k.jpg), MD5 `4eeefea16242cecb3b429ac0c8f88740`. Crop `(1050, 490, 1380, 820)` pixels (tile interior), grayscale, Lanczos resample to 256 × 256, normalize luminance to mean 128 and standard deviation 28, clamped to 16–240.
- [Slate Floor](https://polyhaven.com/a/slate_floor), Dimitrios Savva: [original 2K diffuse](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/slate_floor/slate_floor_diff_2k.jpg), MD5 `0ef9a6e817feafbca2d419d3ab8c15db`. Crop `(828, 810, 1108, 1090)` pixels (slab interior), same transform.

Downloaded through the official [Poly Haven API](https://api.polyhaven.com/), both source JPEG checksums verified against the API.
