# Liquid Glass Studio

## Product

An interactive optical workbench for a standalone WebGL 2 glass renderer. The Studio lets an engineer inspect transmission, compare a material with a reference, tune it live and take the configuration into another application. The gallery demonstrates recognizable interface controls in rendered scenes.

## Audience and voice

Frontend engineers and interface designers. Use concise instrument labels and the optical terms used in the controls. Put feedback next to the action that caused it.

## Mood

Quiet desktop editing tool with a rich, large preview. A thin grid or text mode deliberately reveals transmission distortion. The chrome keeps its own contrast when the scene changes.

## Brand

Assumed direction for a new project. Near-black navy chrome, cool pale text and one warm copper accent. Compact app typography with a visible title, monospaced measurements and tabular digits. Use simple line icons, solid hairline borders and a single scene edge. The light theme preserves the same hierarchy. CSS tokens in studio own the definitive values.

## References

The seven user-supplied photographs define the rendered materials. Use the blue chat bubble for scattering, blue-gray controls for directional bevel lighting, spectral glass for transmission borders, the landscape for optical text separation, the control lineup for shape consistency, the macro photo for depth, and the timer for narrow saturated rims. Use the originals in the comparison view.

## Constraints

Keep scene pixels behind the glass available to the shader. Use responsive layouts, keyboard-operable controls and reduced-motion preferences. Chrome is the visual verification browser.

## Decisions log

- 2026-12-04. Split the workbench into a large stage and a material inspector. Put the gallery in a dedicated view and show the original photograph alongside a rendered comparison. The assumptions above follow the supplied brief and support autonomous iteration.
- 2026-12-05. Demo scene selector keeps Studio drafts when switching to Liquid Fusion or Chromatic Optics. The optics chart paints icons and labels into the backdrop so the same pixels move with the rays. The Geometry panel exposes fusion controls and manual pair links.

## Open questions

The brief leaves the Studio language and visual identity to implementation. The interface uses concise English optics terminology and includes Russian project documentation.
