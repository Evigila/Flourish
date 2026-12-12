using ArkheideSystem.Flourish.Blazor.Abstract;
using Microsoft.AspNetCore.Components;

internal static class NavigationPageMapChecks
{
    internal static void Register(List<(string Name, Func<Task> Run)> tests)
    {
        void Test(string name, Action action) => tests.Add((name, () => { action(); return Task.CompletedTask; }));

        Test("page registration resolves an implicit detail and binds its real parent using Razor routes", () =>
        {
            var map = new NavigationPageMap()
                .AddLink("app", "Directory", "/directory/")
                .AddPage("accounts", "Accounts", "/members/", "app")
                .AddPage<Member>("member", "Member", "accounts", showInNavigation: false)
                .AddPage("keys", "", "/members/{Id:guid}/keys/{Key:int}/", "member", showInNavigation: false)
                .AddPage("new", "Create", "/members/new/", "accounts");
            const string member = "301cc519-72c6-47b0-8924-baca9a3ba410";
            var selection = map.ResolvePages($"/members/{member}/keys/12/?from=list#details");
            Require(selection.Select(page => page.Id).SequenceEqual(["app", "accounts", "member", "keys"]));
            Require(selection[2].Href == $"/members/{member}/" && selection[3].Label.Length == 0);
            Require(map.GetHref("keys", new Dictionary<string, object?> { ["Id"] = Guid.Parse(member), ["Key"] = 15 }) == $"/members/{member}/keys/15/");
            Require(map.GetChildren("accounts").Select(page => page.Id).SequenceEqual(["new"]));
            Require(map.GetNavigation()[0].ChildItems.Single().ChildItems.Single().Href == "/members/new/");
            Require(map.Resolve("/members/new/").Select(crumb => crumb.Label).SequenceEqual(["Directory", "Accounts", "Create"]));
            Require(map.Resolve("/members/bad/").Count == 0 && map.Resolve($"/members/{member}/keys/wrong/").Count == 0);
            Throws<ArgumentException>(() => map.GetHref("member"));
            Throws<ArgumentException>(() => map.GetHref("member", new Dictionary<string, object?> { ["Id"] = "invalid" }));
        });

        Test("page matching honors route precedence and distinguishes external shortcuts and siblings", () =>
        {
            var map = new NavigationPageMap()
                .AddGroup("directory", "Directory")
                .AddLink("settings", "Settings", "/settings/", "directory")
                .AddPage("organization", "Organization", "/settings/", "settings")
                .AddLink("files", "Files", "https://storage.test/files/?folder=shared", "settings", "folder")
                .AddLink("later", "Planned", "/planned/", "settings", disabled: true)
                .AddPage("slug", "Product", "/catalog/{slug}/")
                .AddPage("id", "Number", "/catalog/{id:int}/")
                .AddPage("new", "Create", "/catalog/new/");
            Require(map.GetChildren("settings")[2].Disabled);
            Require(map.GetHref("files") == "https://storage.test/files/?folder=shared");
            Require(map.Resolve("https://storage.test/files/").Count == 0 && map.Resolve("/files/").Count == 0);
            Require(map.ResolvePages("/catalog/new")[^1].Id == "new" && map.ResolvePages("/catalog/5/")[^1].Id == "id");
            Require(map.ResolvePages("/catalog/letters/")[^1].Id == "slug");
            Require(map.GetHref("slug", new Dictionary<string, object?> { ["slug"] = "São Paulo" }) == "/catalog/S%C3%A3o%20Paulo/");
            Require(map.ResolvePages("/SETTINGS/?lang=en").Select(page => page.Id).SequenceEqual(["directory", "settings", "organization"]));
            Require(map.Resolve("/settings")[0].Href.Length == 0);
            Throws<ArgumentException>(() => map.AddPage("bad", "", "/bad/", "missing"));
            Throws<ArgumentException>(() => map.AddPage("duplicate", "Duplicate", "/settings"));
            Throws<ArgumentException>(() => map.AddPage<Member>("wrong-component-route", "", routeTemplate: "/other/"));
            Throws<ArgumentException>(() => map.AddPage<MultiRoute>("ambiguous-component-route", "Alias"));
            map.AddPage<MultiRoute>("alias", "Alias", routeTemplate: "/second/");
            Require(map.ResolvePages("/second/")[^1].Id == "alias");
            map.AddPage("same-precedence", "Other", "/catalog/{another}/");
            Throws<InvalidOperationException>(() => map.ResolvePages("/catalog/ambiguous/"));
        });
    }

    private static void Require(bool success)
    {
        if (!success) throw new InvalidOperationException("Unexpected navigation page projection.");
    }

    private static void Throws<T>(Action action) where T : Exception
    {
        try { action(); }
        catch (T) { return; }
        throw new InvalidOperationException($"Expected {typeof(T).Name}.");
    }

    [Route("/members/{Id:guid}/")]
    private sealed class Member : ComponentBase { }

    [Route("/first/"), Route("/second/")]
    private sealed class MultiRoute : ComponentBase { }
}
