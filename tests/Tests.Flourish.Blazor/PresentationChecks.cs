using System.Text.RegularExpressions;
using ArkheideSystem.Flourish.Blazor;
using ArkheideSystem.Flourish.Blazor.Components;
using ArkheideSystem.Flourish.Blazor.Components.Patterns;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.JSInterop;
using Primitives = ArkheideSystem.Flourish.Blazor.Components.Primitives;

internal static class PresentationChecks
{
    internal static void Register(List<(string Name, Func<Task> Run)> tests)
    {
        PresentationProgressChecks.Register(tests);
        tests.Add(("all chrome slots center injected roots without button-specific paint or document margins", () =>
        {
            var layout = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/framework.css");
            const string scope = ":is(.shell-header,.f-titlebar) .f-topbar-slot";
            var slot = Rule(layout, scope);
            Check(slot.Contains("display:flex") && slot.Contains("align-items:center") && slot.Contains("align-self:center"), "Chrome slots do not own their common centering contract.");
            var roots = Rule(layout, scope + " > *, " + scope + " > form > *");
            Check(roots.Contains("align-self:center") && roots.Contains("margin-block:0"), "Injected buttons or form controls can override chrome centering with document-flow alignment.");
            var groupedRoots = Rule(layout, scope + " > .f-inline-actions > *, " + scope + " > form > .f-inline-actions > *");
            Check(groupedRoots.Contains("align-self:center") && groupedRoots.Contains("margin-block:0"), "Different-height grouped controls retain start alignment inside chrome.");
            Check(Rule(layout, scope + " > form").Contains("align-items:center"), "Native form transport loses chrome alignment.");
            var design = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/controls.css");
            Check(Rule(design, ".f-button").Contains("align-self:start") && Regex.IsMatch(design, @"\.f-inline-actions\s*\{[^}]*margin-top:\s*16px"), "The regression no longer exercises the real document defaults overridden by stronger chrome selectors.");
            foreach (var rule in new[] { slot, roots, groupedRoots })
                Check(!Regex.IsMatch(rule, @"background|color:|border|height:|!important"), "Chrome alignment reskins, fixes the height of, or force-overrides an injected control.");
            Check(!ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/primitives/behavior.css").Contains(".shell-header-actions > .f-inline-actions"), "The old group-only alignment patch survived.");
            var shell = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/Components/ApplicationShell.razor");
            foreach (var track in new[] { "start", "center", "end" })
                Check(shell.Contains($"class=\"f-titlebar-{track} f-topbar-slot\""), "ApplicationShell injection bypassed the common slot: " + track);
            return Task.CompletedTask;
        }));

        tests.Add(("shell header centers direct controls of every variant beside the account identity", async () =>
        {
            foreach (var variant in Enum.GetValues<ButtonVariant>())
            {
                var html = await Render<Primitives.ShellHeader>(new()
                {
                    ["HomeHref"] = "/", ["HomeAriaLabel"] = "Home", ["LogoPath"] = "/logo.svg", ["BrandName"] = "Project",
                    ["IdentityName"] = "Account", ["IdentityHref"] = "/account/",
                    ["EndActions"] = ButtonFragment(variant, "Sign out", "/logout/", native: true)
                });
                Check(Regex.Matches(html, "class=\"f-topbar-slot\"").Count == 1, "A direct end action did not receive exactly one library alignment slot.");
                Check(Regex.IsMatch(html, @"<div class=""f-topbar-slot"">\s*<a\b[^>]*href=""/logout/"""), "Direct native sign-out escaped the standard slot.");
                Check(html.Contains("f-button-" + variant.ToString().ToLowerInvariant()) && html.Contains("data-enhance-nav=\"false\""), "Alignment changed a control variant or native navigation.");
                Check(html.Contains("shell-header-identity") && html.Contains("href=\"/account/\""), "Account identity was dropped or replaced with a host control.");
            }
        }));

        tests.Add(("shell header service leading grouped and native form actions share the same slot", async () =>
        {
            RenderFragment grouped = builder =>
            {
                builder.OpenComponent<InlineActions>(0);
                builder.AddAttribute(1, "ChildContent", (RenderFragment)(actions =>
                {
                    actions.AddContent(0, ButtonFragment(ButtonVariant.Elevated, "Enter", "/login/"));
                    actions.AddContent(1, ButtonFragment(ButtonVariant.Elevated, "Create", "/signup/"));
                }));
                builder.CloseComponent();
            };
            RenderFragment native = builder =>
            {
                builder.OpenElement(0, "form");
                builder.AddAttribute(1, "method", "post");
                builder.AddAttribute(2, "action", "/logout/");
                builder.AddMarkupContent(3, "<input type=\"hidden\" name=\"__RequestVerificationToken\" value=\"fixture\">");
                builder.OpenComponent<Button>(4);
                builder.AddAttribute(5, "Type", "submit");
                builder.AddAttribute(6, "Variant", ButtonVariant.Quiet);
                builder.AddAttribute(7, "Icon", "logout");
                builder.CloseComponent();
                builder.CloseElement();
            };
            var parameters = new Dictionary<string, object?> { ["HomeHref"] = "/", ["HomeAriaLabel"] = "Home", ["LogoPath"] = "/logo.svg", ["BrandName"] = "Project" };
            var empty = await Render<Primitives.ShellHeader>(parameters);
            Check(!empty.Contains("f-topbar-slot") && !empty.Contains("shell-header-actions"), "Omitted fragments leave empty chrome tracks.");
            parameters["Services"] = ButtonFragment(ButtonVariant.Quiet, "Services");
            parameters["LeadingActions"] = grouped;
            parameters["EndActions"] = native;
            var html = await Render<Primitives.ShellHeader>(parameters);
            Check(Regex.Matches(html, "class=\"f-topbar-slot\"").Count == 3, "One of the service, leading or end fragments bypasses common alignment.");
            Check(html.Contains("class=\"f-inline-actions\"") && Regex.Matches(html, "f-button-elevated").Count == 2, "Grouped actions were flattened or reskinned.");
            Check(Regex.Matches(html, "<form\\b").Count == 1 && html.Contains("method=\"post\" action=\"/logout/\"") && html.Contains("name=\"__RequestVerificationToken\" value=\"fixture\""), "Alignment changed the single native POST transport.");
            Check(Regex.IsMatch(html, @"<button\b[^>]*type=""submit""[^>]*class=""[^""]*f-button-quiet"), "Native sign-out lost its real library submit control.");
        }));

        tests.Add(("shell header keeps services between independent brand and action wings", async () =>
        {
            var html = await Render<Primitives.ShellHeader>(new()
            {
                [nameof(Primitives.ShellHeader.HomeHref)] = "/",
                [nameof(Primitives.ShellHeader.HomeAriaLabel)] = "Home",
                [nameof(Primitives.ShellHeader.LogoPath)] = "/logo.svg",
                [nameof(Primitives.ShellHeader.BrandName)] = "Project",
                [nameof(Primitives.ShellHeader.Services)] = ButtonFragment(ButtonVariant.Quiet, "Services", "/services/"),
                [nameof(Primitives.ShellHeader.EndActions)] = ButtonFragment(ButtonVariant.Elevated, "Sign in", "/login/")
            });
            Check(Regex.IsMatch(html, @"</a>\s*</div>\s*<div class=""shell-header-heading""[^>]*\bhidden\b[^>]*>[\s\S]*?</div>\s*<div class=""shell-header-center""><div class=""f-topbar-slot"">"),
                "Services and the initially hidden docked heading must each have a track independent of the brand.");
            Check(html.IndexOf("shell-header-start", StringComparison.Ordinal) < html.IndexOf("shell-header-center", StringComparison.Ordinal)
                && html.IndexOf("shell-header-center", StringComparison.Ordinal) < html.IndexOf("shell-header-actions", StringComparison.Ordinal),
                "Visual track order diverges from reading and keyboard order.");
            Check(html.Contains("href=\"/services/\"") && html.Contains("href=\"/login/\""),
                "Header layout replaced native link behavior.");
        }));

        tests.Add(("shell header launcher keeps its icon, service links and center navigation independent", async () =>
        {
            Primitives.ServiceLink[] links = [new("Finance <safe>", "https://finance.example/") { Icon = "account_balance" }, new("People", "/people/")];
            RenderFragment launcher = builder =>
            {
                builder.OpenComponent<Primitives.AppLauncher>(0);
                builder.AddAttribute(1, nameof(Primitives.AppLauncher.Id), "portal-apps-menu");
                builder.AddAttribute(2, nameof(Primitives.AppLauncher.Label), "Open services");
                builder.AddAttribute(3, nameof(Primitives.AppLauncher.Items), links);
                builder.CloseComponent();
            };
            var html = await Render<Primitives.ShellHeader>(new()
            {
                [nameof(Primitives.ShellHeader.HomeHref)] = "/",
                [nameof(Primitives.ShellHeader.HomeAriaLabel)] = "Home",
                [nameof(Primitives.ShellHeader.LogoPath)] = "/logo.svg",
                [nameof(Primitives.ShellHeader.BrandName)] = "Project",
                [nameof(Primitives.ShellHeader.ServiceLauncher)] = launcher,
                [nameof(Primitives.ShellHeader.Services)] = ButtonFragment(ButtonVariant.Quiet, "About", "/about/")
            });
            Check(html.IndexOf("shell-header-launcher", StringComparison.Ordinal) < html.IndexOf("shell-header-brand", StringComparison.Ordinal)
                && html.IndexOf("shell-header-brand", StringComparison.Ordinal) < html.IndexOf("shell-header-center", StringComparison.Ordinal),
                "The launcher, brand and center navigation do not follow the declared order.");
            var trigger = Regex.Match(html, @"<button\b[^>]*class=""f-app-launcher-trigger""[^>]*>[\s\S]*?</button>").Value;
            Check(trigger.Contains("aria-label=\"Open services\"") && trigger.Contains("aria-expanded=\"false\"")
                && trigger.Contains("aria-controls=\"portal-apps-menu\"") && trigger.Contains("aria-haspopup=\"menu\"")
                && Regex.Matches(trigger, "<span></span>").Count == 9 && !trigger.Contains("Open services</"),
                "The button must expose its name, state and controlled panel without adding visible text.");
            var panelStart = html.IndexOf("f-app-launcher-panel", StringComparison.Ordinal);
            var brandStart = html.IndexOf("shell-header-brand", StringComparison.Ordinal);
            Check(panelStart >= 0 && panelStart < brandStart, "The launcher panel is absent or outside its header slot.");
            var panel = html[panelStart..brandStart];
            Check(panel.Contains("id=\"portal-apps-menu\"") && panel.Contains("role=\"menu\"")
                && panel.Contains("data-f-app-grid-columns=\"3\"")
                && Regex.Matches(panel, "role=\"menuitem\"").Count == 2
                && Regex.Matches(panel, "tabindex=\"-1\"").Count == 2
                && Regex.Matches(panel, "data-enhance-nav=\"false\"").Count == 2
                && panel.Contains("https://finance.example/") && panel.Contains("/people/")
                && panel.Contains("Finance &lt;safe&gt;") && !panel.Contains("/about/"),
                "The launcher must contain only service links using native navigation.");
            Check(Regex.IsMatch(panel, @"aria-label=""Finance &lt;safe&gt;""[\s\S]*?data-icon=""account_balance""[\s\S]*?</a>\s*<span[^>]*f-app-uniform-grid-label[^>]*>Finance")
                && Regex.IsMatch(panel, @"aria-label=""People""[\s\S]*?data-icon=""apps""[\s\S]*?</a>\s*<span[^>]*f-app-uniform-grid-label[^>]*>People"),
                "The launcher needs named icon links with passive captions and an icon fallback.");
            var empty = await Render<Primitives.AppLauncher>(new() { [nameof(Primitives.AppLauncher.Label)] = "Open services" });
            Check(!empty.Contains("f-app-launcher"), "A launcher with no services must not add an empty trigger.");
        }));

        tests.Add(("full-width passive headers can show a captioned launcher with accessible unlabeled icons", async () =>
        {
            RenderFragment contents = builder =>
            {
                builder.OpenComponent<Primitives.AppLauncher>(0);
                builder.AddAttribute(1, nameof(Primitives.AppLauncher.Label), "Services");
                builder.AddAttribute(2, nameof(Primitives.AppLauncher.Items), new Primitives.ServiceLink[] { new("Finance", "/finance/") });
                builder.CloseComponent();
            };
            RenderFragment launcher = builder =>
            {
                builder.OpenComponent<CascadingValue<(bool HideLabels, string? Tagline)>>(0);
                builder.AddAttribute(1, "Name", "AppLauncherAppearance");
                builder.AddAttribute(2, "Value", (true, "Explore <services>"));
                builder.AddAttribute(3, "ChildContent", contents);
                builder.CloseComponent();
            };
            var html = await Render<Primitives.ShellHeader>(new()
            {
                [nameof(Primitives.ShellHeader.HomeHref)] = "/home/",
                [nameof(Primitives.ShellHeader.HomeAriaLabel)] = "Home",
                [nameof(Primitives.ShellHeader.LogoPath)] = "/logo.svg",
                [nameof(Primitives.ShellHeader.BrandName)] = "Project",
                [nameof(Primitives.ShellHeader.DisableBrandLink)] = true,
                [nameof(Primitives.ShellHeader.FullWidth)] = true,
                [nameof(Primitives.ShellHeader.ServiceLauncher)] = launcher
            });
            Check(html.Contains("shell-header-full-width") && html.Contains("shell-header-brand-static")
                && !Regex.IsMatch(html, @"<a[^>]+\shref=""/home/"""), "The expanded full-width brand is passive.");
            Check(html.Contains("data-f-app-grid-labels=\"hidden\"")
                && html.Contains("Explore &lt;services&gt;") && html.Contains("aria-label=\"Finance\""),
                "Icon-only mode retains an encoded menu tagline and an accessible destination name.");
        }));

        tests.Add(("expanded service menu preserves navigation, availability and encoded content", async () =>
        {
            Primitives.ServiceLink[] items =
            [
                new("Colligere <safe>", "/product/") { Description = "A <safe> description", UseBrandWordmark = true },
                new("Unavailable", "/unavailable/") { Description = "Coming later", Disabled = true }
            ];
            var parameters = new Dictionary<string, object?>
            {
                [nameof(Primitives.ServiceMenu.Label)] = "Products",
                [nameof(Primitives.ServiceMenu.PanelHeading)] = "Browse <safe>",
                [nameof(Primitives.ServiceMenu.Items)] = items
            };
            var compact = await Render<Primitives.ServiceMenu>(parameters);
            Check(!compact.Contains("service-menu-view-expanded") && !compact.Contains("A &lt;safe&gt; description")
                && !compact.Contains("data-enhance-nav") && !compact.Contains("f-brand-wordmark"),
                "The default service menu acquired expanded presentation artifacts.");
            Check(compact.Contains("data-f-popup-hover=\"true\"") && compact.Contains("data-f-popup-focus=\"true\""),
                "The compact service menu lost its default entry behavior.");
            parameters.Add(nameof(Primitives.ServiceMenu.Expanded), true);
            parameters.Add(nameof(Primitives.ServiceMenu.DisableEnhancedNavigation), true);
            parameters.Add(nameof(Primitives.ServiceMenu.OpenOnHover), false);
            var expanded = await Render<Primitives.ServiceMenu>(parameters);
            Check(expanded.Contains("service-menu-view-expanded") && expanded.Contains("Browse &lt;safe&gt;")
                && expanded.Contains("class=\"f-brand-wordmark\">Colligere &lt;safe&gt;")
                && expanded.Contains("A &lt;safe&gt; description"), "The expanded panel lost its title, wordmark or encoded description.");
            Check(Regex.IsMatch(expanded, @"<a href=""/product/"" role=""menuitem"" data-enhance-nav=""false"">")
                && Regex.IsMatch(expanded, @"<button\b[^>]*class=""service-menu-unavailable""[^>]*disabled[^>]*>[\s\S]*?Coming later")
                && !expanded.Contains("href=\"/unavailable/\""), "The expanded panel changed enabled navigation or made a disabled row navigable.");
            Check(expanded.Contains("data-f-popup-hover=\"false\"") && expanded.Contains("data-f-popup-focus=\"false\""),
                "Explicit activation still allows hover or focus to open the service menu.");
        }));

        tests.Add(("shell header brand is one standard Quiet link button with a bounded logo and encoded title", async () =>
        {
            var parameters = new Dictionary<string, object?>
            {
                [nameof(Primitives.ShellHeader.HomeHref)] = "/home/",
                [nameof(Primitives.ShellHeader.HomeAriaLabel)] = "Project home",
                [nameof(Primitives.ShellHeader.LogoPath)] = "/logo.svg",
                [nameof(Primitives.ShellHeader.BrandName)] = "Project <safe>",
                [nameof(Primitives.ShellHeader.UseBrandWordmark)] = true,
                [nameof(Primitives.ShellHeader.ContextName)] = "Portal <safe>"
            };
            var html = await Render<Primitives.ShellHeader>(parameters);
            var brand = Regex.Match(html, @"<a\b[^>]*class=""[^""]*\bshell-header-brand\b[^""]*""[^>]*>[\s\S]*?</a>").Value;
            Check(Regex.Matches(html, @"<a\b").Count == 1 && !string.IsNullOrEmpty(brand),
                "The brand entry introduced more than one interactive link.");
            Check(Regex.IsMatch(brand, @"class=""[^""]*\bf-button\b[^""]*\bf-button-quiet\b")
                && brand.Contains("href=\"/home/\"") && brand.Contains("aria-label=\"Project home\"")
                && brand.Contains("aria-disabled=\"false\"") && brand.Contains("aria-busy=\"false\""),
                "The brand bypassed standard Button navigation or availability semantics.");
            var logo = Regex.Match(brand, @"<img\b[^>]*>").Value;
            Check(logo.Contains("src=\"/logo.svg\"") && Regex.IsMatch(logo, "\\salt(?:=\"\"|='')?(?=\\s|/?>)")
                && logo.Contains("width=\"24\"") && logo.Contains("height=\"24\"")
                && brand.Contains("class=\"shell-header-logo\" aria-hidden=\"true\"")
                && brand.Contains("class=\"f-brand-wordmark\">Project &lt;safe&gt;")
                && brand.Contains("class=\"shell-header-context\">Portal &lt;safe&gt;"),
                "The Quiet button lost its decorative logo or encoded brand/context content: " + brand);
            parameters.Add(nameof(Primitives.ShellHeader.DisableBrandLink), true);
            var passive = await Render<Primitives.ShellHeader>(parameters);
            Check(passive.Contains("data-shell-header-home-href=\"/home/\"")
                && passive.Contains("<span class=\"shell-header-brand shell-header-brand-static\">")
                && passive.Contains("class=\"f-brand-wordmark\">Project &lt;safe&gt;")
                && passive.Contains("class=\"shell-header-context\">Portal &lt;safe&gt;")
                && !Regex.IsMatch(passive, @"<(?:a|button)\b|\stabindex=|\srole=""(?:link|button)"""),
                "The passive brand lost its content or left an interactive control.");
            var paint = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/primitives/ShellHeader.css");
            Check(!Regex.IsMatch(paint, @"(?:a\.)?shell-header-brand\s*:(?:hover|focus-visible|active)"),
                "The brand still owns a second interaction paint instead of using Quiet Button.");
            var geometry = Rule(ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/primitives/behavior.css"), ".shell-header-brand");
            Check(!geometry.Contains("stretch") && !Regex.IsMatch(geometry, @"(?:width\s*:\s*100%|flex\s*:\s*1(?:\s|;))"),
                "The interactive brand can still stretch across the reserved left wing.");
            Check(Rule(paint, ".shell-header-start").Contains("padding: 8px 10px", StringComparison.Ordinal)
                && Rule(ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/primitives/behavior.css"), ".shell-header-start")
                    .Contains("box-sizing: border-box", StringComparison.Ordinal),
                "The brand lacks noninteractive outer spacing or its padding escapes the measured wing.");
            Check(paint.Contains("--f-shell-brand-min: 82px", StringComparison.Ordinal)
                && paint.Contains("--f-shell-brand-min: 78px", StringComparison.Ordinal),
                "The fallback header no longer reserves its logo, standard Button bounds and responsive wing insets.");
        }));

        tests.Add(("compact header branding fits its 68px minimum using standard Button geometry", () =>
        {
            static double Number(string declarations, string pattern)
            {
                var match = Regex.Match(declarations, pattern);
                Check(match.Success, "Missing header/Button dimension: " + pattern);
                return double.Parse(match.Groups[1].Value, System.Globalization.CultureInfo.InvariantCulture);
            }
            var paint = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/primitives/ShellHeader.css");
            var layout = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/primitives/behavior.css");
            var button = Rule(ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/controls.css"), ".f-button");
            Check(button.Contains("padding:8px 13px", StringComparison.Ordinal) && button.Contains("gap:10px", StringComparison.Ordinal),
                "Compact branding replaced standard Button padding or its content gap.");
            Check(Regex.IsMatch(button, @"(?:^|;)\s*min-height\s*:\s*var\(--f-control-height,\s*44px\)"),
                "The Button minimum height no longer uses the standard control token.");
            var buttonPadding = Number(button, @"(?:^|;)\s*padding\s*:\s*([\d.]+)px");
            var buttonBorder = Number(button, @"(?:^|;)\s*border\s*:\s*([\d.]+)px");
            Check(new[] { ".shell-header-title", ".shell-header-heading-title" }.All(selector =>
                Rule(paint, selector).Contains("font-size: var(--f-shell-title-size)", StringComparison.Ordinal)),
                "The brand and docked heading must use the same header title scale.");
            var header = Rule(paint, ".shell-header");
            var type = Rule(ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/foundation.css"), ":root, .f-root");
            var buttonMinimum = Number(type, @"(?:^|;)\s*--f-control-height\s*:\s*([\d.]+)px");
            var bodySize = Number(type, @"(?:^|;)\s*--f-type-body\s*:\s*([\d.]+)px");
            var titleIncrease = Number(header, @"--f-shell-title-size:\s*calc\(var\(--f-type-body,\s*14px\)\s*\+\s*([\d.]+)px\)");
            var textLine = (bodySize + titleIncrease) * Number(button, @"(?:^|;)\s*line-height\s*:\s*([\d.]+)");
            var shellLayout = Rule(layout, ".shell-header");
            var logoSize = Number(shellLayout, @"--f-shell-logo-size:\s*var\(--f-shell-header-logo-size,\s*([\d.]+)px\)");
            var wingPadding = Number(Rule(paint, ".shell-header-start"), @"(?:^|;)\s*padding\s*:\s*([\d.]+)px");
            var baseline = Number(header, @"(?:^|;)\s*min-height\s*:\s*([\d.]+)px");
            Check(header.Contains("box-shadow: var(--f-shadow-bottom)", StringComparison.Ordinal)
                && !Regex.IsMatch(header, @"(?:^|;)\s*border(?:-bottom)?\s*:"),
                "The header must use the shared bottom elevation without a separator border.");
            var brandHeight = Math.Max(buttonMinimum, Math.Max(logoSize, textLine) + 2 * (buttonPadding + buttonBorder));
            Check(logoSize == 24 && buttonMinimum == 44 && brandHeight + 2 * wingPadding <= baseline && baseline == 68,
                "The larger heading scale must still fit the header baseline and standard Button geometry.");
            var mark = Rule(layout, ".shell-header-logo");
            var image = Rule(layout, ".shell-header-logo img");
            Check(mark.Contains("flex: 0 0 var(--f-shell-logo-size)", StringComparison.Ordinal)
                && mark.Contains("inline-size: var(--f-shell-logo-size)", StringComparison.Ordinal)
                && mark.Contains("block-size: var(--f-shell-logo-size)", StringComparison.Ordinal)
                && image.Contains("inline-size: 100%", StringComparison.Ordinal)
                && image.Contains("block-size: 100%", StringComparison.Ordinal)
                && image.Contains("object-fit: contain", StringComparison.Ordinal)
                && shellLayout.Contains("max(0px, var(--f-shell-logo-size) - 24px)", StringComparison.Ordinal),
                "The configured mark must grow its reserved box and fallback track while retaining the image aspect ratio.");
            foreach (var declarations in new[] { header, Rule(layout, ".shell-header"), Rule(paint, ".shell-header-brand"), Rule(layout, ".shell-header-brand") })
                Check(!Regex.IsMatch(declarations, @"(?:^|;)\s*(?:height|max-height|overflow(?:-[xy])?|padding(?:-block(?:-[a-z]+)?)?)\s*:(?!\s*auto\b)"),
                    "Header or brand introduces a fixed cap, clipping or custom Button padding instead of natural multi-row growth.");
            foreach (var surface in new[] { "content-surface", "navigation-surface" })
                Check(Regex.IsMatch(ReadSource($"src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/patterns/{surface}.css"), @"--f-topbar-height\s*:\s*auto\b")
                    && Rule(layout, ".shell-header").Contains("min-height: 68px", StringComparison.Ordinal),
                    "An automatic surface row overrides ShellHeader's independent 68px minimum.");
            return Task.CompletedTask;
        }));

        tests.Add(("card retains its original default title and child DOM", async () =>
        {
            var plain = await Render<Card>(new() { ["Title"] = "Title <safe>", ["ChildContent"] = Text("Body <safe>") });
            Check(Regex.IsMatch(plain, "^<article class=\"f-card\">\\s*<h3>Title &lt;safe&gt;</h3>\\s*Body &lt;safe&gt;\\s*</article>$"), "Default Card shape or encoding changed.");
            Check(!plain.Contains("f-card-prominent", StringComparison.Ordinal), "An ordinary business card opted into presentation geometry.");
            var empty = await Render<Card>(new());
            Check(Regex.IsMatch(empty, "^<article class=\"f-card\">\\s*</article>$"), "Empty Card generated imaginary copy or actions.");
        }));

        tests.Add(("prominent card puts standard actions before encoded large paragraph copy without adding a heading", async () =>
        {
            var card = await Render<Card>(new() { ["Prominent"] = true, ["Text"] = "Start <free>", ["Actions"] = ButtonFragment(ButtonVariant.Elevated, "Create", "/signup/", native: true), ["ChildContent"] = Text("Extra <copy>") });
            Check(card.StartsWith("<article class=\"f-card f-card-prominent\">", StringComparison.Ordinal), "Prominent Card lost its original card identity.");
            Check(card.IndexOf("f-card-prominent-actions", StringComparison.Ordinal) < card.IndexOf("f-card-prominent-copy", StringComparison.Ordinal), "Action/copy visual and keyboard order differ.");
            Check(card.Contains("<p class=\"f-card-prominent-text\">Start &lt;free&gt;</p>", StringComparison.Ordinal) && card.Contains("Extra &lt;copy&gt;", StringComparison.Ordinal), "Prominent Card lost or failed to encode consumer copy.");
            Check(card.Contains("f-button-elevated", StringComparison.Ordinal) && card.Contains("href=\"/signup/\"", StringComparison.Ordinal) && card.Contains("data-enhance-nav=\"false\"", StringComparison.Ordinal), "Presentation card cloned or blocked its native action.");
            Check(!Regex.IsMatch(card, @"<(?:h[1-6]|main|form)\b"), "Large body type introduced a page heading or transport boundary.");
        }));

        tests.Add(("stacked prominent card keeps copy before a single real action without changing ordinary cards", async () =>
        {
            var card = await Render<Card>(new() { ["Prominent"] = true, ["Stacked"] = true, ["Text"] = "Support <safe>", ["Actions"] = ButtonFragment(ButtonVariant.Elevated, "Request") });
            Check(card.Contains("f-card f-card-prominent f-card-stacked") && card.IndexOf("f-card-prominent-copy", StringComparison.Ordinal) < card.IndexOf("f-card-prominent-actions", StringComparison.Ordinal), "Stacked prominent card lost copy/action DOM order.");
            Check(Regex.Matches(card, "f-card-prominent-actions").Count == 1 && Regex.Matches(card, "<button\\b").Count == 1 && card.Contains("f-button-elevated"), "Stacking duplicates or replaces the real action.");
            Check(card.Contains("Support &lt;safe&gt;") && !Regex.IsMatch(card, @"<h[1-6]\b"), "Stacked copy lost encoding or paragraph semantics.");
            var empty = await Render<Card>(new() { ["Prominent"] = true, ["Stacked"] = true, ["Text"] = new string('x', 400) });
            Check(!empty.Contains("f-card-prominent-actions") && empty.Contains(new string('x', 400)), "Stacked no-action card clips copy or leaves an empty action slot.");
            var ordinary = await Render<Card>(new() { ["Stacked"] = true, ["Title"] = "Ordinary" });
            Check(ordinary.Contains("<h3>Ordinary</h3>") && !ordinary.Contains("f-card-stacked"), "Stacked changed ordinary card geometry.");
            var layout = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/layout.css");
            Check(Rule(layout, ".f-card.f-card-prominent.f-card-stacked").Contains("flex-direction:column") && Rule(layout, ".f-card-stacked > .f-card-prominent-actions, .f-card-stacked > .f-card-prominent-copy").Contains("flex:0 1 auto"), "Stacked card still uses the horizontal fixed-basis action column.");
        }));

        tests.Add(("prominent card supports no actions and optional title copy while ordinary new slots remain additive", async () =>
        {
            var card = await Render<Card>(new() { ["Prominent"] = true, ["Title"] = "Title <safe>", ["Text"] = new string('x', 300) });
            Check(!card.Contains("f-card-prominent-actions", StringComparison.Ordinal) && !Regex.IsMatch(card, @"<h[1-6]\b"), "No-action Card retained an empty action column or separate heading.");
            Check(card.Contains("Title &lt;safe&gt;", StringComparison.Ordinal) && card.Contains(new string('x', 300), StringComparison.Ordinal), "Long text was truncated during rendering.");
            var ordinary = await Render<Card>(new() { ["Title"] = "Heading", ["Text"] = "Body", ["Actions"] = ButtonFragment(ButtonVariant.Secondary, "Action") });
            Check(ordinary.Contains("<h3>Heading</h3>", StringComparison.Ordinal) && ordinary.Contains("<p>Body</p>", StringComparison.Ordinal) && ordinary.Contains("f-inline-actions", StringComparison.Ordinal), "Additive ordinary Card slots changed their meaning.");
            Check(!ordinary.Contains("f-card-prominent", StringComparison.Ordinal), "Optional text/actions alone enabled prominent geometry.");
        }));

        tests.Add(("prominent card reuses role paint and H1 body scale with naturally growing responsive geometry", () =>
        {
            var layout = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/layout.css");
            var design = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/presentation.css");
            var card = Rule(layout, ".f-card.f-card-prominent");
            Check(card.Contains("display:flex", StringComparison.Ordinal) && card.Contains("min-height:260px", StringComparison.Ordinal) && card.Contains("gap:32px", StringComparison.Ordinal), "Card lost prominent action/copy geometry.");
            Check(!Regex.IsMatch(card, @"(?:^|;)\s*(?:height|max-height|overflow)\s*:"), "Prominent Card clips natural text growth.");
            Check(Regex.IsMatch(layout, @"@media\(max-width:760px\)\s*\{\s*\.f-card\.f-card-prominent\s*\{[^}]*flex-direction:column"), "Prominent Card lost small-screen stacking.");
            Check(Rule(layout, ".f-card-prominent > .f-card-prominent-copy").Contains("overflow-wrap:anywhere", StringComparison.Ordinal), "Framework-only long copy cannot wrap.");
            var paint = Rule(design, ".f-card.f-card-prominent");
            Check(!Regex.IsMatch(paint, @"\b(?:background|color|border-color)\s*:"), "Prominent Card created an independent skin.");
            var text = Rule(design, ".f-card-prominent-copy > .f-card-prominent-text");
            Check(text.Contains("font-size:var(--f-type-h1,36px)", StringComparison.Ordinal) && text.Contains("margin:0", StringComparison.Ordinal), "Prominent body copy no longer follows H1 type tokens.");
            return Task.CompletedTask;
        }));

        tests.Add(("document presentation keeps standard page titles aligned and section headings at H2", () =>
        {
            var layout = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/layout.css");
            var design = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/presentation.css");
            var heading = Rule(layout, ".f-presentation-band-heading");
            Check(heading.Contains("align-items:flex-start", StringComparison.Ordinal) && heading.Contains("text-align:start", StringComparison.Ordinal), "Section headings use a centered host-specific default.");
            Check(Rule(design, ".f-presentation-band-heading :is(h1,h2,h3,h4,h5,h6)").Contains("font-size:var(--f-presentation-band-title-size,var(--f-type-h2,28px))", StringComparison.Ordinal), "Band section titles must default to the standard H2 scale while allowing presentation sizing.");
            Check(Rule(layout, ".f-document-surface .f-page-heading").Contains("position:relative", StringComparison.Ordinal), "A website page title competes with its sticky top bar.");
            var gutter = Rule(layout, ".f-document-surface .f-page-body.f-page-full > .f-page-heading");
            Check(gutter.Contains("var(--f-content-width,1180px)", StringComparison.Ordinal) && gutter.Contains("24px", StringComparison.Ordinal), "Full-width page titles drift away from the centered band track.");
            Check(Regex.IsMatch(layout, @"@media\(max-width:560px\)[\s\S]*?\.f-document-surface \.f-page-body\.f-page-full > \.f-page-heading\s*\{\s*padding-inline:18px"), "Small-screen title and content gutters differ.");
            return Task.CompletedTask;
        }));

        tests.Add(("document and access root overscroll disables vertical bounce without locking native or business scroll", () =>
        {
            var layout = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/layout.css");
            var roots = Rule(layout, "html:has(.f-document-surface), body:has(.f-document-surface)");
            Check(roots.Trim() == "overscroll-behavior-y:none;", "Root policy changed horizontal navigation, native scrolling or unrelated documents.");
            var document = Rule(layout, ".content-surface.f-document-surface");
            Check(document.Contains("height:auto", StringComparison.Ordinal) && document.Contains("overflow:visible", StringComparison.Ordinal), "Bounce suppression changed document flow into a clipped business shell.");
            Check(Rule(layout, ".content-surface.f-document-surface > .content-stage").Contains("overflow:visible", StringComparison.Ordinal), "Document now has competing nested scroll ownership.");
            return Task.CompletedTask;
        }));

        tests.Add(("footer underline links use the existing primary foreground without reskinning other variants", () =>
        {
            var design = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/controls.css");
            Check(Rule(design, ".f-presentation-footer .f-button-underline").Trim() == "color:var(--f-primary-ink);", "Footer Underline text does not follow its actual Primary surface.");
            var press = Rule(design, ".f-presentation-footer .f-button-underline:active:not(:disabled):not([aria-disabled=true])");
            Check(press.Contains("color:var(--f-primary-ink)", StringComparison.Ordinal) && press.Contains("background:var(--f-primary-click)", StringComparison.Ordinal), "Footer press loses the Primary contrast role.");
            Check(!design.Contains(".f-presentation-footer .f-button-elevated", StringComparison.Ordinal), "Underline context changed explicit unrelated button variants.");
            return Task.CompletedTask;
        }));

        tests.Add(("presentation container owns center-width markup without host control skins", async () =>
        {
            var html = await Render<ContentContainer>(new()
            {
                ["Class"] = "scene-content", ["ChildContent"] = Text("Readable content"),
                ["AdditionalAttributes"] = new Dictionary<string, object> { ["id"] = "scene", ["aria-label"] = "Scene content" }
            });
            Check(Regex.IsMatch(html, "^<div[^>]*class=\"f-content-container scene-content\""), "The container lost its standard center-width contract.");
            Check(html.Contains("id=\"scene\"", StringComparison.Ordinal) && html.Contains("aria-label=\"Scene content\"", StringComparison.Ordinal), "Container protocol attributes were lost.");
            Check(html.Contains("Readable content", StringComparison.Ordinal) && !Regex.IsMatch(html, @"<(?:main|form|button)\b"), "The width container introduced an unrelated page or control.");
        }));

        tests.Add(("presentation bands separate full-width surface from center-width content and title semantics", async () =>
        {
            foreach (var tone in Enum.GetValues<PresentationTone>())
            {
                var html = await Render<PresentationBand>(new()
                {
                    ["Title"] = "Features <safe>", ["TitleId"] = "features-title", ["Tone"] = tone,
                    ["ChildContent"] = Text("Content"), ["Actions"] = ButtonFragment(ButtonVariant.Secondary, "Learn"),
                    ["AdditionalAttributes"] = new Dictionary<string, object> { ["id"] = "features" }
                });
                Check(Regex.IsMatch(html, "^<section[^>]*class=\"f-presentation-band f-presentation-" + tone.ToString().ToLowerInvariant()), "Band tone or full-width root differs.");
                Check(html.Contains("aria-labelledby=\"features-title\"", StringComparison.Ordinal)
                    && html.Contains("<h2 id=\"features-title\">Features &lt;safe&gt;</h2>", StringComparison.Ordinal), "Band title naming or encoding was lost.");
                Check(Regex.IsMatch(html, @"<section\b[^>]*>\s*<div\b[^>]*class=""f-content-container(?:\s[^""]*)?"""), "Full-width background and inner limit were not separate layers: " + html);
                Check(html.Contains("f-button-secondary", StringComparison.Ordinal), "A band reskinned its standard action.");
            }
            var untitled = await Render<PresentationBand>(new() { ["ChildContent"] = Text("Plain") });
            Check(!untitled.Contains("aria-labelledby", StringComparison.Ordinal) && !untitled.Contains("<h2", StringComparison.Ordinal), "An untitled band references a missing title.");
            for (var level = 1; level <= 6; level++)
            {
                var heading = await Render<PresentationBand>(new() { ["Title"] = "Ordinary heading", ["TitleId"] = "ordinary-title", ["HeadingLevel"] = level });
                Check(heading.Contains($"<h{level} id=\"ordinary-title\">Ordinary heading</h{level}>", StringComparison.Ordinal), "Band heading level was not semantic or preserved.");
            }
            foreach (var level in new[] { 0, 7 }) await Reject<PresentationBand>(new() { ["HeadingLevel"] = level }, "HeadingLevel");
            await Reject<PresentationBand>(new() { ["Tone"] = (PresentationTone)int.MaxValue }, "Tone");
        }));

        tests.Add(("the presentation card track keeps standard arrows and only extends on opt-in", async () =>
        {
            var parameters = new Dictionary<string, object?>
            {
                [nameof(PresentationBand.Title)] = "Licenses",
                [nameof(PresentationBand.Cards)] = Text("License choices"),
                [nameof(PresentationBand.ScrollCards)] = true,
                [nameof(PresentationBand.PreviousCardLabel)] = "Previous choice",
                [nameof(PresentationBand.NextCardLabel)] = "Next choice"
            };
            var bounded = await Render<PresentationBand>(parameters);
            Check(!bounded.Contains("f-presentation-band-card-bleed", StringComparison.Ordinal), "The card track extended without opting in.");
            parameters[nameof(PresentationBand.ScrollCardsToEdge)] = true;
            var extended = await Render<PresentationBand>(parameters);
            Check(extended.Contains("f-presentation-band-card-bleed", StringComparison.Ordinal), "The card track could not opt into the band edge.");
            var controls = Regex.Matches(extended, @"<button\b[^>]*>");
            Check(controls.Count == 2 && controls.All(button => button.Value.Contains("f-button-quiet", StringComparison.Ordinal)), "The track did not use the borderless standard action.");
            Check(extended.Contains("aria-label=\"Previous choice\"", StringComparison.Ordinal)
                && extended.Contains("aria-label=\"Next choice\"", StringComparison.Ordinal)
                && Regex.IsMatch(extended, @"class=""f-presentation-card-track-viewport""[^>]*tabindex=""0"""), "The track lost names or native keyboard scrolling.");
            parameters[nameof(PresentationBand.ScrollCards)] = false;
            var grid = await Render<PresentationBand>(parameters);
            Check(grid.Contains("f-presentation-cards", StringComparison.Ordinal) && !grid.Contains("f-presentation-band-card-bleed", StringComparison.Ordinal), "The edge option leaked into the ordinary card grid.");
        }));

        tests.Add(("presentation banners default to viewport height and preserve configured minimums and decorative dots", async () =>
        {
            var bandDefault = await Render<PresentationBand>(new());
            var heroDefault = await Render<PresentationHero>(new() { ["Title"] = "Product" });
            var accessDefault = await RenderDocumentBand(new());
            foreach (var html in new[] { bandDefault, heroDefault, accessDefault })
            {
                Check(html.Contains("--f-band-min-height:0px;", StringComparison.Ordinal) && html.Contains("f-presentation-fullheight", StringComparison.Ordinal), "The default banner does not use its viewport without an arbitrary pixel floor.");
                Check(!html.Contains("f-presentation-dotted", StringComparison.Ordinal), "A production banner enables decorative dots by default.");
            }
            foreach (var minimum in new[] { 0, 240, 450, 960 })
            {
                var attributes = new Dictionary<string, object>
                {
                    ["id"] = "configured-banner", ["data-enhance-nav"] = "false", ["style"] = "--host-marker:1"
                };
                var band = await Render<PresentationBand>(new()
                {
                    ["MinHeight"] = minimum, ["Dotted"] = true, ["AdditionalAttributes"] = attributes
                });
                var hero = await Render<PresentationHero>(new()
                {
                    ["Title"] = "Product", ["MinHeight"] = minimum, ["Dotted"] = true, ["AdditionalAttributes"] = attributes
                });
                foreach (var html in new[] { band, hero })
                {
                    Check(html.Contains($"--f-band-min-height:{minimum}px;", StringComparison.Ordinal)
                        && html.Contains("f-presentation-dotted", StringComparison.Ordinal), "A banner lost its configured minimum or opt-in dot state.");
                    Check(html.Contains("id=\"configured-banner\"", StringComparison.Ordinal)
                        && html.Contains("data-enhance-nav=\"false\"", StringComparison.Ordinal)
                        && html.Contains("--host-marker:1;", StringComparison.Ordinal), "The shared banner renderer dropped native protocol or style attributes.");
                    Check(Regex.Matches(html, @"\sstyle=""").Count == 1, "Banner style merging generated duplicate native attributes.");
                }
            }
            foreach (var minimum in new[] { -1, int.MinValue })
            {
                await Reject<PresentationBand>(new() { ["MinHeight"] = minimum }, "MinHeight");
                await Reject<PresentationHero>(new() { ["Title"] = "Product", ["MinHeight"] = minimum }, "MinHeight");
            }
        }));

        tests.Add(("presentation hero preserves artistic roles and real standard button variants", async () =>
        {
            var html = await Render<PresentationHero>(new()
            {
                ["Title"] = "Product <name>", ["TitleId"] = "product-title", ["Subtitle"] = "A clear subtitle",
                ["Description"] = "Ordinary reading text", ["Actions"] = ButtonFragment(ButtonVariant.Elevated, "Pricing", "/pricing/", native: true)
            });
            Check(html.Contains("aria-labelledby=\"product-title\"", StringComparison.Ordinal)
                && html.Contains("<h1 id=\"product-title\">Product &lt;name&gt;</h1>", StringComparison.Ordinal), "Hero heading lost identity or text encoding.");
            Check(html.Contains("f-presentation-hero-subtitle", StringComparison.Ordinal)
                && html.Contains("f-presentation-hero-description", StringComparison.Ordinal), "Artistic and ordinary copy roles were merged.");
            Check(html.Contains("f-button-elevated", StringComparison.Ordinal) && html.Contains("href=\"/pricing/\"", StringComparison.Ordinal)
                && html.Contains("data-enhance-nav=\"false\"", StringComparison.Ordinal), "Hero replaced the button variant or native route.");
            Check(!html.Contains("f-uniform-grid", StringComparison.Ordinal) && !html.Contains("f-form-actions", StringComparison.Ordinal), "Marketing actions became business grid tiles.");
        }));

        tests.Add(("bands and heroes explicitly opt out of viewport height while preserving configured minimums", async () =>
        {
            var ordinaryBand = await Render<PresentationBand>(new() { ["Title"] = "Ordinary band", ["FullHeight"] = false, ["MinHeight"] = 240 });
            var ordinaryHero = await Render<PresentationHero>(new() { ["Title"] = "Ordinary hero", ["FullHeight"] = false, ["MinHeight"] = 240 });
            Check(!ordinaryBand.Contains("f-presentation-fullheight", StringComparison.Ordinal)
                && !ordinaryHero.Contains("f-presentation-fullheight", StringComparison.Ordinal), "An explicit natural-height scene still forces a viewport minimum.");
            foreach (var dotted in new[] { false, true })
            {
                var band = await Render<PresentationBand>(new() { ["Title"] = "Full band", ["FullHeight"] = true, ["Dotted"] = dotted, ["MinHeight"] = 620 });
                var hero = await Render<PresentationHero>(new() { ["Title"] = "Full hero", ["FullHeight"] = true, ["Dotted"] = dotted, ["MinHeight"] = 620 });
                foreach (var html in new[] { band, hero })
                {
                    Check(html.Contains("f-presentation-fullheight", StringComparison.Ordinal)
                        && html.Contains("--f-band-min-height:620px;", StringComparison.Ordinal), "Full height discarded the explicit minimum-height contract.");
                    Check(html.Contains("f-presentation-dotted", StringComparison.Ordinal) == dotted, "Full height changed the independent dot setting.");
                    Check(Regex.Matches(html, @"<section\b").Count == 1
                        && Regex.Matches(html, @"class=""f-content-container(?:\s[^""]*)?""").Count == 1,
                        "Full height introduced an independent banner or duplicate center-width container.");
                }
            }
        }));

        tests.Add(("access surface owns one main and delegates full-height dots and palette roles to the standard band", async () =>
        {
            foreach (var tone in Enum.GetValues<PresentationTone>())
            {
                var automatic = await RenderDocumentBand(new() { ["Tone"] = tone, ["ChildContent"] = NativeAccessForm() });
                Check(!automatic.Contains("f-presentation-dotted", StringComparison.Ordinal), "An access surface enables dots without an explicit request.");
                foreach (var dotted in new[] { false, true })
                {
                    var html = await RenderDocumentBand(new()
                    {
                        ["Dotted"] = dotted, ["Tone"] = tone, ["ChildContent"] = NativeAccessForm()
                    });
                    Check(Regex.Matches(html, @"<main\b").Count == 1 && Regex.Matches(html, @"<section\b").Count == 1
                        && html.Contains("f-document-surface", StringComparison.Ordinal), "Access surface nested a second main or duplicated the standard band.");
                    Check(html.Contains("f-presentation-fullheight", StringComparison.Ordinal)
                        && html.Contains("f-presentation-" + tone.ToString().ToLowerInvariant(), StringComparison.Ordinal)
                        && html.Contains("f-presentation-dotted", StringComparison.Ordinal) == dotted, "Access surface did not forward full height, role tone or explicit dots.");
                    Check(Regex.Matches(html, @"class=""f-content-container(?:\s[^""]*)?""").Count == 1,
                        "Access surface created a second content-width layer.");
                    Check(Regex.Matches(html, @"<form\b").Count == 1
                        && html.Contains("method=\"post\" action=\"/auth/login\" data-enhance=\"false\"", StringComparison.Ordinal)
                        && html.Contains("name=\"__RequestVerificationToken\" value=\"fixture-token\"", StringComparison.Ordinal), "Access scene rewrote or nested native transport or anti-forgery content.");
                }
            }
            await Reject<PresentationBand>(new() { ["Tone"] = (PresentationTone)int.MaxValue }, "Tone");
            Check(typeof(PresentationBand).Assembly.GetType("ArkheideSystem.Flourish.Blazor.Components.Primitives.AccessSurface") is null,
                "The generic document composition retained an access-only wrapper.");
        }));

        tests.Add(("logo displayer encodes configured identity and preserves image title context and description order", async () =>
        {
            var configured = await Render<LogoDisplayer>(new()
            {
                ["TitleId"] = "product-logo-title", ["ContextName"] = "Context <safe>", ["Description"] = "Description <safe>",
                ["Class"] = "scene-brand", ["AdditionalAttributes"] = new Dictionary<string, object> { ["id"] = "product-brand", ["aria-labelledby"] = "product-logo-title" }
            }, "Product <safe> & name", "configured-logo.svg", "Logo <safe> & alternative");
            Check(configured.StartsWith("<header", StringComparison.Ordinal) && Regex.IsMatch(configured, @"class=""f-logo-displayer\s+scene-brand""")
                && configured.Contains("id=\"product-brand\"", StringComparison.Ordinal)
                && configured.Contains("aria-labelledby=\"product-logo-title\"", StringComparison.Ordinal), "Brand display discarded standard classes or native identity attributes.");
            Check(configured.Contains("src=\"configured-logo.svg\"", StringComparison.Ordinal)
                && configured.Contains("alt=\"Logo &lt;safe&gt; &amp; alternative\"", StringComparison.Ordinal)
                && configured.Contains("width=\"96\" height=\"96\"", StringComparison.Ordinal), "Brand display did not use the configured logo and encoded alternative text.");
            Check(Regex.IsMatch(configured, @"<h1\b[^>]*id=""product-logo-title""[^>]*>\s*<span>Product &lt;safe&gt; &amp; name</span>\s*<span class=""f-logo-displayer-context"">Context &lt;safe&gt;</span>\s*</h1>"),
                "Project title and context lost encoding, heading semantics or their stacked order.");
            Check(configured.IndexOf("<img", StringComparison.Ordinal) < configured.IndexOf("<h1", StringComparison.Ordinal)
                && configured.IndexOf("</h1>", StringComparison.Ordinal) < configured.IndexOf("f-logo-displayer-description", StringComparison.Ordinal)
                && configured.Contains("Description &lt;safe&gt;", StringComparison.Ordinal), "Logo, title and description are not in the intended document order.");
            for (var level = 1; level <= 6; level++)
            {
                var html = await Render<LogoDisplayer>(new() { ["HeadingLevel"] = level, ["TitleId"] = "semantic-brand", ["ProjectName"] = "Explicit <brand>", ["LogoPath"] = "" });
                Check(Regex.IsMatch(html, $"<h{level}\\b[^>]*id=\"semantic-brand\"[^>]*><span>Explicit &lt;brand&gt;</span></h{level}>"), "Brand heading level or explicit name was lost.");
                Check(!html.Contains("<img", StringComparison.Ordinal) && !html.Contains("f-logo-displayer-logo", StringComparison.Ordinal)
                    && !html.Contains("f-logo-displayer-context", StringComparison.Ordinal), "An explicitly omitted logo or context leaves an empty placeholder.");
            }
            foreach (var level in new[] { 0, 7 }) await Reject<LogoDisplayer>(new() { ["HeadingLevel"] = level }, "HeadingLevel");
            var defaultLogo = await Render<LogoDisplayer>(new() { ["TitleId"] = "literal-brand" }, "App.Project");
            Check(defaultLogo.Contains("<span>App.Project</span>", StringComparison.Ordinal)
                && defaultLogo.Contains("_content/Arkheide.Flourish.Blazor.Framework/browse.svg", StringComparison.Ordinal), "Unspecified logo did not use the framework logo or a literal name was guessed as a token.");
            var unconfigured = await Render<LogoDisplayer>(new() { ["TitleId"] = "default-brand" });
            Check(unconfigured.Contains("<span>Application</span>", StringComparison.Ordinal), "The unconfigured brand display lost the framework's literal project-name default.");
            var whitespaceLogo = await Render<LogoDisplayer>(new() { ["ProjectName"] = "No image", ["LogoPath"] = " " });
            Check(!whitespaceLogo.Contains("<img", StringComparison.Ordinal) && !whitespaceLogo.Contains("f-logo-displayer-logo", StringComparison.Ordinal),
                "A whitespace logo override leaves an image or blank logo placeholder.");
            var explicitLogo = await Render<LogoDisplayer>(new()
            {
                ["ProjectName"] = "Explicit brand", ["LogoPath"] = "explicit-logo.svg", ["LogoAlternativeText"] = "Explicit <alternative>"
            }, "Configured brand", "configured-logo.svg", "Configured alternative");
            Check(explicitLogo.Contains("<span>Explicit brand</span>", StringComparison.Ordinal)
                && explicitLogo.Contains("src=\"explicit-logo.svg\"", StringComparison.Ordinal)
                && explicitLogo.Contains("alt=\"Explicit &lt;alternative&gt;\"", StringComparison.Ordinal)
                && !explicitLogo.Contains("Configured", StringComparison.Ordinal), "Explicit brand/logo/alternative text overrides were overwritten.");
        }));

        tests.Add(("full-height access and artistic branding CSS retain natural growth inherited fonts and separate action spacing", () =>
        {
            var layout = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/layout.css");
            var design = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/presentation.css");
            var full = Rule(layout, ".f-presentation-band.f-presentation-fullheight");
            Check(Regex.IsMatch(full, @"min-height\s*:\s*max\(\s*100dvh\s*,\s*var\(--f-band-min-height,\s*0px\)\s*\)"),
                "Full-height mode does not combine the viewport and configured minimum without a fixed height.");
            foreach (var declarations in new[] { full, Rule(layout, ".content-surface.f-document-surface"), Rule(layout, ".f-logo-displayer"), Rule(layout, ".f-logo-displayer-title") })
                Check(!Regex.IsMatch(declarations, @"(?:^|;)\s*(?:height|max-height)\s*:\s*(?!auto\b)|(?:^|;)\s*overflow(?:-[xy])?\s*:\s*(?:hidden|clip)\b"), "Access banner or brand copy is fixed-height or clipped.");
            var accessSpacing = Rule(design, ":where(.content-surface:not(.f-document-surface) > .content-stage) > .f-presentation-band.f-presentation-fullheight:where(:only-child):has(> .f-content-container > .f-access-panel):not(:where(footer,[data-presentation-footer]) *)");
            Check(Regex.IsMatch(accessSpacing, @"(?:^|;)\s*padding-block\s*:\s*var\(--f-space-4,\s*16px\)\s*(?:;|$)")
                && accessSpacing.Split(';', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries).Length == 1,
                "The fixed single access scene must change only its outer spacing token, never branding, form geometry or overflow.");
            Check(Regex.IsMatch(Rule(design, ".f-presentation-band"), @"(?:^|;)\s*padding-block\s*:\s*48px\s*(?:;|$)"),
                "Compact access spacing changed standalone, document-flow or multiple-band presentation defaults.");
            var title = Rule(design, ".f-logo-displayer > .f-logo-displayer-title");
            Check(Regex.IsMatch(title, @"font-size\s*:\s*clamp\(\s*56px\s*,\s*8vw\s*,\s*80px\s*\)"), "Brand title stopped using its artistic 56–80px scale.");
            Check(Regex.IsMatch(Rule(layout, ".f-logo-displayer"), @"(?:^|;)\s*display\s*:\s*grid\s*(?:;|$)")
                && Regex.IsMatch(Rule(layout, ".f-logo-displayer-title"), @"(?:^|;)\s*display\s*:\s*grid\s*(?:;|$)"),
                "Logo, project title and context no longer use the intended vertically stacked composition.");
            var surface = Rule(layout, ".f-access-form-surface");
            var actions = Rule(layout, ".f-access-form-actions");
            Check(surface.Contains("--f-access-form-gap:24px", StringComparison.Ordinal)
                && surface.Contains("gap:var(--f-access-form-gap)", StringComparison.Ordinal)
                && actions.Contains("gap:var(--f-access-form-gap)", StringComparison.Ordinal)
                && Regex.IsMatch(actions, @"(?:^|;)\s*margin-top\s*:\s*0\s*(?:;|$)"), "Access fields and action rows no longer share one 24px gap without an additional action margin.");
            foreach (var declarations in new[]
            {
                Rule(layout, ".f-logo-displayer"), Rule(layout, ".f-logo-displayer-title"), Rule(design, ".f-logo-displayer"), title,
                Rule(design, ".f-logo-displayer-context"), Rule(design, ".f-logo-displayer > .f-logo-displayer-description"), surface, actions
            })
                Check(!Regex.IsMatch(declarations, @"(?:^|;)\s*font-family\s*:"), "Access composition installs a new font skin instead of inheriting the standard root font.");
            return Task.CompletedTask;
        }));

        tests.Add(("presentation hero uses one shared banner and container for every tone and keeps long copy readable in SSR", async () =>
        {
            var longCopy = string.Join(" ", Enumerable.Repeat("Long product copy <safe> & complete.", 80));
            foreach (var tone in Enum.GetValues<PresentationTone>())
            {
                var html = await Render<PresentationHero>(new()
                {
                    ["Title"] = "Product", ["TitleId"] = "hero-title", ["Subtitle"] = "Artistic subtitle",
                    ["Description"] = longCopy, ["Tone"] = tone, ["MinHeight"] = 450,
                    ["ChildContent"] = Text("Additional product content"),
                    ["Actions"] = ButtonFragment(ButtonVariant.Elevated, "Pricing", "/pricing/", native: true),
                    ["AdditionalAttributes"] = new Dictionary<string, object>
                    {
                        ["id"] = "hero", ["aria-labelledby"] = "obsolete-title", ["data-scene"] = "product"
                    }
                });
                Check(Regex.Matches(html, @"<section\b").Count == 1
                    && Regex.Matches(html, @"class=""f-content-container(?:\s[^""]*)?""").Count == 1,
                    "Hero nested an independent banner or center-width renderer.");
                Check(html.Contains("f-presentation-" + tone.ToString().ToLowerInvariant(), StringComparison.Ordinal)
                    && html.Contains("f-presentation-hero-content", StringComparison.Ordinal), "Hero lost the shared palette role or its content composition.");
                Check(Regex.Matches(html, @"\saria-labelledby=""").Count == 1
                    && html.Contains("aria-labelledby=\"hero-title\"", StringComparison.Ordinal)
                    && !html.Contains("obsolete-title", StringComparison.Ordinal), "Hero's accessible title does not name its actual h1.");
                Check(html.Contains("id=\"hero\"", StringComparison.Ordinal) && html.Contains("data-scene=\"product\"", StringComparison.Ordinal), "Hero did not pass native attributes to its single banner.");
                Check(System.Net.WebUtility.HtmlDecode(html).Contains(longCopy, StringComparison.Ordinal)
                    && html.Contains("Additional product content", StringComparison.Ordinal)
                    && !html.Contains("<safe>", StringComparison.Ordinal), "Hero shortened, hid or failed to encode long copy.");
                Check(html.Contains("f-button-elevated", StringComparison.Ordinal)
                    && html.Contains("href=\"/pricing/\"", StringComparison.Ordinal)
                    && html.Contains("data-enhance-nav=\"false\"", StringComparison.Ordinal), "Hero changed the native standard CTA.");
            }
            await Reject<PresentationHero>(new() { ["Title"] = "Product", ["Tone"] = (PresentationTone)int.MaxValue }, "Tone");
        }));

        tests.Add(("presentation CSS uses minimum height and grid gaps rather than clipping content or collapsing paragraph margins", () =>
        {
            var layout = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/layout.css");
            var design = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/presentation.css");
            var band = Rule(layout, ".f-presentation-band");
            var content = Rule(layout, ".f-presentation-hero-content");
            Check(Regex.IsMatch(band, @"(?:^|;)\s*min-height\s*:\s*var\(--f-band-min-height,\s*0px\)"), "Banner CSS does not consume the shared minimum-height contract.");
            Check(Regex.IsMatch(content, @"(?:^|;)\s*display\s*:\s*grid\s*(?:;|$)")
                && Regex.IsMatch(content, @"(?:^|;)\s*gap\s*:\s*40px\s*(?:;|$)"), "Artistic copy spacing relies on paragraph margins that the foundation reset can override.");
            foreach (var declarations in new[]
            {
                band, content, Rule(layout, ".f-content-container"), Rule(design, ".f-presentation-band"),
                Rule(design, ".f-presentation-hero > .f-content-container"), Rule(design, ".f-presentation-hero-content > h1"),
                Rule(design, ".f-presentation-hero-content > .f-presentation-hero-subtitle"),
                Rule(design, ".f-presentation-hero-content > .f-presentation-hero-description")
            })
                Check(!Regex.IsMatch(declarations, @"(?:^|;)\s*(?:height|max-height)\s*:|(?:^|;)\s*overflow(?:-[xy])?\s*:\s*(?:hidden|clip)\b"),
                    "Presentation content gained a fixed-height or clipping rule instead of natural growth.");
            foreach (var (selector, foreground, background) in new[]
            {
                (".f-presentation-canvas", "--f-text", "--f-canvas"),
                (".f-presentation-surface", "--f-text", "--f-surface"),
                (".f-presentation-primary", "--f-primary-ink", "--f-primary")
            })
            {
                var role = Rule(design, selector);
                Check(role.Contains($"color:var({foreground})", StringComparison.Ordinal)
                    && role.Contains($"background-color:var({background})", StringComparison.Ordinal), "A banner tone stopped using the active palette's foreground/background pair.");
                Check(!Regex.IsMatch(role, @"(?:^|;)\s*background\s*:"),
                    "A banner tone resets the opt-in dot background image with a background shorthand.");
            }
            var boardDesign = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/display-board.css");
            var sharedDots = Regex.Match(boardDesign, @"\.f-display-board-dotted\s*,\s*\.f-presentation-dotted\s*\{([^}]*)\}");
            Check(sharedDots.Success && sharedDots.Groups[1].Value.Contains("background-image:radial-gradient", StringComparison.Ordinal)
                && sharedDots.Groups[1].Value.Contains("background-size:18px 18px", StringComparison.Ordinal),
                "Production banners lost the shared opt-in dot decoration independent of preview behavior.");
            var primaryDots = Rule(design, ".f-presentation-primary.f-presentation-dotted");
            Check(Regex.IsMatch(primaryDots, @"background-image\s*:\s*radial-gradient\(\s*circle,\s*var\(--f-primary-preview\)")
                && !primaryDots.Contains("rgb(from", StringComparison.Ordinal),
                "Primary banner dots derive a new color instead of consuming the configured primary preview role.");
            Check(!Regex.IsMatch(design, @"^\s*\.f-presentation-hero\s+(?:\.f-content-container|h1|\.f-presentation-hero-subtitle|\.f-presentation-hero-description)\s*\{", RegexOptions.Multiline)
                && !Regex.IsMatch(design, @"^\s*\.f-presentation-hero\.f-presentation-primary\s+:is\(", RegexOptions.Multiline),
                "Hero styles leak into nested ChildContent containers, headings or another presentation tone.");
            Check(Rule(design, ".f-presentation-hero.f-presentation-primary > .f-content-container > .f-presentation-hero-content > :is(.f-presentation-hero-subtitle,.f-presentation-hero-description)")
                .Contains("color:inherit", StringComparison.Ordinal), "Primary hero copy does not inherit its paired contrast color.");
            Check(Rule(design, ".f-presentation-hero.f-presentation-primary > .f-content-container > .f-presentation-hero-layout > .f-presentation-hero-content > :is(.f-presentation-hero-subtitle,.f-presentation-hero-description)")
                .Contains("color:inherit", StringComparison.Ordinal), "Split Primary hero copy does not inherit its paired contrast color.");
            return Task.CompletedTask;
        }));

        tests.Add(("presentation footer separates decorative wordmark identity and native navigation", async () =>
        {
            var html = await Render<PresentationFooter>(new()
            {
                ["Copyright"] = "Copyright 2026", ["LinksLabel"] = "Footer links",
                ["Actions"] = ButtonFragment(ButtonVariant.Underline, "Pricing", "/pricing/", native: true)
            }, "Product");
            Check(Regex.IsMatch(html, "^<footer class=\"f-presentation-footer\""), "Footer lost native semantics.");
            Check(html.Contains("<span class=\"f-presentation-watermark\" aria-hidden=\"true\">Product</span>", StringComparison.Ordinal), "Decorative project wordmark is not hidden from accessibility text.");
            Check(html.Contains("f-content-container f-presentation-footer-content", StringComparison.Ordinal)
                && html.Contains("<strong>Product</strong>", StringComparison.Ordinal)
                && html.Contains("aria-label=\"Footer links\"", StringComparison.Ordinal), "Footer content lost limit, identity or link naming.");
            Check(Regex.IsMatch(html, @"<span class=""f-presentation-watermark""[^>]*>[^<]*</span>\s*<div class=""f-content-container f-presentation-footer-content"""),
                "Decorative full-bleed text entered the content-alignment container.");
            Check(html.Contains("f-button-underline", StringComparison.Ordinal) && html.Contains("data-enhance-nav=\"false\"", StringComparison.Ordinal), "Footer did not retain the actual standard native link.");
            var fallback = await Render<PresentationFooter>(new());
            Check(fallback.Contains("<strong>Application</strong>", StringComparison.Ordinal)
                && fallback.Contains("aria-hidden=\"true\">Application</span>", StringComparison.Ordinal), "An unconfigured footer did not use the shared default project identity.");
        }));

        tests.Add(("presentation footer grows its original overall baseline by half and bottom-aligns bounded foreground", () =>
        {
            var layout = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/layout.css");
            var design = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/presentation.css");
            var footer = Rule(design, ".f-presentation-footer");
            Check(footer.Contains("--f-presentation-footer-title-size:clamp(64px,9vw,112px)", StringComparison.Ordinal)
                && footer.Contains("calc((90px + var(--f-presentation-footer-title-size) + 14px + 17px * 1.55 + 48px) * 1.5)", StringComparison.Ordinal),
                "Footer enlargement no longer accounts for the original title, copyright, identity gap and both outer insets.");
            var foreground = Rule(layout, ".f-presentation-footer-content");
            Check(foreground.Contains("min-block-size:var(--f-presentation-footer-min-height,0px)", StringComparison.Ordinal)
                && foreground.Contains("align-items:flex-end", StringComparison.Ordinal), "Footer cannot grow for wrapped content or bottom-align its desktop foreground.");
            var spacing = Rule(design, ".f-presentation-footer-content");
            Check(spacing.Contains("padding-block:90px 48px", StringComparison.Ordinal)
                && !Regex.IsMatch(spacing, @"(?:^|;)\s*padding(?:-inline[^:]*)?\s*:"),
                "Footer lost its bottom inset or replaced the shared ContentContainer inline gutters.");
            var measured = Rule(layout, ".f-presentation-footer[data-presentation-footer-layout] > .f-presentation-footer-content");
            Check(measured.Contains("max-width:none", StringComparison.Ordinal)
                && measured.Contains("padding-inline-start:var(--f-presentation-footer-content-start)", StringComparison.Ordinal)
                && measured.Contains("padding-inline-end:var(--f-presentation-footer-content-end)", StringComparison.Ordinal),
                "Measured footer edges are narrowed again by a second center-width container.");
            Check(layout.Contains(".f-presentation-footer-content { align-items:flex-start; flex-direction:column; justify-content:flex-end; }", StringComparison.Ordinal),
                "Narrow footer actions do not stack above the same bottom inset.");
            Check(Rule(layout, ".f-presentation-watermark").Contains("position:absolute", StringComparison.Ordinal)
                && Rule(layout, ".f-presentation-watermark").Contains("pointer-events:none", StringComparison.Ordinal),
                "Decorative text reserves foreground height or intercepts its actions.");
            return Task.CompletedTask;
        }));

        tests.Add(("presentation footer derives encoded identity from project configuration and keeps copyright independent", async () =>
        {
            const string project = "Configured <project> & name";
            var automatic = await Render<PresentationFooter>(new() { ["Copyright"] = "© 2026 ARKHEIDE SYSTEM <owner>" }, project);
            Check(automatic.Contains("<strong>Configured &lt;project&gt; &amp; name</strong>", StringComparison.Ordinal)
                && automatic.Contains("aria-hidden=\"true\">Configured &lt;project&gt; &amp; name</span>", StringComparison.Ordinal),
                "Footer identity and decorative wordmark do not share the configured, encoded project name.");
            Check(System.Net.WebUtility.HtmlDecode(automatic).Contains("© 2026 ARKHEIDE SYSTEM <owner>", StringComparison.Ordinal)
                && !automatic.Contains("<owner>", StringComparison.Ordinal), "Host copyright was replaced or inserted as unsafe markup.");
            var noCopyright = await Render<PresentationFooter>(new(), project);
            Check(!noCopyright.Contains("ARKHEIDE", StringComparison.Ordinal) && !noCopyright.Contains("©", StringComparison.Ordinal)
                && !noCopyright.Contains("<span></span>", StringComparison.Ordinal), "A generic footer invented an organization, copyright or empty copyright element.");
            Check(typeof(PresentationFooter).GetProperty("BrandName") is null
                && typeof(PresentationFooter).GetProperty("Watermark") is null,
                "Footer exposes alternate identity parameters instead of the configured project name.");
        }));

        tests.Add(("offer stage SSR leaves every offer and action readable before progressive enhancement", async () =>
        {
            var html = await Render<OfferStage>(new()
            {
                ["Id"] = "offers", ["Label"] = "Five offers", ["LinkScopeId"] = "prices", ["ChildContent"] = Cards(5)
            });
            Check(Regex.Matches(html, @"<article\b[^>]*class=""f-offer-card""").Count == 5, "SSR dropped or duplicated an offer.");
            Check(Regex.Matches(html, "class=\"f-offer-details\"").Count == 5 && Regex.Matches(html, "f-button-primary").Count == 5, "SSR concealed offer details or controls.");
            Check(!Regex.IsMatch(html, @"data-offer-ready|data-active|\shidden(?:=|\s|>)|class=""f-offer-details""[^>]*aria-hidden=""true""|aria-hidden=""true""[^>]*class=""f-offer-details"""), "Enhancement-only inactive state escaped into SSR: " + html);
            Check(html.Contains("role=\"list\"", StringComparison.Ordinal) && Regex.Matches(html, "role=\"listitem\"").Count == 5,
                "Offer collection lost list semantics.");
            Check(Regex.Matches(html, "class=\"f-offer-compact-title\" aria-hidden=\"true\"").Count == 5,
                "Decorative duplicate titles are not hidden from screen readers.");
            Check(Regex.Matches(html, "<p class=\"f-offer-title\"").Count == 5 && !Regex.IsMatch(html, @"<h[1-6]\b"),
                "Offer labels generated extra page headings or disappeared.");
        }));

        tests.Add(("offer contracts reject invalid or duplicate target IDs and too-fast rotations", async () =>
        {
            foreach (var id in new[] { string.Empty, " ", "two ids", "line\nbreak", "tab\tid" })
                await Reject<OfferCard>(new() { ["Id"] = id, ["Title"] = "Offer" }, "Id");
            foreach (var interval in new[] { -1, 0, 999 })
                await Reject<OfferStage>(new() { ["RotationIntervalMilliseconds"] = interval }, "RotationIntervalMilliseconds");
            var valid = await Render<OfferStage>(new() { ["RotationIntervalMilliseconds"] = 1000, ["ChildContent"] = Cards(1) });
            Check(valid.Contains("offer-0", StringComparison.Ordinal), "The minimum valid interval was rejected.");
            await Reject<OfferStage>(new() { ["ChildContent"] = Cards(2, duplicateIds: true) }, null);
        }));

        tests.Add(("offer rotation exposes a real standard pause control only when automatic rotation is enabled", async () =>
        {
            var html = await Render<OfferStage>(new()
            {
                ["Id"] = "rotating-offers", ["ChildContent"] = Cards(2), ["PauseRotationLabel"] = "Pause offers"
            });
            var control = Regex.Match(html, @"<button\b[^>]*class=""[^""]*\bf-button-quiet\b[^""]*""[^>]*>[^<]*Pause offers\s*</button>");
            Check(control.Success, "Rotation did not expose an actual Flourish Quiet button: " + html);
            Check(control.Value.Contains("type=\"button\"", StringComparison.Ordinal)
                && control.Value.Contains("aria-pressed=\"false\"", StringComparison.Ordinal)
                && Regex.IsMatch(control.Value, @"\sdisabled(?:=|\s|>)"),
                "The uninitialized SSR rotation control must be non-submitting, unpressed and unavailable: " + html);
            Check(Regex.IsMatch(html, @"</div>\s*<div class=""f-offer-controls"">"),
                "Rotation control was inserted among the list items instead of the presentation frame: " + html);
            var manual = await Render<OfferStage>(new() { ["AutoRotate"] = false, ["ChildContent"] = Cards(2) });
            Check(!manual.Contains("f-offer-controls", StringComparison.Ordinal) && !manual.Contains("f-button-quiet", StringComparison.Ordinal),
                "A manually navigated offer stage invented an automatic-rotation control.");
        }));

        tests.Add(("offer icon-only rotation keeps standard sizing accessible labels and unavailable SSR without visible label clones", async () =>
        {
            var html = await Render<OfferStage>(new()
            {
                ["RotationControlIconOnly"] = true, ["PauseRotationLabel"] = "Pause <offers>", ["ChildContent"] = Cards(2)
            });
            var control = Regex.Match(html, @"<button\b[^>]*class=""[^""]*\bf-button-quiet\b[^""]*\bf-button-icon\b[^""]*""[^>]*>[\s\S]*?</button>");
            Check(control.Success, "Icon rotation bypassed the standard Quiet icon-only Button: " + html);
            Check(control.Value.Contains("type=\"button\"", StringComparison.Ordinal)
                && control.Value.Contains("aria-pressed=\"false\"", StringComparison.Ordinal)
                && Regex.IsMatch(control.Value, @"\sdisabled(?:=|\s|>)"), "SSR icon rotation became submitting or available before enhancement.");
            Check(control.Value.Contains("aria-label=\"Pause &lt;offers&gt;\"", StringComparison.Ordinal)
                && control.Value.Contains("data-tooltip=\"Pause &lt;offers&gt;\"", StringComparison.Ordinal)
                && control.Value.Contains("data-icon=\"pause\"", StringComparison.Ordinal)
                && control.Value.Contains("aria-hidden=\"true\"", StringComparison.Ordinal), "The pause icon lost its encoded accessible name, tooltip or decorative icon semantics.");
            Check(!control.Value.Contains("f-button-text", StringComparison.Ordinal)
                && !Regex.IsMatch(control.Value, @">\s*Pause &lt;offers&gt;"), "Icon-only rotation still renders a second visible text label.");
            Check(Regex.Matches(html, @"<article\b[^>]*class=""f-offer-card""").Count == 2
                && !html.Contains("data-offer-ready", StringComparison.Ordinal), "Icon mode concealed SSR offer content or pretended enhancement completed.");
            var manual = await Render<OfferStage>(new() { ["AutoRotate"] = false, ["RotationControlIconOnly"] = true, ["ChildContent"] = Cards(2) });
            Check(!manual.Contains("f-offer-controls", StringComparison.Ordinal), "Icon-only mode re-enabled a disabled automatic-rotation feature.");
        }));

        tests.Add(("offer icon-only rotation suppresses SSR activation and updates pause resume icons and scoped labels", async () =>
        {
            var registrations = new ServiceCollection();
            registrations.AddLogging();
            registrations.AddFlourishFramework();
            registrations.AddScoped<ArkheideSystem.Flourish.Blazor.Abstract.ITextProvider, TrackingTextProvider>();
            registrations.AddScoped<OfferStageActivator>();
            registrations.AddScoped<IComponentActivator>(provider => provider.GetRequiredService<OfferStageActivator>());
            registrations.AddSingleton<NavigationManager>(new TestNavigation("/pricing/"));
            registrations.AddSingleton<IJSRuntime, NoInterop>();
            using var services = registrations.BuildServiceProvider(new ServiceProviderOptions { ValidateScopes = true });
            using var scope = services.CreateScope();
            var texts = (TrackingTextProvider)scope.ServiceProvider.GetRequiredService<ArkheideSystem.Flourish.Blazor.Abstract.ITextProvider>();
            var activator = scope.ServiceProvider.GetRequiredService<OfferStageActivator>();
            await using var renderer = new HtmlRenderer(scope.ServiceProvider, services.GetRequiredService<ILoggerFactory>());
            var output = await renderer.Dispatcher.InvokeAsync(() => renderer.RenderComponentAsync<OfferStage>(ParameterView.FromDictionary(
                new Dictionary<string, object?> { ["RotationControlIconOnly"] = true })));
            var stage = activator.Components.OfType<OfferStage>().Single();
            var control = activator.Components.OfType<Button>().Single();
            var activate = typeof(Button).GetMethod("ClickAsync", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)!;
            var rerender = typeof(ComponentBase).GetMethod("StateHasChanged", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)!;
            await renderer.Dispatcher.InvokeAsync(async () =>
            {
                RequireOfferIconState(output.ToHtmlString(), "en-US:Flourish/Offer_PauseRotation", "pause", false);
                await (Task)activate.Invoke(control, [new MouseEventArgs()])!;
                RequireOfferIconState(output.ToHtmlString(), "en-US:Flourish/Offer_PauseRotation", "pause", false);
                typeof(OfferStage).GetField("initialized", System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic)!.SetValue(stage, true);
                rerender.Invoke(stage, null);
                Check(!Regex.IsMatch(output.ToHtmlString(), @"<button\b[^>]*\sdisabled(?:=|\s|>)"), "An initialized icon rotation control remains disabled.");
                await (Task)activate.Invoke(control, [new MouseEventArgs()])!;
                RequireOfferIconState(output.ToHtmlString(), "en-US:Flourish/Offer_ResumeRotation", "play_arrow", true);
            });
            await Task.Run(() => texts.Select("pt-BR"));
            await renderer.Dispatcher.InvokeAsync(async () =>
            {
                RequireOfferIconState(output.ToHtmlString(), "pt-BR:Flourish/Offer_ResumeRotation", "play_arrow", true);
                await (Task)activate.Invoke(control, [new MouseEventArgs()])!;
                RequireOfferIconState(output.ToHtmlString(), "pt-BR:Flourish/Offer_PauseRotation", "pause", false);
                await stage.SetParametersAsync(ParameterView.FromDictionary(new Dictionary<string, object?>
                {
                    ["RotationControlIconOnly"] = true, ["PauseRotationLabel"] = "Pause rotation", ["ResumeRotationLabel"] = "Resume rotation"
                }));
                RequireOfferIconState(output.ToHtmlString(), "Pause rotation", "pause", false);
                await (Task)activate.Invoke(control, [new MouseEventArgs()])!;
                RequireOfferIconState(output.ToHtmlString(), "Resume rotation", "play_arrow", true);
            });
            await Task.Run(() => texts.Select("zh-CN"));
            await renderer.Dispatcher.InvokeAsync(() => RequireOfferIconState(output.ToHtmlString(), "Resume rotation", "play_arrow", true));
        }));

        tests.Add(("split hero keeps organization typography and one independent operation column", async () =>
        {
            var html = System.Net.WebUtility.HtmlDecode(await Render<PresentationHero>(new()
            {
                [nameof(PresentationHero.Title)] = "Demo   Organization",
                [nameof(PresentationHero.TitleId)] = "split-title",
                [nameof(PresentationHero.StackTitleWords)] = true,
                [nameof(PresentationHero.MinHeight)] = 0,
                [nameof(PresentationHero.SideContent)] = Markup("<form method=\"post\" action=\"/fixture\"><input name=\"secret\"></form>")
            }));
            Check(html.Contains("f-presentation-hero-split", StringComparison.Ordinal)
                && html.Contains("f-presentation-hero-layout", StringComparison.Ordinal)
                && html.Contains("f-presentation-hero-side", StringComparison.Ordinal), "The generic split hero lost its two semantic areas.");
            Check(html.Contains("aria-label=\"Demo   Organization\"", StringComparison.Ordinal)
                && Regex.Matches(html, "<span aria-hidden=\"true\">").Count == 2, "Stacked words lost the complete accessible heading or split on the wrong boundary.");
            Check(Regex.Matches(html, @"<form\b").Count == 1 && !Regex.IsMatch(html, @"<main\b"), "The layout invented a protocol or document root.");
            var normal = await Render<PresentationHero>(new() { [nameof(PresentationHero.Title)] = "Ordinary hero" });
            Check(!normal.Contains("f-presentation-hero-layout", StringComparison.Ordinal) && !normal.Contains("f-presentation-title-words", StringComparison.Ordinal), "An ordinary hero opted into the split typography.");
            var primary = await Render<AccessFormSurface>(new() { [nameof(AccessFormSurface.Tone)] = PresentationTone.Primary, ["ChildContent"] = Text("Methods") });
            Check(primary.Contains("f-access-form-primary", StringComparison.Ordinal) && !Regex.IsMatch(primary, @"<(?:main|form)\b"), "The surface tone created an extra layout/protocol boundary.");
            foreach (var path in new[] { "src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/layout.css", "src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/presentation.css" })
            {
                var css = ReadSource(path);
                Check(css.Contains("@media(max-width:860px)", StringComparison.Ordinal), "The split hero lost its narrow-screen contract.");
            }
            Check(ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/layout.css")
                .Contains("minmax(0,1fr) minmax(360px,470px)", StringComparison.Ordinal), "The operation column is no longer bounded independently of the organization column.");
        }));

        tests.Add(("organization access dots the whole document band and keeps its primary operation surface and scrolling footer", async () =>
        {
            RenderFragment access = builder =>
            {
                builder.OpenComponent<AccessFormSurface>(0);
                builder.AddAttribute(1, nameof(AccessFormSurface.Tone), PresentationTone.Primary);
                builder.AddAttribute(2, nameof(AccessFormSurface.ChildContent), Markup("<form method=\"post\" action=\"/fixture\"><input name=\"secret\"></form>"));
                builder.CloseComponent();
            };
            RenderFragment hero = builder =>
            {
                builder.OpenComponent<PresentationHero>(0);
                builder.AddAttribute(1, nameof(PresentationHero.Title), "Demo Organization");
                builder.AddAttribute(2, nameof(PresentationHero.StackTitleWords), true);
                builder.AddAttribute(3, nameof(PresentationHero.MinHeight), 0);
                builder.AddAttribute(4, nameof(PresentationHero.FullHeight), true);
                builder.AddAttribute(5, nameof(PresentationHero.Dotted), true);
                builder.AddAttribute(6, nameof(PresentationHero.Tone), PresentationTone.Surface);
                builder.AddAttribute(7, nameof(PresentationHero.SideContent), access);
                builder.CloseComponent();
            };
            RenderFragment footer = builder =>
            {
                builder.OpenComponent<PresentationFooter>(0);
                builder.AddAttribute(1, nameof(PresentationFooter.ProjectName), "Demo Organization");
                builder.CloseComponent();
            };
            var html = await Render<ContentSurface>(new()
            {
                [nameof(ContentSurface.DocumentFlow)] = true,
                [nameof(ContentSurface.ChildContent)] = hero,
                [nameof(ContentSurface.Footer)] = footer
            });
            Check(html.Contains("class=\"f-presentation-band f-presentation-surface f-presentation-dotted f-presentation-fullheight", StringComparison.Ordinal),
                "The dotted background moved inside the bounded access operation column.");
            Check(html.Contains("f-access-form-primary", StringComparison.Ordinal)
                && !html.Contains("f-display-board", StringComparison.Ordinal)
                && Regex.Matches(html, @"<form\b").Count == 1,
                "The organization scene lost its primary operation surface or invented a transport wrapper.");
            Check(Regex.IsMatch(html, @"</main>\s*<footer\b[^>]*class=""f-presentation-footer"""),
                "The organization footer escaped the document's main-following flow.");
            var layout = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/presentation/layout.css");
            var document = Rule(layout, ".content-surface.f-document-surface");
            Check(document.Contains("height:auto", StringComparison.Ordinal) && document.Contains("overflow:visible", StringComparison.Ordinal)
                && Rule(layout, ".content-surface.f-document-surface > .content-stage").Contains("overflow:visible", StringComparison.Ordinal),
                "The document clips to the viewport or leaves its footer outside a nested scrolling main.");
            var footerRules = Rule(layout, ".f-presentation-footer");
            Check(footerRules.Contains("position:relative", StringComparison.Ordinal)
                && !footerRules.Contains("position:fixed", StringComparison.Ordinal) && !footerRules.Contains("position:sticky", StringComparison.Ordinal),
                "The footer occupies a fixed or sticky portion of the viewport.");
            foreach (var declarations in new[] { footerRules, Rule(layout, ".f-presentation-footer-content"),
                Rule(ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/presentation.css"), ".f-presentation-footer") })
                Check(!Regex.IsMatch(declarations, @"(?:^|;)\s*(?:height|max-height|block-size|max-block-size)\s*:"), "The footer has a fixed size that clips growing content instead of a responsive minimum baseline.");
        }));

        tests.Add(("access panel is reusable inside existing main and keeps compact wide and emphasis explicit", async () =>
        {
            var compact = await Render<AccessPanel>(new() { ["Brand"] = Text("Brand"), ["ChildContent"] = Text("Content") });
            Check(compact.StartsWith("<article class=\"f-access-panel", StringComparison.Ordinal)
                && !compact.Contains("f-access-panel-wide", StringComparison.Ordinal), "Compact panel has the wrong width mode.");
            var wide = await Render<AccessPanel>(new() { ["Wide"] = true, ["Emphasized"] = true, ["ChildContent"] = Text("Wide content") });
            Check(wide.Contains("f-access-panel-wide", StringComparison.Ordinal) && wide.Contains("f-access-panel-emphasized", StringComparison.Ordinal), "Explicit access modes were lost.");
            Check(!Regex.IsMatch(compact + wide, @"<(?:main|form)\b"), "A nested access panel introduced an extra main or form.");
        }));

        tests.Add(("access form surface preserves native transport and anti-forgery content without owning a form", async () =>
        {
            var html = await Render<AccessFormSurface>(new()
            {
                ["ChildContent"] = Markup("<form method=\"post\" action=\"/auth/login\" data-enhance=\"false\"><input type=\"hidden\" name=\"__RequestVerificationToken\" value=\"fixture-token\"><input name=\"returnUrl\" value=\"/account/\"></form>"),
                ["AdditionalAttributes"] = new Dictionary<string, object> { ["aria-labelledby"] = "login-title" }
            });
            Check(html.StartsWith("<div class=\"f-access-form-surface\"", StringComparison.Ordinal)
                && html.Contains("aria-labelledby=\"login-title\"", StringComparison.Ordinal), "The access form wrapper lost its standard surface or accessible attributes.");
            Check(Regex.Matches(html, @"<form\b").Count == 1 && html.Contains("method=\"post\" action=\"/auth/login\" data-enhance=\"false\"", StringComparison.Ordinal), "The component nested or rewrote the host's native form.");
            Check(html.Contains("name=\"__RequestVerificationToken\" value=\"fixture-token\"", StringComparison.Ordinal)
                && html.Contains("name=\"returnUrl\" value=\"/account/\"", StringComparison.Ordinal), "Protocol content was discarded.");
            var empty = await Render<AccessFormSurface>(new());
            Check(!Regex.IsMatch(empty, @"<form\b"), "The presentation component invented a transport boundary.");
        }));

        tests.Add(("access form actions remain inside the host native form without inventing a second transport boundary", async () =>
        {
            var html = await RenderDocumentBand(new() { ["ChildContent"] = NativeAccessForm() });
            Check(Regex.Matches(html, @"<form\b").Count == 1
                && Regex.IsMatch(html, @"<form\b[^>]*>[\s\S]*<div class=""f-access-form-actions"">[\s\S]*</div>[\s\S]*</form>"),
                "The Actions slot escaped the host's single native form.");
            Check(Regex.IsMatch(html, @"<button\b[^>]*type=""submit""[^>]*>[\s\S]*Enter[\s\S]*</button>")
                && html.Contains("f-button-elevated", StringComparison.Ordinal)
                && html.Contains("href=\"/forgot-password/\"", StringComparison.Ordinal)
                && html.Contains("data-enhance-nav=\"false\"", StringComparison.Ordinal), "The action slot changed standard submit or native recovery-link behavior.");
            Check(html.Contains("name=\"__RequestVerificationToken\" value=\"fixture-token\"", StringComparison.Ordinal)
                && html.Contains("name=\"returnUrl\" value=\"/account/\"", StringComparison.Ordinal)
                && html.Contains("name=\"email\"", StringComparison.Ordinal), "Action composition discarded protocol fields or anti-forgery content.");
            var noForm = await Render<AccessFormSurface>(new() { ["Actions"] = ButtonFragment(ButtonVariant.Elevated, "Action") });
            Check(noForm.Contains("f-access-form-actions", StringComparison.Ordinal) && !Regex.IsMatch(noForm, @"<form\b"),
                "The Actions slot created an implicit form rather than leaving transport host-owned.");
            var noActions = await Render<AccessFormSurface>(new() { ["ChildContent"] = Text("Fields") });
            Check(!noActions.Contains("f-access-form-actions", StringComparison.Ordinal), "Omitted actions leave an empty action layout or spacing placeholder.");
        }));

        tests.Add(("access actions preserve standard button variants and native links without grid tiles", async () =>
        {
            RenderFragment actions = builder =>
            {
                builder.AddContent(0, ButtonFragment(ButtonVariant.Elevated, "Login", "/login/", native: true));
                builder.AddContent(1, ButtonFragment(ButtonVariant.Secondary, "Cancel"));
            };
            var html = await Render<AccessActions>(new() { ["Label"] = "Entry actions", ["ChildContent"] = actions });
            Check(html.StartsWith("<nav class=\"f-access-actions\" aria-label=\"Entry actions\"", StringComparison.Ordinal), "Access actions lost their named group.");
            Check(html.Contains("f-button-elevated", StringComparison.Ordinal) && html.Contains("f-button-secondary", StringComparison.Ordinal), "An action wrapper changed the consumer's chosen variants.");
            Check(html.Contains("href=\"/login/\"", StringComparison.Ordinal) && html.Contains("data-enhance-nav=\"false\"", StringComparison.Ordinal), "Native entry navigation changed.");
            Check(!html.Contains("f-uniform-grid", StringComparison.Ordinal) && !html.Contains("f-form-actions", StringComparison.Ordinal), "Access actions became oversized business action tiles.");
        }));

        tests.Add(("content surfaces keep native preference chrome outside their sole access band in both scroll modes", async () =>
        {
            RenderFragment actions = builder =>
            {
                builder.OpenElement(0, "form");
                builder.AddAttribute(1, "method", "post");
                builder.AddAttribute(2, "action", "/preferences/theme");
                builder.AddAttribute(3, "data-enhance", "false");
                builder.AddMarkupContent(4, "<input type=\"hidden\" name=\"__RequestVerificationToken\" value=\"theme-token\"><input type=\"hidden\" name=\"theme\" value=\"dark\">");
                builder.OpenComponent<Button>(5);
                builder.AddAttribute(6, nameof(Button.Type), "submit");
                builder.AddAttribute(7, nameof(Button.Variant), ButtonVariant.Quiet);
                builder.AddAttribute(8, nameof(Button.Icon), "dark_mode");
                builder.AddAttribute(9, nameof(Button.AdditionalAttributes), new Dictionary<string, object> { ["aria-label"] = "Use dark theme" });
                builder.CloseComponent();
                builder.CloseElement();
            };
            RenderFragment header = builder =>
            {
                builder.OpenComponent<PageBody>(0);
                builder.AddAttribute(1, nameof(PageBody.FullWidth), true);
                builder.AddAttribute(2, nameof(PageBody.ChildContent), (RenderFragment)(body =>
                {
                    body.OpenComponent<InlineActions>(0);
                    body.AddAttribute(1, nameof(InlineActions.ChildContent), actions);
                    body.CloseComponent();
                }));
                builder.CloseComponent();
            };
            foreach (var documentFlow in new[] { false, true })
            {
                var html = await Render<ContentSurface>(new()
                {
                    ["DocumentFlow"] = documentFlow, ["ContentId"] = "access-content", ["SkipLabel"] = "Skip access content",
                    ["TitleBar"] = header, ["ChildContent"] = NativeAccessBand()
                });
                var main = Regex.Match(html, @"<main\b[^>]*>[\s\S]*?</main>");
                Check(main.Success && Regex.Matches(html, @"<main\b").Count == 1, "Access composition lost its sole main landmark.");
                var chrome = html[..main.Index];
                var headerClass = documentFlow ? "f-document-surface-header" : "f-content-surface-header";
                Check(Regex.Matches(chrome, $"class=\"{headerClass}\"").Count == 1
                    && chrome.Contains("f-page-body f-page-full", StringComparison.Ordinal)
                    && chrome.Contains("f-inline-actions", StringComparison.Ordinal), "The preference PageBody escaped its source-owned header slot.");
                Check(chrome.Contains("action=\"/preferences/theme\"", StringComparison.Ordinal)
                    && chrome.Contains("value=\"theme-token\"", StringComparison.Ordinal)
                    && chrome.Contains("f-button-quiet", StringComparison.Ordinal)
                    && chrome.Contains("type=\"submit\"", StringComparison.Ordinal), "Header composition lost its native preference token or Quiet submit control.");
                Check(!main.Value.Contains("/preferences/theme", StringComparison.Ordinal)
                    && main.Value.Contains("action=\"/auth/login\"", StringComparison.Ordinal)
                    && main.Value.Contains("value=\"fixture-token\"", StringComparison.Ordinal)
                    && main.Value.Contains("f-presentation-fullheight", StringComparison.Ordinal), "The header entered the access band or changed native login transport.");
                Check(chrome.Contains("href=\"#access-content\"", StringComparison.Ordinal)
                    && main.Value.Contains("id=\"access-content\" tabindex=\"-1\"", StringComparison.Ordinal), "Keyboard skip navigation no longer targets the actual scrolling main.");
            }
        }));

        tests.Add(("content surfaces keep floating preference actions outside header and content flow", async () =>
        {
            RenderFragment actions = builder =>
            {
                builder.OpenComponent<InlineActions>(0);
                builder.AddAttribute(1, nameof(InlineActions.ChildContent), (RenderFragment)(content =>
                {
                    content.OpenElement(0, "form");
                    content.AddAttribute(1, "method", "post");
                    content.AddAttribute(2, "action", "/preferences/theme");
                    content.AddAttribute(3, "data-enhance", "false");
                    content.AddMarkupContent(4, "<input type=\"hidden\" name=\"__RequestVerificationToken\" value=\"floating-token\"><input type=\"hidden\" name=\"theme\" value=\"dark\">");
                    content.OpenComponent<Button>(5);
                    content.AddAttribute(6, nameof(Button.Type), "submit");
                    content.AddAttribute(7, nameof(Button.Variant), ButtonVariant.Quiet);
                    content.AddAttribute(8, nameof(Button.Icon), "dark_mode");
                    content.CloseComponent();
                    content.CloseElement();
                }));
                builder.CloseComponent();
            };
            Check(new ContentSurface().FloatingActions is null, "A default surface fabricated floating chrome.");
            foreach (var documentFlow in new[] { false, true })
            {
                var html = await Render<ContentSurface>(new()
                {
                    [nameof(ContentSurface.DocumentFlow)] = documentFlow,
                    [nameof(ContentSurface.ContentId)] = "floating-access-content",
                    [nameof(ContentSurface.TitleBar)] = Text("Ordinary header"),
                    [nameof(ContentSurface.FloatingActions)] = actions,
                    [nameof(ContentSurface.ChildContent)] = NativeAccessBand()
                });
                var main = Regex.Match(html, @"<main\b[^>]*>[\s\S]*?</main>");
                Check(main.Success && Regex.Matches(html, @"<main\b").Count == 1, "Floating actions changed the sole main landmark.");
                var chrome = html[..main.Index];
                Check(Regex.Matches(chrome, "class=\"f-content-surface-floating-actions\"").Count == 1
                    && html.Contains("f-content-surface-has-floating-actions", StringComparison.Ordinal), "Floating actions lost their surface-owned layer.");
                Check(chrome.Contains(documentFlow ? "f-document-surface-header" : "f-content-surface-header", StringComparison.Ordinal)
                    && chrome.Contains("Ordinary header", StringComparison.Ordinal), "Floating actions replaced the ordinary TitleBar contract.");
                Check(chrome.Contains("action=\"/preferences/theme\"", StringComparison.Ordinal)
                    && chrome.Contains("value=\"floating-token\"", StringComparison.Ordinal)
                    && chrome.Contains("f-button-quiet", StringComparison.Ordinal)
                    && chrome.Contains("type=\"submit\"", StringComparison.Ordinal), "Floating composition changed native theme submission.");
                Check(!main.Value.Contains("/preferences/theme", StringComparison.Ordinal)
                    && !main.Value.Contains("f-content-surface-floating-actions", StringComparison.Ordinal)
                    && main.Value.Contains("action=\"/auth/login\"", StringComparison.Ordinal), "Floating controls entered the scrolling access scene.");
            }
            var ordinary = await Render<ContentSurface>(new() { [nameof(ContentSurface.ChildContent)] = NativeAccessBand() });
            Check(!ordinary.Contains("f-content-surface-has-floating-actions", StringComparison.Ordinal)
                && !ordinary.Contains("class=\"f-content-surface-floating-actions\"", StringComparison.Ordinal), "A surface without FloatingActions acquired an overlay layer.");
        }));

        tests.Add(("fixed content surfaces preserve headerless and empty-header access content without inventing chrome", async () =>
        {
            foreach (var header in new RenderFragment?[] { null, _ => { } })
            {
                var html = await Render<ContentSurface>(new()
                {
                    ["ContentId"] = "headerless-access", ["TitleBar"] = header, ["ChildContent"] = NativeAccessBand()
                });
                Check(!html.Contains("f-document-surface", StringComparison.Ordinal), "A headerless fixed surface changed scroll ownership.");
                var main = Regex.Match(html, @"<main\b[^>]*>[\s\S]*?</main>");
                Check(main.Success && Regex.Matches(html, @"<main\b").Count == 1
                    && Regex.Matches(main.Value, @"<section\b").Count == 1
                    && main.Value.Contains("action=\"/auth/login\"", StringComparison.Ordinal)
                    && main.Value.Contains("type=\"submit\"", StringComparison.Ordinal), "Headerless composition duplicated or omitted its full access form.");
                var chrome = html[..main.Index];
                Check(header is null ? !chrome.Contains("f-content-surface-header", StringComparison.Ordinal)
                    : chrome.Contains("<div class=\"f-content-surface-header\"></div>", StringComparison.Ordinal), "An absent preference fragment fabricated header content.");
            }
        }));

        tests.Add(("document-flow content surface keeps skip target and footer outside the single main", async () =>
        {
            var html = await Render<ContentSurface>(new()
            {
                ["DocumentFlow"] = true, ["ContentId"] = "display-main", ["SkipLabel"] = "Skip display content",
                ["TitleBar"] = Markup("<header>Top bar</header>"), ["ChildContent"] = Text("Display content"),
                ["Footer"] = Markup("<footer>Page footer</footer>")
            });
            Check(html.Contains("content-surface f-document-surface", StringComparison.Ordinal), "Document flow was not represented by a source-owned mode.");
            Check(html.Contains("<a class=\"skip-link\" href=\"#display-main\">Skip display content</a>", StringComparison.Ordinal), "Skip link does not target the document content.");
            Check(html.Contains("class=\"f-document-surface-header\"", StringComparison.Ordinal), "The document header did not use its sticky wrapper.");
            Check(Regex.Matches(html, @"<main\b").Count == 1 && Regex.IsMatch(html, @"</main>\s*<footer>Page footer</footer>"), "The footer was hidden in, or introduced another, scrolling main.");
            var business = await Render<ContentSurface>(new() { ["ChildContent"] = Text("Business content") });
            Check(!business.Contains("f-document-surface", StringComparison.Ordinal), "The new display mode changed the existing default business surface.");
        }));
    }

    private static RenderFragment Text(string value) => builder => builder.AddContent(0, value);
    private static RenderFragment Markup(string value) => builder => builder.AddMarkupContent(0, value);
    private static RenderFragment NativeAccessBand() => builder =>
    {
        builder.OpenComponent<PresentationBand>(0);
        builder.AddAttribute(1, nameof(PresentationBand.FullHeight), true);
        builder.AddAttribute(2, nameof(PresentationBand.Tone), PresentationTone.Surface);
        builder.AddAttribute(3, nameof(PresentationBand.ChildContent), (RenderFragment)(content =>
        {
            content.OpenComponent<AccessPanel>(0);
            content.AddAttribute(1, nameof(AccessPanel.ChildContent), NativeAccessForm());
            content.CloseComponent();
        }));
        builder.CloseComponent();
    };
    private static RenderFragment NativeAccessForm() => builder =>
    {
        builder.OpenElement(0, "form");
        builder.AddAttribute(1, "method", "post");
        builder.AddAttribute(2, "action", "/auth/login");
        builder.AddAttribute(3, "data-enhance", "false");
        builder.OpenComponent<AccessFormSurface>(4);
        builder.AddAttribute(5, "ChildContent", Markup("<input type=\"hidden\" name=\"__RequestVerificationToken\" value=\"fixture-token\"><input type=\"hidden\" name=\"returnUrl\" value=\"/account/\"><input type=\"email\" name=\"email\" required>"));
        builder.AddAttribute(6, "Actions", (RenderFragment)(actions =>
        {
            actions.OpenComponent<Button>(0);
            actions.AddAttribute(1, "Type", "submit");
            actions.AddAttribute(2, "Variant", ButtonVariant.Elevated);
            actions.AddAttribute(3, "Text", "Enter");
            actions.CloseComponent();
            actions.AddContent(4, ButtonFragment(ButtonVariant.Underline, "Recovery", "/forgot-password/", native: true));
        }));
        builder.CloseComponent();
        builder.CloseElement();
    };
    private static RenderFragment ButtonFragment(ButtonVariant variant, string text, string? href = null, bool native = false) => builder =>
    {
        builder.OpenComponent<Button>(0);
        builder.AddAttribute(1, "Variant", variant);
        builder.AddAttribute(2, "Text", text);
        if (href is not null) builder.AddAttribute(3, "Href", href);
        if (native) builder.AddAttribute(4, "AdditionalAttributes", new Dictionary<string, object> { ["data-enhance-nav"] = "false" });
        builder.CloseComponent();
    };
    private static RenderFragment Cards(int count, bool duplicateIds = false) => builder =>
    {
        for (var index = 0; index < count; index++)
        {
            builder.OpenComponent<OfferCard>(0);
            builder.AddAttribute(1, "Id", duplicateIds ? "duplicate-offer" : $"offer-{index}");
            builder.AddAttribute(2, "Title", $"Offer {index}");
            builder.AddAttribute(3, "Description", $"Description {index}");
            builder.AddAttribute(4, "ChildContent", ButtonFragment(ButtonVariant.Primary, $"Action {index}"));
            builder.CloseComponent();
        }
    };
    private static void RequireOfferIconState(string html, string label, string icon, bool paused)
    {
        var encoded = System.Net.WebUtility.HtmlEncode(label);
        Check(html.Contains($"aria-label=\"{encoded}\"", StringComparison.Ordinal)
            && html.Contains($"data-tooltip=\"{encoded}\"", StringComparison.Ordinal)
            && html.Contains($"data-icon=\"{icon}\"", StringComparison.Ordinal)
            && html.Contains($"aria-pressed=\"{paused.ToString().ToLowerInvariant()}\"", StringComparison.Ordinal),
            "Offer icon, accessible name, tooltip and pressed state disagree: " + html);
        Check(html.Contains("f-button-icon", StringComparison.Ordinal) && !html.Contains("f-button-text", StringComparison.Ordinal), "An updated icon control reverted to a text button.");
    }
    private sealed class OfferStageActivator : IComponentActivator
    {
        internal List<IComponent> Components { get; } = [];
        public IComponent CreateInstance(Type type)
        {
            var component = (IComponent)Activator.CreateInstance(type)!;
            Components.Add(component);
            return component;
        }
    }
    private static Task<string> RenderDocumentBand(Dictionary<string, object?> parameters) =>
        Render<ContentSurface>(new()
        {
            ["DocumentFlow"] = true,
            ["ChildContent"] = (RenderFragment)(builder =>
            {
                builder.OpenComponent<PresentationBand>(0);
                builder.AddAttribute(1, nameof(PresentationBand.FullHeight), true);
                builder.AddMultipleAttributes(2, parameters.Select(pair => new KeyValuePair<string, object>(pair.Key, pair.Value!)));
                builder.CloseComponent();
            })
        });
    private static string ReadSource(string relativePath)
    {
        foreach (var start in new[] { AppContext.BaseDirectory, Directory.GetCurrentDirectory() })
            for (DirectoryInfo? directory = new(start); directory is not null; directory = directory.Parent)
            {
                var path = Path.Combine(directory.FullName, relativePath.Replace('/', Path.DirectorySeparatorChar));
                if (File.Exists(path)) return File.ReadAllText(path);
            }
        throw new FileNotFoundException("Presentation regression check requires its repository source.", relativePath);
    }
    private static string Rule(string css, string selector)
    {
        css = Regex.Replace(css, @"/\*[\s\S]*?\*/", "");
        foreach (Match rule in Regex.Matches(css, @"([^{}]+)\{([^{}]*)\}"))
        {
            var selectors = rule.Groups[1].Value.Trim();
            if (selectors == selector)
                return rule.Groups[2].Value;
        }
        foreach (Match rule in Regex.Matches(css, @"([^{}]+)\{([^{}]*)\}"))
            if (SelectorArms(rule.Groups[1].Value.Trim()).Contains(selector, StringComparer.Ordinal))
                return rule.Groups[2].Value;
        throw new InvalidOperationException("Missing presentation CSS role: " + selector);
    }
    private static IEnumerable<string> SelectorArms(string selectors)
    {
        var depth = 0;
        var start = 0;
        for (var index = 0; index < selectors.Length; index++)
        {
            if (selectors[index] is '(' or '[') depth++;
            else if (selectors[index] is ')' or ']') depth--;
            else if (selectors[index] == ',' && depth == 0)
            {
                yield return selectors[start..index].Trim();
                start = index + 1;
            }
        }
        yield return selectors[start..].Trim();
    }
    private static async Task<string> Render<TComponent>(Dictionary<string, object?> parameters, string? projectName = null,
        string? logoPath = null, string? logoAlternativeText = null) where TComponent : IComponent
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddFlourishFramework(framework =>
        {
            if (projectName is not null || logoPath is not null || logoAlternativeText is not null)
                framework.ConfigureProject(project =>
                {
                    if (projectName is not null) project.SetProjectName(projectName);
                    if (logoPath is not null || logoAlternativeText is not null) project.SetLogo(logoPath, logoAlternativeText);
                });
        });
        services.AddSingleton<NavigationManager>(new TestNavigation("/pricing/"));
        services.AddSingleton<IJSRuntime, NoInterop>();
        using var provider = services.BuildServiceProvider(new ServiceProviderOptions { ValidateScopes = true });
        using var scope = provider.CreateScope();
        await using var renderer = new HtmlRenderer(scope.ServiceProvider, provider.GetRequiredService<ILoggerFactory>());
        return await renderer.Dispatcher.InvokeAsync(async () =>
            (await renderer.RenderComponentAsync<TComponent>(ParameterView.FromDictionary(parameters))).ToHtmlString());
    }
    private static async Task Reject<TComponent>(Dictionary<string, object?> parameters, string? parameter) where TComponent : IComponent
    {
        try { await Render<TComponent>(parameters); }
        catch (ArgumentException error) when (parameter is null || error.ParamName == parameter) { return; }
        throw new InvalidOperationException($"Invalid {typeof(TComponent).Name} {parameter} was accepted.");
    }
    private static void Check(bool condition, string message) { if (!condition) throw new InvalidOperationException(message); }
    private sealed class NoInterop : IJSRuntime
    {
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args)
            => throw new InvalidOperationException("SSR must not initialize presentation JavaScript: " + identifier);
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, CancellationToken cancellationToken, object?[]? args)
            => throw new InvalidOperationException("SSR must not initialize presentation JavaScript: " + identifier);
    }
}
