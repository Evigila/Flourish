# Refine application grids and the nine-dot launcher

Recorded on 2026-11-28 at 20:16:26 in America/Sao_Paulo (UTC-03:00).

AppUniformGrid accepts an optional positive Columns count. Fixed tracks fit the available width with proportional gaps. Omitting Columns preserves automatic columns. Glyphs and images adapt to their icon squares as tracks narrow.

AppUniformGridButton keeps hover, press and keyboard focus feedback on its rounded icon. The visible label and hit area retain the normal unpainted tile surface. AppLauncher uses a three-column AppUniformGrid and shared tiles inside its existing named popup. Links retain native navigation and menu keyboard handling.

The Blazor solution built with zero warnings and errors. Framework passed 547 checks, Gallery passed 9689 checks and localization passed 26545 checks. The automated ActionMenu suite passed all 53 checks, including five equal tracks at 250px without horizontal overflow, a three-column launcher and icon-only interaction paint in Light and Dark.
