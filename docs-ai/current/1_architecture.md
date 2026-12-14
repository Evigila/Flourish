# Current Flourish architecture

## Project constraints and SAF

Read [project constraints](project-constraints.md) alongside the root router and typed SAF configuration. `.agents/saf/SAF.json` is the framework release manifest. `.agents/saf/SAF.lock.json` separates bootstrap, installation and structural audit evidence. The synchronization and maintenance launchers use the shared `scripts/saf-core.ps1` helper. The project operation launchers are `debug.bat` and `scripts/release.bat`.

This is a responsibility/dependency map, not an exhaustive file tree or a fresh runtime acceptance claim. The complete pre-cleanup architecture and prior candidate narratives are archived. Source version defaults are declared in Directory.Build.props. Local preview overrides are recorded with their respective consumer checks.

## Source and package layers

| Boundary | Responsibility and dependency direction |
| --- | --- |
| Flourish.Core | Platform-neutral settings, project catalogs, commands, navigation, layout, text, profile and optional application services; no UI SDK, Windows target or source-project dependency |
| Blazor.Abstract | Public shell/component/text/configuration contracts; references Core |
| Blazor.Framework | Razor controls, geometry, browser behavior, progressive/native interaction, accessibility and static assets; references Abstract |
| Blazor.Design | Optional semantic palette, typography, theme/appearance and paint; references Framework/Abstract |
| Extensions.Culture.Blazor | Optional Essential.Culture.Blazor adapter, request negotiation, scoped text/session, browser preference persistence and LanguagePicker; references Framework |
| Flourish.Blazor aggregate | Dependency-only convenience package composing Abstract, Framework, Design and the Culture bridge; no aggregate assembly |
| WPF.Abstract/Framework/Design | Independent native contracts, controls/templates/geometry/lifecycle and optional paint; Framework uses Abstract, Design uses both; no Core/Blazor assembly dependency |
| Flourish.WPF aggregate | Dependency-only convenience package composing native layers; does not include its Culture adapter |
| Extensions.Culture.WPF | Optional Essential.Culture.Wpf adapter to native text contracts; caller-owned provider lifetime; references WPF.Framework |
| WinUI3 | Unpackable placeholder library and an empty-window Gallery; presence in the solution does not establish a functioning UI library |
| Gallery.Blazor | Interactive Server application, catalog/reflected API/default metadata, maintained executable examples and scoped fictional RecordStore |
| Gallery.WPF | Native application composing current production controls, optional Design and the Culture bridge |
| Tests and native diagnostic host | Maintained unit/render/event/DOM/STA/consumer checks and an optional Framework-only Web host; distinct from disposable outputs |

