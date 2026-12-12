# Integrate the preview application chrome

The Colligere preview assembled local patches on the 1.4.16-release source. Flourish 1.4.18-release carried the shared list controls and selection work. Its source omitted the preview patches for Listed grids, launcher and header, route navigation and compact headings.

Flourish now owns those patches in library source, including the navigation page model, Listed editor and divider layout, launcher labels and tagline, header modes, rail markers and docked action sizing. Package-only consumers verify the resulting rendering and shipped styles. Publication requires the full local release gate before a tag can be created.

The local candidate built as six isolated 1.4.19-preview.1 packages and passed package content verification and 171 independent consumer checks. The source build and 365 JavaScript checks passed. Colligere built against the candidate and passed six focused application chrome and listed layout checks. The candidate is local verification evidence.
