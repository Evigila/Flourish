using Microsoft.AspNetCore.Components.Forms;

namespace ArkheideSystem.Flourish.Blazor.Components;

internal sealed record FieldContext(string Id, bool Required, bool HasErrors)
{
    internal string? LabelId { get; init; }

    public string? Description(IReadOnlyDictionary<string, object>? attributes)
    {
        var existing = attributes is not null && attributes.TryGetValue("aria-describedby", out var value) ? value?.ToString() : null;
        if (!HasErrors) return existing;
        return string.Join(" ", (existing ?? string.Empty).Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
            .Append(Id + "-error").Distinct(StringComparer.Ordinal));
    }
}

internal static class InputSemantics
{
    internal static string? LabelledBy(FieldContext? field, IReadOnlyDictionary<string, object>? attributes)
    {
        if (attributes?.TryGetValue("aria-labelledby", out var labelledBy) == true)
            return labelledBy?.ToString();
        return attributes?.ContainsKey("aria-label") == true ? null : field?.LabelId;
    }

    internal static bool SupportsTextLabel(FieldContext? field, bool multiline, string type)
        => field is not null && (multiline || type.ToLowerInvariant() is "text" or "search" or "email" or "password" or "tel" or "url" or "number");

    internal static string? Invalid(EditContext? context, FieldIdentifier identifier, FieldContext? field, IReadOnlyDictionary<string, object>? attributes)
        => field?.HasErrors == true || context?.GetValidationMessages(identifier).Any() == true ? "true"
            : attributes is not null && attributes.TryGetValue("aria-invalid", out var value) ? value?.ToString() : null;

    internal static bool Required(FieldContext? field, IReadOnlyDictionary<string, object>? attributes)
        => field?.Required == true || attributes is not null && attributes.TryGetValue("required", out var value)
            && value is not null && !string.Equals(value.ToString(), "false", StringComparison.OrdinalIgnoreCase);

    internal static string? Description(FieldContext? field, IReadOnlyDictionary<string, object>? attributes)
        => field?.Description(attributes)
            ?? (attributes is not null && attributes.TryGetValue("aria-describedby", out var value) ? value?.ToString() : null);
}
