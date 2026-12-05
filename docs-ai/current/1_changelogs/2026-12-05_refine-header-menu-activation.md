# Refine header menu activation and calls to action

- Added explicit activation to ServiceMenu while preserving the hover and focus defaults. The existing popup controller still handles keyboard navigation, touch and dismissal.
- Reduced space between the ShellHeader brand and navigation. Hosts can adjust the displayed wordmark's size and vertical alignment through shell-specific CSS properties.
- Added an optional decorative trailing arrow for labeled Button controls. The arrow reveals on hover or keyboard focus without resizing the button, and its translation is disabled when reduced motion is requested.
