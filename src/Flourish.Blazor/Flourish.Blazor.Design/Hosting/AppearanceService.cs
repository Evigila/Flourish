using ArkheideSystem.Flourish.Abstract;
using ArkheideSystem.Flourish.Blazor.Abstract;

namespace ArkheideSystem.Flourish.Blazor.Hosting;

internal sealed class AppearanceService(DesignOptions options) : IAppearanceService, IThemeProvider
{
    public AppearanceState Current { get; private set; } = options.Appearance;
    public string CssClass => $"f-theme-{Current.Theme.ToString().ToLowerInvariant()}" + (options.UseAmethyst ? " f-palette-amethyst" : "");
    public string CssVariables
    {
        get
        {
            var defaults = options.UseAmethyst ? AppearancePalette.Amethyst : AppearancePalette.Default;
            var palette = AppearancePalette.Create(Current.Primary, Current.Accent, defaults);
            var colors = options.UseAmethyst ? palette.CssSeedVariables : palette.CssVariables;
            return $"{colors};--f-font:{Current.FontFamily}";
        }
    }
    public string StylesheetHref => "_content/Arkheide.Flourish.Blazor.Design/design.css";
    public event EventHandler? Changed;
    public void SetColors(string primary, string accent)
    {
        var palette = AppearancePalette.Create(primary, accent);
        var next = Current with { Primary = palette.Primary, Accent = palette.Accent };
        if (Current == next) return;
        Current = next; Changed?.Invoke(this, EventArgs.Empty);
    }
    public void SetTheme(ApplicationTheme theme)
    {
        if (!Enum.IsDefined(theme)) throw new ArgumentOutOfRangeException(nameof(theme));
        if (Current.Theme == theme) return;
        Current = Current with { Theme = theme }; Changed?.Invoke(this, EventArgs.Empty);
    }
}
