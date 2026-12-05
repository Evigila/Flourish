namespace ArkheideSystem.Flourish.Blazor.Components.Primitives;

public sealed record ServiceLink(string Label, string Href)
{
    /// <summary>Optional icon for the app launcher.</summary>
    public string? Icon { get; init; }
    /// <summary>Optional explanatory copy in an expanded service menu.</summary>
    public string? Description { get; init; }
    /// <summary>Displays the destination as unavailable and prevents navigation.</summary>
    public bool Disabled { get; init; }
    /// <summary>Applies the host's wordmark typography to the expanded menu label.</summary>
    public bool UseBrandWordmark { get; init; }
}
public sealed record ReferenceItem<TValue>(TValue Id, string Name) where TValue : struct;
public sealed record ChoiceItem(string Value, string Text);
