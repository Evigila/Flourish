# Refine the Blazor list controls and table edge

Column menu triggers use the Underline variant and retain keyboard focus and visible sort and filter indicators. The view switch uses two icons with localized tooltips and pressed state, including in static progressive directories.

The upper toolbar shows the current item range, page navigation and supported view and column display controls. The footer shows page navigation and the page-size selector. Advanced editing appears in the search area for registries that declare an edit action. Both page navigators share the same state.

An empty filler column competed with record widths in the fixed table layout. The final data column now takes the spare viewport width, and only the real columns determine the minimum scrollable width. Resize grips stay within column bounds. The progressive display controller reorders data columns ahead of the sticky action column.

Verification passed for 564 Blazor checks, 92 mocked DOM checks, 43 style checks and the Gallery rendering suite. The actual browser scroll edge remains a manual acceptance item.
