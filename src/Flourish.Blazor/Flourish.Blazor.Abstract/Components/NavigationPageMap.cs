using System.Reflection;
using System.Runtime.CompilerServices;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.Routing.Patterns;
using Microsoft.AspNetCore.Routing.Template;
using Microsoft.Extensions.DependencyInjection;

namespace ArkheideSystem.Flourish.Blazor.Abstract;

/// <summary>A destination projected from a page registration with its route parameters bound.</summary>
public sealed record ResolvedNavigationPage(string Id, string Label, string Href, bool ShowInNavigation,
    string? Icon, bool Disabled);

/// <summary>Registers the pages owned by one application surface and projects their navigation items and breadcrumbs.</summary>
/// <remarks>Register a parent before its children. Register shortcuts to another surface with AddLink.
/// A hidden page participates in route selection and breadcrumbs without adding a rail entry.</remarks>
public sealed class NavigationPageMap
{
    private static readonly Lazy<TemplateBinderFactory> DefaultBinder = new(() =>
        new ServiceCollection().AddRouting().BuildServiceProvider().GetRequiredService<TemplateBinderFactory>());
    private static readonly ConditionalWeakTable<string, DynamicRoute> DefaultRoutes = new();
    private readonly TemplateBinderFactory? binderFactory;
    private readonly Dictionary<string, Page> pages = new(StringComparer.Ordinal);
    private readonly Dictionary<string, Page> literalRoutes = new(StringComparer.OrdinalIgnoreCase);
    private readonly List<Page> parameterizedRoutes = [];

    public NavigationPageMap() { }

    /// <summary>Uses the application's ASP.NET routing service, including its configured parameter policies.</summary>
    public NavigationPageMap(TemplateBinderFactory binderFactory) =>
        this.binderFactory = binderFactory ?? throw new ArgumentNullException(nameof(binderFactory));

    /// <summary>Registers a routable Razor component. A component with several routes must identify the intended template.</summary>
    public NavigationPageMap AddPage<TComponent>(string id, string label, string? parentId = null,
        string? routeTemplate = null, bool showInNavigation = true, string? icon = null, bool disabled = false)
        where TComponent : IComponent
    {
        var routes = ComponentRoutes<TComponent>.Templates;
        var selected = routes.Where(route => routeTemplate is null ||
            string.Equals(RouteKey(route), RouteKey(routeTemplate), StringComparison.OrdinalIgnoreCase)).ToArray();
        if (selected.Length != 1)
            throw new ArgumentException($"Specify one route declared by {typeof(TComponent).Name}.", nameof(routeTemplate));
        return AddPage(id, label, selected[0], parentId, showInNavigation, icon, disabled);
    }

    /// <summary>Registers a page using the same app-relative template as its router entry.</summary>
    public NavigationPageMap AddPage(string id, string label, string routeTemplate, string? parentId = null,
        bool showInNavigation = true, string? icon = null, bool disabled = false)
    {
        ValidateRegistration(id, parentId);
        if (!IsLocalPath(routeTemplate))
            throw new ArgumentException("A page route must be rooted in the current application.", nameof(routeTemplate));
        var page = new Page(id, label, routeTemplate, parentId, showInNavigation, icon, disabled);
        if (routeTemplate.Contains('{'))
        {
            var route = binderFactory is null
                ? DefaultRoutes.GetValue(routeTemplate, static template => Compile(template, DefaultBinder.Value))
                : Compile(routeTemplate, binderFactory);
            page = page with { Route = route };
            parameterizedRoutes.Add(page);
        }
        else
        {
            if (routeTemplate.IndexOfAny(['?', '#']) >= 0)
                throw new ArgumentException("A page route cannot contain a query or fragment.", nameof(routeTemplate));
            literalRoutes.Add(RouteKey(routeTemplate), page);
        }
        pages.Add(id, page);
        return this;
    }

    /// <summary>Registers a navigation-only link or group. It never claims the page at the target URL.</summary>
    public NavigationPageMap AddLink(string id, string label, string href, string? parentId = null,
        string? icon = null, bool disabled = false)
    {
        ValidateRegistration(id, parentId);
        if (!IsLocalPath(href) && !(Uri.TryCreate(href, UriKind.Absolute, out var uri) && uri.Scheme is "http" or "https"))
            throw new ArgumentException("A navigation link must be app-relative or an HTTP(S) URL.", nameof(href));
        pages.Add(id, new(id, label, href, parentId, true, icon, disabled));
        return this;
    }

    /// <summary>Registers a structural parent with no navigable landing page. Its projected href is empty.</summary>
    public NavigationPageMap AddGroup(string id, string label, string? parentId = null)
    {
        ValidateRegistration(id, parentId);
        pages.Add(id, new(id, label, "", parentId, true, null, false));
        return this;
    }

    /// <summary>Builds the canonical URL to a registered destination using its template and the supplied parameter values.</summary>
    public string GetHref(string id, IReadOnlyDictionary<string, object?>? values = null) =>
        pages[id].Bind(values);

    /// <summary>Returns the visible direct children in declaration order.</summary>
    public IReadOnlyList<ResolvedNavigationPage> GetChildren(string? parentId = null, IReadOnlyDictionary<string, object?>? values = null) =>
        pages.Values.Where(page => page.ParentId == parentId && page.ShowInNavigation).Select(page => page.Resolve(values)).ToArray();