The root solution and four focused solutions group 22 projects and 33 declared local references. They are development graphs, not microservice orchestration. Exact project aliases/references, declarations and available package captures are in [dependencies](1_dependency.md#projects-and-source-reference-graph).

SDK 11 builds the entire graph. The Gallery applications, native diagnostic host, tests and WinUI placeholder target .NET 11. Core and the package-bearing Blazor and WPF layers retain their .NET 10 targets for existing consumers. The release workflow uses both runtime generations to exercise application and package-consumer paths.

## Runtime, state and resources

The Blazor Gallery is one ASP.NET Core/Kestrel process with browser HTTP/static assets and Interactive Server circuits. The Framework-only diagnostic host is separate and intentionally omits Design/Culture registration. WPF and WinUI Gallery entries are native desktop processes. No mandatory application database, cache server, message broker, authentication provider or remote business backend is introduced by these libraries.

Gallery business examples are fictional in-memory data; examples do not authorize real account/billing/security behavior. Optional Core settings/catalog services may persist to host-selected local configuration/project files, and credential persistence is a caller-supplied optional port. Library text catalogs are embedded; Gallery's seven functional Culture modules are build/publish resources. Immutable catalogs are shared while browser/circuit selection remains scoped. Optional Design appearance state does not itself implement refresh persistence.

WPF Framework links the shared Blazor caption JSON and Gallery links the maintained SVG as source resources, not browser/Blazor assembly dependencies. Checked-in Material Symbols font/codepoint/vector resources retain provenance and licenses and are required assets, including the common browser subset and full fallback. Configured Segoe UI/system text fonts are OS/browser choices, not an added Google font CDN.

Framework and Design CSS bundles are compiled from maintained source by build/CssBundle.targets and BundleCss.cs. Generated bundles/intermediates, output packages and one-off consumer projects are recreated by verification. DocFX tooling, templates, generated API sites and Pages deployment are removed; docs/ retains only SAF's empty structural marker. A future human-documentation framework is undecided. Gallery remains the runnable component/API reference.

## Composition and contracts

Framework owns geometry/state/interaction; optional Design owns supported semantic paint. Hosts own business values, permission/session/transport/persistence and approved brand configuration. Read [component contracts](component-api-organization.md), [Culture integration](culture-web-integration.md) and [native WPF](wpf-native-integration.md) for their technical boundaries; none defines a competing visual standard.

ShellHeader uses the configured Medium content measure for the inline-start brand and menu and the inline-end actions, with a separate menu row when the intrinsic controls exceed that measure. Its dock switches to Large and supports fixed host brand colors through shell-specific CSS properties. Header brand and context labels have separate theme accent opt-ins. Hosts may use DisableBrandLink to show a passive brand while retaining the docked home breadcrumb. NavigationTree shares the shell/surface renderer, stable identity and optional nested icons. Available, unselected third-level links use the theme accent and a text underline for hover and keyboard focus. Navigation labels are supplied by the host.

Blazor PageHeading retains the full heading in document flow. NavigationSurface and fixed ContentSurface can dock the title and original actions in their ShellHeader after the heading leaves view. The dock projects a localized breadcrumb trail from explicit ancestor links or the existing parent link, using the header's home link and marking the current page. Surfaces without a matching header retain the independent overlay. Scroll range does not collapse. PageHeading loading observes existing active sources without intercepting arbitrary host tasks. Native WPF retains its own scroll/template contract and manual display-scaling acceptance.

Notice is durable inline explanation; FloatingNotice supplies transient zero-flow feedback with repeated-message generations, lifetime progress/pause/reverse exit and shared SaveChangesBar docking. Both expose an optional Actions fragment for a separate control column beside the message, with Framework-owned geometry; absent actions preserve existing stacked markup. The dock measures the resulting natural row height and shares it with SaveChangesBar on wide screens; narrow viewports stack complete surfaces. The default timed feedback lifetime is 3,500ms, explicit zero is persistent and host business/hidden state is not overwritten by dismissal. UniformGrid elevation belongs to its occupied silhouette; internal separators do not create outside bottom/right borders or per-cell shadows.

AppUniformGrid uses equal automatic or explicitly counted columns for application shortcuts. The icon square composes an elevated Button for native navigation and disabled state. The caption below stays outside its hit area. Framework supplies layout and an icon focus ring. Design supplies light and dark icon interaction colors. The nine-dot AppLauncher composes the same tiles in a three-column popup. Hosts supply labels, icons, destinations and availability.

The application chrome source includes the launcher tagline and visible labels, the full-width ShellHeader with an independent launcher and passive brand, and PageHeading's registered parent and docked actions. NavigationPageMap supplies the route model for rails and breadcrumb projections. The Listed UniformGrid uses the shared grid controls with passive values, editable trailing content and a collapsible editor. Package-only consumer checks exercise these contracts and their bundled styles before tagging.

Standalone selection geometry follows standard input height. Embedded choice indicators remain compact trailing marks with selected-row contrast. Avatar owns decode/crop/zoom/reset/encode/lifecycle, while the host owns authorized persistence; stale callbacks cannot save another identity's image. Standard ProgressBar paint is single-color while indeterminate movement and reduced-motion behavior remain library-owned.

Generic Dialog handles controlled/awaited and browser-controlled pre-rendered views, modality, cancellation/focus and lifecycle. Host reconnect composites supply fixed protocol identifiers/semantic transitions while reusing Dialog/ProgressBar/Button. TutorialBoard is a host-driven milestone overview with a header progress entry, not authorization or modal confirmation. Blazor DataTable owns query, paging, column menus and keyed row selection. Registry, pool, worklist and read-only ListView presentations show the first selection column when the host opts in or an edit mode temporarily enables it. A host can bind selection and supply a toolbar action. Bulk inputs and grid cells are separate host-authored editor slots. Registries with a dedicated spreadsheet route retain their native link. Compact controls presentation independently of row actions and selection.

Centered Dialog accepts `data-f-form-dialog="true"` via AdditionalAttributes. [The form layout](../../src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/form-dialog.css) places the title above a numbered StepIndicator and keeps the existing body as the scroll container. Supply the indicator first, then a `data-f-form-content` block with an optional `h3` heading, description and FormLayout. Place fields directly in the form layout without PageBody so the dialog owns spacing. A native form or EditForm can enclose both siblings. The host controls step selection, validation and submission. The [Gallery draft example](../../src/Gallery.Flourish.Blazor/Components/Samples/Data/DialogSample.razor) uses standard Dialog actions. Unmarked dialogs, bottom sheets and independent StepIndicators keep their existing layouts.

## Operations and verification boundaries

| Entry or configuration | Responsibility |
| --- | --- |
| global.json, shared Build.props/targets and project files | SDK, source/Essential versions, identities, deterministic output and architecture-neutral package guards |
| debug.bat -> scripts/Start-Project.ps1 | Runnable-project allowlist, Gallery/diagnostic selection, restore/build/run with preserved configuration and working directory |
| scripts/release.bat -> Publish-Helper.ps1 | Prepare verification and separately confirmed publication of an annotated, suffixed release tag |
| ReleaseSettings, Test-Release, Verify-PackageSet and build checks | Six dependency-ordered Core/Blazor packages, required assets, source/Gallery/JS/script/CSS/catalog/changelog and isolated consumer checks |
| .github/workflows/build.yml | Build/test gate and tag-only NuGet Trusted Publishing; source push is not package publication |
| scripts/Convert-MaterialIcons.ps1 and Subset-MaterialIcons.py | Explicit development regeneration of existing licensed assets; not normal consumer build dependencies |
| scripts/origin.bat, scripts/local.bat and SAF skills | Framework sync, scoped backup/archive maintenance and independent structural audit/memory workflows. SAF metadata lives in .agents/saf/. |

Use [startup](local-startup.md) and [release procedure](nuget-release-integration.md). Existing tags, packages and archived release receipts are immutable. WPF/WinUI are outside the six-package publishing manifest. Rebuild/restore can recreate deleted outputs but do not establish manual appearance, desktop prerequisites, real consumers or publication success.

Remaining acceptance includes actual browser/native geometry, keyboard/focus/OS dialogs, high contrast/reduced motion, desktop architecture/XAML tooling, WASM/Interactive Auto and deployment-specific consumers. Unknown resource/license/runner metadata stays unknown. This consolidation does not run a full application audit, publish a package, certify an environment or update SAF audit completion.
