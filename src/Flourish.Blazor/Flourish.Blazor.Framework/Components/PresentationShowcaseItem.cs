using Microsoft.AspNetCore.Components;

namespace ArkheideSystem.Flourish.Blazor.Components;

/// <summary>A feature description and the illustration displayed when it is expanded.</summary>
public sealed record PresentationShowcaseItem(string Title, string Description, RenderFragment Visual);
