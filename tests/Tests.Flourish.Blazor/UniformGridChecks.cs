using System.Net;
using System.Reflection;
using System.Text.RegularExpressions;
using ArkheideSystem.Flourish.Blazor;
using ArkheideSystem.Flourish.Blazor.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

internal static class UniformGridChecks
{
    internal static void Register(List<(string Name, Func<Task> Run)> tests)
    {
        tests.Add(("app grid links contain only the icon square and keep their visible label as the accessible name", async () =>
        {
            RenderFragment children = builder =>
            {
                builder.OpenComponent<AppUniformGridButton>(0);
                builder.AddAttribute(1, nameof(AppUniformGridButton.Text), "Open <dashboard>");
                builder.AddAttribute(2, nameof(AppUniformGridButton.Href), "/dashboard");
                builder.AddAttribute(3, nameof(AppUniformGridButton.Icon), "folder");
                builder.AddAttribute(4, nameof(AppUniformGridButton.IconUrl), "/dashboard.svg");
                builder.AddAttribute(5, nameof(AppUniformGridButton.AdditionalAttributes), new Dictionary<string, object>
                {
                    ["data-enhance-nav"] = "false"
                });
                builder.CloseComponent();
                builder.OpenComponent<AppUniformGridButton>(6);
                builder.AddAttribute(7, nameof(AppUniformGridButton.Text), "Settings");
                builder.AddAttribute(8, nameof(AppUniformGridButton.Href), "/settings");
                builder.AddAttribute(9, nameof(AppUniformGridButton.Disabled), true);
                builder.CloseComponent();
            };
            var html = await Render<AppUniformGrid>(new()
            {
                [nameof(AppUniformGrid.ChildContent)] = children,
                [nameof(AppUniformGrid.AdditionalAttributes)] = new Dictionary<string, object>
                {
                    ["id"] = "application-shortcuts"
                }
            });
            Require(Attribute(Tag(html, "div", "f-app-uniform-grid"), "id") == "application-shortcuts", "The grid lost its host attributes.");
            var links = Tags(html, "f-app-uniform-grid-button");
            Require(links.Count == 2 && links.All(link => link.StartsWith("<a ", StringComparison.Ordinal)
                && HasClass(link, "f-app-uniform-grid-icon") && HasClass(link, "f-button-elevated")), "App icon squares did not render as native elevated links.");
            Require(Attribute(links[0], "href") == "/dashboard" && Attribute(links[0], "data-enhance-nav") == "false", "The enabled tile lost its destination or navigation attributes.");
            Require(Attribute(links[1], "href") == string.Empty && Attribute(links[1], "aria-disabled") == "true"
                && Attribute(links[1], "tabindex") == "-1", "The disabled destination remains available or tabbable.");
            Require(Attribute(links[0], "aria-label") == "Open <dashboard>" && Attribute(links[1], "aria-label") == "Settings"
                && links.All(link => Attribute(link, "aria-hidden") != "true"), "The icon links lost their accessible names.");
            var image = Regex.Match(html, "<img\\b[^>]*>").Value;
            Require(Attribute(image, "src") == "/dashboard.svg" && Regex.IsMatch(image, "\\salt(?:=\"\")?(?=[\\s/>])")
                && !html.Contains("data-icon=\"folder\"", StringComparison.Ordinal), $"The app image did not replace the glyph. Rendered image: {image}");
            var fallback = Tag(html, "span", "f-icon");
            Require(Attribute(fallback, "data-icon") == "apps", "A tile without an icon did not use the apps glyph.");
            Require(Attribute(fallback, "aria-hidden") == "true", "The decorative fallback glyph is exposed to accessibility tools.");
            var labels = Regex.Matches(html, @"</a>\s*<span\b[^>]*class=""f-app-uniform-grid-label""[^>]*>([^<]*)</span>")
                .Select(match => WebUtility.HtmlDecode(match.Groups[1].Value)).ToArray();
            Require(labels.SequenceEqual(new[] { "Open <dashboard>", "Settings" }), "Visible app names are not passive siblings in reading order.");
        }));
        tests.Add(("app grid enforces a positive explicit column count and keeps automatic layout scoped", async () =>
        {
            var parameters = new Dictionary<string, object?>
            {
                [nameof(AppUniformGrid.Columns)] = 5,
                [nameof(AppUniformGrid.AdditionalAttributes)] = new Dictionary<string, object>
                {
                    ["style"] = "max-width:320px;"
                }
            };
            var fixedGrid = Tag(await Render<AppUniformGrid>(parameters), "div", "f-app-uniform-grid");
            Require(Attribute(fixedGrid, "data-f-app-grid-columns") == "5"
                && Attribute(fixedGrid, "data-f-app-grid-labels") == string.Empty
                && Attribute(fixedGrid, "style") == "max-width:320px;--f-app-grid-columns:5", "The explicit columns replaced host styles or lost their per-grid value.");

            parameters[nameof(AppUniformGrid.Columns)] = null;
            var automatic = Tag(await Render<AppUniformGrid>(parameters), "div", "f-app-uniform-grid");
            Require(Attribute(automatic, "data-f-app-grid-columns") == string.Empty
                && Attribute(automatic, "style") == "max-width:320px;", "The automatic layout acquired a fixed column count.");

            parameters[nameof(AppUniformGrid.RowGap)] = 26;
            parameters[nameof(AppUniformGrid.LabelForeground)] = "black";
            parameters[nameof(AppUniformGrid.LabelShadow)] = false;
            parameters[nameof(AppUniformGrid.ShowLabels)] = false;
            parameters[nameof(AppUniformGrid.OrderStorageKey)] = "test-launcher";
            var customized = Tag(await Render<AppUniformGrid>(parameters), "div", "f-app-uniform-grid");
            Require(Attribute(customized, "data-f-app-grid-label-shadow") == "none"
                && Attribute(customized, "data-f-app-grid-labels") == "hidden"
                && Attribute(customized, "data-f-app-grid-order-key") == "test-launcher"
                && Attribute(customized, "style") == "max-width:320px;--f-app-grid-row-gap:26px;--f-app-grid-label-color:black",
                "The grid did not keep the requested appearance or reorder scope.");

            foreach (var invalid in new[] { 0, -1 })
            {
                parameters[nameof(AppUniformGrid.Columns)] = invalid;
                try { await Render<AppUniformGrid>(parameters); }
                catch (ArgumentOutOfRangeException error) when (error.ParamName == nameof(AppUniformGrid.Columns)) { continue; }
                throw new InvalidOperationException($"Invalid app grid column count {invalid} was accepted.");
            }
        }));
        tests.Add(("an app tile without a destination has native button and disabled semantics", async () =>
        {
            var html = await Render<AppUniformGridButton>(new()
            {
                [nameof(AppUniformGridButton.Text)] = "Refresh",
                [nameof(AppUniformGridButton.Icon)] = "refresh",
                [nameof(AppUniformGridButton.Disabled)] = true,
                [nameof(AppUniformGridButton.AdditionalAttributes)] = new Dictionary<string, object>
                {
                    ["aria-label"] = "Refresh data"
                }
            });
            var button = Tag(html, "button", "f-app-uniform-grid-button");
            Require(Attribute(button, "type") == "button" && Regex.IsMatch(button, "\\sdisabled(?:[\\s=>])"), "The app action lost its native button semantics.");
            Require(Attribute(button, "aria-label") == "Refresh data", "The app action replaced its explicit accessible name.");
            Require(Regex.IsMatch(html, @"</button>\s*<span\b[^>]*class=""f-app-uniform-grid-label""[^>]*>Refresh</span>"),
                "The visible app action label is part of the hit target.");
            Require(Attribute(Tag(html, "span", "f-icon"), "data-icon") == "refresh", "A supplied glyph did not appear.");
        }));

        tests.Add(("information cells render one encoded label value pair without headings actions or icon tracks", async () =>
        {
            var value = "tenant-" + new string('x', 160) + "<private>";
            var html = await Render<UniformGridItem>(new()
            {
                [nameof(UniformGridItem.Information)] = true, [nameof(UniformGridItem.Title)] = "Identifier <label>",
                [nameof(UniformGridItem.Text)] = value, [nameof(UniformGridItem.Icon)] = "domain", [nameof(UniformGridItem.IconSupport)] = true,
                [nameof(UniformGridItem.AdditionalAttributes)] = new Dictionary<string, object> { ["id"] = "tenant-identifier" }
            });
            var cell = Tag(html, "div", "f-uniform-information");
            Require(Attribute(cell, "id") == "tenant-identifier" && HasClass(cell, "f-uniform-grid-item"), "The read-only field lost its native identifier or shared cell.");
            Require(Regex.Matches(html, "<dl\\b").Count == 1 && Regex.Matches(html, "<dt\\b").Count == 1 && Regex.Matches(html, "<dd\\b").Count == 1,
                "Information mode does not describe exactly one field per cell.");
            Require(html.Contains("Identifier &lt;label&gt;", StringComparison.Ordinal) && html.Contains(WebUtility.HtmlEncode(value), StringComparison.Ordinal), "Field labels or long values were not encoded or retained.");
            Require(!Regex.IsMatch(html, "<(?:h[1-6]|button|input|a)\\b") && !html.Contains("f-uniform-cell-icon", StringComparison.Ordinal)
                && !HasClass(cell, "f-uniform-icon-support"), "Information type scale introduced headings, actions or an icon track.");
            var ordinary = await Render<UniformGridItem>(new() { [nameof(UniformGridItem.Title)] = "Title", [nameof(UniformGridItem.Text)] = "Body" });
            Require(!ordinary.Contains("f-uniform-information", StringComparison.Ordinal) && ordinary.Contains("<strong", StringComparison.Ordinal)
                && ordinary.Contains("f-uniform-cell-text", StringComparison.Ordinal), "The opt-in changed ordinary cell rendering.");
        }));
        tests.Add(("Listed grids keep passive information, isolated edit controls and native actionable rows", async () =>
        {
            RenderFragment actions = b =>
            {
                b.OpenComponent<Button>(0);
                b.AddAttribute(1, nameof(Button.Variant), ButtonVariant.Quiet);
                b.AddAttribute(2, nameof(Button.Icon), "edit");
                b.AddAttribute(3, nameof(Button.AdditionalAttributes), new Dictionary<string, object>
                {
                    ["aria-label"] = "Edit email", ["aria-expanded"] = "true", ["aria-controls"] = "email-editor"
                });
                b.CloseComponent();
            };
            RenderFragment editor = b =>
            {
                b.OpenElement(0, "input");
                b.AddAttribute(1, "id", "email-editor");
                b.AddAttribute(2, "value", "contact@example.test");
                b.CloseElement();
            };
            RenderFragment cells = b =>
            {
                b.OpenComponent<UniformGridItem>(0);
                b.AddAttribute(1, nameof(UniformGridItem.Information), true);
                b.AddAttribute(2, nameof(UniformGridItem.Icon), "mail");
                b.AddAttribute(3, nameof(UniformGridItem.Title), "Contact email");
                b.AddAttribute(4, nameof(UniformGridItem.Text), "contact@example.test");
                b.AddAttribute(5, nameof(UniformGridItem.Actions), actions);
                b.AddAttribute(6, nameof(UniformGridItem.Editor), editor);
                b.CloseComponent();
                b.OpenComponent<UniformGridButton>(7);
                b.AddAttribute(8, nameof(UniformGridButton.Title), "Security");
                b.AddAttribute(9, nameof(UniformGridButton.Icon), "lock");
                b.AddAttribute(10, nameof(UniformGridButton.Href), "/security");
                b.AddAttribute(11, nameof(UniformGridButton.TrailingContent), (RenderFragment)(tail => tail.AddContent(0, "Open")));
                b.CloseComponent();
            };
            var html = await Render<UniformGrid>(new()
            {
                [nameof(UniformGrid.Shape)] = UniformGridShape.Listed,
                [nameof(UniformGrid.Columns)] = 4, [nameof(UniformGrid.NarrowColumns)] = 2,
                [nameof(UniformGrid.Rows)] = 1, [nameof(UniformGrid.ChildContent)] = cells
            });
            var grid = Tag(html, "div", "f-uniform-grid-listed");
            Require(Attribute(grid, "data-grid-layout") == "listed" && !HasClass(grid, "f-uniform-grid-columns")
                && !HasClass(grid, "f-uniform-grid-narrow-columns") && !HasClass(grid, "f-uniform-grid-rows"),
                "Listed inherited conflicting row or column geometry.");
            var passive = Tag(html, "div", "f-uniform-grid-item");
            Require(HasClass(passive, "f-uniform-listed-cell") && !passive.Contains("role=", StringComparison.Ordinal)
                && html.Contains(">Contact email</dt>", StringComparison.Ordinal)
                && html.Contains(">contact@example.test</dd>", StringComparison.Ordinal), "The field did not render a passive label/value row.");
            var edit = Tag(html, "button", "f-button-quiet");
            Require(Attribute(edit, "aria-label") == "Edit email" && Attribute(edit, "aria-controls") == "email-editor"
                && html.IndexOf(edit, StringComparison.Ordinal) < html.IndexOf("f-uniform-listed-editor", StringComparison.Ordinal)
                && html.Contains("class=\"f-uniform-listed-editor-content\"", StringComparison.Ordinal)
                && html.Contains("id=\"email-editor\" value=\"contact@example.test\"", StringComparison.Ordinal),
                "The edit control or preset-value drawer did not follow the row correctly.");
            var link = Tag(html, "a", "f-uniform-grid-button");
            Require(HasClass(link, "f-uniform-listed-cell") && Attribute(link, "href") == "/security"
                && html.Contains("class=\"f-uniform-listed-trailing\">Open", StringComparison.Ordinal)
                && html.Contains("data-icon=\"mail\"", StringComparison.Ordinal),
                "The Listed button lost native navigation or the trailing slot, or the information glyph was dropped.");
        }));
        tests.Add(("information values preserve selectable CopyText child content without duplicating the fallback value", async () =>
        {
            var value = new string('a', 64);
            RenderFragment copy = builder => { builder.OpenComponent<CopyText>(0); builder.AddAttribute(1, nameof(CopyText.Value), value); builder.CloseComponent(); };
            var html = await Render<UniformGridItem>(new()
            {
                [nameof(UniformGridItem.Information)] = true, [nameof(UniformGridItem.Title)] = "SHA-256",
                [nameof(UniformGridItem.Text)] = "Unused fallback", [nameof(UniformGridItem.ChildContent)] = copy
            });
            Require(Regex.Matches(html, "<code\\b").Count == 1 && html.Contains("f-copy-text", StringComparison.Ordinal) && html.Contains(value, StringComparison.Ordinal), "Information mode lost the original selectable value.");
            Require(Regex.IsMatch(html, "<dd\\b[^>]*class=\"f-uniform-information-value\"[^>]*><code\\b")
                && !html.Contains("Unused fallback", StringComparison.Ordinal), "Child content is outside the value or duplicated its fallback.");
        }));
        tests.Add(("uniform grid centering is opt-in and preserves actual cell geometry", async () =>
        {
            var parameters = new Dictionary<string, object?> { [nameof(UniformGrid.Columns)] = 3, [nameof(UniformGrid.ChildContent)] = PassiveCells() };
            var start = Tag(await Render<UniformGrid>(parameters), "div", "f-uniform-grid");
            Require(!HasClass(start, "f-uniform-grid-centered"), "Existing grids were centered by default.");
            parameters[nameof(UniformGrid.Centered)] = true;
            var centered = Tag(await Render<UniformGrid>(parameters), "div", "f-uniform-grid");
            Require(HasClass(centered, "f-uniform-grid-centered"), "The centered grid has no standard alignment hook.");
            Require(Attribute(start, "style") == Attribute(centered, "style")
                && Attribute(start, "data-grid-layout") == Attribute(centered, "data-grid-layout"), "Centering changed the supplied cell geometry or layout mode.");
            parameters[nameof(UniformGrid.Centered)] = false;
            Require(!HasClass(Tag(await Render<UniformGrid>(parameters), "div", "f-uniform-grid"), "f-uniform-grid-centered"), "Explicit false did not restore start alignment.");
        }));
        tests.Add(("uniform grid defaults to full-row automatic rectangular cells without shaping its container", async () =>
        {
            var html = await Render<UniformGrid>(new() { [nameof(UniformGrid.ChildContent)] = PassiveCells() });
            var grid = Tag(html, "div", "f-uniform-grid");
            Require(Attribute(grid, "data-grid-layout") == "auto", "The default grid forces a column count.");
            Require(HasClass(grid, "f-uniform-grid-rectangle"), "The default cell shape is not Rectangle.");
            Require(HasClass(grid, "f-uniform-grid-variant-elevated"), "The default appearance is not Elevated.");
            Require(!Attribute(grid, "style").Contains("--f-grid-cell-max:", StringComparison.Ordinal), "Rectangle cells inherited the Square size cap.");
            Require(Attribute(grid, "style").Contains("--f-grid-cell-max-height:182px", StringComparison.Ordinal), "Rectangle cells lost their default 182px height cap.");
            Require(!Attribute(grid, "style").Contains("--f-grid-columns", StringComparison.Ordinal), "Automatic layout still emits a fixed column count.");
            Require(!Attribute(grid, "style").Contains("aspect-ratio", StringComparison.Ordinal), "The container itself was shaped as a cell.");
            Require(!HasClass(grid, "f-uniform-grid-fixed-height") && !Attribute(grid, "style").Contains("--f-grid-cell-height:", StringComparison.Ordinal), "Default rectangles unexpectedly have a fixed height.");
            Require(!HasClass(grid, "f-uniform-grid-content-height"), "Default rectangles unexpectedly opt into content height.");
            Require(Tags(html, "f-uniform-grid-item").Count == 3, "The container lost its supplied cells.");
        }));
        tests.Add(("rectangular and square action grids retain one shape-aware layout across all dimension modes", async () =>
        {
            foreach (var shape in new[] { UniformGridShape.Rectangle, UniformGridShape.Square })
                foreach (var centered in new[] { false, true })
                    foreach (var dimensions in new[] {
                        (Columns: (int?)null, Rows: (int?)null, Layout: "auto"),
                        (Columns: (int?)2, Rows: (int?)null, Layout: "columns"),
                        (Columns: (int?)null, Rows: (int?)2, Layout: "rows"),
                        (Columns: (int?)2, Rows: (int?)2, Layout: "explicit") })
                    {
                        var html = await Render<UniformGrid>(new() {
                            [nameof(UniformGrid.Shape)] = shape, [nameof(UniformGrid.Centered)] = centered,
                            [nameof(UniformGrid.Columns)] = dimensions.Columns, [nameof(UniformGrid.Rows)] = dimensions.Rows,
                            [nameof(UniformGrid.NarrowColumns)] = 1, [nameof(UniformGrid.MaxCellSize)] = 180,
                            [nameof(UniformGrid.MaxCellHeight)] = 160, [nameof(UniformGrid.ChildContent)] = ActionCells()
                        });
                        var grid = Tag(html, "div", "f-uniform-grid");
                        var style = Attribute(grid, "style");
                        Require(Attribute(grid, "data-grid-layout") == dimensions.Layout, "Changing shape or centering changed the supplied layout mode.");
                        Require(HasClass(grid, "f-uniform-grid-centered") == centered, "The grid ignored explicit centering.");
                        Require(HasClass(grid, "f-uniform-grid-columns") == dimensions.Columns.HasValue
                            && HasClass(grid, "f-uniform-grid-rows") == dimensions.Rows.HasValue, "The grid invented or removed a dimension.");
                        Require(style.Contains("--f-grid-narrow-columns:1", StringComparison.Ordinal), "The narrow-screen column override was removed.");
                        Require(style.Contains("--f-grid-cell-max:180px", StringComparison.Ordinal) == (shape == UniformGridShape.Square)
                            && style.Contains("--f-grid-cell-max-height:160px", StringComparison.Ordinal) == (shape == UniformGridShape.Rectangle),
                            "One shape inherited the other shape's size limit.");
                        Require(Tags(html, "f-uniform-grid-button").Count == 3, "The layout lost its actual production action cells.");
                        Require(!style.Contains("width:", StringComparison.Ordinal) && !style.Contains("grid-template", StringComparison.Ordinal),
                            "The renderer introduced a second inline layout instead of using the shared shape-aware stylesheet.");
                    }
        }));
        tests.Add(("only square grids emit the default 196px maximum side", async () =>
        {
            var square = Tag(await Render<UniformGrid>(new() { [nameof(UniformGrid.Shape)] = UniformGridShape.Square }), "div", "f-uniform-grid");
            Require(Attribute(square, "style").Contains("--f-grid-cell-max:196px", StringComparison.Ordinal), "The default Square maximum side is not 196px.");
            var rectangle = Tag(await Render<UniformGrid>(new() { [nameof(UniformGrid.MaxCellSize)] = 180 }), "div", "f-uniform-grid");
            Require(!Attribute(rectangle, "style").Contains("--f-grid-cell-max:", StringComparison.Ordinal), "A Square size setting constrained Rectangle cells.");
            Require(!Attribute(square, "style").Contains("--f-grid-cell-max-height:", StringComparison.Ordinal), "A Rectangle height setting constrained Square cells.");
        }));
        tests.Add(("rectangular cell height can be configured independently of square size", async () =>
        {
            var rectangle = Tag(await Render<UniformGrid>(new() { [nameof(UniformGrid.MaxCellHeight)] = 160 }), "div", "f-uniform-grid");
            Require(Attribute(rectangle, "style").Contains("--f-grid-cell-max-height:160px", StringComparison.Ordinal), "The configured Rectangle height was not emitted.");
            Require(Attribute(rectangle, "style").Contains("--f-grid-cell-wrap-height:160px;--f-grid-rectangle-ratio:2/1", StringComparison.Ordinal),
                "An explicit rectangle cap must retain the original width and ratio contract.");
            var square = Tag(await Render<UniformGrid>(new() { [nameof(UniformGrid.Shape)] = UniformGridShape.Square,
                [nameof(UniformGrid.MaxCellHeight)] = 160 }), "div", "f-uniform-grid");
            Require(!Attribute(square, "style").Contains("--f-grid-cell-max-height:", StringComparison.Ordinal), "The Rectangle cap affected Square cells.");
        }));
        tests.Add(("fixed rectangular action height stays independent of width dimensions and the ordinary maximum", async () =>
        {
            foreach (var height in new[] { 100d, 100.5d, 320d })
                foreach (var dimensions in new[] { (Columns: (int?)null, Rows: (int?)null), (Columns: (int?)2, Rows: (int?)null),
                    (Columns: (int?)null, Rows: (int?)2), (Columns: (int?)2, Rows: (int?)2) })
                {
                    var grid = Tag(await Render<UniformGrid>(new() {
                        [nameof(UniformGrid.CellHeight)] = height, [nameof(UniformGrid.MaxCellHeight)] = 80,
                        [nameof(UniformGrid.Columns)] = dimensions.Columns, [nameof(UniformGrid.Rows)] = dimensions.Rows,
                        [nameof(UniformGrid.NarrowColumns)] = 1, [nameof(UniformGrid.ChildContent)] = ActionCells()
                    }), "div", "f-uniform-grid");
                    Require(HasClass(grid, "f-uniform-grid-fixed-height") && HasClass(grid, "f-uniform-grid-rectangle"), "Fixed height did not select the standard rectangular layout.");
                    Require(Attribute(grid, "style").Contains(FormattableString.Invariant($"--f-grid-cell-height:{height}px"), StringComparison.Ordinal), "Fixed height was localized, rounded or replaced by the normal cap.");
                    Require(Attribute(grid, "style").Contains("--f-grid-cell-max-height:80px", StringComparison.Ordinal)
                        && Attribute(grid, "style").Contains("--f-grid-narrow-columns:1", StringComparison.Ordinal), "Fixed height rewrote the independent cap or narrow-screen dimensions.");
                }
        }));
        tests.Add(("content-height grids retain encoded labels and icons without selecting a fixed-height layout", async () =>
        {
            foreach (var iconSupport in new[] { false, true })
            {
                const string title = "Long translated <service> name";
                RenderFragment content = builder =>
                {
                    builder.OpenComponent<UniformGridButton>(0);
                    builder.AddAttribute(1, nameof(UniformGridButton.Title), title);
                    builder.AddAttribute(2, nameof(UniformGridButton.Icon), "apps");
                    builder.AddAttribute(3, nameof(UniformGridButton.Text), "A description that must remain visible below the title.");
                    builder.CloseComponent();
                };
                var html = await Render<UniformGrid>(new()
                {
                    [nameof(UniformGrid.ContentHeight)] = true, [nameof(UniformGrid.IconSupport)] = iconSupport,
                    [nameof(UniformGrid.Columns)] = 3, [nameof(UniformGrid.Rows)] = 2,
                    [nameof(UniformGrid.NarrowColumns)] = 1, [nameof(UniformGrid.ChildContent)] = content
                });
                var grid = Tag(html, "div", "f-uniform-grid");
                var cell = Tag(html, "button", "f-uniform-grid-button");
                Require(HasClass(grid, "f-uniform-grid-content-height") && HasClass(grid, "f-uniform-grid-rectangle")
                    && !HasClass(grid, "f-uniform-grid-fixed-height"), "Content height selected the wrong sizing mode.");
                Require(Attribute(grid, "data-grid-layout") == "explicit" && Attribute(grid, "style").Contains("--f-grid-narrow-columns:1", StringComparison.Ordinal)
                    && !Attribute(grid, "style").Contains("--f-grid-cell-height:", StringComparison.Ordinal), "Content height replaced independent grid dimensions or imposed a fixed height.");
                Require(HasClass(cell, "f-uniform-icon-support") == iconSupport && Tags(html, "f-uniform-cell-icon").Count == (iconSupport ? 1 : 0)
                    && Attribute(Tags(html, "f-icon").Single(), "data-icon") == "apps",
                    "Content height hid the supplied icon or changed its configured layout.");
                Require(html.Contains(WebUtility.HtmlEncode(title), StringComparison.Ordinal)
                    && html.Contains("A description that must remain visible below the title.", StringComparison.Ordinal), "Content height lost or failed to encode the complete label and description.");
            }
        }));
        tests.Add(("content height rejects fixed heights and square shapes", async () =>
        {
            foreach (var incompatible in new Dictionary<string, object?>[]
            {
                new() { [nameof(UniformGrid.ContentHeight)] = true, [nameof(UniformGrid.CellHeight)] = 100d },
                new() { [nameof(UniformGrid.ContentHeight)] = true, [nameof(UniformGrid.Shape)] = UniformGridShape.Square }
            })
            {
                var rejected = false;
                try { await Render<UniformGrid>(incompatible); }
                catch (InvalidOperationException) { rejected = true; }
                Require(rejected, "An incompatible content-height configuration was accepted.");
            }
        }));
        tests.Add(("fixed rectangular height rejects nonfinite nonpositive and square shape values", async () =>
        {
            foreach (var height in new[] { 0d, -1d, double.NaN, double.PositiveInfinity, double.NegativeInfinity })
                await Reject(new() { [nameof(UniformGrid.CellHeight)] = height }, nameof(UniformGrid.CellHeight));
            await Reject(new() { [nameof(UniformGrid.Shape)] = UniformGridShape.Square, [nameof(UniformGrid.CellHeight)] = 100d }, nameof(UniformGrid.CellHeight));
        }));
        tests.Add(("uniform grid exposes independent row column and narrow-screen dimensions", async () =>
        {
            var rows = Tag(await Render<UniformGrid>(new() { [nameof(UniformGrid.Rows)] = 2 }), "div", "f-uniform-grid");
            Require(Attribute(rows, "data-grid-layout") == "rows" && Attribute(rows, "style").Contains("--f-grid-rows:2", StringComparison.Ordinal), "Rows-only layout was not retained.");
            Require(!HasClass(rows, "f-uniform-grid-columns"), "Rows-only layout invented columns.");
            var explicitGrid = Tag(await Render<UniformGrid>(new() {
                [nameof(UniformGrid.Rows)] = 2, [nameof(UniformGrid.Columns)] = 6,
                [nameof(UniformGrid.NarrowColumns)] = 1, [nameof(UniformGrid.Variant)] = UniformGridVariant.FilledElevated,
                [nameof(UniformGrid.Shape)] = UniformGridShape.Square
            }), "div", "f-uniform-grid");
            var style = Attribute(explicitGrid, "style");
            Require(Attribute(explicitGrid, "data-grid-layout") == "explicit" && style.Contains("--f-grid-columns:6", StringComparison.Ordinal) && style.Contains("--f-grid-rows:2", StringComparison.Ordinal), "The explicit dimensions were not preserved.");
            Require(style.Contains("--f-grid-narrow-columns:1", StringComparison.Ordinal) && HasClass(explicitGrid, "f-uniform-grid-narrow-columns"), "The existing narrow-column API stopped being explicit.");
            Require(HasClass(explicitGrid, "f-uniform-grid-variant-filled-elevated") && HasClass(explicitGrid, "f-uniform-grid-square"), "The selected FilledElevated appearance or cell shape was lost.");
        }));
        tests.Add(("uniform grid shape appearance and configurable cell maximum remain independent", async () =>
        {
            foreach (var shape in Enum.GetValues<UniformGridShape>())
                foreach (var variant in Enum.GetValues<UniformGridVariant>())
                {
                    var grid = Tag(await Render<UniformGrid>(new() {
                        [nameof(UniformGrid.Shape)] = shape, [nameof(UniformGrid.Variant)] = variant,
                        [nameof(UniformGrid.MaxCellSize)] = 180
                    }), "div", "f-uniform-grid");
                    Require(HasClass(grid, $"f-uniform-grid-{shape.ToString().ToLowerInvariant()}"), "Changing appearance changed the cell shape.");
                    Require(HasClass(grid, $"f-uniform-grid-variant-{AppearanceName(variant)}"), "Changing shape changed the selected appearance.");
                    Require(Attribute(grid, "style").Contains("--f-grid-cell-max:180px", StringComparison.Ordinal) == (shape == UniformGridShape.Square), "The host-supplied maximum was not confined to Square cells.");
                }
        }));
        tests.Add(("uniform grid rejects invalid dimensions and unknown shape or appearance values through the correct parameters", async () =>
        {
            foreach (var name in new[] { nameof(UniformGrid.Columns), nameof(UniformGrid.Rows), nameof(UniformGrid.NarrowColumns) })
                foreach (var value in new[] { 0, -1 }) await Reject(new() { [name] = value }, name);
            foreach (var value in new[] { 0, -1 }) await Reject(new() { [nameof(UniformGrid.MaxCellSize)] = value }, nameof(UniformGrid.MaxCellSize));
            foreach (var value in new[] { 0, -1 }) await Reject(new() { [nameof(UniformGrid.MaxCellHeight)] = value }, nameof(UniformGrid.MaxCellHeight));
            await Reject(new() { [nameof(UniformGrid.Shape)] = (UniformGridShape)91 }, nameof(UniformGrid.Shape));
            await Reject(new() { [nameof(UniformGrid.Variant)] = (UniformGridVariant)91 }, nameof(UniformGrid.Variant));
        }));
        tests.Add(("passive and interactive cells inherit grid appearance by default and accept local appearance overrides", async () =>
        {
            var inheritedItem = Tag(await Render<UniformGridItem>(new()), "div", "f-uniform-grid-item");
            var inheritedButton = Tag(await Render<UniformGridButton>(new()), "button", "f-uniform-grid-button");
            Require(!Attribute(inheritedItem, "class").Contains("f-uniform-variant-", StringComparison.Ordinal)
                && !Attribute(inheritedButton, "class").Contains("f-uniform-variant-", StringComparison.Ordinal), "Default cells override their container's appearance.");
            foreach (var variant in Enum.GetValues<UniformGridVariant>())
            {
                var item = Tag(await Render<UniformGridItem>(new() { [nameof(UniformGridItem.Variant)] = variant }), "div", "f-uniform-grid-item");
                var button = Tag(await Render<UniformGridButton>(new() { [nameof(UniformGridButton.Variant)] = variant }), "button", "f-uniform-grid-button");
                var expected = $"f-uniform-variant-{AppearanceName(variant)}";
                Require(HasClass(item, expected) && HasClass(button, expected), "Passive and interactive cells disagree on their local appearance.");
            }
        }));
        tests.Add(("uniform grid appearance has one variant contract without boolean or enum aliases", () =>
        {
            Require(typeof(UniformGrid).GetProperty("Filled") is null, "The retired Filled boolean still competes with Variant.");
            Require(Enum.GetNames<UniformGridVariant>().SequenceEqual(new[] { "Elevated", "FilledElevated", "Danger" }),
                "The grid appearance enum contains aliases or unexpected variants.");
            return Task.CompletedTask;
        }));
        tests.Add(("all grid appearances retain inherited cells and the FilledElevated primary Elevated secondary pairing", async () =>
        {
            foreach (var variant in Enum.GetValues<UniformGridVariant>())
            {
                RenderFragment cells = builder =>
                {
                    builder.OpenComponent<UniformGridItem>(0);
                    builder.AddAttribute(1, nameof(UniformGridItem.Title), "Inherited item");
                    builder.CloseComponent();
                    builder.OpenComponent<UniformGridButton>(2);
                    builder.AddAttribute(3, nameof(UniformGridButton.Title), "Inherited action");
                    builder.CloseComponent();
                    builder.OpenComponent<UniformGridButton>(4);
                    builder.AddAttribute(5, nameof(UniformGridButton.Title), "Primary action");
                    builder.AddAttribute(6, nameof(UniformGridButton.Variant), UniformGridVariant.FilledElevated);
                    builder.CloseComponent();
                    builder.OpenComponent<UniformGridButton>(7);
                    builder.AddAttribute(8, nameof(UniformGridButton.Title), "Secondary action");
                    builder.AddAttribute(9, nameof(UniformGridButton.Variant), UniformGridVariant.Elevated);
                    builder.CloseComponent();
                };
                var html = await Render<UniformGrid>(new() {
                    [nameof(UniformGrid.Variant)] = variant, [nameof(UniformGrid.ChildContent)] = cells
                });
                Require(HasClass(Tag(html, "div", "f-uniform-grid"), $"f-uniform-grid-variant-{AppearanceName(variant)}"),
                    "The container lost its supplied appearance.");
                var item = Tag(html, "div", "f-uniform-grid-item");
                var actions = Tags(html, "f-uniform-grid-button");
                Require(!Attribute(item, "class").Contains("f-uniform-variant-", StringComparison.Ordinal)
                    && !Attribute(actions[0], "class").Contains("f-uniform-variant-", StringComparison.Ordinal),
                    "Default cells block the selected container appearance.");
                Require(HasClass(actions[1], "f-uniform-variant-filled-elevated")
                    && HasClass(actions[2], "f-uniform-variant-elevated"),
                    "Explicit primary and secondary appearances were replaced by the container appearance.");
                foreach (var tag in new[] { item }.Concat(actions))
                    Require(!HasClass(tag, "f-uniform-variant-filled") && !HasClass(tag, "f-uniform-variant-outlined"),
                        "A current grid cell still emits a retired appearance class.");
            }
        }));
        tests.Add(("FormActions preserves all current action variants default Elevated and native button semantics", async () =>
        {
            RenderFragment cells = builder =>
            {
                builder.OpenComponent<UniformGridButton>(0);
                builder.AddAttribute(1, nameof(UniformGridButton.Title), "Default action");
                builder.CloseComponent();
                builder.OpenComponent<UniformGridButton>(2);
                builder.AddAttribute(3, nameof(UniformGridButton.Title), "Save");
                builder.AddAttribute(4, nameof(UniformGridButton.Variant), UniformGridVariant.FilledElevated);
                builder.AddAttribute(5, nameof(UniformGridButton.Type), "submit");
                builder.AddAttribute(6, nameof(UniformGridButton.AdditionalAttributes), new Dictionary<string, object> { ["form"] = "record-form" });
                builder.CloseComponent();
                builder.OpenComponent<UniformGridButton>(7);
                builder.AddAttribute(8, nameof(UniformGridButton.Title), "Cancel");
                builder.AddAttribute(9, nameof(UniformGridButton.Variant), UniformGridVariant.Elevated);
                builder.AddAttribute(10, nameof(UniformGridButton.Href), "/records");
                builder.CloseComponent();
                builder.OpenComponent<UniformGridButton>(11);
                builder.AddAttribute(12, nameof(UniformGridButton.Title), "Delete");
                builder.AddAttribute(13, nameof(UniformGridButton.Variant), UniformGridVariant.Danger);
                builder.AddAttribute(14, nameof(UniformGridButton.Disabled), true);
                builder.CloseComponent();
            };
            var html = await Render<FormActions>(new() { [nameof(FormActions.Columns)] = 4, [nameof(FormActions.ChildContent)] = cells });
            var actions = Tags(html, "f-uniform-grid-button");
            Require(actions.Count == 4 && Regex.Matches(html, "<div\\b").Count == 1, "FormActions wrapped or replaced its production action cells.");
            Require(!Attribute(actions[0], "class").Contains("f-uniform-variant-", StringComparison.Ordinal), "The default action blocked shared Elevated defaults.");
            Require(HasClass(actions[1], "f-uniform-variant-filled-elevated") && Attribute(actions[1], "type") == "submit"
                && Attribute(actions[1], "form") == "record-form", "Primary appearance changed native form submission.");
            Require(HasClass(actions[2], "f-uniform-variant-elevated") && actions[2].StartsWith("<a ", StringComparison.Ordinal)
                && Attribute(actions[2], "href") == "/records", "Secondary appearance changed native navigation.");
            Require(HasClass(actions[3], "f-uniform-variant-danger") && Regex.IsMatch(actions[3], "\\sdisabled(?:[\\s=>])"),
                "Danger lost its explicit appearance or availability.");
            Require(Attribute(Tag(html, "div", "f-form-actions"), "style") == "--f-action-columns:4;--f-action-narrow-columns:2",
                "The current action variants changed equal-width or narrow-screen layout.");
            Require(!Regex.IsMatch(html, @"f-uniform-variant-(?:filled|outlined)(?=[\s""])"), "FormActions emitted a retired appearance.");
        }));
        tests.Add(("uniform grid item is passive and shares encoded title icon and text composition with interactive cells", async () =>
        {
            var parameters = new Dictionary<string, object?> {
                [nameof(UniformGridItem.Title)] = "Title <unsafe>", [nameof(UniformGridItem.Icon)] = "folder",
                [nameof(UniformGridItem.Text)] = "Text & details"
            };
            var passive = await Render<UniformGridItem>(parameters);
            var active = await Render<UniformGridButton>(parameters);
            Require(!Regex.IsMatch(passive, "<(?:a|button)\\b"), "A passive item creates an interactive element.");
            Require(typeof(UniformGridItem).GetProperty("OnClick") is null && typeof(UniformGridItem).GetProperty("Href") is null, "The passive item exposes action behavior.");
            Require(Heading(passive).Length > 0 && Heading(passive) == Heading(active), "Passive and active cells use different title/icon structure.");
            Require(passive.Contains("Title &lt;unsafe&gt;", StringComparison.Ordinal) && active.Contains("Text &amp; details", StringComparison.Ordinal), "Host content was not encoded.");
            Require(Tags(passive, "f-uniform-cell-title").Count == 1 && Tags(active, "f-uniform-cell-text").Count == 1, "The standard field presenter lost title or text.");
            Require(!active.Contains("<h1", StringComparison.Ordinal), "The button contains an invalid heading element rather than the typographic title role.");
        }));
        tests.Add(("icon support defaults to two zones only when an icon is supplied", async () =>
        {
            foreach (var icon in new[] { "", "  ", "folder" })
            {
                var parameters = new Dictionary<string, object?> { [nameof(UniformGridItem.Title)] = "Title", [nameof(UniformGridItem.Icon)] = icon };
                var item = await Render<UniformGridItem>(parameters);
                var button = await Render<UniformGridButton>(parameters);
                foreach (var html in new[] { item, button })
                {
                    var split = !string.IsNullOrWhiteSpace(icon);
                    Require(Tags(html, "f-uniform-cell-icon").Count == (split ? 1 : 0)
                        && Tags(html, "f-uniform-cell-copy").Count == (split ? 1 : 0), "Automatic icon layout does not follow icon presence.");
                }
            }
        }));
        tests.Add(("explicit icon support chooses single-zone or split composition independently of icon presence", async () =>
        {
            foreach (var enabled in new[] { false, true })
                foreach (var icon in new[] { "", "folder" })
                {
                    var parameters = new Dictionary<string, object?> {
                        [nameof(UniformGridItem.Title)] = "Title", [nameof(UniformGridItem.Icon)] = icon,
                        [nameof(UniformGridItem.IconSupport)] = enabled,
                        [nameof(UniformGridItem.ChildContent)] = (RenderFragment)(b => b.AddContent(0, "Custom <content>"))
                    };
                    foreach (var html in new[] { await Render<UniformGridItem>(parameters), await Render<UniformGridButton>(parameters) })
                    {
                        Require(Tags(html, "f-uniform-cell-icon").Count == (enabled ? 1 : 0), "Explicit IconSupport was ignored.");
                        Require(html.Contains("Custom &lt;content&gt;", StringComparison.Ordinal), "Custom content was lost or stopped encoding.");
                        Require(html.Contains("data-icon=", StringComparison.Ordinal) == (icon.Length > 0), "IconSupport invented or removed an icon.");
                    }
                }
        }));
        tests.Add(("grid icon support cascades while local cell settings and nested automatic grids take precedence", async () =>
        {
            foreach (var parent in new[] { false, true })
            {
                RenderFragment cells = builder =>
                {
                    builder.OpenComponent<UniformGridItem>(0);
                    builder.AddAttribute(1, nameof(UniformGridItem.Icon), "folder");
                    builder.CloseComponent();
                    builder.OpenComponent<UniformGridButton>(2);
                    builder.AddAttribute(3, nameof(UniformGridButton.Icon), "folder");
                    builder.AddAttribute(4, nameof(UniformGridButton.IconSupport), !parent);
                    builder.CloseComponent();
                    builder.OpenComponent<UniformGrid>(5);
                    builder.AddAttribute(6, nameof(UniformGrid.ChildContent), (RenderFragment)(nested => {
                        nested.OpenComponent<UniformGridItem>(0);
                        nested.AddAttribute(1, nameof(UniformGridItem.Icon), "folder");
                        nested.CloseComponent();
                    }));
                    builder.CloseComponent();
                };
                var html = await Render<UniformGrid>(new() { [nameof(UniformGrid.IconSupport)] = parent, [nameof(UniformGrid.ChildContent)] = cells });
                var items = Tags(html, "f-uniform-grid-item");
                Require(HasClass(items[0], "f-uniform-icon-support") == parent, "Parent IconSupport did not reach its passive cell.");
                Require(HasClass(Tag(html, "button", "f-uniform-grid-button"), "f-uniform-icon-support") != parent, "A local setting did not override its grid.");
                Require(HasClass(items[1], "f-uniform-icon-support"), "An automatic nested grid inherited an unrelated parent's explicit setting.");
            }
        }));
        tests.Add(("uniform grid empty fields create no fake labels or icons and preserve custom content", async () =>
        {
            var empty = await Render<UniformGridItem>(new());
            Require(!empty.Contains("data-icon=", StringComparison.Ordinal) && Tags(empty, "f-uniform-cell-title").Count == 0 && Tags(empty, "f-uniform-cell-text").Count == 0, "An empty cell invented content.");
            var slotted = await Render<UniformGridButton>(new() { [nameof(UniformGridButton.ChildContent)] = (RenderFragment)(builder => builder.AddContent(0, "Slotted <label>")) });
            Require(slotted.Contains("Slotted &lt;label&gt;", StringComparison.Ordinal), "The content slot was removed or stopped encoding text.");
        }));
        tests.Add(("uniform grid action links retain shared styling and become nonnavigable while unavailable", async () =>
        {
            foreach (var unavailable in new[] { false, true })
            {
                var html = await Render<UniformGridButton>(new() {
                    [nameof(UniformGridButton.Title)] = "Records", [nameof(UniformGridButton.Href)] = "/records",
                    [nameof(UniformGridButton.Disabled)] = unavailable,
                    [nameof(UniformGridButton.AdditionalAttributes)] = new Dictionary<string, object> { ["HREF"] = "/unexpected", ["aria-label"] = "Open records" }
                });
                var link = Tag(html, "a", "f-uniform-grid-button");
                Require(HasClass(link, "f-uniform-cell") && Attribute(link, "aria-label") == "Open records", "The active cell lost its shared skin or accessible host name.");
                Require(Attribute(link, "href") == (unavailable ? string.Empty : "/records"), "Grid navigation did not follow its declared availability.");
                if (unavailable) Require(!Regex.IsMatch(link, "\\bhref=", RegexOptions.IgnoreCase) && Attribute(link, "aria-disabled") == "true" && Attribute(link, "tabindex") == "-1", "A disabled grid destination remains navigable or tabbable.");
            }
        }));
        tests.Add(("uniform grid action composes submit busy announcement and callback suppression without a DOM wrapper", async () =>
        {
            var calls = 0;
            var activator = new ButtonActivator();
            var services = new ServiceCollection();
            services.AddLogging();
            services.AddFlourishFramework();
            services.AddSingleton<NavigationManager>(new TestNavigation());
            services.AddSingleton<IComponentActivator>(activator);
            using var provider = services.BuildServiceProvider();
            await using var renderer = new HtmlRenderer(provider, provider.GetRequiredService<ILoggerFactory>());
            await renderer.Dispatcher.InvokeAsync(async () =>
            {
                var parameters = new Dictionary<string, object?> {
                    [nameof(UniformGridButton.Type)] = "submit", [nameof(UniformGridButton.Title)] = "Save draft",
                    [nameof(UniformGridButton.Icon)] = "save", [nameof(UniformGridButton.BusyLabel)] = "Saving local draft",
                    [nameof(UniformGridButton.OnClick)] = EventCallback.Factory.Create<MouseEventArgs>(new object(), (MouseEventArgs _) => calls++)
                };
                var output = await renderer.RenderComponentAsync<UniformGridButton>(ParameterView.FromDictionary(parameters));
                var button = activator.Button ?? throw new InvalidOperationException("The grid cell did not reuse Button behavior.");
                var handler = typeof(Button).GetMethod("ClickAsync", BindingFlags.Instance | BindingFlags.NonPublic)!;
                async Task Click() => await (Task)handler.Invoke(button, [new MouseEventArgs()])!;
                await Click();
                Require(calls == 1, "A grid click did not dispatch its host action.");
                parameters[nameof(UniformGridButton.Busy)] = true;
                await activator.GridButton!.SetParametersAsync(ParameterView.FromDictionary(parameters));
                var busy = output.ToHtmlString();
                var nativeButton = Tag(busy, "button", "f-uniform-grid-button");
                Require(Attribute(nativeButton, "type") == "submit" && Regex.IsMatch(nativeButton, "\\sdisabled(?:[\\s=>])"), "Busy state lost submit or disabled semantics.");
                Require(Tags(busy, "f-sr-only").Count == 1 && busy.Contains("Saving local draft", StringComparison.Ordinal), "Busy state lost its accessible announcement.");
                Require(HasClass(nativeButton, "f-uniform-icon-support") && Tags(busy, "f-uniform-cell-icon").Count == 1,
                    "Busy state moved the text when temporarily hiding its icon.");
                Require(!Regex.IsMatch(busy, "<div\\b"), "The action introduced a wrapper that breaks grid placement.");
                await Click();
                Require(calls == 1, "A busy grid action still dispatched a callback.");
            });
        }));
    }

