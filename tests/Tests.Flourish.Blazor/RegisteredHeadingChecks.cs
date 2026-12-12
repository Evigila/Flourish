using ArkheideSystem.Flourish.Blazor.Abstract;
using ArkheideSystem.Flourish.Blazor.Components;
using Microsoft.AspNetCore.Components;

internal static class RegisteredHeadingChecks
{
    internal static void Register(List<(string Name, Func<Task> Run)> tests)
    {
        tests.Add(("registered page headings reject a sibling that shares its group's landing URL", async () =>
        {
            var html = await Render(new("Settings", "/organization/"), null, "Organization", "/organization/");
            if (html.Contains("f-parent-link") || !html.Contains("aria-current=\"page\""))
                throw new InvalidOperationException("A sibling destination was promoted to a heading return link.");
        }));
        tests.Add(("registered detail headings link to their parent and retain its company filter", async () =>
        {
            var parent = new BreadcrumbItem("Orders", "/orders/");
            var contextual = await Render(parent, parent, "Record", "/orders/?companyId=7");
            var generated = await Render(parent, parent, null, null);
            if (!contextual.Contains("href=\"/orders/?companyId=7\"") || !generated.Contains("f-parent-link"))
                throw new InvalidOperationException("The registered return was lost.");
            var scoped = parent with { Href = "/orders/?companyId=7" };
            var issuer = await Render(scoped, scoped, "Orders", "/orders/?issuerId=6&companyId=7");
            var otherCompany = await Render(scoped, scoped, "Orders", "/orders/?companyId=9");
            if (!issuer.Contains("issuerId=6") || otherCompany.Contains("companyId=9"))
                throw new InvalidOperationException("The return must preserve the parent scope and compatible filters.");
        }));
    }

    private static async Task<string> Render(BreadcrumbItem ancestor, BreadcrumbItem? registered, string? label, string? href)
    {
        await using var fixture = new DialogFixture();
        RenderFragment heading = builder =>
        {
            builder.OpenComponent<PageHeading>(0);
            builder.AddAttribute(1, nameof(PageHeading.Title), "Detail");
            builder.AddAttribute(2, nameof(PageHeading.ParentLabel), label);
            builder.AddAttribute(3, nameof(PageHeading.ParentHref), href);
            builder.CloseComponent();
        };
        RenderFragment parent = builder =>
        {
            builder.OpenComponent<CascadingValue<BreadcrumbItem?>>(0);
            builder.AddAttribute(1, "Name", "PageNavigationParent");
            builder.AddAttribute(2, "Value", registered);
            builder.AddAttribute(3, "ChildContent", heading);
            builder.CloseComponent();
        };
        var result = await fixture.Render<CascadingValue<(IReadOnlyList<BreadcrumbItem>?, string?)>>(new()
        {
            ["Name"] = "PageHeadingTrail",
            ["Value"] = ((IReadOnlyList<BreadcrumbItem>?)new[] { ancestor }, (string?)null),
            ["ChildContent"] = parent
        });
        return await fixture.Read(result);
    }
}
