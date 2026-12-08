# Component contracts and composition

Use actual component source, styles, public parameters and executable Gallery/API metadata as authority. This current map consolidates dated layout/convergence reports; archived originals retain exact history and tests. It does not authorize API changes or supply a competing visual specification.

## One production entry per responsibility

General and Scenario are complete production entries; Scenario is purpose-specific rather than experimental. BuildingBlock is a composition helper without a complete standalone lifecycle. Source folders/Primitives naming are not a separate deployment or compatibility classification. Retired public entries are removed rather than forwarded by aliases.

| Responsibility | Current composition |
| --- | --- |
| Interactive records | DataTable/TableColumn/TableSearchRequest/TableData: local or remote search/sort, paging, list/cards/display, retained editors and declared bulk operations |
| Read-only records | Blazor ListView shares the DataTable search, column menus, display and pagination controls. Rows remain passive and can contain host-supplied buttons or links. |
| Spreadsheet editing | EditingGrid owns cell state, composite editors, keyboard/clipboard and explicit host-accepted snapshots |
| Multiple selection | MultiSelectBox with MultiSelectOption and complete MultiSelectChange snapshots; shared selection renderer also serves supported display members |
| Scalar/reference/candidate choice | Bound or Standalone SelectBox, nullable ReferenceDropdown and SearchAutocomplete have distinct parsing/query/selection contracts |
| Native choice navigation | NavigationChoices/NavigationChoiceItem supplies same-site GET alternatives and current-page semantics, not authentication or ARIA-tab transport |
| Validation | Field and standalone ValidationMessages share one message renderer; hidden/cross-field errors remain accessible |
| Dialog/confirmation | Dialog handles retained content, awaited result, centered/bottom presentation, modality/focus and browser-controlled views; only explicit acceptance may advance host mutation |
| Command menus | ActionMenu generated Actions or mutually exclusive native ChildContent, plus SplitButton/ServiceMenu for their actual supported semantics |
| Inline action stages | MultiStateButton composes ordinary Button children into one current stage. The host owns State and callbacks. The group joins adjacent actions, animates width with reduced-motion support, and restores focus only when the earlier stage owned it. |
| Tutorials | TutorialBoard presents host-owned milestone completion/eligibility through a compact progress entry and nonmodal overview |
| Feedback | Notice/NoticeTrigger for supported explanation; FloatingNotice wraps transient feedback and shared action docking |
| Forms/actions/tiles | FormLayout, Field, FormGroup, FormActions and InlineActions; UniformGridButton is an actual tiled finite action/choice |
| Application shortcuts | AppUniformGrid lays out native AppUniformGridButton links or actions in equal-width responsive columns |
| Identity/content | Avatar, LogoDisplayer, Card, CopyText, DisplayBoard and Icon retain their distinct information/accessibility/lifecycle responsibilities |
| Shell/navigation/titles | ApplicationShell, NavigationSurface, NavigationTree, ShellHeader, PageHeading, SectionNavigator and BackToTop |
| Appearance/text | Optional Design AppearancePalette/service and optional Culture adapter through neutral text contracts |

Do not merge similar names or children before the replacement preserves complete behavior, semantics, accessibility and lifecycle. Bound inputs require the EditContext/parsing/validation protocol; Standalone inputs preserve native unbound GET/POST values. Disclosure and controlled ToggleSection, Card and staged OfferCard, or ProgressBar and ProgressRing are not interchangeable simply because their paint resembles another control.

Use `Disclosure` for independent expandable content. Its native summary is a full-width row with an accessible title and a decorative plus/minus indicator. Set `--f-disclosure-content-inset-end:0` on a disclosure whose contents need the full row width. Use `DisclosureGroup` for adjacent rows with optional bulk actions. Supply `ExpandAllLabel`, `CollapseAllLabel` or both in the host language. Browser enhancement enables the action row and changes the open state only of direct Disclosure children in the group. The individual native disclosures work before enhancement, including static server-rendered pages.

## Data and action ownership

Hosts retain business records, stable IDs, permission checks, versions, server search/paging, confirmation meaning, persistence and error state. Component visibility is not an access boundary. A loaded browser page is not the complete remote dataset. Shared table paging must not be wrapped in an independent competing pager.

Blazor DataTable and ListView default to full controls. Set `Compact` to hide the top search and toolbar and show all matching local rows. Each supported column header opens a panel with its available sort directions and live filter. The top search matches any searchable column in its scope. Every nonempty column filter must also match its own column. Local lists filter before sorting and paging. A remote host that supports this query supplies `ColumnFilters` and applies the snapshot from its search or query callback across the authorized dataset.

