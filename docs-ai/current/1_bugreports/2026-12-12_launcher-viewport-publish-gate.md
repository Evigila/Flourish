# Measure launcher and service menu at the same viewport

The [Windows master build for `1be85e7`](https://github.com/Evigila/Flourish/actions/runs/49007150723) failed before the `1.5.0-release.145048` tag. The launcher fixture changed DevTools device metrics on a loaded page and sampled both menu panels immediately. On the runner, the launcher still measured 448 pixels while the reference menu measured the expected narrow width of 296 pixels.

The fixture now sets device metrics before navigating, reads back the document viewport, and opens a fresh browser document at each test width. It checks the exact launcher width at 320 and 1280 pixels, then compares the launcher and reference heading geometry, caption wrapping, and tile centering. The changes are in the test harness. The package source remains identical to the pinned preview.