    /// <summary>Projects visible destinations for a Flourish NavigationTree. A structural group contributes its
    /// children at the same rail level without rendering a link to an empty URL.</summary>
    public IReadOnlyList<NavigationItem> GetNavigation(string? parentId = null, IReadOnlyDictionary<string, object?>? values = null) =>
        GetChildren(parentId, values).SelectMany(page =>
        {
            var children = GetNavigation(page.Id, values);
            return page.Href.Length == 0 ? children : [new NavigationItem(page.Label, page.Href, page.Icon, Exact: true,
                Disabled: page.Disabled, Children: children)];
        }).ToArray();

    /// <summary>Returns the registered parent chain followed by the selected page. An unknown path has an empty trail.</summary>
    public IReadOnlyList<ResolvedNavigationPage> ResolvePages(string localPath)
    {
        if (!IsLocalPath(localPath)) return [];
        var path = localPath.Split('?', '#')[0];
        literalRoutes.TryGetValue(RouteKey(path), out var current);
        RouteValueDictionary? values = null;
        if (current is null)
        {
            var decodedPath = PathString.FromUriComponent(path);
            Page? ambiguous = null;
            foreach (var page in parameterizedRoutes)
            {
                if (current is not null && page.Route!.Precedence > current.Route!.Precedence) continue;
                var matched = new RouteValueDictionary();
                if (!page.Route!.TryMatch(decodedPath, matched)) continue;
                if (current?.Route?.Precedence == page.Route.Precedence)
                {
                    ambiguous = page;
                    continue;
                }
                current = page;
                values = matched;
                ambiguous = null;
            }
            if (ambiguous is not null)
                throw new InvalidOperationException($"Page routes '{current!.Href}' and '{ambiguous.Href}' both match '{path}'.");
        }
        var trail = new List<ResolvedNavigationPage>();
        while (current is not null)
        {
            trail.Add(current.Resolve(values));
            current = current.ParentId is { } parent ? pages[parent] : null;
        }
        trail.Reverse();
        return trail;
    }

    /// <summary>Projects the selected route's explicit parent chain and leaf as breadcrumbs.</summary>
    public IReadOnlyList<BreadcrumbItem> Resolve(string localPath) =>
        ResolvePages(localPath).Select(page => new BreadcrumbItem(page.Label, page.Href)).ToArray();

    private static bool IsLocalPath(string path) =>
        !string.IsNullOrEmpty(path) && path[0] == '/' && !path.StartsWith("//", StringComparison.Ordinal) && !path.Contains('\\');

    private static string RouteKey(string path) => path.TrimEnd('/');

    private static DynamicRoute Compile(string template, TemplateBinderFactory factory)
    {
        var pattern = RoutePatternFactory.Parse(template);
        return new(pattern, factory.Create(pattern));
    }

    private static class ComponentRoutes<TComponent> where TComponent : IComponent
    {
        internal static readonly string[] Templates = typeof(TComponent).GetCustomAttributes<RouteAttribute>(inherit: false)
            .Select(route => route.Template).ToArray();
    }

    private void ValidateRegistration(string id, string? parentId)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(id);
        if (pages.ContainsKey(id)) throw new ArgumentException($"Page ID '{id}' is already registered.", nameof(id));
        if (parentId is not null && !pages.ContainsKey(parentId))
            throw new ArgumentException($"Parent '{parentId}' must be registered first.", nameof(parentId));
    }

    private sealed record Page(string Id, string Label, string Href, string? ParentId, bool ShowInNavigation, string? Icon,
        bool Disabled, DynamicRoute? Route = null)
    {
        public string Bind(IReadOnlyDictionary<string, object?>? values) =>
            Route is null ? Href : Route.Bind(Href, values);

        public ResolvedNavigationPage Resolve(IReadOnlyDictionary<string, object?>? values) =>
            new(Id, Label, Bind(values), ShowInNavigation, Icon, Disabled);
    }

    private sealed class DynamicRoute(RoutePattern pattern, TemplateBinder binder)
    {
        private readonly TemplateMatcher matcher = new(new RouteTemplate(pattern), new RouteValueDictionary(pattern.Defaults));
        public decimal Precedence => pattern.InboundPrecedence;

        public bool TryMatch(PathString path, RouteValueDictionary values) =>
            matcher.TryMatch(path, values) && binder.TryProcessConstraints(null, values, out _, out _);

        public string Bind(string template, IReadOnlyDictionary<string, object?>? values)
        {
            // Only pass parameters owned by this ancestor. Descendant IDs would otherwise leak into its query string.
            var supplied = new RouteValueDictionary();
            if (values is not null)
                foreach (var parameter in pattern.Parameters)
                    if (values.TryGetValue(parameter.Name, out var value)) supplied[parameter.Name] = value;
            var accepted = binder.GetValues(null, supplied);
            if (accepted is null || !binder.TryProcessConstraints(null, accepted.CombinedValues, out _, out _) ||
                binder.BindValues(accepted.AcceptedValues) is not { } bound)
                throw new ArgumentException($"Missing or invalid route values for '{template}'.", nameof(values));
            return template.EndsWith('/') ? bound.TrimEnd('/') + "/" : bound;
        }
    }
}
