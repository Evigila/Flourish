# Read app tile colors after browser paint

The Windows-hosted master run and both attempts of [the 1.4.13-release tag workflow](https://github.com/Evigila/Flourish/actions/runs/46301697129) failed when the launcher fixture read its beige resting background immediately after requesting hover. The publish job was skipped. The immutable tag remains at its original commit.

The 1.4.14-release candidate activates the browser page, enables focus emulation and waits for two animation frames before reading computed styles. The test now checks the expected beige resting surface, deep gold hover and focus surfaces, white hover foreground, passive label and tile-only focus ring in both themes. A failed hover assertion records the browser's focus, visibility, hover and forced-color state.

Local release preparation passed for all six packages, including 53 browser fixture checks with zero skips and 155 package-consumer checks.

The subsequent hosted master run reported that its initial surface was already deep gold. The fixture now moves the pointer to a verified point outside the tile and clears focus before capturing each theme's idle state.
