namespace ArkheideSystem.Flourish.Blazor.Abstract;

/// <summary>A link to an ancestor of the current page.</summary>
public sealed record BreadcrumbItem(string Label, string Href);
