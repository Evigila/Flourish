import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, readdir, readFile } from "node:fs/promises";
import { dirname, extname, join, relative, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import "./page-body-actions.test.mjs";
import "./progress-rendering.test.mjs";

const testDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(testDirectory, "../..");
const blazorRoot = join(repositoryRoot, "src/Flourish.Blazor");
const designCssRoot = join(blazorRoot, "Flourish.Blazor.Design/wwwroot");
const foundationPath = join(designCssRoot, "foundation.css");
const amethystPath = join(designCssRoot, "amethyst.css");
const aliasesPath = join(designCssRoot, "theme-aliases.css");

test("outlined fields track live values and open pickers with an inset focus stroke", async () => {
  const css = withoutComments(await readFile(join(designCssRoot, "floating-field.css"), "utf8"));
  const label = matchingRule(css, "floating label paint", rule => rule.selector.startsWith(".f-field:has") &&
    rule.selector.endsWith("> .f-field-label") && property(rule.body, "position") === "absolute");
  assert.equal(property(label.body, "inset-block-start"), "var(--f-floating-label-block)");
  assert.equal(property(label.body, "pointer-events"), "none");
  const raised = matchingRule(css, "raised floating label", rule =>
    property(rule.body, "--f-floating-label-block") === "1px");
  assert.match(raised.selector, /:not\(:placeholder-shown\)/);
  assert.match(raised.selector, /\.f-field:has\(> \.f-field-control select\[data-f-field-input\] option:checked:not\(\[value=""\]\)\)/);
  assert.match(raised.selector, /\[aria-expanded="true"\]/);
  const focus = matchingRule(css, "control border focus", rule =>
    property(rule.body, "box-shadow") === "inset 0 0 0 1px var(--f-accent)");
  assert.equal(property(focus.body, "border-color"), "var(--f-accent)");
  assert.equal(property(focus.body, "outline"), "none");
  assert.doesNotMatch(css, /border-radius\s*:|(?:option:checked|selection-option)\s*\{/);
});

test("presentation layout separates full-width backgrounds from centered content and guards hidden offers behind enhancement", async () => {
  const frameworkRoot = join(blazorRoot, "Flourish.Blazor.Framework/wwwroot");
  const css = withoutComments(await readFile(join(frameworkRoot, "presentation/layout.css"), "utf8"));
  const container = blockFor(css, ".f-content-container");
  assert.equal(property(container, "width"), "100%");
  assert.equal(property(container, "max-width"), "var(--f-centered-width)");
  assert.equal(property(container, "margin-inline"), "auto");
  assert.equal(property(blockFor(css, ".f-presentation-band"), "width"), "100%");
  const document = blockFor(css, ".content-surface.f-document-surface");
  assert.equal(property(document, "height"), "auto");
  assert.equal(property(document, "overflow"), "visible");
  assert.equal(property(blockFor(css, ".content-surface.f-document-surface > .content-stage"), "overflow"), "visible");
  assert.equal(property(blockFor(css, ".f-presentation-footer"), "flex"), "0 0 auto");
  assert.equal(property(blockFor(css, ".f-access-panel"), "width"), "min(100%,560px)");
  assert.equal(property(blockFor(css, ".f-access-panel-wide"), "width"), "min(100%,960px)");
  assert.equal(property(blockFor(css, ".f-access-form-surface"), "display"), "grid");
  for (const selector of [".f-access-form-surface > form", ".f-access-form-surface .f-navigation-choice-panel", ".f-access-form-surface .f-navigation-choice-panel > form"]) {
    const rule = rules(css).find(rule => selectorArms(rule.selector).includes(selector));
    assert.ok(rule, `Missing access composition CSS ${selector}`);
    assert.equal(property(rule.body, "display"), "grid");
    assert.equal(property(rule.body, "gap"), "var(--f-access-form-gap)");
  }
  assert.match(css, /@media\(min-width:1100px\) and \(prefers-reduced-motion:no-preference\)/);
  for (const rule of rules(css)) {
    if (/\.f-offer-(?:details|card\s+h3)\b/.test(rule.selector)
      && (property(rule.body, "opacity") === "0" || property(rule.body, "visibility") === "hidden")) {
      assert.ok(selectorArms(rule.selector).every(selector => selector.includes("[data-offer-ready]")),
        `Static SSR offer text became hidden without an attached controller: ${rule.selector}`);
    }
  }
  const compressed = blockFor(css, ".f-offer-stage[data-offer-ready]");
  assert.equal(property(compressed, "grid-template-columns"), "repeat(var(--f-offer-columns),minmax(0,1fr))");
  const baseDetails = blockFor(css, ".f-offer-details");
  assert.equal(property(baseDetails, "visibility"), undefined);
  assert.equal(property(baseDetails, "opacity"), undefined);
  assert.equal(property(blockFor(css, ".f-offer-controls"), "display"), "none");
  const rotationControls = rules(css).filter(rule => rule.selector.includes(".f-offer-controls") && property(rule.body, "display") !== "none");
  assert.equal(rotationControls.length, 1);
  assert.match(rotationControls[0].selector, /\.f-offer-presentation:has\(\.f-offer-stage\[data-offer-ready\]\) > \.f-offer-controls/);
  assert.equal(property(rotationControls[0].body, "display"), "flex");
});

test("presentation and access scenes consume existing theme roles without reskinning buttons or inputs", async () => {
  const foundation = withoutComments(await readFile(foundationPath, "utf8"));
  const knownTokens = new Set([foundation, ...await Promise.all(["amethyst.css", "presentation.css", "primitives/AccessBrand.css"].map(name => readFile(join(designCssRoot, name), "utf8")))].flatMap(css => [...css.matchAll(/(--f-[\w-]+)\s*:/g)].map(match => match[1])));
  for (const token of ["--f-presentation-brand-background", "--f-presentation-brand-ink", "--f-shell-header-background", "--f-shell-header-foreground", "--f-shell-header-hover", "--f-shell-header-pressed", "--f-presentation-ambient-light", "--f-brand-wordmark-font", "--f-brand-wordmark-weight", "--f-presentation-hero-wordmark-size", "--f-presentation-footer-wordmark-size", "--f-presentation-footer-watermark-size"]) knownTokens.add(token);
  for (const token of ["--f-presentation-card-background-image", "--f-presentation-card-border", "--f-presentation-hero-action-gap"]) knownTokens.add(token);
  for (const token of ["--f-presentation-band-title-size", "--f-presentation-band-title-weight", "--f-presentation-band-heading-spacing"]) knownTokens.add(token);
  for (const path of [join(designCssRoot, "presentation.css"), join(designCssRoot, "primitives/AccessBrand.css")]) {
    const css = withoutComments(await readFile(path, "utf8"));
    assert.doesNotMatch(withoutPresentationMediaAlpha(css), /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|color-mix)\s*\(|f-theme-|data-theme/i,
      `${relative(repositoryRoot, path)} introduced a local theme, color literal or separate font family.`);
    for (const token of css.matchAll(/var\((--f-[\w-]+)/g))
      assert.ok(knownTokens.has(token[1]), `${relative(repositoryRoot, path)} uses an undefined palette or typography token ${token[1]}.`);
    for (const rule of rules(css)) {
      assert.doesNotMatch(rule.selector, /\.f-button(?:-[\w-]+)?\b|\b(?:input|select|textarea|button)\b/,
        `${relative(repositoryRoot, path)} reskins a standard action or input: ${rule.selector}`);
      if (rule.declarations.has("font-family")) {
        assert.deepEqual(selectorArms(rule.selector), [
          ".f-presentation-hero.f-presentation-wordmark > .f-content-container > .f-presentation-hero-content > h1",
          ".f-presentation-hero.f-presentation-wordmark > .f-content-container > .f-presentation-hero-layout > .f-presentation-hero-content > h1",
          ".f-presentation-hero-content > h1 .f-presentation-wordmark-text",
          ".f-presentation-footer.f-presentation-wordmark > .f-presentation-footer-content > .f-presentation-footer-identity > strong",
          ".f-presentation-footer.f-presentation-wordmark > .f-presentation-watermark"
        ]);
        assert.equal(rule.declarations.get("font-family"), "var(--f-brand-wordmark-font,var(--f-font,sans-serif))");
        assert.equal(rule.declarations.get("font-weight"), "var(--f-brand-wordmark-weight,780)");
      }
    }
  }
  const presentation = withoutComments(await readFile(join(designCssRoot, "presentation.css"), "utf8"));
  assert.equal(property(blockFor(presentation, ".f-presentation-primary"), "color"), "var(--f-primary-ink)");
  assert.equal(property(blockFor(presentation, ".f-presentation-primary"), "background-color"), "var(--f-primary)");
  assert.equal(property(blockFor(presentation, ".f-presentation-band-heading :is(h1,h2,h3,h4,h5,h6)"), "font-size"), "var(--f-presentation-band-title-size,var(--f-type-h2,28px))");
  assert.equal(property(blockFor(presentation, ".f-presentation-band-heading"), "margin-bottom"), "var(--f-presentation-band-heading-spacing,32px)");
  const activeShowcase = blockFor(presentation, ".f-presentation-showcase-item:has(> .f-presentation-showcase-option:checked)");
  assert.equal(property(activeShowcase, "background"), "var(--f-presentation-showcase-selected-surface,var(--f-surface-light))");
  assert.doesNotMatch(activeShowcase, /border(?:-inline-start)?\s*:/, "Active showcase paint must not add a stripe.");
  const showcaseHoverRules = rules(presentation).filter(rule => rule.selector.endsWith(".f-presentation-showcase-trigger:hover"));
  assert.equal(showcaseHoverRules.length, 3);
  for (const { body } of showcaseHoverRules) {
    assert.match(body, /^color:[^;]+;$/, "Showcase hover must change only text color.");
  }
  assert.equal(property(blockFor(presentation, ".f-presentation-hero-content > h1"), "font-size"), "clamp(72px,11vw,128px)");
  assert.equal(property(blockFor(presentation, ".f-presentation-hero-content > .f-presentation-hero-description"), "font-size"), "var(--f-type-body,14px)");
  assert.equal(property(blockFor(presentation, ".f-presentation-footer"), "color"), "var(--f-primary-ink)");
  assert.equal(property(blockFor(presentation, ".f-presentation-footer"), "background"), "var(--f-primary)");
});

test("branded ambient hero retains a still image and animates only the optional light", async () => {
  const design = withoutComments(await readFile(join(designCssRoot, "presentation.css"), "utf8"));
  const layout = withoutComments(await readFile(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot/presentation/layout.css"), "utf8"));
  const image = ".f-presentation-hero-ambient-glow > .f-presentation-band-media > img";
  assert.equal(property(blockFor(layout, image), "object-fit"), "contain");
  assert.equal(property(blockFor(layout, image), "left"), "50%");
  assert.equal(property(blockFor(design, image), "animation"), undefined);
  assert.match(property(blockFor(design, image), "mask-image"), /^radial-gradient\(/);
  assert.match(design, /@media \(prefers-reduced-motion: no-preference\)\s*\{\s*\.f-presentation-hero-ambient-glow > \.f-presentation-band-media::before\s*\{\s*animation:f-presentation-glow-drift 14s ease-in-out infinite alternate;/);
  assert.equal((design.match(/animation:f-presentation-glow-drift/g) ?? []).length, 1);
  const glow = ".f-presentation-hero-ambient-glow > .f-presentation-band-media::before";
  const glowPaint = blockFor(design, glow);
  const gradientBounds = [...property(glowPaint, "background").matchAll(/radial-gradient\(ellipse (\d+)% (\d+)% at (\d+)% (\d+)%/g)];
  assert.equal(gradientBounds.length, 2);
  for (const [, width, height, left, top] of gradientBounds) {
    assert.ok(Number(left) - Number(width) > 0 && Number(left) + Number(width) < 100, "Glow reaches the horizontal edge of its moving box.");
    assert.ok(Number(top) - Number(height) > 0 && Number(top) + Number(height) < 100, "Glow reaches the vertical edge of its moving box.");
  }
  assert.match(property(glowPaint, "mask-image"), /^radial-gradient\(ellipse closest-side,.*transparent 100%\)$/);
});

test("presentation cards wrap at their available width and keep distinct equal-height surfaces", async () => {
  const layout = withoutComments(await readFile(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot/presentation/layout.css"), "utf8"));
  const design = withoutComments(await readFile(join(designCssRoot, "presentation.css"), "utf8"));
  const grid = blockFor(layout, ".f-presentation-cards");
  assert.equal(property(grid, "grid-template-columns"), "repeat(auto-fit,minmax(min(100%,max(16rem,calc((100% - 2 * var(--f-presentation-cards-gap)) / 3))),1fr))");
  assert.equal(property(grid, "grid-auto-rows"), "1fr");
  assert.equal(property(grid, "gap"), "var(--f-presentation-cards-gap)");
  assert.equal(property(blockFor(layout, ".f-presentation-card"), "flex-direction"), "column");
  assert.equal(property(blockFor(layout, ".f-presentation-card-footer"), "margin-block-start"), "auto");
  const card = blockFor(design, ".f-presentation-card");
  assert.equal(property(card, "border-radius"), "var(--f-radius-emphasis,28px)");
  assert.equal(property(card, "background"), "var(--f-presentation-brand-fill,var(--f-surface))");
  assert.equal(property(card, "background-image"), "var(--f-presentation-card-background-image,none)");
  assert.equal(property(card, "border"), "var(--f-presentation-card-border,1px solid var(--f-border))");
  assert.equal(property(card, "box-shadow"), "var(--f-shadow-card)");
  assert.equal(property(card, "overflow-wrap"), "anywhere");
  assert.equal(property(blockFor(design, ".f-presentation-hero-actions"), "gap"), "var(--f-presentation-hero-action-gap,12px)");
});

test("shell chrome scopes Quiet and Elevated tokens to triggers and excludes popup descendants", async () => {
  const css = withoutComments(await readFile(join(designCssRoot, "primitives/ShellHeader.css"), "utf8"));
  const quiet = rules(css).filter(rule => rule.selector.includes(".f-button-quiet") && rule.declarations.has("--f-accent-text"));
  assert.equal(quiet.length, 1);
  assert.equal(quiet[0].declarations.get("--f-accent-text"), "var(--f-shell-header-ink)");
  assert.equal(quiet[0].declarations.get("--f-quiet-text"), "var(--f-shell-header-ink)");
  assert.equal(quiet[0].declarations.get("--f-target-preview"), "var(--f-shell-header-hover, var(--f-chrome-preview))");
  assert.equal(quiet[0].declarations.get("--f-target-click"), "var(--f-shell-header-pressed, var(--f-chrome-click))");
  const elevated = rules(css).filter(rule => rule.selector.includes(".f-button-elevated"));
  assert.equal(elevated.length, 1);
  assert.equal(elevated[0].declarations.get("--f-surface"), "var(--f-shell-header-button-surface)");
  assert.equal(elevated[0].declarations.get("--f-text"), "var(--f-shell-header-button-ink)");
  for (const rule of [...quiet, ...elevated]) {
    assert.ok(rule.selector.includes(".f-heading-control-anchor[data-f-heading-header-control]"));
    assert.ok(rule.selector.includes(":not(:where(.f-menu-panel *, [data-f-popup-panel] *, .f-dialog *))"));
  }
  assert.doesNotMatch(css, /\.shell-header\s+\.f-button\s*[{,]/);
});

test("direct secondary navigation uses the canonical palette in every selection interaction state", async () => {
  const foundation = withoutComments(await readFile(foundationPath, "utf8"));
  const surface = withoutComments(await readFile(join(designCssRoot, "patterns/navigation-surface.css"), "utf8"));
  const component = await readFile(join(blazorRoot, "Flourish.Blazor.Framework/Components/Primitives/SecondaryNavigationItem.razor"), "utf8");
  assert.match(component, /ActiveClass="is-selected"/);
  assert.doesNotMatch(component, /is-active/);
  assert.match(component, /title="@Label"/);
  assert.match(component, /<span class="f-navigation-label">@Label<\/span>/);
  const framework = withoutComments(await readFile(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot/framework.css"), "utf8"));
  const entry = blockFor(framework, ".f-secondary-item"), label = blockFor(framework, ".f-navigation-label");
  assert.equal(property(entry, "min-width"), "0");
  assert.equal(property(entry, "max-width"), "100%");
  assert.equal(property(label, "flex"), "1");
  assert.equal(property(label, "min-width"), "0");
  assert.equal(property(label, "overflow"), "hidden");
  assert.equal(property(label, "text-overflow"), "ellipsis");
  assert.equal(property(label, "white-space"), "nowrap");
  const rail = rules(surface).find(rule => rule.selector === ".navigation-surface .secondary-rail"
    && property(rule.body, "--f-selection-surface"));
  assert.equal(property(rail.body, "--f-selection-surface"), "transparent");
  for (const rule of rules(surface).filter(rule => rule.selector.includes("secondary-rail") && rule.selector.includes("f-secondary-item"))) {
    const background = property(rule.body, "background");
    const color = property(rule.body, "color");
    if (background && !rule.selector.includes(" > .f-icon"))
      assert.match(background, /^var\(--f-navigation-selected-row-(hover|pressed), var\(--f-target-(preview|click)\)\)$/);
    if (color && rule.selector.includes(".f-navigation-label")) assert.equal(color, "var(--f-accent)");
  }
  // Expand the one direct :is interaction arm while preserving real declaration order
  // and specificity; tree-row arms are outside this direct-link scenario.
  const styles = rules(foundation + "\n" + surface).flatMap(rule => {
    if (!rule.selector.includes(".f-secondary-item.is-selected:is(:hover,:focus-visible)")) return [rule];
    return ["hover", "focus-visible"].map(state => ({ ...rule,
      selector:rule.selector.replace(":is(:hover,:focus-visible)", ":" + state) }));
  });
  for (const selected of [false, true]) for (const states of [[], ["hover"], ["focus-visible"], ["active"], ["hover", "active"]]) {
    const element = { tag:"a", classes:new Set(["f-secondary-item", ...(selected ? ["is-selected"] : [])]), states:new Set(states), attributes:new Map() };
    const pressed = states.includes("active"), hovered = states.includes("hover");
    assert.equal(buttonCascade(styles, element, "color"), selected ? "var(--f-selection-ink)" : pressed || hovered ? "var(--f-text)" : "var(--f-ink-soft)",
      `Incorrect secondary foreground for selected=${selected}, states=${states}.`);
    assert.equal(buttonCascade(styles, element, "background"), selected ? "var(--f-selection-surface)"
      : pressed ? "var(--f-target-click)" : hovered ? "var(--f-target-preview)" : "transparent",
      `Incorrect secondary background for selected=${selected}, states=${states}.`);
  }
});

test("read-only ListView reuses the table surface and exposes complete wrapped values", async () => {
  const design = withoutComments(await readFile(join(designCssRoot, "data.css"), "utf8"));
  const frameworkRoot = join(blazorRoot, "Flourish.Blazor.Framework");
  const framework = withoutComments(await readFile(join(frameworkRoot, "wwwroot/framework.css"), "utf8"));
  const component = await readFile(join(frameworkRoot, "Components/ListView.razor"), "utf8");
  const table = await readFile(join(frameworkRoot, "Components/DataTable.razor"), "utf8");
  assert.match(component, /<DataTable .*ReadOnly="true"/);
  assert.match(table, /ReadOnly \? "f-data f-list-view"/);
  assert.match(table, /class="f-data-scroll" tabindex="0" role="region"/);
  assert.match(table, /class="f-data-table"/);
  assert.match(table, /TableData<TItem>\.Display/);
  const surface = blockFor(design, ".f-data-scroll");
  assert.equal(property(surface, "border"), "1px solid var(--f-border)");
  assert.equal(property(surface, "border-radius"), "16px");
  assert.equal(property(surface, "background"), "var(--f-surface)");
  const cells = blockFor(design, ".f-data-table th, .f-data-table td");
  assert.equal(property(cells, "height"), "76px");
  const header = blockFor(design, ".f-data-table thead th");
  assert.equal(property(header, "background"), "var(--f-table-header-surface)");
  assert.equal(property(header, "color"), "var(--f-table-header-ink)");
  assert.equal(property(blockFor(design, ".f-data-table th.f-data-actions"), "background"), "var(--f-table-header-surface)");
  assert.equal(property(blockFor(design, ".f-data-table thead :is(button,input):focus-visible"), "outline-color"), "var(--f-table-header-ink)");
  const activeHeader = blockFor(design, ".f-data-sort.f-button:is(:hover,:active,:has(+ :popover-open)):not(:disabled)");
  assert.equal(property(activeHeader, "color"), "inherit");
  assert.equal(property(activeHeader, "border-bottom-color"), "currentColor");
  assert.equal(property(blockFor(framework, '.f-data-table[data-f-sized] col[data-f-last-column="true"]'), "width"), "auto !important");
  assert.equal(property(blockFor(design, ".f-data-resize"), "inset-inline-end"), "0");
  const text = blockFor(design, ".f-list-view .f-data-table .f-data-cell");
  assert.equal(property(text, "white-space"), "normal");
  assert.equal(property(text, "overflow"), "visible");
  assert.equal(property(text, "padding-block"), "12px");
  assert.equal(property(blockFor(framework, ".f-list-view .f-data-cell"), "white-space"), "normal");
  assert.equal(property(blockFor(design, ".f-list-view .f-data-table tbody th"), "background"), "var(--f-surface)");
  assert.equal(property(blockFor(design, ".f-data-table tbody tr:last-child :is(th, td)"), "border-bottom"), "0");
  assert.doesNotMatch(design, /\.f-list-view[^{}]*(?:hover|active)[^{}]*\{/);
});

test("unavailable buttons keep variant borders and Elevated keeps its surface and shadow", async () => {
  const css = await readFile(join(designCssRoot, "controls.css"), "utf8");
  const styles = rules(css);
  const element = (variant, nativeDisabled, ariaDisabled, hover = false, active = false, tag = "button") => ({
    tag,
    classes: new Set(["f-button", `f-button-${variant}`]),
    attributes: new Map(ariaDisabled ? [["aria-disabled", "true"]] : []),
    states: new Set([...(nativeDisabled ? ["disabled"] : []), ...(hover ? ["hover"] : []), ...(active ? ["active"] : [])]),
  });
  assert.equal(property(blockFor(css, ".f-button"), "border"), "1px solid transparent");
  for (const [nativeDisabled, ariaDisabled, tag] of [[true, false, "button"], [false, true, "button"], [false, true, "a"]]) {
    for (const hover of [false, true]) {
      for (const active of [false, true]) {
        const unavailable = element("elevated", nativeDisabled, ariaDisabled, hover, active, tag);
        assert.equal(buttonCascade(styles, unavailable, "background"), "var(--f-surface)");
        assert.equal(buttonCascade(styles, unavailable, "box-shadow"), "var(--f-shadow-control)");
        assert.equal(buttonCascade(styles, unavailable, "color"), "var(--f-disabled)");
        assert.equal(buttonCascade(styles, unavailable, "border-color"), undefined);
        assert.equal(buttonCascade(styles, unavailable, "cursor"), "not-allowed");
        for (const variant of ["primary", "secondary", "quiet", "danger", "underline"]) {
          const other = element(variant, nativeDisabled, ariaDisabled, hover, active, tag);
          assert.equal(buttonCascade(styles, other, "background"), "transparent", `${variant} changed its disabled background.`);
          assert.equal(buttonCascade(styles, other, "box-shadow"), "none", `${variant} gained disabled elevation.`);
          assert.equal(buttonCascade(styles, other, "border-color"), variant === "secondary" ? "var(--f-border)" : undefined,
            `${variant} changed its border on becoming unavailable.`);
          assert.equal(buttonCascade(styles, other, "color"), "var(--f-disabled)");
          assert.equal(buttonCascade(styles, other, "cursor"), "not-allowed");
        }
      }
    }
  }
  for (const [hover, active, expected] of [[false, false, "var(--f-surface)"], [true, false, "var(--f-target-preview)"],
    [false, true, "var(--f-target-click)"], [true, true, "var(--f-target-click)"]]) {
    const available = element("elevated", false, false, hover, active);
    assert.equal(buttonCascade(styles, available, "background"), expected);
    assert.equal(buttonCascade(styles, available, "box-shadow"), "var(--f-shadow-control)");
    assert.equal(buttonCascade(styles, available, "color"), "var(--f-text)");
    assert.equal(buttonCascade(styles, available, "cursor"), "pointer");
  }
});

test("UniformGrid fills rectangular rows while centered square grids retain their maximum side", async () => {
  const css = withoutComments(await readFile(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot/uniform-grid.css"), "utf8"));
  const centered = blockFor(css, ".f-uniform-grid-centered");
  assert.equal(centered.trim(), "margin-inline:auto;");
  const grid = blockFor(css, ".f-uniform-grid");
  assert.equal(property(grid, "width"), "100%");
  assert.equal(property(grid, "max-width"), "100%");
  assert.equal(property(grid, "--f-grid-cell-width"), "1fr");
  assert.equal(property(grid, "grid-template-columns"),
    "repeat(auto-fit,minmax(min(100%,calc(2 * var(--f-grid-cell-height,var(--f-grid-cell-wrap-height,260px)))),1fr))");
  const square = blockFor(css, ".f-uniform-grid-square");
  assert.equal(property(square, "width"), "fit-content");
  assert.equal(property(square, "--f-grid-cell-width"), "var(--f-grid-cell-max,196px)");
  assert.equal(property(square, "grid-template-columns"), "repeat(auto-fit,minmax(0,var(--f-grid-cell-width)))");
  assert.equal(property(blockFor(css, ".f-uniform-grid-square > *"), "aspect-ratio"), "1");
  assert.equal(property(blockFor(css, ".f-uniform-grid-square > *"), "max-width"), "var(--f-grid-cell-max,196px)");
  assert.equal(property(blockFor(css, ".f-uniform-grid-square > *"), "max-height"), "var(--f-grid-cell-max,196px)");
});

test("UniformGrid explicit rows columns and narrow overrides share uncapped rectangle tracks and capped square tracks", async () => {
  const css = withoutComments(await readFile(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot/uniform-grid.css"), "utf8"));
  assert.equal(property(blockFor(css, ".f-uniform-grid-columns"), "grid-template-columns"),
    "repeat(var(--f-grid-columns),minmax(0,var(--f-grid-cell-width)))");
  assert.equal(property(blockFor(css, ".f-uniform-grid-rows"), "grid-template-rows"),
    "repeat(var(--f-grid-rows),minmax(0,1fr))");
  const rows = blockFor(css, ".f-uniform-grid-rows:not(.f-uniform-grid-columns)");
  assert.equal(property(rows, "grid-template-columns"), "none");
  assert.equal(property(rows, "grid-auto-flow"), "column");
  assert.equal(property(rows, "grid-auto-columns"), "minmax(0,var(--f-grid-cell-width))");
  const narrow = blockFor(css, ".f-uniform-grid.f-uniform-grid-narrow-columns");
  assert.equal(property(narrow, "grid-template-columns"),
    "repeat(var(--f-grid-narrow-columns),minmax(0,var(--f-grid-cell-width)))");
  assert.equal(property(narrow, "grid-auto-flow"), "row");
  assert.equal(property(narrow, "grid-auto-columns"), "auto");
  const rectangle = blockFor(css, ".f-uniform-grid-rectangle > .f-uniform-cell");
  assert.equal(property(rectangle, "max-height"), "var(--f-grid-cell-max-height,182px)");
  assert.equal(property(rectangle, "overflow"), "auto");
  assert.equal(property(rectangle, "max-width"), undefined);
  assert.equal(property(blockFor(css, ".f-uniform-grid-rectangle > *"), "aspect-ratio"), "var(--f-grid-rectangle-ratio,20/7)");
});

test("UniformGrid fixed rectangular heights override the aspect ratio and cap in every responsive row", async () => {
  const css = withoutComments(await readFile(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot/uniform-grid.css"), "utf8"));
  assert.equal(property(blockFor(css, ".f-uniform-grid-fixed-height"), "grid-auto-rows"), "var(--f-grid-cell-height)");
  assert.equal(property(blockFor(css, ".f-uniform-grid-fixed-height.f-uniform-grid-rows"), "grid-template-rows"),
    "repeat(var(--f-grid-rows),var(--f-grid-cell-height))");
  const fixed = blockFor(css, ".f-uniform-grid-rectangle.f-uniform-grid-fixed-height > .f-uniform-cell");
  assert.equal(property(fixed, "aspect-ratio"), "auto");
  for (const name of ["height", "min-height", "max-height"]) assert.equal(property(fixed, name), "var(--f-grid-cell-height)");
  assert.ok(css.indexOf(".f-uniform-grid-rectangle.f-uniform-grid-fixed-height > .f-uniform-cell")
    > css.indexOf(".f-uniform-grid-rectangle > .f-uniform-cell"), "Fixed height must override the ordinary maximum.");
  const narrow = blockFor(css, ".f-uniform-grid.f-uniform-grid-narrow-columns");
  assert.equal(property(narrow, "grid-auto-rows"), undefined, "Narrow widths must not reset fixed heights.");
});

const roles = [
  "primary",
  "accent",
  "canvas",
  "surface",
  "text",
  "muted",
  "display-board",
  "preview-light",
  "preview-dark",
  "border",
  "danger",
  "click-light",
  "click-dark",
  "info-text",
  "warning-background",
  "preview-danger",
  "click-danger",
];

const light = {
  "--f-primary": "var(--f-primary-light)",
  "--f-accent": "var(--f-accent-light)",
  "--f-canvas": "#FFFFFF",
  "--f-surface": "var(--f-surface-light)",
  "--f-text": "var(--f-text-light)",
  "--f-muted": "#5E5A50",
  "--f-display-board": "#ECECE8",
  "--f-preview-light": "#EAE1D5",
  "--f-preview-dark": "#514C41",
  "--f-border": "#949082",
  "--f-danger": "var(--f-danger-light)",
  "--f-preview-danger": "#7E2824",
  "--f-click-danger": "#712420",
  "--f-click-light": "#D3CBC0",
  "--f-click-dark": "#49443B",
  "--f-info-text": "var(--f-info-text-light)",
  "--f-warning-background": "#F2A33A",
};

const dark = {
  "--f-primary": "var(--f-primary-dark)",
  "--f-accent": "var(--f-accent-dark)",
  "--f-canvas": "#18231D",
  "--f-surface": "#263A30",
  "--f-text": "#E7EFEA",
  "--f-muted": "#B8C9BF",
  "--f-display-board": "#31483B",
  "--f-preview-light": "#D5E5DE",
  "--f-preview-dark": "#395A48",
  "--f-border": "#526F60",
  "--f-danger": "#FFB4AB",
  "--f-preview-danger": "#8C3430",
  "--f-click-danger": "#7E2F2B",
  "--f-click-light": "#C0CEC8",
  "--f-click-dark": "#335141",
  "--f-info-text": "#8CB8FF",
  "--f-warning-background": "#E5A047",
};

const approvedLiterals = new Set([
  "#3C3932", "#705414", "#EBEBE6", "#16745F", "#F5F1EA", "#EAE1D5", "#FFFFFF", "#292721", "#000000",
  "#5E5A50", "#ECECE8", "#514C41", "#949082",
  "#BBD7C9", "#75CBB2", "#18231D", "#263A30", "#E7EFEA",
  "#B8C9BF", "#31483B", "#D5E5DE", "#395A48", "#526F60",
  "#9D322D", "#FFB4AB", "#D3CBC0", "#C0CEC8", "#49443B", "#335141",
  "#1565C0", "#8CB8FF", "#F2A33A", "#E5A047",
  "#7E2824", "#712420", "#8C3430", "#7E2F2B", "#B45309",
]);

async function filesUnder(root, extensions) {
  const result = [];
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (entry.isDirectory() && ["bin", "obj"].includes(entry.name)) continue;
    const path = join(root, entry.name);
    if (entry.isDirectory()) result.push(...await filesUnder(path, extensions));
    else if (extensions.has(extname(entry.name).toLowerCase())) result.push(path);
  }
  return result;
}

function withoutComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

// Fixed decorative Tone veils are the only presentation alpha exception. Validate
// the entire paint declaration before excluding its alpha syntax from theme guards.
function withoutPresentationMediaAlpha(css) {
  return css.replace(/([^{}]+)\{([^{}]*)\}/g, (full, selector, body) => {
    const match = /^\.f-presentation-(canvas|surface|primary) > \.f-presentation-band-media::after$/.exec(selector.trim());
    if (!match) return full;
    const tone = match[1];
    const allowed = [20, 78].map(end => `background:linear-gradient(90deg,var(--f-${tone}) 0%,var(--f-${tone}) 52%,rgb(from var(--f-${tone}) r g b / 92%) 76%,rgb(from var(--f-${tone}) r g b / ${end}%) 100%);`.replace(/\s+/g, ""));
    assert.ok(allowed.includes(body.replace(/\s+/g, "")), `Media mask introduced undeclared paint outside its fixed Tone gradient: ${selector.trim()}`);
    return full.replace(/rgb\(from var\(--f-(canvas|surface|primary)\) r g b \/ (?:92|20|78)%\)/g, "var(--f-$1)");
  });
}

function selectorArms(selector) {
  const arms = [];
  let start = 0, depth = 0, quote = null;
  for (let index = 0; index < selector.length; index++) {
    const character = selector[index];
    if (quote) {
      if (character === "\\") index++;
      else if (character === quote) quote = null;
    } else if (character === '"' || character === "'") quote = character;
    else if (character === "(" || character === "[") depth++;
    else if (character === ")" || character === "]") depth--;
    else if (character === "," && depth === 0) {
      arms.push(selector.slice(start, index).trim());
      start = index + 1;
    }
  }
  arms.push(selector.slice(start).trim());
  return arms;
}

function blockFor(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = new RegExp(`(?:^|\\n)\\s*${escaped}\\s*\\{`, "m").exec(css);
  assert.ok(match, `Missing CSS block for ${selector}.`);
  const open = css.indexOf("{", match.index);
  let depth = 0;
  for (let index = open; index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    if (css[index] === "}" && --depth === 0) return css.slice(open + 1, index);
  }
  assert.fail(`Unclosed CSS block for ${selector}.`);
}

function declarations(block) {
  return new Map([...block.matchAll(/(--[\w-]+)\s*:\s*([^;}]+)/g)].map(match => [match[1], match[2].trim()]));
}

function property(block, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?:^|;)\\s*${escaped}\\s*:\\s*([^;}]+)`, "i").exec(block)?.[1].trim();
}

function assertMode(actual, expected, name) {
  for (const [property, value] of Object.entries(expected)) {
    assert.equal(actual.get(property), value, `${name} assigns ${property} outside its approved role value.`);
  }
  assert.equal(actual.get("--f-primary-ink"), "var(--f-surface)", `${name} primary ink must use Surface.`);
  assert.equal(actual.get("--f-accent-ink"), "var(--f-surface)", `${name} accent ink must use Surface.`);
}

function cssFunctions(css, names) {
  const result = [];
  const matcher = new RegExp(`\\b(${names.join("|")})\\(`, "gi");
  for (const match of css.matchAll(matcher)) {
    let depth = 0;
    let end = match.index;
    for (; end < css.length; end += 1) {
      if (css[end] === "(") depth += 1;
      else if (css[end] === ")" && --depth === 0) break;
    }
    result.push(css.slice(match.index, end + 1));
  }
  return result;
}

function rules(css) {
  return [...withoutComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map(match => ({ selector: match[1].trim(), body: match[2].trim(), declarations: declarations(match[2]) }));
}

function matchingRule(css, description, predicate) {
  const matches = rules(css).filter(predicate);
  assert.equal(matches.length, 1, `${description}: expected one rule, found ${matches.length}.`);
  return matches[0];
}

// This bounded cascade fixture models standalone Button compound selectors, not a browser DOM.
// It resolves matching, :not argument specificity, !important and source order so a disabled
// variant rule with insufficient specificity fails instead of passing a string-presence check.
function buttonCompound(selector, element) {
  let matches = true, offset = 0;
  const specificity = [0, 0, 0];
  while (offset < selector.length) {
    const token = /^(?:(:not\(([^()]*)\))|(\[([^\]=]+)(?:=(["']?)([^\]"']+)\5)?\])|(\.([\w-]+))|(:([\w-]+))|([a-z][\w-]*))/.exec(selector.slice(offset));
    if (!token) return null; // Descendant/combinator rules cannot match this standalone fixture.
    if (token[1]) {
      const negated = buttonCompound(token[2], element);
      assert.ok(negated, `Unsupported Button :not argument ${token[2]}.`);
      for (let index = 0; index < specificity.length; index++) specificity[index] += negated.specificity[index];
      matches &&= !negated.matches;
    } else if (token[3]) {
      specificity[1]++;
      matches &&= element.attributes.has(token[4]) && (token[6] === undefined || element.attributes.get(token[4]) === token[6]);
    } else if (token[7]) {
      specificity[1]++;
      matches &&= element.classes.has(token[8]);
    } else if (token[9]) {
      specificity[1]++;
      matches &&= element.states.has(token[10]);
    } else {
      specificity[2]++;
      matches &&= element.tag === token[11];
    }
    offset += token[0].length;
  }
  return { matches, specificity };
}

function buttonCascade(styles, element, name) {
  let winner;
  for (const rule of styles) {
    const raw = property(rule.body, name);
    if (raw === undefined) continue;
    const important = /!important\s*$/.test(raw) ? 1 : 0;
    for (const arm of selectorArms(rule.selector)) {
      const compound = buttonCompound(arm, element);
      if (!compound?.matches) continue;
      const specificityOrder = winner ? compound.specificity.map((value, index) => value - winner.specificity[index]).find(value => value !== 0) ?? 0 : 0;
      if (winner && (important < winner.important || important === winner.important && specificityOrder < 0)) continue;
      winner = { value: raw.replace(/\s*!important\s*$/, ""), important, specificity: compound.specificity };
    }
  }
  return winner?.value;
}

test("foundation exposes the seventeen-role palette to documents and Flourish surfaces", async () => {
  const css = withoutComments(await readFile(foundationPath, "utf8"));
  const baseBlock = blockFor(css, ":root, .f-root");
  const rootElementBlock = blockFor(css, ".f-root");
  const base = declarations(baseBlock);
  const darkMode = declarations(blockFor(css, ".f-root.f-theme-dark"));
  const systemMode = declarations(blockFor(css, ".f-root.f-theme-system"));

  assertMode(base, light, "Light mode");
  assertMode(darkMode, dark, "Dark mode");
  assertMode(systemMode, dark, "System dark mode");
  assert.equal(base.get("--f-charcoal"), "#3C3932");
  assert.equal(base.get("--f-primary-light"), "var(--f-charcoal)");
  assert.equal(base.get("--f-dark-gold"), "#705414");
  assert.equal(base.get("--f-accent-light"), "var(--f-dark-gold)");
  assert.equal(base.get("--f-primary-dark"), "#BBD7C9");
  assert.equal(base.get("--f-accent-dark"), "#75CBB2");
  assert.equal(base.get("--f-surface-light"), "#FFFFFF");
  assert.equal(base.get("--f-silver"), "#EBEBE6");
  assert.equal(base.get("--f-table-header-surface"), "var(--f-silver)");
  assert.equal(base.get("--f-table-header-ink"), "var(--f-text-light)");
  assert.equal(base.get("--f-selection-surface"), "var(--f-charcoal)");
  assert.equal(base.get("--f-selection-ink"), "var(--f-surface-light)");
  assert.equal(base.get("--f-selection-hover"), "var(--f-secondary-navigation-surface)");
  assert.equal(base.get("--f-selection-hover-ink"), "var(--f-text)");

  for (const fragment of baseBlock.split(";")) {
    const separator = fragment.indexOf(":");
    if (separator >= 0) assert.ok(fragment.slice(0, separator).trim().startsWith("--"), "The shared token selector also applies element styling.");
  }
  assert.match(rootElementBlock, /(?:^|;)\s*font-family\s*:/);
  assert.match(rootElementBlock, /(?:^|;)\s*color\s*:/);
  assert.match(rootElementBlock, /(?:^|;)\s*background\s*:/);

  assert.equal(base.get("--f-surface-preview"), "var(--f-selection-hover)");
  assert.equal(base.get("--f-target-preview"), "var(--f-surface-preview)");
  assert.equal(base.get("--f-primary-preview"), "var(--f-preview-dark)");
  assert.equal(base.get("--f-surface-click"), "var(--f-click-light)");
  assert.equal(base.get("--f-target-click"), "var(--f-surface-click)");
  assert.equal(base.get("--f-primary-click"), "var(--f-click-dark)");
  assert.equal(base.get("--f-accent-click"), "var(--f-click-dark)");
  assert.equal(base.get("--f-navigation-children-surface"), "var(--f-surface)");
  for (const [name, mode] of [["Dark mode", darkMode], ["System dark mode", systemMode]]) {
    assert.equal(mode.get("--f-selection-hover"), "var(--f-preview-dark)", `${name} must keep its legible hover pair.`);
    assert.equal(mode.get("--f-surface-preview"), "var(--f-preview-dark)", `${name} does not use its surface preview role.`);
    assert.equal(mode.get("--f-target-preview"), "var(--f-surface-preview)", `${name} bypasses the surface preview alias.`);
    assert.equal(mode.get("--f-primary-preview"), "var(--f-preview-light)", `${name} does not invert preview over Primary.`);
    assert.equal(mode.get("--f-surface-click"), "var(--f-click-dark)", `${name} does not use the dark surface click role.`);
    assert.equal(mode.get("--f-target-click"), "var(--f-surface-click)", `${name} bypasses the surface click alias.`);
    assert.equal(mode.get("--f-primary-click"), "var(--f-click-light)", `${name} does not invert click over Primary.`);
    assert.equal(mode.get("--f-accent-click"), "var(--f-click-light)", `${name} does not invert click over Accent.`);
    assert.equal(mode.get("--f-navigation-children-surface"), "var(--f-surface)", `${name} gives nested navigation a private paint.`);
    assert.equal(mode.get("--f-chrome"), "var(--f-canvas)", `${name} chrome must use Canvas.`);
    assert.equal(mode.get("--f-chrome-ink"), "var(--f-text)", `${name} chrome ink must use Text.`);
  }
  assert.equal(base.get("--f-beige"), "#F5F1EA");
  assert.equal(base.get("--f-secondary-navigation-surface"), "var(--f-beige)");
  assert.equal(base.get("--f-secondary-navigation-preview"), "var(--f-surface-light)");
  assert.equal(darkMode.get("--f-secondary-navigation-surface"), "initial");
  assert.equal(systemMode.get("--f-secondary-navigation-surface"), "initial");
  assert.equal(darkMode.get("--f-secondary-navigation-preview"), "initial");
  assert.equal(systemMode.get("--f-secondary-navigation-preview"), "initial");
  const rail = blockFor(withoutComments(await readFile(join(designCssRoot, "patterns/navigation-surface.css"), "utf8")), ".navigation-surface .secondary-rail");
  assert.equal(property(rail, "background"), "var(--f-secondary-navigation-surface, var(--f-display-board))");
  assert.equal(property(blockFor(css, ".f-secondary-navigation"), "background"), "var(--f-secondary-navigation-surface,var(--f-surface-alternate))");
  const railInteraction = blockFor(css, ".f-secondary-navigation, .navigation-surface .secondary-rail");
  assert.equal(property(railInteraction, "--f-target-preview"), "var(--f-secondary-navigation-preview,var(--f-surface-preview))");
  assert.equal(property(railInteraction, "--f-target-click"), "var(--f-secondary-navigation-preview,var(--f-surface-click))");
  assert.equal(property(blockFor(css, ".f-third-navigation"), "--f-target-preview"), "var(--f-surface-preview)");
  assert.equal(base.get("--f-chrome-light"), "var(--f-silver)");
  assert.equal(base.get("--f-chrome"), "var(--f-chrome-light)");
  assert.equal(base.get("--f-chrome-preview"), "var(--f-chrome-preview-light)");
  assert.equal(base.get("--f-chrome-preview-light"), "var(--f-surface-light)");
  assert.equal(base.get("--f-chrome-click"), "var(--f-chrome-click-light)");
  assert.equal(base.get("--f-chrome-click-light"), "var(--f-chrome-preview-light)");
  assert.equal(base.get("--f-chrome-ink"), "var(--f-chrome-ink-light)");
  assert.equal(base.get("--f-chrome-ink-light"), "var(--f-text)");
});

test("application shortcuts keep white icon squares with hover elevation and use configurable body labels", async () => {
  const design = withoutComments(await readFile(join(designCssRoot, "app-uniform-grid.css"), "utf8"));
  const framework = withoutComments(await readFile(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot/app-uniform-grid.css"), "utf8"));
  const base = blockFor(design, ".f-app-uniform-grid-item > .f-app-uniform-grid-button.f-button");
  const interaction = blockFor(design, ".f-app-uniform-grid-item > .f-app-uniform-grid-button.f-button:is(:hover, :focus-visible, :active):not(:disabled):not([aria-disabled=true])");
  const hover = blockFor(design, ".f-app-uniform-grid-item > .f-app-uniform-grid-button.f-button:hover:not(:disabled):not([aria-disabled=true])");
  const label = blockFor(design, ".f-app-uniform-grid-label");
  const focus = blockFor(design, ".f-app-uniform-grid-item > .f-app-uniform-grid-button.f-button:focus-visible");
  const target = blockFor(framework, ".f-app-uniform-grid-item > .f-app-uniform-grid-button.f-button");
  const motion = blockFor(framework, "@media (prefers-reduced-motion: no-preference)");
  assert.deepEqual([property(base, "background"), property(base, "color")], ["var(--f-surface-light)", "var(--f-text-light)"]);
  assert.equal(property(interaction, "background"), "var(--f-surface-light)");
  assert.equal(property(hover, "box-shadow"), "var(--f-shadow-control)");
  assert.equal(property(base, "box-shadow"), "none");
  assert.equal(property(label, "background"), undefined);
  assert.equal(property(label, "color"), "var(--f-app-grid-label-color, var(--f-surface-light))");
  assert.match(property(label, "font"), /^400 var\(--f-type-body/);
  assert.ok(property(label, "text-shadow"));
  assert.equal(property(blockFor(design, ".f-app-uniform-grid[data-f-app-grid-label-shadow=none] .f-app-uniform-grid-label"), "text-shadow"), "none");
  assert.match(property(focus, "outline"), /Highlight$/);
  assert.equal(property(target, "inline-size"), "min(100%, 64px)");
  assert.equal(property(target, "aspect-ratio"), "1");
  assert.equal(property(target, "padding"), "0");
  assert.equal(property(target, "border"), "0");
  assert.equal(property(blockFor(motion, ".f-app-uniform-grid-button:active:not(:disabled):not([aria-disabled=true])"), "transform"), "scale(.94)");
  const behavior = withoutComments(await readFile(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot/primitives/behavior.css"), "utf8"));
  assert.equal(property(blockFor(behavior, ".f-app-launcher-panel.f-menu-panel"), "width"), "min(22rem, calc(100vw - 24px))");
});

test("click roles are exact ninety-percent preview channels", async () => {
  const css = withoutComments(await readFile(foundationPath, "utf8"));
  const modes = [declarations(blockFor(css, ":root, .f-root")), declarations(blockFor(css, ".f-root.f-theme-dark"))];
  const darken = hex => `#${[1, 3, 5].map(offset => Math.round(Number.parseInt(hex.slice(offset, offset + 2), 16) * .9)
    .toString(16).padStart(2, "0")).join("")}`.toUpperCase();
  for (const [index, mode] of modes.entries()) {
    assert.equal(mode.get("--f-click-light"), darken(mode.get("--f-preview-light")), `${index ? "Dark" : "Light"} click-light is not preview-light × 0.9.`);
    assert.equal(mode.get("--f-click-dark"), darken(mode.get("--f-preview-dark")), `${index ? "Dark" : "Light"} click-dark is not preview-dark × 0.9.`);
    assert.equal(mode.get("--f-click-danger"), darken(mode.get("--f-preview-danger")), `${index ? "Dark" : "Light"} click-danger is not preview-danger × 0.9.`);
  }
});

test("Design CSS derives paint from roles without private palette literals", async () => {
  const cssFiles = await filesUnder(designCssRoot, new Set([".css"]));
  const violations = [];
  for (const path of cssFiles) {
    const css = withoutComments(await readFile(path, "utf8"));
    const label = relative(repositoryRoot, path).replaceAll("\\", "/");
    const literals = [...css.matchAll(/#[0-9a-f]{3,8}\b/gi)].map(match => match[0].toUpperCase());
    if (path !== foundationPath && path !== amethystPath && literals.length > 0) violations.push(`${label}: ${[...new Set(literals)].join(", ")}`);
    if (path === foundationPath) {
      for (const literal of literals) if (!approvedLiterals.has(literal)) violations.push(`${label}: unapproved ${literal}`);
    }
    const paint = path === join(designCssRoot, "presentation.css") ? withoutPresentationMediaAlpha(css) : css;
    for (const expression of cssFunctions(paint, ["rgb", "rgba", "hsl", "hsla"])) {
      const primaryAlpha = /^rgb\(\s*from\s+var\(\s*--f-primary\s*\)\s+r\s+g\s+b\s*\/\s*(?:0?\.\d+|\d+(?:\.\d+)?%)\s*\)$/i.test(expression);
      const progressHighlight = path === join(designCssRoot, "controls.css")
        && /^rgb\(from var\(--f-surface-light\) r g b \/ 47%\)$/.test(expression)
        && rules(css).some(rule => rule.selector === ".f-progress-fill::after"
          && property(rule.body, "background")?.includes(expression));
      const bottomShadow = path === foundationPath
        && /^rgb\(from var\(--f-text-light\) r g b \/ \.32\)$/.test(expression)
        && property(blockFor(css, ":root, .f-root"), "--f-shadow-bottom")?.endsWith(expression);
      if (!primaryAlpha && !progressHighlight && !bottomShadow) {
        violations.push(`${label}: ${expression}`);
      }
    }
    if (path !== amethystPath && /\bcolor-mix\s*\(/i.test(css)) violations.push(`${label}: color-mix()`);
    if (/\bbrightness\s*\(/i.test(css)) violations.push(`${label}: brightness()`);
    for (const match of css.matchAll(/:\s*(white|black|red|blue|green)\b/gi)) violations.push(`${label}: named ${match[1]}`);
  }
  assert.deepEqual(violations, [], `Palette bypasses:\n${violations.join("\n")}`);
});

test("palette roles have one source and retired token aliases are absent", async () => {
  const cssFiles = await filesUnder(designCssRoot, new Set([".css"]));
  const frameworkFiles = await filesUnder(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot"), new Set([".css"]));
  const allDesign = (await Promise.all(cssFiles.map(path => readFile(path, "utf8")))).map(withoutComments).join("\n");
  await assert.rejects(access(aliasesPath), { code: "ENOENT" }, "The retired theme alias stylesheet still exists.");
  assert.doesNotMatch(await readFile(join(designCssRoot, "design.css"), "utf8"), /theme-aliases\.css/);
  const retired = [
    "canvas", "surface", "surface-alternate", "surface-raised", "secondary-nav", "ink", "ink-soft", "ink-muted",
    "muted", "disabled", "line", "line-strong", "row-hover", "row-active", "accent", "accent-strong",
    "accent-fill-hover", "accent-soft", "success", "danger", "focus", "chrome", "chrome-ink", "chrome-accent",
    "chrome-hover", "chrome-click", "chrome-line", "radius-small", "radius-medium", "radius-large",
    "control-radius", "checkbox-radius", "shadow-card", "control-height", "control-height-compact", "checkbox-size",
    "page-gutter", "field-label-gap", "field-label-weight", "surface-theme-primary", "surface-theme-accent",
    "surface-theme-primary-ink", "surface-theme-accent-ink", "surface-theme-accent-text", "surface-theme-focus",
    "topbar-height", "primary-rail-width", "secondary-rail-width", "surface-content-width", "surface-page-gutter",
    "surface-content-gutter", "surface-context", "surface-accent-context", "notice-text", "notice-background",
    "notice-foreground", "notice-error-background", "notice-subtle-background", "notice-subtle-foreground",
  ];
  const retiredToken = new RegExp(`--(?:${retired.join("|")})(?![\\w-])`);
  for (const path of [...cssFiles, ...frameworkFiles]) {
    const css = withoutComments(await readFile(path, "utf8"));
    assert.doesNotMatch(css, retiredToken, `${relative(repositoryRoot, path)} restores a retired token contract.`);
  }
  for (const role of roles) {
    const token = `--f-${role}`;
    assert.match(allDesign, new RegExp(`var\\(\\s*${token.replaceAll("-", "\\-")}\\b`), `${token} has no consumer.`);
    for (const path of cssFiles.filter(path => path !== foundationPath)) {
      const css = withoutComments(await readFile(path, "utf8"));
      const scopedReset = ["controls.css", "dropdown.css", "primitives/ShellHeader.css"].some(name => path === join(designCssRoot, name));
      const checked = scopedReset ? rules(css).filter(rule => !isChromeRoleBoundary(rule) && !isPresentationRoleBoundary(rule)).map(rule => rule.body).join("\n")
        : path === amethystPath ? rules(css).filter(rule =>
          !/^\.f-root\.f-palette-amethyst(?:\.f-theme-(?:dark|system))?$/.test(rule.selector)).map(rule => rule.body).join("\n")
        : css;
      assert.doesNotMatch(checked, new RegExp(`${token.replaceAll("-", "\\-")}\\s*:`), `${token} is redefined by ${relative(repositoryRoot, path)}.`);
    }
  }
  assert.doesNotMatch(allDesign, /--f-border-strong\s*:|var\(\s*--f-border-strong\b/);
  assert.doesNotMatch(allDesign, /--f-focus\s*:|var\(\s*--f-focus\s*[,)]/);
});

test("current surface dimensions and local popup paint use canonical scoped roles", async () => {
  for (const name of ["navigation-surface", "content-surface"]) {
    const source = withoutComments(await readFile(join(designCssRoot, `patterns/${name}.css`), "utf8"));
    assert.equal(property(blockFor(source, `.${name}`), "color-scheme"), "inherit");
    const dimensionRules = rules(source).filter(rule => rule.selector === `.${name}` && rule.declarations.has("--f-content-width"));
    assert.equal(dimensionRules.length, 1, `${name} defines competing standard geometry.`);
    assert.equal(dimensionRules[0].declarations.get("--f-content-width"), "1180px");
    assert.equal(dimensionRules[0].declarations.get("--f-page-gutter"), "24px");
  }
  const framework = withoutComments(await readFile(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot/layout.css"), "utf8"));
  assert.equal(declarations(blockFor(framework, ":root")).get("--f-control-height"), "44px");
  const navigation = await readFile(join(designCssRoot, "patterns/navigation-surface.css"), "utf8");
  assert.equal(property(blockFor(navigation, ".navigation-surface .valid.modified"), "border-color"), "var(--f-accent) !important");
  for (const [file, selector] of [["primitives/SystemNavigationMenu.css", ".system-menu-view"], ["controls.css", ".f-menu-panel"]]) {
    const local = declarations(blockFor(await readFile(join(designCssRoot, file), "utf8"), selector));
    assert.equal(local.get("--f-target-preview"), "var(--f-surface-preview)", `${selector} lost its surface-specific hover role.`);
    assert.equal(local.get("--f-target-click"), "var(--f-surface-click)", `${selector} lost its surface-specific press role.`);
  }
});

test("hover, press and persistent selections keep distinct cascade outcomes", async () => {
  const paths = Object.fromEntries(["foundation", "controls", "dropdown", "data", "uniform-grid", "split-button"]
    .map(name => [name, join(designCssRoot, `${name}.css`)]));
  const source = Object.fromEntries(await Promise.all(Object.entries(paths)
    .map(async ([name, path]) => [name, await readFile(path, "utf8")])));
  const allRules = Object.values(source).flatMap(rules);
  const one = (file, description, predicate) => matchingRule(source[file], description, predicate);
  const hasSelector = (rule, fragment) => rule.selector.includes(fragment);

  const groupedPreview = allRules.filter(rule => rule.selector.includes(":is(:hover,:active)")
    && /background\s*:\s*var\(--f-(?:target|primary|surface)-preview\b/.test(rule.body));
  assert.deepEqual(groupedPreview.map(rule => rule.selector), [], "A grouped hover/active selector makes press indistinguishable from hover.");

  const primaryHover = one("controls", "Primary button hover", rule => hasSelector(rule, ".f-button-primary:hover"));
  const primaryPress = one("controls", "Primary button press", rule => hasSelector(rule, ".f-button-primary:active"));
  assert.equal(property(primaryHover.body, "background"), "var(--f-primary-button-preview,var(--f-primary-preview))");
  assert.equal(property(primaryPress.body, "background"), "var(--f-primary-button-click,var(--f-primary-click))");
  const controlRules = rules(source.controls);
  assert.ok(controlRules.findIndex(rule => rule.selector === primaryPress.selector) > controlRules.findIndex(rule => rule.selector === primaryHover.selector),
    "Primary press does not win the equal-specificity cascade.");

  for (const variant of ["secondary", "quiet", "elevated"]) {
    // General variants are distinct from the available Quiet action's Primary-surface context.
    const hover = one("controls", `${variant} button hover`, rule => hasSelector(rule, `.f-button-${variant}:hover`) && !rule.selector.includes(".f-access-form-primary"));
    const press = one("controls", `${variant} button press`, rule => hasSelector(rule, `.f-button-${variant}:active`) && !rule.selector.includes(".f-access-form-primary"));
    assert.equal(property(hover.body, "background"), "var(--f-target-preview)");
    assert.equal(property(press.body, "background"), "var(--f-target-click)");
  }

  const danger = one("controls", "Danger button", rule => rule.selector.trim() === ".f-button-danger");
  const dangerHover = one("controls", "Danger button hover", rule => hasSelector(rule, ".f-button-danger:hover"));
  const dangerPress = one("controls", "Danger button press", rule => hasSelector(rule, ".f-button-danger:active"));
  assert.equal(property(danger.body, "background"), "var(--f-danger)");
  assert.equal(property(danger.body, "color"), "var(--f-surface)");
  assert.equal(property(dangerHover.body, "background"), "var(--f-preview-danger)");
  assert.equal(property(dangerHover.body, "color"), "var(--f-surface-light)");
  assert.equal(property(dangerPress.body, "background"), "var(--f-click-danger)");
  assert.equal(property(dangerPress.body, "color"), "var(--f-surface-light)");

  const primarySelected = one("foundation", "Primary navigation selection", rule => rule.selector.trim() === ".f-primary-item.is-selected");
  const primarySelectedPress = one("foundation", "Primary navigation selected press", rule => rule.selector.includes(".f-primary-item") && rule.selector.includes(".is-selected") && rule.selector.includes(":active"));
  const primaryNavigationHover = one("foundation", "Primary navigation hover", rule => rule.selector.includes(".f-primary-item") && rule.selector.includes(":hover") && !rule.selector.includes(".is-selected"));
  const primaryNavigationPress = one("foundation", "Primary navigation press", rule => rule.selector.includes(".f-primary-item") && rule.selector.includes(":active") && !rule.selector.includes(".is-selected"));
  assert.equal(property(primarySelected.body, "background"), "var(--f-accent)");
  assert.equal(property(primarySelected.body, "color"), "var(--f-surface)!important");
  assert.equal(property(primarySelectedPress.body, "background"), "var(--f-accent-click)");
  assert.equal(property(primarySelectedPress.body, "color"), "var(--f-surface)!important");
  assert.equal(property(primaryNavigationHover.body, "background"), "var(--f-chrome-preview)");
  assert.equal(property(primaryNavigationPress.body, "background"), "var(--f-chrome-click)");
  const foundationRules = rules(source.foundation);
  assert.ok(foundationRules.findIndex(rule => rule.selector === primarySelected.selector) > foundationRules.findIndex(rule => rule.selector === primaryNavigationHover.selector),
    "Primary selection does not win over its generic hover rule.");
  assert.ok(foundationRules.findIndex(rule => rule.selector === primarySelectedPress.selector) > foundationRules.findIndex(rule => rule.selector === primaryNavigationPress.selector),
    "Primary selected press does not win over the generic chrome press rule.");

  const secondarySelected = one("foundation", "Secondary navigation selection", rule => rule.selector.trim() === ".f-secondary-item.is-selected");
  const secondarySelectedPress = one("foundation", "Secondary navigation selected press", rule => rule.selector.includes(".f-secondary-item") && rule.selector.includes(".is-selected") && rule.selector.includes(":active"));
  const secondaryHover = one("foundation", "Secondary navigation hover", rule => rule.selector.includes(".f-secondary-item") && rule.selector.includes(":hover") && !rule.selector.includes(".is-selected"));
  const secondaryPress = one("foundation", "Secondary navigation press", rule => rule.selector.includes(".f-secondary-item") && rule.selector.includes(":active") && !rule.selector.includes(".is-selected"));
  assert.equal(property(secondarySelected.body, "background"), "var(--f-selection-surface)");
  assert.equal(property(secondarySelected.body, "color"), "var(--f-selection-ink)!important");
  assert.equal(property(secondarySelectedPress.body, "background"), "var(--f-selection-surface)");
  assert.equal(property(secondarySelectedPress.body, "color"), "var(--f-selection-ink)!important");
  assert.equal(property(secondaryHover.body, "background"), "var(--f-target-preview)");
  assert.equal(property(secondaryPress.body, "background"), "var(--f-target-click)");
  const thirdHover = ".f-third-item:not(.is-selected):is(:hover,:focus-visible):not([aria-disabled=true]):not(:disabled)";
  const thirdInteraction = blockFor(source.foundation, thirdHover);
  assert.equal(property(thirdInteraction, "background"), "transparent");
  assert.equal(property(thirdInteraction, "color"), "var(--f-accent)!important");
  const thirdLabel = blockFor(source.foundation, `${thirdHover} > :is(.f-navigation-label,.f-split-button-label)`);
  assert.equal(property(thirdLabel, "text-decoration"), "underline");
  assert.ok(foundationRules.findIndex(rule => rule.selector === secondarySelected.selector) > foundationRules.findIndex(rule => rule.selector === secondaryHover.selector),
    "Secondary selection does not win over its generic hover rule.");
  assert.ok(foundationRules.findIndex(rule => rule.selector === secondarySelectedPress.selector) > foundationRules.findIndex(rule => rule.selector === secondaryPress.selector),
    "Secondary selected press does not win over the generic surface press rule.");

  const chromeMenuHover = one("foundation", "Title-bar menu hover", rule => rule.selector.includes(".f-action-menu:hover") && rule.selector.includes(".f-menu-trigger-label"));
  const chromeMenuPress = one("foundation", "Title-bar menu press", rule => rule.selector.includes(".f-menu-trigger-label:active"));
  assert.equal(property(chromeMenuPress.body, "background"), "var(--f-chrome-click)");
  const hoverArm = chromeMenuHover.selector.split(",").find(selector => selector.includes(".f-action-menu:hover"));
  const guardedHover = hoverArm?.includes(".f-menu-trigger-label:not(:active)");
  const strongerPress = foundationRules.some(rule => rule.selector.includes(".f-action-menu:hover")
    && rule.selector.includes(".f-menu-trigger-label:active") && property(rule.body, "background") === "var(--f-chrome-click)");
  assert.ok(guardedHover || strongerPress, "The higher-specificity menu-parent hover selector masks the trigger's deep-click color.");

  const dropdownSelected = one("dropdown", "Shared persistent dropdown selection", rule =>
    rule.selector.includes(".f-dropdown-item:is(") && rule.selector.includes(".is-selected")
      && rule.selector.includes(".selection-dropdown-surface .selection-option:is(")
      && !rule.selector.includes(":hover") && property(rule.body, "background") === "var(--f-selection-surface)");
  const dropdownHover = one("dropdown", "Dropdown hover", rule => rule.selector.includes(".f-dropdown-item:is(:hover") && !rule.selector.includes(".is-selected"));
  const dropdownPress = one("dropdown", "Dropdown press", rule => rule.selector.includes(".f-dropdown-item:active") && !rule.selector.includes(".is-selected"));
  assert.equal(property(dropdownSelected.body, "color"), "var(--f-selection-ink)");
  assert.equal(property(dropdownSelected.body, "background"), "var(--f-selection-surface)");
  assert.equal(property(dropdownSelected.body, "box-shadow"), "inset 0 0 0 1px var(--f-selection-surface)");
  assert.match(dropdownSelected.selector, /:not\(:where\(\[data-f-table-selection="true"\]/);
  assert.equal(property(dropdownHover.body, "color"), "var(--f-selection-hover-ink)");
  assert.equal(property(dropdownHover.body, "background"), "var(--f-target-preview)");
  assert.equal(property(dropdownPress.body, "background"), "var(--f-target-click)");
  const filledMultiSelectOptionRows = rules(await readFile(join(designCssRoot,"multi-select-box.css"),"utf8")).filter(rule => rule.selector.includes(".f-multi-select-panel")
    && !rule.selector.includes("input") && ![undefined, "transparent"].includes(property(rule.body, "background")));
  assert.deepEqual(filledMultiSelectOptionRows.map(rule => rule.selector), [], "Display-option rows gained a persistent fill.");

  const dangerGrid = one("uniform-grid", "Danger uniform grid", rule => rule.selector.includes(".f-uniform-grid-variant-danger"));
  assert.equal(dangerGrid.declarations.get("--f-uniform-cell-background"), "var(--f-danger)");
  assert.equal(dangerGrid.declarations.get("--f-uniform-cell-foreground"), "var(--f-surface)");
  assert.equal(dangerGrid.declarations.get("--f-uniform-cell-hover"), "var(--f-preview-danger)");
  assert.equal(dangerGrid.declarations.get("--f-uniform-cell-click"), "var(--f-click-danger)");
  assert.equal(dangerGrid.declarations.get("--f-uniform-cell-interaction-foreground"), "var(--f-surface-light)");
  const gridHover = one("uniform-grid", "Uniform-grid hover", rule => rule.selector.includes(".f-uniform-grid-button:hover") && !rule.selector.includes(">"));
  const gridPress = one("uniform-grid", "Uniform-grid press", rule => rule.selector.includes(".f-uniform-grid-button:active") && !rule.selector.includes(">"));
  assert.equal(property(gridHover.body, "background"), "var(--f-uniform-cell-hover,var(--f-target-preview))");
  assert.equal(property(gridPress.body, "background"), "var(--f-uniform-cell-click,var(--f-target-click))");
});

test("Notice uses one four-severity title/body palette and no alternate subtle skin", async () => {
  const source = withoutComments(await readFile(join(designCssRoot, "controls.css"), "utf8"));
  const mappings = [
    ["information", "text-light", "surface-light", "info-text-light"],
    ["success", "surface-light", "success-background", "surface-light"],
    ["warning", "surface-light", "warning-strong", "surface-light"],
    ["error", "surface-light", "danger-light", "surface-light"],
  ];
  for (const [severity, foreground, background, title] of mappings) {
    const semantic = matchingRule(source, `${severity} semantic mapping`, rule => rule.selector === `.f-notice-${severity}`);
    assert.equal(semantic.declarations.get("--f-notice-text"), `var(--f-${foreground})`);
    assert.equal(semantic.declarations.get("--f-notice-background"), `var(--f-${background})`);
    assert.equal(semantic.declarations.get("--f-notice-title"), `var(--f-${title})`);
  }
  const notice = matchingRule(source, "Notice base", rule => rule.selector === ".f-notice");
  assert.equal(property(notice.body, "color"), "var(--f-notice-text,var(--f-text-light))");
  assert.equal(property(notice.body, "background"), "var(--f-notice-background,var(--f-surface-light))");
  assert.equal(property(notice.body, "font"), '400 var(--f-body-size,14px)/1.55 var(--f-font,sans-serif)');
  assert.equal(property(notice.body, "box-shadow"), "var(--f-shadow-control)");
  assert.equal(property(notice.body, "color-scheme"), "light");
  assert.equal(property(notice.body, "grid-template-columns"), "minmax(0,1fr)");
  assert.ok(!notice.declarations.has("--f-notice-text") && !notice.declarations.has("--f-notice-background")
    && !notice.declarations.has("--f-notice-title"), "The Notice base overrides explicit severity mappings.");
  const title = matchingRule(source, "Notice title", rule => rule.selector === ".f-notice-title");
  assert.equal(property(title.body, "display"), "block");
  assert.equal(property(title.body, "grid-column"), "1/-1");
  assert.equal(property(title.body, "font-size"), "inherit");
  assert.equal(property(title.body, "font-weight"), "700");
  assert.equal(property(title.body, "color"), "var(--f-notice-title,var(--f-info-text-light))");
  const body = matchingRule(source, "Notice body", rule => rule.selector === ".f-notice-body");
  assert.equal(property(body.body, "font-size"), "inherit");
  assert.equal(property(body.body, "font-weight"), "400");
  assert.equal(property(body.body, "color"), "inherit");

  const files = await filesUnder(designCssRoot, new Set([".css"]));
  for (const path of files) {
    const css = withoutComments(await readFile(path, "utf8"));
    assert.doesNotMatch(css, /--f-notice-subtle-(?:background|foreground)/,
      `${relative(repositoryRoot, path)} retains unused alternate Notice paints.`);
    for (const rule of rules(css)) {
      for (const selector of selectorArms(rule.selector)) {
        assert.doesNotMatch(selector, /^\.notice-(?:info|success|warning|error|subtle)(?![\w-])/,
          `${relative(repositoryRoot, path)} keeps a retired StatusNotice selector.`);
        assert.doesNotMatch(selector, /\.f-notice-subtle\b/,
          `${relative(repositoryRoot, path)} reintroduces a gray or separately themed Notice skin.`);
      }
      if (path !== join(designCssRoot, "controls.css") && /\.f-notice-(?:information|success|warning|error)\b/.test(rule.selector)) {
        assert.ok(!property(rule.body, "color") && !property(rule.body, "background")
          && !rule.declarations.has("--f-notice-text") && !rule.declarations.has("--f-notice-background")
          && !rule.declarations.has("--f-notice-title"),
          `${relative(repositoryRoot, path)} overrides shared semantic Notice colors.`);
      }
    }
  }
});

test("Notice title and body retain their status colors and readable contrast across theme, system, brand and subtle states", async () => {
  const foundation = withoutComments(await readFile(foundationPath, "utf8"));
  const controls = withoutComments(await readFile(join(designCssRoot, "controls.css"), "utf8"));
  const styles = rules(controls), seeds = declarations(blockFor(foundation, ":root, .f-root"));
  const darkMode = declarations(blockFor(foundation, ".f-root.f-theme-dark"));
  const systemDarkMode = declarations(blockFor(foundation, ".f-root.f-theme-system"));
  for (const [token, value] of [["surface-light", "#FFFFFF"], ["text-light", "#292721"], ["info-text-light", "#1565C0"],
    ["danger-light", "#9D322D"], ["success-background", "#16745F"], ["warning-strong", "#B45309"]])
    assert.equal(seeds.get(`--f-${token}`), value, `Incorrect fixed status role ${token}.`);
  const expected = new Map([
    ["information", ["#292721", "#FFFFFF", "#1565C0"]],
    ["success", ["#FFFFFF", "#16745F", "#FFFFFF"]],
    ["warning", ["#FFFFFF", "#B45309", "#FFFFFF"]],
    ["error", ["#FFFFFF", "#9D322D", "#FFFFFF"]],
  ]);
  const luminance = hex => {
    const channels = [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  };
  for (const [mode, overrides] of [["Light", new Map()], ["Dark", darkMode], ["System light", new Map()], ["System dark", systemDarkMode]]) {
    for (const [brand, brandSeeds] of [["Default", new Map()], ["Blue", new Map([
      ["--f-primary-light", "#153A61"], ["--f-accent-light", "#1D5B96"],
      ["--f-primary-dark", "#BCD4ED"], ["--f-accent-dark", "#8CB8E5"],
    ])]]) {
      const inherited = new Map([...seeds, ...overrides, ...brandSeeds]);
      for (const [severity, paints] of expected) for (const subtle of [false, true]) {
        const element = { tag:"div", classes:new Set(["f-notice", `f-notice-${severity}`, ...(subtle ? ["f-notice-subtle"] : [])]),
          states:new Set(), attributes:new Map() };
        const roles = new Map(inherited);
        for (const name of ["--f-notice-text", "--f-notice-background", "--f-notice-title"])
          roles.set(name, buttonCascade(styles, element, name));
        const resolvePaint = (input, visited = new Set()) => {
          const variable = /^var\((--[\w-]+)(?:,(.*))?\)$/.exec(input);
          if (!variable) { assert.match(input, /^#[0-9A-F]{6}$/i, `Unresolved Notice paint ${input}.`); return input.toUpperCase(); }
          assert.ok(!visited.has(variable[1]), `Circular Notice paint ${variable[1]}.`);
          visited.add(variable[1]);
          return resolvePaint(roles.get(variable[1]) ?? variable[2], visited);
        };
        const foreground = resolvePaint(buttonCascade(styles, element, "color"));
        const background = resolvePaint(buttonCascade(styles, element, "background"));
        const titleElement = { ...element, tag:"strong", classes:new Set(["f-notice-title"]) };
        const title = resolvePaint(buttonCascade(styles, titleElement, "color"));
        const context = `${mode}/${brand}/${severity}/subtle=${subtle}`;
        assert.deepEqual([foreground, background, title], paints, `${context} lost its semantic status palette.`);
        assert.equal(buttonCascade(styles, element, "box-shadow"), "var(--f-shadow-control)", `${context} lost elevation.`);
        for (const [part, ink] of [["body", foreground], ["title", title]]) {
          const values = [luminance(ink), luminance(background)];
          const ratio = (Math.max(...values) + .05) / (Math.min(...values) + .05);
          assert.ok(ratio >= 4.5, `${context}/${part}: ${ratio.toFixed(2)}:1`);
        }
      }
    }
  }
});

test("components do not restore per-subtree themes", async () => {
  const sourceFiles = await filesUnder(blazorRoot, new Set([".cs", ".razor", ".css"]));
  const violations = [];
  for (const path of sourceFiles) {
    const source = await readFile(path, "utf8");
    if (/ThemeScope|LocalTheme|local-theme|data-theme/i.test(source)) violations.push(relative(repositoryRoot, path).replaceAll("\\", "/"));
  }
  assert.deepEqual(violations, [], `Local theme mechanisms remain:\n${violations.join("\n")}`);
});

test("top bars and pinned headings use lower-edge elevation while the expanded heading uses spacing", async () => {
  const foundation = withoutComments(await readFile(foundationPath, "utf8"));
  const shell = withoutComments(await readFile(join(designCssRoot, "primitives/ShellHeader.css"), "utf8"));
  const framework = withoutComments(await readFile(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot/framework.css"), "utf8"));
  const tokens = declarations(blockFor(foundation, ":root, .f-root"));
  assert.match(tokens.get("--f-shadow-bottom"), /^0 [1-9]\d*px \d+px -\d+px /);
  for (const [css, selector] of [[shell, ".shell-header"], [foundation, ".f-titlebar"],
    [foundation, ".f-page-heading[data-heading-mode=compact]:not(.f-document-surface *)"],
    [foundation, ".f-heading-overlay-panel"]]) {
    const block = blockFor(css, selector);
    assert.equal(property(block, "box-shadow"), "var(--f-shadow-bottom)");
    assert.doesNotMatch(block, /border-(?:bottom|block-end)\s*:/);
  }
  assert.doesNotMatch(blockFor(foundation, ".f-page-heading"), /border-(?:bottom|block-end)\s*:|box-shadow\s*:/);
  assert.doesNotMatch(blockFor(framework, ".f-heading-overlay-panel"), /border-(?:bottom|block-end)\s*:/);
  assert.equal(property(blockFor(framework, ".f-heading-overlay-clip"), "overflow"), "hidden");
  assert.match(property(blockFor(foundation, ".f-heading-overlay-clip"), "padding-block-end"), /var\(--f-heading-overlay-limit,0px\)/);
});

test("page titles use 42px expanded and reserve 38px for actual compact headings", async () => {
  const foundation = await readFile(foundationPath, "utf8");
  const tokens = declarations(blockFor(withoutComments(foundation), ":root, .f-root"));
  assert.equal(tokens.get("--f-type-page"), "42px");
  assert.equal(tokens.get("--f-type-page-compact"), "38px");
  const paths = await filesUnder(designCssRoot, new Set([".css"]));
  const compactFiles = new Set();
  for (const path of paths) {
    for (const rule of rules(await readFile(path, "utf8"))) {
      const size = property(rule.body, "font-size");
      if (!size) continue;
      const selectors = selectorArms(rule.selector);
      const compact = selector => /\[data-(?:compact-heading|heading-mode\s*=\s*["']?compact["']?)\]/.test(selector);
      const isTitle = selector => /\.(?:f-)?page-heading\b/.test(selector) && /\bh1\s*$/.test(selector);
      if (selectors.every(selector => selector === '.f-heading-overlay-panel')) {
        assert.equal(size.replaceAll(/\s/g,''),'var(--f-type-page-compact,38px)');
        continue;
      }
      const normalized = size.replaceAll(/\s/g, "");
      if (selectors.every(selector => isTitle(selector) && compact(selector))) {
        assert.match(normalized, /^var\(--f-type-page-compact(?:,38px)?\)$/, `${relative(repositoryRoot, path)} compact title size`);
        compactFiles.add(relative(designCssRoot, path).replaceAll("\\", "/"));
      } else if (selectors.every(isTitle)) {
        assert.match(normalized, /^var\(--f-type-page(?:,42px)?\)$/, `${relative(repositoryRoot, path)} expanded title size`);
      }
      if (/38px|--f-type-page-compact/.test(size)) {
        assert.ok(selectors.every(selector => isTitle(selector) && compact(selector)),
          `38px escaped compact page titles: ${relative(repositoryRoot, path)} ${rule.selector}`);
      }
    }
  }
  assert.deepEqual([...compactFiles].sort(), ["foundation.css"]);
});

test("bundled font resources and the 14/42/38/36/28/20/12 typography map are source-owned", async () => {
  const foundation = withoutComments(await readFile(foundationPath, "utf8"));
  const tokens = declarations(blockFor(foundation, ":root, .f-root"));
  assert.equal(tokens.get("--f-font"), "'Google Sans Flex','Noto Sans','Noto Sans SC',sans-serif");
  assert.equal(tokens.get("--f-body-size"), "var(--f-type-body)");
  for (const [type, size] of Object.entries({body:14, page:42, "page-compact":38, h1:36, h2:28, h3:20, "table-card-label":12})) {
    assert.equal(tokens.get("--f-type-" + type), size + "px");
  }

  const data = withoutComments(await readFile(join(designCssRoot, "data.css"), "utf8"));
  const cardLabel = blockFor(data, ".f-data-progressive-cards .f-data-table :is(th,td)[data-f-column]::before");
  assert.equal(property(cardLabel, "font-size"), "var(--f-type-table-card-label,12px)");

  const fontCss = withoutComments(await readFile(join(designCssRoot, "fonts.css"), "utf8"));
  const faces = [...fontCss.matchAll(/@font-face\s*{([^{}]+)}/g)].map(match => match[1]);
  const assetsByDirectory = new Map([["google-sans-flex", new Set()], ["noto", new Set()]]);
  assert.equal(faces.length, 120);
  for (const face of faces) {
    const isGoogleSansFlex = property(face, "font-family") === "'Google Sans Flex'";
    if (!isGoogleSansFlex) assert.match(property(face, "font-family"), /^'Noto Sans(?: SC)?'$/);
    assert.equal(property(face, "font-weight"), isGoogleSansFlex ? "1 1000" : "100 900");
    assert.equal(property(face, "font-display"), "swap");
    assert.match(property(face, "unicode-range"), /^U\+/i);
    const uri = /^url\(\.\/fonts\/(google-sans-flex|noto)\/([\w-]+\.woff2)\) format\('woff2'\)$/.exec(property(face, "src"));
    assert.ok(uri, "Font src must be a same-origin WOFF2 asset");
    assert.equal(uri[1], isGoogleSansFlex ? "google-sans-flex" : "noto");
    assetsByDirectory.get(uri[1]).add(uri[2]);
  }
  for (const [directory, cssFiles] of assetsByDirectory) {
    const assetRoot = join(designCssRoot, "fonts", directory);
    const manifest = JSON.parse(await readFile(join(assetRoot, "sources.json"), "utf8"));
    assert.equal(manifest.license, "OFL-1.1");
    const woffNames = manifest.files.filter(file => file.name.endsWith(".woff2")).map(file => file.name);
    assert.deepEqual(new Set(woffNames), cssFiles);
    const notices = directory === "noto" ? ["OFL-NotoSans.txt", "OFL-NotoSansSC.txt"] : ["OFL.txt"];
    for (const name of notices) {
      assert.ok(manifest.files.some(file => file.name === name), "Each family has its own notice");
    }
    if (directory !== "google-sans-flex") continue;
    assert.equal(woffNames.length, 3);
    for (const file of manifest.files) {
      const bytes = await readFile(join(assetRoot, file.name));
      assert.equal(bytes.length, file.bytes, file.name);
      assert.equal(createHash("sha256").update(bytes).digest("hex"), file.sha256, file.name);
    }
  }
});

test("static SVG assets only embed the approved Primary and Surface paints", async () => {
  const galleryRoot = join(repositoryRoot, "src/Gallery.Flourish.Blazor");
  const svgFiles = [...await filesUnder(blazorRoot, new Set([".svg"])), ...await filesUnder(galleryRoot, new Set([".svg"]))];
  const allowed = new Set(["#FFFFFF", "#153A32"]);
  const violations = [];
  for (const path of svgFiles) {
    const source = withoutComments(await readFile(path, "utf8"));
    for (const match of source.matchAll(/#[0-9a-f]{3,8}\b/gi)) {
      const literal = match[0].toUpperCase();
      if (!allowed.has(literal)) violations.push(`${relative(repositoryRoot, path)}: ${literal}`);
    }
  }
  assert.deepEqual(violations, [], `Static SVG paint bypasses:\n${violations.join("\n")}`);
});

test("default reading, selected and preview foregrounds stay readable in both modes", async () => {
  const css = withoutComments(await readFile(foundationPath, "utf8"));
  const modes = [declarations(blockFor(css, ":root, .f-root")), declarations(blockFor(css, ".f-root.f-theme-dark"))];
  const seeds = declarations(blockFor(css, ":root, .f-root"));
  const luminance = hex => {
    const channels = [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  };
  for (const [index, mode] of modes.entries()) {
    const color = role => {
      let value = mode.get(`--f-${role}`) ?? seeds.get(`--f-${role}`);
      const visited = new Set();
      while (value?.startsWith("var(")) {
        const property = value.slice(4, -1);
        assert.ok(!visited.has(property), `Circular palette alias at ${property}.`);
        visited.add(property);
        value = mode.get(property) ?? seeds.get(property);
      }
      assert.match(value, /^#[0-9A-F]{6}$/i, `--f-${role} does not resolve to a palette color.`);
      return value;
    };
    const pairs = [["text", "canvas"], ["text", "surface"], ["text", "display-board"], ["muted", "canvas"],
      ["surface", "primary"], ["surface", "accent"], ["surface", "danger"], ["text", "surface-preview"],
      ["text", "surface-click"], ["surface", "primary-preview"], ["surface", "primary-click"],
      ["surface", "accent-click"], ["chrome-ink", "chrome-click"], ["chrome-ink", "chrome-preview"], ["chrome-ink", "chrome"],
      ["info-text", "surface"], ["warning-ink", "warning-background"],
      ["surface-light", "preview-danger"], ["surface-light", "click-danger"], ["table-header-ink", "table-header-surface"],
      ["text-light", "beige"], ["surface-light", "dark-gold"]];
    if (index === 0) pairs.push(["text", "secondary-navigation-surface"], ["muted", "secondary-navigation-surface"],
      ["text", "secondary-navigation-preview"]);
    for (const [foreground, background] of pairs) {
      const values = [luminance(color(foreground)), luminance(color(background))];
      const ratio = (Math.max(...values) + .05) / (Math.min(...values) + .05);
      assert.ok(ratio >= 4.5, `${index ? "Dark" : "Light"} ${foreground}/${background}: ${ratio.toFixed(2)}:1`);
    }
  }
});


test("Amethyst keeps common surfaces and text neutral and reserves purple for interactive emphasis", async () => {
  const [foundation, amethyst, entry, controls] = await Promise.all([
    readFile(foundationPath, "utf8"),
    readFile(amethystPath, "utf8"),
    readFile(join(designCssRoot, "design.css"), "utf8"),
    readFile(join(designCssRoot, "controls.css"), "utf8")
  ]);
  assert.match(entry, /@import url\('\.\/amethyst\.css'\)/);
  const checked = blockFor(controls, ".f-checkbox:checked");
  assert.equal(property(checked, "background"), "var(--f-checkbox-checked-surface,var(--f-primary))");
  assert.equal(property(checked, "border-color"), "var(--f-checkbox-checked-surface,var(--f-border))");
  assert.equal(property(blockFor(controls, ".f-checkbox:checked:active:not(:disabled)"), "background"),
    "var(--f-checkbox-checked-pressed-surface,var(--f-primary-click))");
  assert.equal(property(blockFor(controls, ".f-checkbox"), "color"), "var(--f-accent-ink)");
  assert.equal(property(blockFor(controls, ".f-checkbox:checked::before"), "color"), undefined);
  const palette = declarations(blockFor(amethyst, ".f-root.f-palette-amethyst"));
  for (const [stop, hex] of Object.entries({ 0: "#F1E9FB", 25: "#CDB3EF", 50: "#9A6FD6", 75: "#6A3FAE", 100: "#2E1856" }))
    assert.equal(palette.get(`--f-amethyst-${stop}`), hex);
  const dark = blockFor(amethyst, ".f-root.f-palette-amethyst.f-theme-dark");
  assert.deepEqual(declarations(dark), declarations(blockFor(amethyst, ".f-root.f-palette-amethyst.f-theme-system")));
  const baseline = declarations(blockFor(foundation, ":root, .f-root"));
  for (const mode of ["light", "dark"]) {
    const roles = new Map([...baseline,
      ...(mode === "dark" ? declarations(blockFor(foundation, ".f-root.f-theme-dark")) : []),
      ...palette, ...(mode === "dark" ? declarations(dark) : [])]);
    function color(value) {
      const alias = /^var\((--f-[\w-]+)\)$/.exec(value);
      if (alias) return color(roles.get(alias[1]));
      const mix = /^color-mix\(in srgb, (var\(--f-[\w-]+\)) (\d+)%, (var\(--f-[\w-]+\)|black)\)$/.exec(value);
      if (mix) {
        const [first, weight, second] = mix.slice(1);
        return color(first).map((channel, index) => (channel * Number(weight) + color(second)[index] * (100 - Number(weight))) / 100);
      }
      if (value === "black") return [0, 0, 0];
      assert.match(value, /^#[0-9A-F]{6}$/i);
      return [1, 3, 5].map(offset => Number.parseInt(value.slice(offset, offset + 2), 16) / 255);
    }
    function luminance(role) {
      const rgb = color(roles.get(`--f-${role}`))
        .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
      return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
    }
    if (mode === "light") {
      for (const role of ["canvas", "surface", "chrome", "secondary-navigation-surface"])
        assert.deepEqual(color(roles.get(`--f-${role}`)), color("#FFFFFF"));
    }
    for (const role of ["canvas", "surface", "chrome", "text", "muted", "border", "display-board",
      "surface-preview", "surface-click", "primary", "quiet-text", "field-focus-label", "table-header-surface"]) {
      const channels = color(roles.get(`--f-${role}`));
      assert.ok(channels.every(channel => channel === channels[0]), `${mode} --f-${role} must be neutral.`);
    }
    const accent = color(mode === "light" ? "#6A3FAE" : "#CDB3EF");
    for (const role of ["accent", "accent-text", "selection-surface", "primary-button-surface"])
      assert.deepEqual(color(roles.get(`--f-${role}`)), accent);
    assert.deepEqual(color(roles.get("--f-checkbox-checked-surface")), accent);
    assert.deepEqual(color(roles.get("--f-checkbox-checked-pressed-surface")), color(roles.get("--f-primary-button-click")));
    for (const [foreground, background, minimum = 4.5] of [
      ["text", "canvas"], ["text", "surface-preview"], ["text", "surface-click"], ["muted", "display-board"],
      ["surface", "primary"], ["surface", "accent"], ["surface", "primary-preview"], ["surface", "primary-click"],
      ["surface", "primary-button-surface"], ["surface", "primary-button-preview"], ["surface", "primary-button-click"],
      ["quiet-text", "surface"], ["field-focus-label", "surface"], ["accent-text", "surface"],
      ["selection-ink", "selection-surface"], ["table-header-ink", "table-header-surface"],
      ["accent-ink", "checkbox-checked-surface", 3], ["accent-ink", "checkbox-checked-pressed-surface", 3],
      ["surface-light", "warning-strong"], ["info-text", "surface"], ["accent", "canvas", 3], ["border", "surface", 3]
    ]) {
      const values = [luminance(foreground), luminance(background)];
      const ratio = (Math.max(...values) + .05) / (Math.min(...values) + .05);
      assert.ok(ratio >= minimum, `${mode} ${foreground}/${background}: ${ratio.toFixed(2)}:1`);
    }
  }
});

test("Sidebar preserves every standard Button variant and Primary labels stay readable in both default themes", async () => {
  const foundation = withoutComments(await readFile(foundationPath, "utf8"));
  const sidebar = withoutComments(await readFile(join(designCssRoot, "navigation-choices.css"), "utf8"));
  const controls = withoutComments(await readFile(join(designCssRoot, "controls.css"), "utf8"));
  assert.equal(property(blockFor(sidebar, ".f-navigation-choices-sidebar > .f-navigation-choices-nav"), "background"), "var(--f-surface)");
  assert.equal(property(blockFor(sidebar, ".f-navigation-choices-sidebar .f-navigation-choice-panel"), "background"), "var(--f-surface)");
  // A navigation layout cannot repaint a Button merely because its link is current.
  for (const rule of rules(sidebar)) {
    if (!rule.selector.includes(".f-navigation-choice-link")) continue;
    for (const paint of ["color", "background", "background-color", "border-color", "box-shadow"])
      assert.equal(property(rule.body, paint), undefined, `Sidebar must leave ${paint} to the selected Button variant.`);
  }
  const standardRules = rules(controls);
  const composedRules = [...standardRules, ...rules(sidebar)];
  const base = declarations(blockFor(foundation, ":root, .f-root"));
  const dark = declarations(blockFor(foundation, ".f-root.f-theme-dark"));
  const luminance = hex => {
    const channels = [1, 3, 5].map(offset => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255)
      .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
  };
  for (const [mode, roles] of [["Light", base], ["Dark", new Map([...base, ...dark])]]) {
    const resolveColor = input => {
      const visited = new Set();
      while (input?.startsWith("var(")) {
        const args = input.slice(4, -1);
        const comma = args.indexOf(",");
        const key = (comma < 0 ? args : args.slice(0, comma)).trim();
        assert.ok(!visited.has(key), `Circular Button role ${key}.`);
        visited.add(key);
        input = roles.get(key) ?? (comma < 0 ? undefined : args.slice(comma + 1).trim());
      }
      assert.match(input, /^#[0-9A-F]{6}$/i, "Button paint must resolve through public roles.");
      return input;
    };
    for (const variant of ["primary", "secondary", "danger", "elevated"])
      for (const states of [[], ["hover"], ["focus-visible"], ["active"], ["hover", "active"]]) {
        const standard = { tag:"a", classes:new Set(["f-button", `f-button-${variant}`]), states:new Set(states), attributes:new Map() };
        const current = { ...standard, classes:new Set([...standard.classes, "f-navigation-choice-link"]), attributes:new Map([["aria-current","page"]]) };
        for (const paint of ["color", "background", "border-color", "box-shadow"])
          assert.equal(buttonCascade(composedRules, current, paint), buttonCascade(standardRules, standard, paint),
            `Sidebar changed standard ${variant} ${paint} for ${states}.`);
        if (variant !== "primary") continue;
        const foreground = resolveColor(buttonCascade(composedRules, current, "color"));
        const background = resolveColor(buttonCascade(composedRules, current, "background"));
        const values = [luminance(foreground), luminance(background)];
        const ratio = (Math.max(...values) + .05) / (Math.min(...values) + .05);
        assert.ok(ratio >= 4.5, `${mode} selected Primary [${states}] label: ${ratio.toFixed(2)}:1`);
      }
  }
});


test("Field label hover bridge spans the shared gap without altering measured label bounds", async () => {
  const css = withoutComments(await readFile(join(designCssRoot, "controls.css"), "utf8"));
  const field = matchingRule(css, "Field geometry", rule => selectorArms(rule.selector).includes(".f-field"));
  assert.equal(property(field.body, "gap"), "var(--f-field-label-gap,7px)");
  const anchor = matchingRule(css, "Direct Field label anchor", rule => rule.selector === ".f-field > .f-field-label");
  assert.equal(property(anchor.body, "position"), "relative");
  const bridge = matchingRule(css, "Direct Field label gap bridge", rule => rule.selector === ".f-field > .f-field-label::before");
  for (const [name, value] of Object.entries({
    content:'""', position:"absolute", "inset-inline":"0", "inset-block-start":"100%",
    "block-size":"var(--f-field-label-gap,7px)", "pointer-events":"auto"
  })) assert.equal(property(bridge.body, name), value, `The label gap bridge changed ${name}.`);
  assert.deepEqual(bridge.body.split(";").filter(part => part.trim()).map(part => part.split(":", 1)[0].trim()).sort(),
    ["content", "position", "inset-inline", "inset-block-start", "block-size", "pointer-events"].sort(),
    "The passive label hit bridge must not add paint, layout or hover state.");

  // Label height is measured by access-form action spacing. Only an out-of-flow
  // pseudo-element may cover the gap; padding or margins would change that measurement.
  for (const rule of rules(css)) {
    if (!selectorArms(rule.selector).some(selector => selector.includes(".f-field-label") && !selector.includes("::"))) continue;
    for (const name of ["padding", "padding-block", "padding-block-start", "padding-block-end", "padding-top", "padding-bottom",
      "margin", "margin-block", "margin-block-start", "margin-block-end", "margin-top", "margin-bottom", "height", "block-size", "transform"])
      assert.equal(property(rule.body, name), undefined, `Label measurement changed through ${rule.selector}: ${name}.`);
  }
  assert.doesNotMatch(css, /\.f-field\s*:hover|\.f-field:hover|\.f-field:has\([^)]*\.f-field-(?:actions|errors)/,
    "Broad field hover would make action or validation regions highlight the paired input.");
  assert.doesNotMatch(bridge.selector, /:hover|:active|:focus|actions|errors|input|disabled/,
    "A transparent bridge must keep native control and disabled behavior authoritative.");
});

test("Field hover bridge has continuous derived hit geometry for default and custom gaps and excludes actions and errors", async () => {
  const css = withoutComments(await readFile(join(designCssRoot, "controls.css"), "utf8"));
  const foundation = withoutComments(await readFile(foundationPath, "utf8"));
  const field = matchingRule(css, "Field gap", rule => selectorArms(rule.selector).includes(".f-field"));
  const bridge = matchingRule(css, "Field bridge geometry", rule => rule.selector === ".f-field > .f-field-label::before");
  const framework = withoutComments(await readFile(join(blazorRoot, "Flourish.Blazor.Framework/wwwroot/framework.css"), "utf8"));
  const actionsLabel = matchingRule(framework, "Action Field label column", rule => rule.selector === ".f-field-with-actions > .f-field-label");
  assert.equal(property(actionsLabel.body, "grid-column"), "1");
  assert.equal(property(actionsLabel.body, "grid-row"), "1");
  const actions = matchingRule(framework, "Action Field adjacent actions", rule => rule.selector === ".f-field-with-actions > .f-field-actions" && property(rule.body, "grid-column") === "2");
  assert.equal(property(actions.body, "grid-column"), "2");
  assert.equal(property(actions.body, "grid-row"), "2");
  const sharedGap = "var(--f-field-label-gap,7px)";
  assert.equal(property(field.body, "gap"), sharedGap);
  assert.equal(property(bridge.body, "block-size"), sharedGap);
  assert.equal(property(bridge.body, "inset-block-start"), "100%");
  assert.equal(property(bridge.body, "inset-inline"), "0");
  assert.equal(property(bridge.body, "position"), "absolute");
  const defaultGap = Number.parseFloat(declarations(blockFor(foundation, ":root, .f-root")).get("--f-field-label-gap"));
  assert.equal(defaultGap, 7);
  // This is derived hit geometry, not a browser DOM: the checked CSS properties
  // put an out-of-flow label child exactly between label bottom and control top.
  for (const gap of [defaultGap, 0, 3, 14, 32]) for (const width of [240, 176]) {
    const label = { x:20, top:30, width, height:26.35 };
    const measuredBefore = { ...label };
    const labelBottom = label.top + label.height;
    const control = { x:label.x, top:labelBottom + gap, width, height:48 };
    const hitLabel = (x, y) => x >= label.x && x < label.x + label.width && y >= label.top && y < labelBottom + gap;
    const hitInput = (x, y) => x >= control.x && x < control.x + control.width && y >= control.top && y < control.top + control.height;
    const highlighted = (x, y) => hitLabel(x, y) || hitInput(x, y);
    for (let y = label.top + .25; y < control.top + control.height; y += .25)
      assert.ok(highlighted(label.x + 1, y), `Hover dropped inside a ${gap}px gap (${width}px label).`);
    assert.deepEqual(label, measuredBefore, "The pseudo-element must not enlarge the label's measured rectangle.");
    assert.equal(control.top, measuredBefore.top + measuredBefore.height + gap, "Input layout moved to build the bridge.");
    assert.equal(highlighted(label.x + width + 6, control.top + 12), false, "The action-column gutter belongs outside the bridge.");
    assert.equal(highlighted(label.x + width + 24, control.top + 12), false, "The adjacent action is not the label's control.");
    assert.equal(highlighted(label.x + 1, control.top + control.height + 8), false, "Validation below the control must not extend hover.");
  }
});

function isChromeRoleBoundary(rule) {
  const shellControls = ":is(.shell-header,.f-heading-control-anchor[data-f-heading-header-control])";
  const allowed = new Map([
    [":is(.shell-header,.f-titlebar) .f-dropdown-panel", {"--f-text":"var(--f-popup-text)","--f-surface":"var(--f-popup-surface)","--f-accent-text":"var(--f-popup-accent-text)"}],
    [".shell-header .f-select::picker(select),.f-titlebar .f-select::picker(select)", {"--f-text":"var(--f-popup-text)","--f-surface":"var(--f-popup-surface)","--f-accent-text":"var(--f-popup-accent-text)","--f-accent-ink":"var(--f-popup-accent-ink)"}],
    [".shell-header .f-select option,.f-titlebar .f-select option", {"--f-text":"var(--f-popup-text)","--f-surface":"var(--f-popup-surface)","--f-accent-ink":"var(--f-popup-accent-ink)"}],
    [`${shellControls} :is(.f-button-quiet, .f-select.f-select-customized:has(> .f-button-quiet)):not(:where(.f-menu-panel *, [data-f-popup-panel] *, .f-dialog *))`, {"--f-accent-text":"var(--f-shell-header-ink)","--f-quiet-text":"var(--f-shell-header-ink)","--f-text":"var(--f-shell-header-ink)","--f-target-preview":"var(--f-shell-header-hover, var(--f-chrome-preview))","--f-target-click":"var(--f-shell-header-pressed, var(--f-chrome-click))"}],
    [`${shellControls} .f-button-elevated:not(:where(.f-menu-panel *, [data-f-popup-panel] *, .f-dialog *))`, {"--f-text":"var(--f-shell-header-button-ink)","--f-surface":"var(--f-shell-header-button-surface)","--f-surface-preview":"var(--f-secondary-navigation-surface, var(--f-preview-light))","--f-surface-click":"var(--f-click-light)"}]
  ]);
  const expected = allowed.get(rule.selector);
  if (!expected) return false;
  assert.deepEqual(Object.fromEntries(rule.declarations), expected, "Chrome role reset changed outside its reviewed boundary.");
  return true;
}

function isPresentationRoleBoundary(rule) {
  const scope = ":where(.f-presentation-brand,.f-tutorial-brand)";
  const excludePopups = ":not(:where(.f-menu-panel *, [data-f-popup-panel] *, .f-dialog *))";
  const ink = "var(--f-presentation-brand-foreground)";
  const pressed = "var(--f-presentation-brand-pressed)";
  const reset = new Map([
    [`${scope} :is(.f-button-quiet,.f-button-underline)${excludePopups}`, {
      "--f-text":ink, "--f-quiet-text":ink, "--f-accent-text":ink, "--f-primary-ink":ink,
      "--f-target-preview":"var(--f-presentation-brand-wash)", "--f-target-click":pressed, "--f-primary-click":pressed
    }],
    [`${scope} .f-button${excludePopups}`, { "--f-accent":ink }]
  ]).get(rule.selector);
  if (!reset) return false;
  assert.deepEqual(Object.fromEntries(rule.declarations), reset, "Branded action paint escapes its foreground role boundary.");
  return true;
}