Column menus use the Underline trigger. The upper toolbar puts the item range and page navigation beside the icon-only list/card switch and column display control. The footer pairs the same page navigation state with the page-size selector. Advanced editing appears with the search controls when a registry declares an edit action. The last data column fills spare width in the table, and the resize grip stays within the table edge.

ReferenceDropdown uses Value/ValueChanged for a nullable scalar reference. MultiSelectBox Changed carries a complete validated order/selection snapshot rather than a scalar toggle. Search/create/bounds/fixed-member/order contracts must be preserved across asynchronous changes. Scalar null is distinct from false; invalid parsing must not silently notify or overwrite a model.

Supported Class/AdditionalAttributes and semantic/named slots are composition contracts, not authorization for host geometry or skin substitutes. Field.Actions holds associated ordinary actions separately from the input context. Native input names, ValueExpression, disabled/busy behavior, caret/masks and progressive form semantics remain explicit.

In Blazor Design, Field places the label of supported text, number and selection controls inside the rounded outline. Focus, an open picker or a value floats the same label onto the top edge. Custom input hints remain available on focus. Standard native and custom option selection surfaces retain their own styling. A Field containing an action or composite control without a field input keeps its external label layout.

Plain Button Text and ChildContent keep natural line boxes, and native buttons and links both center wrapped labels by default. Contextual styles retain their own label alignment. Button structured Text/Description/TrailingText remains one encoded action rather than several independently interactive elements. Native and interactive menu owners retain their own focus/disclosure behavior. A native details fallback is not a promise of enhanced arrow navigation before JavaScript.

## Layout, interaction and lifetime

ShellHeader exposes independent ServiceLauncher and Services slots. ServiceLauncher places an AppLauncher before the brand while Services follows the brand within the Medium container. Actions sit at the container's inline end. `DisableBrandLink` displays a passive logo and name with the same header alignment. `HomeHref` and `HomeAriaLabel` still supply the docked home breadcrumb when present. Hosts can supply a fixed semantic brand palette through the `--f-shell-header-background`, `--f-shell-header-foreground`, `--f-shell-header-hover` and `--f-shell-header-pressed` properties. AppLauncher displays a named nine-dot button and host-supplied service links. The popup contains an AppUniformGrid with three columns. Its preferred width is 22rem, bounded by the viewport. Each AppUniformGridButton places its decorative ServiceLink.Icon above the visible label, with an Apps glyph fallback. The panel uses the shared popup keyboard, focus, dismissal and placement behavior. Links use ordinary document navigation for service handoffs. Empty launchers do not consume header space.

AppUniformGrid arranges shortcuts in equal-width columns and lets them wrap in document order. Set `Columns` to a positive count to retain that count at narrower widths. The default fits columns to available width. AppUniformGridButton keeps a visible text name below a decorative Material Symbols glyph or an app image. Compose with Href for a link and OnClick for a local action. Disabled uses standard Button behavior. A host can set native navigation attributes such as `data-enhance-nav="false"` on cross-service links. Framework owns sizing and focus, while Design supplies theme paint. In Design, the icon square rests on beige and uses dark gold with white glyph ink during hover, pressing and keyboard focus. Decorative logo files keep their own colors. The elevated icon square is the native link or button. Text remains a passive caption below it and supplies its default accessible name.

UniformGrid defaults to 182px maximum Rectangle height and a 20:7 aspect ratio, with the original automatic horizontal wrapping threshold. Square defaults to a 196px maximum side. Explicit caps, fixed heights and ContentHeight preserve their sizing contract. UniformGridButton defaults to body-sized text with supplied icons and compact natural tracks. IconSupport can still reserve an aligned icon track. Information cells retain natural-height field layout and their label/value hierarchy.

The shared selectable-option gap is 4px. Customizable native select options use it between adjacent options, including within a group. Enhanced hover selection menus use the same gap through their option container. DataTable uses a 14px gap between search, toolbar, records and footer. DataSearch used outside a table keeps its independent document spacing.

The default Light palette gives the page canvas and surfaces a white base, silver top and primary navigation chrome, and beige secondary navigation and interaction states. NavigationSurface and ApplicationShell share the Light secondary navigation role. Dark and System-dark retain their original per-shell navigation backgrounds. Standard popup panels retain the Surface background and pick up beige interaction states.

