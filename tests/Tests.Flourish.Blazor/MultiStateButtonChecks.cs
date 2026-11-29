using System.Text.RegularExpressions;
using ArkheideSystem.Flourish.Blazor;
using ArkheideSystem.Flourish.Blazor.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.JSInterop;

internal static class MultiStateButtonChecks
{
    internal static void Register(List<(string Name, Func<Task> Run)> tests)
    {
        tests.Add(("multistate button renders only its current native actions and preserves their contracts", async () =>
        {
            var first = await RenderAsync(0, content =>
            {
                content.OpenComponent<Button>(0);
                content.AddAttribute(1, nameof(Button.Text), "Review");
                content.AddAttribute(2, nameof(Button.Description), "Next step");
                content.CloseComponent();
            });
            Require(first.Contains("role=\"group\" aria-label=\"Review actions\"", StringComparison.Ordinal)
                && first.Contains("data-f-multi-state=\"0\"", StringComparison.Ordinal), "The initial group is not named or keyed.");
            Require(Regex.Matches(first, "<button\\b").Count == 1
                && first.Contains("f-button-primary", StringComparison.Ordinal)
                && first.Contains("f-button-description\">Next step", StringComparison.Ordinal), "One ordinary structured Button must remain unchanged.");

            var next = await RenderAsync(7, content =>
            {
                content.OpenComponent<Button>(0);
                content.AddAttribute(1, nameof(Button.Variant), ButtonVariant.Danger);
                content.AddAttribute(2, nameof(Button.Text), "Confirm");
                content.AddAttribute(3, nameof(Button.Type), "submit");
                content.AddAttribute(4, "form", "confirm-form");
                content.CloseComponent();
                content.OpenComponent<Button>(5);
                content.AddAttribute(6, nameof(Button.Text), "Cancel");
                content.AddAttribute(7, nameof(Button.Href), "/records");
                content.AddAttribute(8, "data-f-multi-state-focus", "");
                content.CloseComponent();
                content.OpenComponent<Button>(9);
                content.AddAttribute(10, nameof(Button.Text), "Later");
                content.AddAttribute(11, nameof(Button.Disabled), true);
                content.CloseComponent();
            });
            Require(next.Contains("data-f-multi-state=\"7\"", StringComparison.Ordinal)
                && !next.Contains("Next step", StringComparison.Ordinal), "Only the active stage should be rendered.");
            Require(Regex.IsMatch(next, "<button(?=[^>]*type=\"submit\")(?=[^>]*form=\"confirm-form\")(?=[^>]*f-button-danger)[^>]*>"),
                "The danger action lost its native form owner.");
            Require(Regex.IsMatch(next, "<a(?=[^>]*href=\"/records\")(?=[^>]*data-f-multi-state-focus)[^>]*>"),
                "The alternative should still be a native, focusable link.");
            Require(Regex.Matches(next, "<button\\b").Count == 2 && Regex.Matches(next, "<a\\b").Count == 1
                && Regex.IsMatch(next, "<button[^>]*disabled[^>]*>"), "The group must keep an arbitrary number of actual controls and their availability.");
        }));
    }

    private static async Task<string> RenderAsync(int state, RenderFragment content)
    {
        var registrations = new ServiceCollection();
        registrations.AddLogging();
        registrations.AddFlourishFramework();
        registrations.AddSingleton<NavigationManager>(new TestNavigation());
        registrations.AddSingleton<IJSRuntime>(new StaticJs());
        using var services = registrations.BuildServiceProvider();
        await using var renderer = new HtmlRenderer(services, services.GetRequiredService<ILoggerFactory>());
        return await renderer.Dispatcher.InvokeAsync(async () =>
        {
            var parameters = ParameterView.FromDictionary(new Dictionary<string, object?>
            {
                [nameof(MultiStateButton.State)] = state,
                [nameof(MultiStateButton.Label)] = "Review actions",
                [nameof(MultiStateButton.ChildContent)] = content
            });
            return (await renderer.RenderComponentAsync<MultiStateButton>(parameters)).ToHtmlString();
        });
    }

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }

    private sealed class TestNavigation : NavigationManager
    {
        public TestNavigation() => Initialize("http://localhost/", "http://localhost/");
    }

    private sealed class StaticJs : IJSRuntime
    {
        public ValueTask<T> InvokeAsync<T>(string identifier, object?[]? args) =>
            throw new InvalidOperationException("Static native actions should not require browser initialization.");
        public ValueTask<T> InvokeAsync<T>(string identifier, CancellationToken token, object?[]? args) =>
            throw new InvalidOperationException("Static native actions should not require browser initialization.");
    }
}
