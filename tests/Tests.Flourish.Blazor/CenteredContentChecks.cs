using System.Globalization;
using System.Text.RegularExpressions;
using ArkheideSystem.Flourish.Blazor;
using ArkheideSystem.Flourish.Blazor.Abstract;
using ArkheideSystem.Flourish.Blazor.Components;
using ArkheideSystem.Flourish.Blazor.Components.Patterns;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.JSInterop;

internal static class CenteredContentChecks
{
    internal static void Register(List<(string Name, Func<Task> Run)> tests)
    {
        tests.Add(("content surfaces share configured container width in fixed and static document flow", async () =>
        {
            foreach (var documentFlow in new[] { false, true })
            {
                var html = await Render<ContentSurface>(new()
                {
                    [nameof(ContentSurface.DocumentFlow)] = documentFlow,
                    [nameof(ContentSurface.Style)] = "height:440px"
                }, width: 1400);
                Require(html.Contains("height:440px;--f-content-width:1400px"),
                    "Content/presentation width diverged from the configured navigation shell width.");
            }
        }));
        tests.Add(("navigation shells configure content width without owning page gutter variants", async () =>
        {
            var previous = CultureInfo.CurrentCulture;
            try
            {
                CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("pt-BR");
                var wide = await Render<NavigationSurface>(new() { [nameof(NavigationSurface.Style)] = "height:440px" }, width: 1400);
                Require(wide.Contains("height:440px;--f-content-width:1400px"), "The configured content width did not reach the real shell.");
                var standard = await Render<NavigationSurface>(new());
                Require(standard.Contains("--f-content-width:1180px"), "A separately rendered shell inherited another shell's configuration.");
                Require(!wide.Contains("--f-centered-gutter-scale") && !standard.Contains("--f-centered-gutter-scale"), "The shell still owns a page-local centered variant.");
            }
            finally { CultureInfo.CurrentCulture = previous; }
        }));
        tests.Add(("PageBody and ContentContainer expose Large, Medium and Small with a Medium default", async () =>
        {
            Require(new PageBody().CenteredContainer == CenteredContainer.Medium && new ContentContainer().CenteredContainer == CenteredContainer.Medium,
                "The public centered container default is not Medium.");
            foreach (var size in Enum.GetValues<CenteredContainer>())
            {
                var body = await Render<PageBody>(new() { [nameof(PageBody.CenteredContainer)] = size });
                var content = await Render<ContentContainer>(new() { [nameof(ContentContainer.CenteredContainer)] = size });
                foreach (var (html, className) in new[] { (body, "f-page-centered"), (content, "f-content-container") })
                {
                    Require(HasClass(html, className)
                        && HasClass(html, className + "-large") == (size == CenteredContainer.Large)
                        && HasClass(html, className + "-small") == (size == CenteredContainer.Small),
                        "The selected centered width did not reach the rendered component.");
                    Require(!html.Contains("style="), "Container geometry leaked into host inline styles.");
                }
            }
        }));
        tests.Add(("page width precedence ignores centered variants outside effective centered layout", async () =>
        {
            foreach (var container in Enum.GetValues<CenteredContainer>())
            {
                var inheritedFluid = await Render<PageBody>(new() { [nameof(PageBody.CenteredContainer)] = container }, fluid: true);
                var explicitFluid = await Render<PageBody>(new() { [nameof(PageBody.Fluid)] = true, [nameof(PageBody.CenteredContainer)] = container });
                foreach (var html in new[] { inheritedFluid, explicitFluid })
                    Require(HasClass(html, "f-page-fluid") && !HasClass(html, "f-page-centered"), "A centered variant changed an inherited or explicit fluid page.");
                foreach (var fluid in new bool?[] { null, false, true })
                {
                    var html = await Render<PageBody>(new()
                    {
                        [nameof(PageBody.Fluid)] = fluid, [nameof(PageBody.FullWidth)] = true,
                        [nameof(PageBody.CenteredContainer)] = container
                    }, fluid: true);
                    Require(HasClass(html, "f-page-full") && !HasClass(html, "f-page-fluid") && !HasClass(html, "f-page-centered"), "FullWidth did not override fluid defaults and centered geometry.");
                }
            }
            var explicitCentered = await Render<PageBody>(new() { [nameof(PageBody.Fluid)] = false, [nameof(PageBody.CenteredContainer)] = CenteredContainer.Large }, fluid: true);
            Require(HasClass(explicitCentered, "f-page-centered-large"), "An explicit centered page cannot override a fluid application default.");
        }));
        tests.Add(("PageBody rejects unknown centered containers even when the width mode ignores valid variants", async () =>
        {
            foreach (var value in new[] { -1, 3, int.MaxValue })
            foreach (var (fluid, fullWidth) in new[] { (false, false), (true, false), (true, true) })
            {
                try
                {
                    await Render<PageBody>(new()
                    {
                        [nameof(PageBody.CenteredContainer)] = (CenteredContainer)value,
                        [nameof(PageBody.Fluid)] = fluid, [nameof(PageBody.FullWidth)] = fullWidth
                    });
                }
                catch (ArgumentOutOfRangeException error) when (error.ParamName == nameof(PageBody.CenteredContainer)) { continue; }
                throw new InvalidOperationException("An unknown centered container reached rendering.");
            }
        }));
        tests.Add(("a nested Medium PageBody resets its Large parent's centered geometry", async () =>
        {
            RenderFragment child = builder =>
            {
                builder.OpenComponent<PageBody>(0);
                builder.AddAttribute(1, nameof(PageBody.ChildContent), (RenderFragment)(content => content.AddContent(0, "Nested standard content")));
                builder.CloseComponent();
            };
            var html = await Render<PageBody>(new()
            {
                [nameof(PageBody.CenteredContainer)] = CenteredContainer.Large,
                [nameof(PageBody.ChildContent)] = child
            });
            Require(Regex.Matches(html, "class=\"f-page-body f-page-centered").Count == 2
                && Regex.Matches(html, "f-page-centered-large").Count == 1
                && html.Contains("Nested standard content"), "Nested pages do not retain independent centered contracts.");
            var framework = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/framework.css");
            var medium = Rule(framework, ".f-page-centered,.f-content-container,.shell-header");
            var large = Rule(framework, ":is(.f-page-centered-large,.f-content-container-large),.shell-header:is(.shell-header-full-width,[data-f-shell-heading-active])");
            Require(medium.Contains("--f-centered-width:var(--f-content-width") && large.Contains("--f-centered-width:100%"), "The default centered measure does not reset an inherited Large width.");
            Require(framework.IndexOf(".f-page-centered-large", StringComparison.Ordinal) > framework.IndexOf(medium, StringComparison.Ordinal), "The default reset wins over the Large variant.");
        }));
        tests.Add(("centered containers change horizontal gutters without changing other layouts or vertical rhythm", () =>
        {
            var css = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/foundation.css");
            var framework = ReadSource("src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/framework.css");
            Require(framework.Contains(".f-page-centered { max-width:var(--f-centered-width); margin-inline:auto; }"), "Framework-only centered layout ignored the page variant.");
            Require(css.Contains(".f-page-centered { --f-content-gutter:max(var(--f-centered-gutter),calc((100% - var(--f-centered-width))/2)); }"), "Design no longer applies the selected centered geometry.");
            Require(css.Contains(".f-page-fluid { --f-content-gutter:max(var(--f-page-gutter),calc((100% - var(--f-content-width))/6)); }")
                && css.Contains(".f-page-full { --f-content-gutter:0px; }"), "Centered scaling leaked into fluid or full-width layouts.");
            var expanded = Rule(framework, ":is(.f-page-centered-large,.f-content-container-large),.shell-header:is(.shell-header-full-width,[data-f-shell-heading-active])");
            Require(!Regex.IsMatch(expanded, @"(?:padding|margin)(?:-[a-z]+)?\s*:"), "Expanded horizontal geometry also changes section spacing.");
            Require(!framework.Contains("f-page-compact-spacing") && !css.Contains("f-page-compact-spacing"), "The retired compact form spacing behavior survives.");
            Require(Rule(css, ".f-section").Contains("padding-top:clamp(44px,7vw,84px)"), "Ordinary section spacing changed with the container width.");
            return Task.CompletedTask;
        }));
    }

