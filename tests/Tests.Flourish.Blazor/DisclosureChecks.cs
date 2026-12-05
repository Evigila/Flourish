using ArkheideSystem.Flourish.Blazor;
using ArkheideSystem.Flourish.Blazor.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace ArkheideSystem.Tests.Flourish.Blazor;

internal static class DisclosureChecks
{
    public static void Register(List<(string Name, Func<Task> Run)> tests)
    {
        tests.Add(("Disclosure rows retain native markup and optional bulk controls", VerifyMarkupAsync));
    }

    private static async Task VerifyMarkupAsync()
    {
        var services = new ServiceCollection().AddLogging();
        services.AddFlourishFramework();
        services.AddSingleton<NavigationManager>(new TestNavigation());
        await using var provider = services.BuildServiceProvider();
        await using var scope = provider.CreateAsyncScope();
        await using var renderer = new HtmlRenderer(scope.ServiceProvider, provider.GetRequiredService<ILoggerFactory>());
        await renderer.Dispatcher.InvokeAsync(async () =>
        {
            RenderFragment questions = builder =>
            {
                builder.OpenComponent<Disclosure>(0);
                builder.AddAttribute(1, nameof(Disclosure.Title), "Shipping details");
                builder.AddAttribute(2, nameof(Disclosure.InitiallyOpen), true);
                builder.AddAttribute(3, nameof(Disclosure.ChildContent), (RenderFragment)(content => content.AddContent(0, "Ships on Tuesday")));
                builder.CloseComponent();
            };
            var group = await renderer.RenderComponentAsync<DisclosureGroup>(ParameterView.FromDictionary(new Dictionary<string, object?>
            {
                [nameof(DisclosureGroup.ExpandAllLabel)] = "Expand all",
                [nameof(DisclosureGroup.CollapseAllLabel)] = "Collapse all",
                [nameof(DisclosureGroup.ChildContent)] = questions
            }));
            var markup = group.ToHtmlString();
            Require(markup.Contains("data-f-disclosure-group", StringComparison.Ordinal)
                && markup.Contains("class=\"f-disclosure-group-actions\" hidden", StringComparison.Ordinal)
                && markup.Contains("data-f-disclosure-action=\"expand\"", StringComparison.Ordinal)
                && markup.Contains("data-f-disclosure-action=\"collapse\"", StringComparison.Ordinal)
                && markup.Contains("Expand all", StringComparison.Ordinal)
                && markup.Contains("Collapse all", StringComparison.Ordinal),
                "Bulk actions must use caller text and remain hidden before browser initialization.");
            Require(markup.Contains("<details class=\"f-disclosure \" open", StringComparison.Ordinal)
                && markup.Contains("<summary>", StringComparison.Ordinal)
                && markup.Contains("class=\"f-disclosure-indicator\" aria-hidden=\"true\"", StringComparison.Ordinal)
                && markup.Contains("Shipping details", StringComparison.Ordinal)
                && markup.Contains("Ships on Tuesday", StringComparison.Ordinal)
                && !markup.Contains("f-toggle-track", StringComparison.Ordinal),
                "The disclosure must keep native markup, initial state and its decorative indicator.");

            var groupWithoutLabels = await renderer.RenderComponentAsync<DisclosureGroup>(ParameterView.Empty);
            Require(!groupWithoutLabels.ToHtmlString().Contains("data-f-disclosure-action", StringComparison.Ordinal),
                "Groups without action labels must omit bulk controls.");
        });
    }

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }
}