Framework owns centered and fluid widths, header action spacing, popup measurement and placement, focus and disposal. Design supplies canonical theme and contrast paint. CenteredContainer uses Medium by default, Large for the available width with compact side gutters, and Small for a narrow single-column measure. Centered PageBody and ContentContainer both expose the three choices. PageHeading stays in flow as its title docks in the Large header. Ordinarily the dock builds the trail from the existing parent link. Pages can supply multiple ancestor links through Breadcrumbs. Existing heading actions retain their original render instance and focus behavior. A scroll/title refactor cannot change route, focus or unsaved-draft ownership.

PresentationHero delegates its tone and container width to one PresentationBand. Set `Centered` to center its title, copy and actions. The default container is Medium. The Actions slot uses a 12px gap by default and accepts an inherited `--f-presentation-hero-action-gap`. `PresentationTone.Brand` uses the host's `--f-presentation-brand-background` and `--f-presentation-brand-ink` when supplied. Shared shell brand colors provide the next fallback, followed by Flourish's charcoal and light surface colors. Each progress link inherits the foreground of the band under its position. Set `PresentationFooter.BottomWatermark` to reserve a lower area for the decorative wordmark while keeping the foreground in document flow.

Set `PresentationFooter.ActionsAtTop` with the `Actions` slot to align the navigation at the top and keep the identity at the bottom. Supply a localized `LinksLabel` for the footer navigation.

Set `ContentSurface.ContentClass` to include `f-presentation-reveal` on a presentation page. Its band headings and content, hero elements and individual cards animate after entering an inset viewport zone and dwelling for 350ms. Completely leaving the viewport resets the animation so it plays on return. A clipped item that stays near the outer edge displays after a bounded wait. Mark custom blocks inside the scope with `data-f-reveal` to reveal them individually. Child content travels with its card, and separately targeted descendants take precedence over an ordinary content wrapper. Initially visible content and reduced-motion content retain their normal presentation. Keyboard focus restores the target immediately.

`PresentationHero.AmbientGlow` frames the existing `BackgroundImageUrl` above the copy in a centered Brand hero without side content. The image stays decorative and still. An ambient light uses `--f-presentation-ambient-light` or the branded foreground and drifts only when the visitor has no reduced-motion preference. `Wordmark` opts the hero title or the footer project name and watermark into the host's `--f-brand-wordmark-font` and `--f-brand-wordmark-weight`. The standard subtitle, copyright and actions keep their existing typography.

For a localized hero heading, set `WordmarkText` to the exact case-sensitive substring receiving wordmark typography. The rest of the heading uses the regular type. `--f-presentation-hero-wordmark-size` controls the size of that styled substring. Footer wordmarks accept `--f-presentation-footer-wordmark-size` for the project name and `--f-presentation-footer-watermark-size` for an opted-in bottom watermark. The bottom watermark reserves space for the script's descenders. The ambient light uses two soft, off-center gradients and gently varies their combined placement and intensity.

Use `PresentationBand.Cards` for optional product or service summaries after the introduction. `PresentationCard` renders a native article and H3, with optional decorative icon, label and description. The `Footer` slot accepts a real action or passive status. Cards use equal-height rows and wrap from three columns to two or one according to the available content width. Set `ScrollCards` for a focusable horizontal track with snapping, a hidden visual scrollbar, and enhanced Quiet previous/next buttons. Supply localized `PreviousCardLabel` and `NextCardLabel`. `ScrollCardsToEdge` extends its viewport to the band's inline end while keeping the heading and controls within the centered container. Scrolling cards have a 40rem minimum height and borderless light surfaces. Amethyst supplies paired lavender and deep purple roles. The track remains natively scrollable without JavaScript and never advances on a timer. The band keeps one progress destination regardless of the card count. A themed grid can use `--f-presentation-card-border` to configure the card border. `--f-presentation-card-background-image` adds a decorative layer above the card surface. Elevation remains part of the card.

Set `Contours` on a presentation card or band to use a neutral gray board with contour lines that fade toward the top. The contour layer is decorative and stays below the content inside its own bounds. A band with `Contours` uses the contour effect when `Dotted` is also set. Hosts can set `--f-presentation-contour-surface`, `--f-presentation-contour-ink` and `--f-presentation-contour-line` together to supply an alternate accessible palette.

