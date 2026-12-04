# Register the optional Amethyst palette

- Design configuration accepts `Flourish:Appearance:Palette = Amethyst`. The theme provider carries the palette class with the light, dark or system mode.
- The palette maps the five supplied swatches to the existing color roles. Light canvas, surface and chrome use the same off-white, while tinted interaction states and dark-mode backgrounds remain distinct.
- Hosts with no palette selection retain the default palette. The shared button, grid, form and navigation styles continue to consume their existing role variables.
- Verified the Release build, all six local `1.4.15-preview.5` archives, 550 Blazor checks and 45 selected JavaScript and CSS checks. The palette checks cover both modes and validate contrast for shared reading, interaction and warning colors.
