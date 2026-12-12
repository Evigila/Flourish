namespace ArkheideSystem.Flourish.Blazor.Abstract;

/// <summary>Uses a registered page hierarchy as the source of a framework-configured navigation rail.</summary>
public static class NavigationPageBuilderExtensions
{
    /// <summary>Adds the visible local pages beneath the given parent to the primary rail.
    /// The primary rail requires enabled destinations with an icon.</summary>
    public static INavigationBuilder AddPages(this INavigationBuilder builder, NavigationPageMap pages,
        string? parentId = null, IReadOnlyDictionary<string, object?>? values = null)
    {
        ArgumentNullException.ThrowIfNull(builder);
        ArgumentNullException.ThrowIfNull(pages);
        foreach (var page in pages.GetNavigation(parentId, values))
        {
            if (page.Disabled || string.IsNullOrWhiteSpace(page.Icon))
                throw new ArgumentException($"The primary destination '{page.Label}' requires an icon and must be enabled.", nameof(pages));
            builder.AddNav(page.Label, page.Icon, page.Href, children => AddChildren(children, page.ChildItems),
                exact: page.Exact);
        }
        return builder;
    }

    /// <summary>Adds the visible local descendants beneath the given parent to an existing navigation branch.</summary>
    public static ISubNavigationBuilder AddPages(this ISubNavigationBuilder builder, NavigationPageMap pages,
        string? parentId = null, IReadOnlyDictionary<string, object?>? values = null)
    {
        ArgumentNullException.ThrowIfNull(builder);
        ArgumentNullException.ThrowIfNull(pages);
        AddChildren(builder, pages.GetNavigation(parentId, values));
        return builder;
    }

    private static void AddChildren(ISubNavigationBuilder builder, IReadOnlyList<NavigationItem> items)
    {
        foreach (var item in items)
        {
            if (item.ChildItems.Count == 0)
                builder.AddSubNav(item.Label, item.Icon, item.Href, item.Exact, item.Disabled);
            else
                builder.AddSubNav(item.Label, item.Icon, item.Href, children => AddChildren(children, item.ChildItems),
                    item.Exact, item.Disabled);
        }
    }
}
