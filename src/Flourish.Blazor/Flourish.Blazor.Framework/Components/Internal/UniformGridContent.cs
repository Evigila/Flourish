using Microsoft.AspNetCore.Components;

namespace ArkheideSystem.Flourish.Blazor.Components.Internal;

/// <summary>Shares the content structure of passive and interactive grid cells.</summary>
internal static class UniformGridContent
{
    internal static RenderFragment Listed(string icon, bool preserveIconSpace, RenderFragment copy,
        RenderFragment? trailing, string tag, RenderFragment? leading = null) => builder =>
    {
        builder.OpenElement(0, tag);
        builder.AddAttribute(1, "class", "f-uniform-listed-row");
        if (leading is not null)
        {
            builder.OpenElement(2, tag);
            builder.AddAttribute(3, "class", "f-uniform-listed-leading");
            builder.AddContent(4, leading);
            builder.CloseElement();
        }
        else if (preserveIconSpace || !string.IsNullOrWhiteSpace(icon))
        {
            builder.OpenElement(2, "span");
            builder.AddAttribute(3, "class", "f-uniform-listed-icon");
            if (!string.IsNullOrWhiteSpace(icon))
            {
                builder.OpenComponent<Icon>(4);
                builder.AddAttribute(5, nameof(Icon.Name), icon);
                builder.CloseComponent();
            }
            builder.CloseElement();
        }
        builder.OpenElement(6, tag);
        builder.AddAttribute(7, "class", "f-uniform-listed-copy");
        builder.AddContent(8, copy);
        builder.CloseElement();
        if (trailing is not null)
        {
            builder.OpenElement(9, tag);
            builder.AddAttribute(10, "class", "f-uniform-listed-trailing");
            builder.AddContent(11, trailing);
            builder.CloseElement();
        }
        builder.CloseElement();
    };

    internal static RenderFragment Information(string label, string value, RenderFragment? valueContent) => builder =>
    {
        builder.OpenElement(0, "dl");
        builder.AddAttribute(1, "class", "f-uniform-information-pair");
        builder.OpenElement(2, "dt");
        builder.AddAttribute(3, "class", "f-uniform-information-label");
        builder.AddContent(4, label);
        builder.CloseElement();
        builder.OpenElement(5, "dd");
        builder.AddAttribute(6, "class", "f-uniform-information-value");
        if (valueContent is not null) builder.AddContent(7, valueContent);
        else builder.AddContent(8, value);
        builder.CloseElement();
        builder.CloseElement();
    };

    internal static RenderFragment Create(string title, string icon, string text, RenderFragment? childContent, bool iconSupport = false) => builder =>
    {
        if (iconSupport)
        {
            builder.OpenElement(0, "span");
            builder.AddAttribute(1, "class", "f-uniform-cell-icon");
            if (!string.IsNullOrWhiteSpace(icon))
            {
                builder.OpenComponent<Icon>(2);
                builder.AddAttribute(3, nameof(Icon.Name), icon);
                builder.CloseComponent();
            }
            builder.CloseElement();
            builder.OpenElement(4, "span");
            builder.AddAttribute(5, "class", "f-uniform-cell-copy");
            builder.AddContent(6, Create(title, string.Empty, text, childContent));
            builder.CloseElement();
            return;
        }
        if (!string.IsNullOrWhiteSpace(title) || !string.IsNullOrWhiteSpace(icon))
        {
            builder.OpenElement(0, "span");
            builder.AddAttribute(1, "class", "f-uniform-cell-heading");
            if (!string.IsNullOrWhiteSpace(icon))
            {
                builder.OpenComponent<Icon>(2);
                builder.AddAttribute(3, nameof(Icon.Name), icon);
                builder.CloseComponent();
            }
            if (!string.IsNullOrWhiteSpace(title))
            {
                builder.OpenElement(4, "strong");
                builder.AddAttribute(5, "class", "f-uniform-cell-title");
                builder.AddContent(6, title);
                builder.CloseElement();
            }
            builder.CloseElement();
        }
        if (!string.IsNullOrWhiteSpace(text))
        {
            builder.OpenElement(7, "span");
            builder.AddAttribute(8, "class", "f-uniform-cell-text");
            builder.AddContent(9, text);
            builder.CloseElement();
        }
        builder.AddContent(10, childContent);
    };
}