Use `PresentationShowcase` within a presentation band to pair feature descriptions and illustrations. Supply `PresentationShowcaseItem` entries in display order. Each instance uses its own native radio group, with the first item selected and the selected feature remaining visible until another is chosen. A decorative marker follows the selected label after layout is measured. The marker, description and illustration transition when motion is allowed. At widths of at least 48rem the illustration fills a shared stage alongside the list. At narrower widths it sits below the description. Illustrations are supplied as render fragments and can use responsive same-origin media. Native selection works on static server-rendered pages without a circuit.

Presentation bands can scope `--f-presentation-band-title-size`, `--f-presentation-band-title-weight` and `--f-presentation-band-heading-spacing` to emphasize section titles. Unsupplied overrides preserve the standard heading scale and spacing.

Weak/Strong popup behavior follows the actual supported PopupStrength contract. Incidental outside/Escape/focus/hover dismissal must respect Strong, unavailable/pending state and explicit Done/Close/Cancel. Repeated activation and asynchronous completion cannot duplicate a business action or attach late callbacks to a retired context. Dialog owns close veto, cancellation, awaited completion, focus entry/return and nested-view visibility; consumers own business decisions.

FloatingNotice preserves ordinary Notice severity/content/live-region semantics in a zero-flow surface. It coordinates height/envelope with SaveChangesBar, moves vertically, replays new occurrences and returns on reverse exit; the save area changes horizontally. The lifetime pauses for interaction/background state and shows remaining progress. Persistent explanations stay inline and explicit zero duration remains persistent. Dismissal never rewrites host business/hidden state.

Notice and FloatingNotice expose an optional `Actions` RenderFragment. Providing it places the title/body in a flexible message column beside a separate action column; long text wraps within that row. Title-only messages omit an empty body. Omitted actions preserve the existing stacked markup. Standard controls retain their callbacks, link targets and disabled states. Floating notices include both columns in natural-height docking and existing hover/focus timeout suspension. At narrow widths the whole notice stacks above SaveChangesBar while its own message/action columns remain side by side. Gallery's FloatingNotice sample demonstrates this with a fictional dirty draft.

Avatar's crop editor includes Reset, restores the source's initial centered crop without saving, and keeps the dialog open. Host persistence remains separately authorized/version-bound. Selector forms preserve native input/ARIA semantics, compact trailing selected markers and standalone input-height geometry. Group elevation/separators and standard single-color progress are library behavior rather than host CSS fixes.

## Gallery, localization and manual acceptance

Gallery reflects exported production entries, parameters/defaults and usage metadata and supplies actual examples in the same controls. Fictitious login/account/billing/business samples are maintained examples, not real protocols. Technical explanation belongs outside executable preview backgrounds, while necessary labels/validation/status remain inside controls.

Culture and formatting are separate explicit preferences; component/library captions and application translation modules have separate owners. Use [Culture integration](culture-web-integration.md), [native WPF](wpf-native-integration.md) and [project constraints](project-constraints.md).

Automated render/event/DOM/actual-CSS/catalog/package-consumer checks are maintained. They do not certify physical browser or OS-window behavior. Human acceptance should cover:

1. Narrow/long-content layouts, scroll boundaries, title/back/action movement, footer/progress and nested clipping.
2. Pointer/keyboard/focus, unavailable/busy states, explicit/incidental popup dismissal, repeated opening, stale completion and disposal.
3. SSR/native forms with and without enhancement; validation, null/false parsing, failed preference persistence and retry.
4. Data paging/sort/search, retained drafts, column resize/order/visibility, bulk edits and grid clipboard/undo boundaries.
5. Avatar crop/reset/save/cancel; feedback docking/replacement/timing/pause/exit; screen-reader names/live regions.
6. Light/dark/system, approved role colors, high contrast, reduced motion, language/format changes and browser zoom.
7. Native WPF bindings, actual owner windows, OS file/date dialogs, display scaling and lifecycle cleanup.

No Computer Use, real authentication, new dependency, publication or fresh visual acceptance is performed by this document consolidation.

### AppUniformGrid

Use RowGap for vertical spacing in pixels. LabelForeground takes a CSS color, and LabelShadow controls the title shadow. Set ShowLabels to false to hide the visual names while retaining button accessibility labels. For static markup, a nonempty OrderStorageKey enables browser-local ordering of direct AppUniformGridButton children with unique ItemKey values. Pointer dragging previews the order immediately and saves it on a valid release. Escape, pointer cancellation and release outside a tile restore the previous order. Drop targets use a solid 4 px outline in the theme accent with a system high-contrast fallback. Keep interactive rendering in control of its own child ordering by omitting OrderStorageKey.