    private static async Task<string> Render<T>(Dictionary<string, object?> parameters, bool fluid = false, int width = 1180) where T : IComponent
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddFlourishFramework(options => options.ConfigureLayout(layout => layout.SetContentWidth(width).SetFluidContent(fluid)));
        services.AddSingleton<IJSRuntime>(new NoJs());
        services.AddSingleton<NavigationManager>(new FixedNavigation());
        using var provider = services.BuildServiceProvider();
        await using var renderer = new HtmlRenderer(provider, provider.GetRequiredService<ILoggerFactory>());
        return await renderer.Dispatcher.InvokeAsync(async () => (await renderer.RenderComponentAsync<T>(ParameterView.FromDictionary(parameters))).ToHtmlString());
    }

    private static bool HasClass(string html, string value) => Regex.Match(html, "class=\"([^\"]*)\"").Groups[1].Value
        .Split(' ', StringSplitOptions.RemoveEmptyEntries).Contains(value);
    private static string Rule(string css, string selector)
    {
        var match = Regex.Match(css, Regex.Escape(selector) + @"\s*\{([^}]*)\}");
        Require(match.Success, "Missing production rule " + selector);
        return match.Groups[1].Value;
    }
    private static string ReadSource(string path) => File.ReadAllText(Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../..", path)));
    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }

    private sealed class NoJs : IJSRuntime
    {
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args) => new(default(TValue)!);
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, CancellationToken cancellationToken, object?[]? args) => new(default(TValue)!);
    }
    private sealed class FixedNavigation : NavigationManager
    {
        public FixedNavigation() => Initialize("https://tests.example/", "https://tests.example/");
        protected override void NavigateToCore(string uri, bool forceLoad) => throw new NotSupportedException();
    }
}