    private static RenderFragment PassiveCells() => builder =>
    {
        for (var index = 0; index < 3; index++)
        {
            builder.OpenComponent<UniformGridItem>(0);
            builder.AddAttribute(1, nameof(UniformGridItem.Title), $"Cell {index + 1}");
            builder.CloseComponent();
        }
    };
    private static RenderFragment ActionCells() => builder =>
    {
        for (var index = 0; index < 3; index++)
        {
            builder.OpenComponent<UniformGridButton>(0);
            builder.AddAttribute(1, nameof(UniformGridButton.Title), $"Action {index + 1}");
            builder.CloseComponent();
        }
    };
    private static async Task<string> Render<T>(Dictionary<string, object?> parameters) where T : IComponent
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddFlourishFramework();
        services.AddSingleton<NavigationManager>(new TestNavigation());
        using var provider = services.BuildServiceProvider();
        await using var renderer = new HtmlRenderer(provider, provider.GetRequiredService<ILoggerFactory>());
        return await renderer.Dispatcher.InvokeAsync(async () => (await renderer.RenderComponentAsync<T>(ParameterView.FromDictionary(parameters))).ToHtmlString());
    }
    private static async Task Reject(Dictionary<string, object?> parameters, string name)
    {
        try { await Render<UniformGrid>(parameters); }
        catch (ArgumentException error) when (error.ParamName == name) { return; }
        throw new InvalidOperationException($"Invalid {name} was accepted.");
    }
    private static string Heading(string html) => Regex.Match(html, "<span class=\"f-uniform-cell-heading\">[\\s\\S]*?</strong></span>").Value;
    private static string AppearanceName(UniformGridVariant variant) => variant switch
    {
        UniformGridVariant.Elevated => "elevated", UniformGridVariant.FilledElevated => "filled-elevated",
        UniformGridVariant.Danger => "danger",
        _ => throw new ArgumentOutOfRangeException(nameof(variant))
    };
    private static IReadOnlyList<string> Tags(string html, string cssClass) => Regex.Matches(html, "<[a-z][a-z0-9]*\\b[^>]*>").Select(match => match.Value).Where(tag => HasClass(tag, cssClass)).ToArray();
    private static string Tag(string html, string element, string cssClass) => Tags(html, cssClass).Single(tag => tag.StartsWith($"<{element} ", StringComparison.Ordinal));
    private static string Attribute(string tag, string name)
    {
        var match = Regex.Match(tag, $"(?:^|\\s){Regex.Escape(name)}=\"([^\"]*)\"");
        return match.Success ? WebUtility.HtmlDecode(match.Groups[1].Value) : string.Empty;
    }
    private static bool HasClass(string tag, string cssClass) => Attribute(tag, "class").Split(' ', StringSplitOptions.RemoveEmptyEntries).Contains(cssClass);
    private static void Require(bool condition, string message) { if (!condition) throw new InvalidOperationException(message); }
    private sealed class ButtonActivator : IComponentActivator
    {
        internal Button? Button { get; private set; }
        internal UniformGridButton? GridButton { get; private set; }
        public IComponent CreateInstance(Type componentType)
        {
            var instance = (IComponent)Activator.CreateInstance(componentType)!;
            if (instance is Button button) Button = button;
            if (instance is UniformGridButton gridButton) GridButton = gridButton;
            return instance;
        }
    }
}
