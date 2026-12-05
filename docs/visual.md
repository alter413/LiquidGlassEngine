# Visual checks

## Dispersion

In Chromatic Optics, the bevel passes across white symbols and colored samples. The color fringes appear near the boundary and follow the refracted detail. With dispersion disabled, the background still bends. A pixel test checks the clean center, individual RGB offsets, and zero displacement when the shift limit is zero.

[Frames](../artifacts/optical-motion-final/chromatic-sheet.jpg) · [Recording](../artifacts/optical-motion-final/chromatic.webm)

## Fusion

The Liquid Fusion recording starts with two connected shapes and a separate rotated shape. As the third shape moves closer, it joins the contour and then separates again. The shader evaluates the distance to the merged surface, so it shades the bridge and the rest of the body in a single pass. At the middle of the bridge, the shader dampens the normal when the field gradient weakens. This prevents a sharp highlight inside the glass.

[Frames](../artifacts/optical-motion-final/fusion-sheet.jpg) · [Recording](../artifacts/optical-motion-final/fusion.webm)

## Reproduce the checks

With Google Chrome installed, run `npm run dev` and then `node scripts/optical-motion.mjs` in another terminal. Set `LIQUID_GLASS_FILE` to test the standalone HTML. Run the browser test suite with `npm run test:chrome`.

The public comparison scenes use baseline renders produced by the project. To use your own comparison images locally, add JPEGs named `1.jpg` through `7.jpg` to `studio/assets/references/` and restart the server. Git ignores that directory.
