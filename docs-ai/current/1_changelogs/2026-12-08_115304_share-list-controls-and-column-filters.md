# Share Blazor list controls and add column filters

ListView previously rendered its own table with passive rows and no search or paging. It now composes DataTable in read-only mode. Both entries default to full controls and accept `Compact`. A compact local list displays all matching records, keeps the column headers and hides the top query and paging controls.

Each eligible column header opens its own panel. Choosing a sort direction or restoring source order is explicit. The top search and all nonblank column filters intersect before local sorting and paging. The local query reads each participating cell at most once per row during filtering. Static progressive directories reuse normalized visible text and the filtered result when paging. Remote consumers opt in by passing their accepted column-filter snapshot and applying the requested criteria on the server.

The Gallery demonstrates the full and compact variants of each list. The Blazor component suite passed 564 checks, the mocked DOM suite passed 91 and the Gallery passed its rendering and localization checks. Keyboard focus, panel placement and the layout at narrow widths remain manual acceptance items.
