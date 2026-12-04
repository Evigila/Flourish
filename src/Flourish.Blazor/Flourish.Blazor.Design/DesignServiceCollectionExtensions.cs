using ArkheideSystem.Flourish.Blazor.Abstract;
using ArkheideSystem.Flourish.Blazor.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Configuration;
using ArkheideSystem.Flourish.Abstract;

namespace ArkheideSystem.Flourish.Blazor;

/// <summary>Explicitly registers the optional design configuration and per-user appearance state.</summary>
public static class DesignServiceCollectionExtensions
{
    /// <summary>Uses the framework appearance defaults, with explicit configuration applied last.</summary>
    public static IServiceCollection AddFlourishDesign(this IServiceCollection services, IConfiguration configuration,
        Action<IAppearanceBuilder>? configure = null)
    {
        ArgumentNullException.ThrowIfNull(configuration);
        return RegisterDesign(services, appearance =>
        {
            var section = configuration.GetSection("Flourish:Appearance");
            var useAmethyst = string.Equals(section["Palette"], "Amethyst", StringComparison.OrdinalIgnoreCase);
            if (useAmethyst)
                appearance.SetAmethyst();
            else if (section["Palette"] is { Length: > 0 } preset)
                throw new ArgumentException($"Unknown Flourish appearance palette '{preset}'.", nameof(configuration));
            if (section["Primary"] is not null || section["Accent"] is not null)
            {
                var defaults = useAmethyst ? AppearancePalette.Amethyst : AppearancePalette.Default;
                appearance.SetColors(section["Primary"] ?? defaults.Primary, section["Accent"] ?? defaults.Accent);
            }
            if (section["Theme"] is not null)
                appearance.SetTheme(section.GetValue<ApplicationTheme>("Theme"));
            if (section["FontFamily"] is { } font) appearance.SetFont(font);
            configure?.Invoke(appearance);
        });
    }

    public static IServiceCollection AddFlourishDesign(this IServiceCollection services, Action<IAppearanceBuilder>? configure = null) =>
        RegisterDesign(services, appearance => configure?.Invoke(appearance));

    private static IServiceCollection RegisterDesign(IServiceCollection services, Action<AppearanceBuilder> configure)
    {
        ArgumentNullException.ThrowIfNull(services);
        if (services.Any(service => service.ServiceType == typeof(DesignOptions)))
            throw new InvalidOperationException("AddFlourishDesign can only be configured once per host.");
        var builder = new AppearanceBuilder();
        configure(builder);
        services.AddSingleton(builder.Complete());
        services.AddScoped<AppearanceService>();
        services.AddScoped<IAppearanceService>(provider => provider.GetRequiredService<AppearanceService>());
        services.AddScoped<IThemeProvider>(provider => provider.GetRequiredService<AppearanceService>());
        return services;
    }
}
