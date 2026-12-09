# Separate list selection from editing

São Paulo, 2026-12-08 16:32:57 (UTC−03:00).

DataTable previously rendered row checkboxes only when the host entered bulk editing. It also omitted the advanced menu unless a registry supplied a bulk callback or a spreadsheet link. Full registries, pools, worklists and ListView now show both modes. A host can provide bulk fields, per-cell grid editors, or its existing spreadsheet route. Getter-only projections identify their fields as read-only, and withdrawing a host editing callback also withdraws its bulk inputs.

The first table column and each card carry selection independently of editor mode. `ItemKey` identifies rows across paging and view changes. `SelectedItems`, `SelectionChanged` and `SelectionActions` support controlled selection and a shared toolbar action. Select-all changes only the matching rows already loaded. Static progressive directories implement the same matching and checkbox behavior against their rendered DOM. Compact lists retain their selection column while hiding the external toolbar.

The Blazor harness passed 569 checks, the browser module passed 93 mocked DOM checks and Gallery built without warnings or errors. Manual acceptance covers sticky selection during horizontal scrolling, keyboard checkbox focus and edit mode transitions in the Gallery.
