# Unavailable buttons acquired an outline

The carousel's Quiet arrows use ARIA-disabled at the ends of the track. The shared unavailable Button rule applied the border role to every variant through both the native disabled and ARIA-disabled selectors. Its higher specificity painted the transparent border of a Quiet button.

Button paint now keeps the idle variant's border through the unavailable state. Secondary retains its outline. Quiet keeps the transparent border that reserves its normal geometry. Elevated retains its existing unavailable surface and shadow. Foreground, cursor, focus, and interaction behavior remain unchanged.

The palette regression checks native disabled buttons, ARIA-disabled buttons, and ARIA-disabled links, including hover and active states. The palette, customized native select, and carousel Node suites passed all 88 checks. Visual acceptance remains pending.
