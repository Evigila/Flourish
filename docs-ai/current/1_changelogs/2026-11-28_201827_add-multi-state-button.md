# Add MultiStateButton

Recorded on 2026-11-28 at 20:18:27 America/Sao_Paulo (UTC−03:00).

MultiStateButton presents the ordinary Button children of one caller-selected stage. An individual action uses the usual Button presentation. Adjacent actions touch and retain only their outside corners. Links, native submit buttons, callbacks, variants and disabled states use the existing Button implementation.

The group animates between measured stage widths and skips motion when reduced motion is requested. When the previous stage owned keyboard focus, the replacement prefers the enabled action marked with `data-f-multi-state-focus`. If all actions are disabled, the group itself receives focus. Removing the component releases its observers and animation. The Gallery demonstrates one, two and three actions in successive stages.

The Node DOM checks passed for width changes, interrupted motion, reduced motion, focus and removal. The Framework regression suite includes an SSR check of native links and form submitters. Full build and package verification are recorded with the consumer run.
