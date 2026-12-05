# Centered containers and header breadcrumbs

- Renamed the Blazor centered container choices to Medium and Large and added Small. Medium retains the configured reference width, Large uses the available width with minimized side gutters, and Small caps the measure at 720px. PageBody and ContentContainer expose all three choices.
- Made ShellHeader use Medium for its brand, navigation and action groups and Large when a page heading docks. The menu moves to a second row when its controls cannot fit.
- Added a theme-independent host color override for the header surface and scoped controls. Docked heading actions preserve the header foreground and interaction colors while retaining the original controls.
- Added localized breadcrumb links to docked headings in navigation and fixed content surfaces. The header home link and the existing parent link form the default ancestry. Hosts can instead supply ordered ancestors to PageHeading.Breadcrumbs for deeper routes.
- Verified the Blazor rendering and API suite and the focused header, heading, container and native-select Node suites. Automatic browser interaction and visual acceptance were outside this task's verification mode.
