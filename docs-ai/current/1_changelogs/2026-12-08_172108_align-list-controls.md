# Align list controls

DataTable uses a shared section gap for search, toolbar, body states and footer. Search retains its host content slot. Advanced editing appears before the view switch and remains available in the toolbar for list purposes without a view switch.

The Design toolbar aligns outer controls to the standard control height. The pager buttons, page field and view buttons use the same inset height. The selection column derives its width from the square checkbox and cell padding. Table and card action menus use the same control height.

The Blazor harness passed 570 checks, including toolbar order and the shared spacing rules. The mocked DOM suite passed 93 checks.
