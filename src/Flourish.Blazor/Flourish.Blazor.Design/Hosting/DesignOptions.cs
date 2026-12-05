using ArkheideSystem.Flourish.Abstract;
using ArkheideSystem.Flourish.Blazor.Abstract;

namespace ArkheideSystem.Flourish.Blazor.Hosting;

internal sealed record DesignOptions(AppearanceState Appearance, bool UseAmethyst);

internal sealed class AppearanceBuilder : IAppearanceBuilder
{
    private bool completed;
    private bool useAmethyst;
    private AppearanceState appearance = new(AppearancePalette.DefaultPrimary, AppearancePalette.DefaultAccent, "'Google Sans Flex','Noto Sans','Noto Sans SC',sans-serif", ApplicationTheme.Light);

    private void Check()
    {
        if (completed) throw new InvalidOperationException("Appearance configuration has already been completed.");
    }

    internal DesignOptions Complete()
    {
        Check();
        completed = true;
        return new(appearance, useAmethyst);
    }

    internal void SetAmethyst()
    {
        Check();
        useAmethyst = true;
        appearance = appearance with { Primary = AppearancePalette.Amethyst.Primary, Accent = AppearancePalette.Amethyst.Accent };
    }

    public IAppearanceBuilder SetColors(string primary, string accent)
    {
        Check();
        var palette = AppearancePalette.Create(primary, accent);
        appearance = appearance with { Primary = palette.Primary, Accent = palette.Accent };
        return this;
    }

    public IAppearanceBuilder SetTheme(ApplicationTheme theme)
    {
        Check();
        if (!Enum.IsDefined(theme)) throw new ArgumentOutOfRangeException(nameof(theme));
        appearance = appearance with { Theme = theme };
        return this;
    }

    public IAppearanceBuilder SetFont(string fontFamily)
    {
        Check();
        ArgumentException.ThrowIfNullOrWhiteSpace(fontFamily);
        if (fontFamily.IndexOfAny([';', '{', '}', '<', '>', '\r', '\n']) >= 0)
            throw new ArgumentException("Use a CSS font family list, not a CSS declaration.", nameof(fontFamily));
        appearance = appearance with { FontFamily = fontFamily };
        return this;
    }
}
