# App grid appearance and sorting

Date: 2026-12-04, America/Sao_Paulo (UTC-03:00).

AppUniformGrid uses white normal-weight body labels with a text shadow, a 20 px default row gap, and white tile surfaces with elevation on hover. Hosts can set the label foreground, shadow and row gap per grid. The header launcher keeps its compact menu spacing and theme foreground. Tile activation and its pressed transform are preserved.

Static launchers can opt into browser-managed ordering with AppUniformGrid.OrderStorageKey and stable AppUniformGridButton.ItemKey values. Dragging a tile and using Shift+Left/Right change its DOM, reading and tab order. The browser restores the order by key and includes newly available tiles. Component consumers with interactive child rendering keep ownership of their DOM order.
