# Default Blazor typography to Google Sans Flex

- Default both the Design appearance service and CSS to Google Sans Flex. Retain Noto Sans, Noto Sans SC, and then generic sans-serif for missing glyphs. Gallery inherits the library default, and a consumer's explicit font choice still takes precedence.
- Bundle the official Google Fonts v28 Latin, Latin Extended, and Vietnamese variable WOFF2 subsets with the SIL Open Font License 1.1 notice. Unicode ranges limit network transfer to required subsets. The [source manifest](../../../src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/fonts/google-sans-flex/sources.json) pins upstream paths, file lengths, and SHA-256 hashes.
- All 42 focused stylesheet checks passed. The Design project's content items include the three fonts and both metadata files. The package verifier now checks the Google Sans Flex and Noto files against their manifests.
