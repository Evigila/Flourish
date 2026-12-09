using System.Net;
using System.Reflection;
using System.Text.RegularExpressions;
using ArkheideSystem.Flourish.Blazor;
using ArkheideSystem.Flourish.Blazor.Abstract;
using ArkheideSystem.Flourish.Blazor.Components;
using Microsoft.AspNetCore.Components;
using Microsoft.AspNetCore.Components.Rendering;
using Microsoft.AspNetCore.Components.RenderTree;
using Microsoft.AspNetCore.Components.Web;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.JSInterop;

internal static class DataTableChecks
{
    internal static void Register(List<(string Name, Func<Task> Run)> tests)
    {
        tests.Add(("server table renders one authoritative page and forwards page sort and search without local transforms", async () =>
        {
            var requests = new List<TableQueryRequest>();
            var parameters = Parameters(pageSize: 2);
            parameters["Items"] = new[] { new Row("Zulu", "server first"), new Row("Alpha", "server second") };
            parameters["ServerData"] = true; parameters["CurrentPage"] = 3; parameters["TotalCount"] = 9;
            parameters["SortColumnKey"] = "name"; parameters["SortDirection"] = TableSortDirection.Ascending;
            parameters["Searchable"] = true; parameters["SearchMode"] = TableSearchMode.Remote;
            parameters["SearchColumnKey"] = "name"; parameters["SearchQuery"] = "unmatched server query";
            parameters["QueryChanged"] = EventCallback.Factory.Create<TableQueryRequest>(new object(), request => requests.Add(request));
            await WithTable(parameters, async (table, html) =>
            {
                var rendered = html();
                Require(RowCount(rendered) == 2 && rendered.IndexOf("server first", StringComparison.Ordinal) < rendered.IndexOf("server second", StringComparison.Ordinal), "A server page was filtered, sorted or paged twice.");
                Require(rendered.Contains("5-6 / Total 9", StringComparison.Ordinal), "Server total and range are not authoritative.");
                await table.ChangeAsync("data-f-page", null, "4");
                Require(requests[^1] == new TableQueryRequest(4, 2, "name", TableSortDirection.Ascending, "name", "unmatched server query"), "Page request lost its query scope.");
                Require(html().Contains("5-6 / Total 9", StringComparison.Ordinal), "A request changed accepted page state before the host supplied results.");
                await table.SortAsync("name", TableSortDirection.Default);
                Require(requests[^1].Page == 1 && requests[^1].SortColumnKey is null && requests[^1].SortDirection == TableSortDirection.Default, "Server sorting did not request a new first page.");
                await table.QueryAsync("changed");
                Require(requests[^1].Page == 1 && requests[^1].SearchQuery == "changed", "Remote search did not use the unified page request.");
                await table.ChangeAsync("data-f-page-size", null, "20");
                Require(requests[^1].Page == 1 && requests[^1].PageSize == 20, "Server page size did not reset to the first page.");
            });
        }));
        tests.Add(("server column filters are immutable request snapshots and survive accepted sorting and paging", async () =>
        {
            var requests = new List<TableQueryRequest>();
            var original = new Dictionary<string, string> { ["name"] = "Jo" };
            var parameters = Parameters(pageSize: 2);
            parameters["ServerData"] = true;
            parameters["TotalCount"] = 25;
            parameters["Searchable"] = true;
            parameters["SearchMode"] = TableSearchMode.Remote;
            parameters["SearchColumnKey"] = "name";
            parameters["SearchQuery"] = "global";
            parameters["ColumnFilters"] = original;
            parameters["Items"] = new[] { new Row("Server match A", "from host"), new Row("Server match B", "from host") };
            parameters["QueryChanged"] = EventCallback.Factory.Create<TableQueryRequest>(new object(), request => requests.Add(request));
            await WithTable(parameters, async (table, html) =>
            {
                await table.FilterAsync("detail", "west");
                var request = requests.Single();
                Require(request.Page == 1 && request.SearchQuery == "global" && request.ColumnFilters?.Count == 2
                    && request.ColumnFilters["detail"] == "west" && request.ColumnFilters["name"] == "Jo" && original.Count == 1,
                    "A new column overwrote its sibling, the global term or the accepted host state.");
                await table.ParametersAsync(new() { ["ColumnFilters"] = request.ColumnFilters });
                await table.SortAsync("detail", TableSortDirection.Ascending);
                await table.ChangeAsync("data-f-page", null, "2");
                Require(requests.TakeLast(2).All(next => next.ColumnFilters?.Count == 2 && next.SearchQuery == "global"), "Sort or paging discarded accepted column filters.");
                await table.FilterAsync("name", "");
                Require(requests[^1].ColumnFilters?.Count == 1 && requests[^1].ColumnFilters!.ContainsKey("detail")
                    && request.ColumnFilters!.Count == 2, "Removing a predicate changed an earlier request.");
                Require(RowCount(html()) == 2, "The table reapplied column predicates to host-owned results.");
            });
        }));
        tests.Add(("server table blocks new queries while loading and keeps failure state host owned", async () =>
        {
            var calls = 0;
            var parameters = Parameters(pageSize: 25);
            parameters["ServerData"] = true; parameters["TotalCount"] = 50; parameters["Loading"] = true;
            parameters["QueryChanged"] = EventCallback.Factory.Create<TableQueryRequest>(new object(), _ => calls++);
            await WithTable(parameters, async (table, html) =>
            {
                await table.ChangeAsync("data-f-page", null, "2"); await table.SortAsync("name", TableSortDirection.Descending);
                Require(calls == 0, "A loading table accepted another server query.");
                await table.ParametersAsync(new() { ["Loading"] = false, ["Error"] = "Server request failed" });
                await table.ChangeAsync("data-f-page", null, "2");
                Require(calls == 1 && html().Contains("Server request failed", StringComparison.Ordinal), "Retry erased the host error or did not dispatch.");
            });
        }));
        tests.Add(("bulk completion uses one ordinary action aligned by the library rather than a wizard grid", async () =>
        {
            var root = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../.."));
            var framework = await File.ReadAllTextAsync(Path.Combine(root, "src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/data-table.css"));
            Require(Regex.IsMatch(framework, @"\.f-data-bulk-actions\s*\{[^}]*justify-content:flex-end"), "The bulk action region does not align completion to its trailing edge.");
            var sample = await File.ReadAllTextAsync(Path.Combine(root, "src/Gallery.Flourish.Blazor/Components/Samples/Data/DataTableSample.razor"));
            var actions = Regex.Match(sample, @"<BulkEditActions>([\s\S]*?)</BulkEditActions>").Groups[1].Value;
            Require(Regex.Matches(actions, @"<Button\b").Count == 1 && !actions.Contains("UniformGrid", StringComparison.Ordinal), "The bulk example mixes completion with a wizard or an extra action.");
            Require(actions.Contains("RecordDemoIntent(); DemoBulk = false;", StringComparison.Ordinal), "Completion discarded the example's editing intent callback.");
            var parameters = Parameters(pageSize: 2);
            parameters[nameof(DataTable<Row>.BulkEditing)] = true;
            parameters[nameof(DataTable<Row>.BulkEditActions)] = (RenderFragment)(builder =>
            {
                builder.OpenComponent<Button>(0);
                builder.AddAttribute(1, nameof(Button.Text), "Concluir");
                builder.CloseComponent();
            });
            await WithTable(parameters, (_, html) =>
            {
                var region = Regex.Match(html(), @"<div class=""f-data-bulk-actions""[^>]*>([\s\S]*?)</div>").Groups[1].Value;
                Require(Regex.Matches(region, @"<button\b").Count == 1 && Regex.Replace(region, "<[^>]*>", string.Empty).Trim() == "Concluir", "The production table invented a refresh action or rewrote the completion label.");
                return Task.CompletedTask;
            });
        }));
        tests.Add(("record tables and column search export one contract with no retired API aliases", () =>
        {
            var framework = typeof(DataTable<>).Assembly;
            Require(framework.GetExportedTypes().Where(type => type.Name == "DataTable`1").SequenceEqual([typeof(DataTable<>)]), "A second table renderer remains exported.");
            Require(framework.GetExportedTypes().Where(type => type.Name == "DataSearch`1").SequenceEqual([typeof(DataSearch<>)]), "A second search renderer remains exported.");
            foreach (var name in new[] { "DataTable`1", "DataSearch`1", "DataFilter", "DataSorter", "TablePreferences" })
                Require(framework.GetType("ArkheideSystem.Flourish.Blazor.Components.Primitives." + name) is null, "A retired table/search entry remains available: " + name);
            foreach (var name in new[] { "DataColumn`1", "DataSearchRequest", "DataCellContext`1", "CardField", "TablePurpose", "SortDirection" })
                Require(typeof(TableColumn<>).Assembly.GetType("ArkheideSystem.Flourish.Blazor.Components.Primitives." + name) is null, "A retired table contract remains available: " + name);
            Require(typeof(DataTable<>).GetProperty("ShowSortControls") is null, "The deleted independent sorting controller can still be enabled.");
            return Task.CompletedTask;
        }));
        tests.Add(("record sorting is exposed only by table headers and never by independent tools", async () =>
        {
            foreach (var progressive in new[] { false, true })
            {
                var parameters = Parameters(pageSize: 2);
                parameters[nameof(DataTable<Row>.Progressive)] = progressive;
                await WithTable(parameters, (_, html) =>
                {
                    var rendered = html();
                    Require(!rendered.Contains("data-f-sort-reset", StringComparison.Ordinal), "A standalone sort tool was rendered.");
                    var header = Regex.Match(rendered, "<thead>[\\s\\S]*?</thead>").Value;
                    foreach (var key in new[] { "name", "detail" })
                    {
                        var trigger = Tags(header, "button", "data-f-column-trigger").Single(tag => Attribute(tag, "data-f-column-trigger") == key);
                        Require(!trigger.Contains("data-f-sort-key", StringComparison.Ordinal), "Opening a header must not change the sort.");
                        var commands = Tags(header, "button", "data-f-sort-key").Where(tag => Attribute(tag, "data-f-sort-key") == key);
                        Require(commands.Select(tag => Attribute(tag, "data-f-sort-direction")).Order()
                            .SequenceEqual(new[] { "ascending", "default", "descending" }), "The header did not expose its three sort commands.");
                    }
                    Require(Regex.Matches(rendered, "data-f-sort-key=").Count == 6, "A sorting entry exists outside the table header.");
                    return Task.CompletedTask;
                });
            }
        }));
        tests.Add(("display choices themselves are full-row drag and keyboard targets without a separate handle", async () =>
        {
            foreach (var view in new[] { TableView.Table, TableView.Cards })
            {
                var parameters = Parameters(pageSize: 1);
                parameters[nameof(DataTable<Row>.View)] = view;
                await WithTable(parameters, (_, html) =>
                {
                    var choices = Tags(html(), "div", "data-f-selection-key");
                    Require(choices.Count == 2 && choices.All(tag => Attribute(tag, "class") == "f-multi-select-option"), "The display drag target is not the complete item.");
                    Require(choices.All(tag => Attribute(tag, "draggable") == (view == TableView.Table ? "true" : "false")
                        && Attribute(tag, "aria-disabled") == "false"
                        && Attribute(tag, "tabindex") == (view == TableView.Table ? "0" : "-1")), "Table and Cards do not share explicit reorder availability.");
                    Require(Tags(html(), "button", "data-f-selection-key").Count == 0 && !html().Contains("f-data-reorder", StringComparison.Ordinal), "A separate reorder handle remains in the display choices.");
                    return Task.CompletedTask;
                });
            }
        }));
        tests.Add(("column filters and top search intersect before pagination and recover from an empty result", async () =>
        {
            var parameters = Parameters(pageSize: 1);
            parameters["Items"] = new[] { new Row("Alpha", "East"), new Row("Alba", "West"), new Row("Helena", "East") };
            parameters["Searchable"] = true;
            await WithTable(parameters, async (table, html) =>
            {
                await table.ChangeAsync("data-f-page", null, "3");
                await table.FilterAsync("name", "al");
                Require(html().Contains("1-1 / Total 2", StringComparison.Ordinal), "The name filter lost the first page or count.");
                await table.FilterAsync("detail", "east");
                Require(html().Contains("1-1 / Total 1", StringComparison.Ordinal) && html().Contains("title=\"Alpha\"", StringComparison.Ordinal), "Column filters did not intersect.");
                await table.QueryAsync("west");
                Require(html().Contains("0-0 / Total 0", StringComparison.Ordinal) && html().Contains("data-f-column-filter=\"detail\"", StringComparison.Ordinal), "No-match results discarded the filter used to recover.");
                await table.FilterAsync("detail", "");
                Require(RowCount(html()) == 1 && html().Contains("title=\"Alba\"", StringComparison.Ordinal), "Clearing a column erased the top query or left a stale filter.");
            });
        }));
        tests.Add(("canonical remote search forwards host query without filtering returned rows", async () =>
        {
            TableSearchRequest? changed = null;
            var parameters = Parameters(pageSize: 50);
            parameters[nameof(DataTable<Row>.Searchable)] = true;
            parameters[nameof(DataTable<Row>.SearchMode)] = TableSearchMode.Remote;
            parameters[nameof(DataTable<Row>.SearchQuery)] = "server token";
            parameters[nameof(DataTable<Row>.SearchColumnKey)] = "name";
            parameters[nameof(DataTable<Row>.SearchMaximumLength)] = 12;
            parameters[nameof(DataTable<Row>.SearchChanged)] = EventCallback.Factory.Create<TableSearchRequest>(new object(), request => changed = request);
            await WithTable(parameters, async (table, html) =>
            {
                Require(RowCount(html()) == 25, "Remote results were incorrectly filtered again in the browser component.");
                await table.QueryAsync("1234567890123456");
                Require(changed == new TableSearchRequest("name", "123456789012"), "Remote query changed column or exceeded its declared maximum.");
                Require(RowCount(html()) == 25, "The remote callback removed host-owned rows.");
            });
        }));
        tests.Add(("canonical progressive directories expose only readable SSR rows and explicit native transports", async () =>
        {
            var parameters = Parameters(pageSize: 1);
            parameters[nameof(DataTable<Row>.Progressive)] = true;
            parameters[nameof(DataTable<Row>.NativeRowOpen)] = true;
            parameters[nameof(DataTable<Row>.RowActionsContent)] = (RenderFragment<Row>)NativeMenu;
            await WithTable(parameters, (_, html) =>
            {
                Require(RowCount(html()) == 25 && Regex.Matches(html(), "data-record-open").Count == 25, "Standalone fallback discarded rows or duplicated native transports.");
                Require(html().Contains("data-f-progressive=\"true\"", StringComparison.Ordinal)
                    && html().Contains("f-data-openable", StringComparison.Ordinal), "Standalone directory did not use the canonical native controller.");
                Require(!html().Contains("data-f-values", StringComparison.Ordinal) && !html().Contains("data-f-columns", StringComparison.Ordinal), "Progressive mode serialized hidden business metadata.");
                return Task.CompletedTask;
            });
            foreach (var column in new[]
            {
                new TableColumn<Row>("name", "Name", row => row.Name, DefaultVisible: false),
                new TableColumn<Row>("name", "Name", row => row.Name, SortValue: row => row.Detail),
                new TableColumn<Row>("name", "Name", row => row.Name, SearchValue: row => row.Detail)
            })
            {
                parameters[nameof(DataTable<Row>.Columns)] = new[] { column };
                var refused = false;
                try { await WithTable(parameters, (_, _) => Task.CompletedTask); }
                catch (InvalidOperationException exception) when (exception.Message.Contains("already-visible", StringComparison.Ordinal)) { refused = true; }
                Require(refused, "Progressive directory accepted hidden defaults or independent metadata.");
            }
        }));
        tests.Add(("canonical bulk editing composes standard selectors and locks record opening while busy", async () =>
        {
            var opened = 0;
            var parameters = Parameters(pageSize: 1);
            parameters[nameof(DataTable<Row>.Items)] = new[] { new Row("One", "Detail") };
            parameters[nameof(DataTable<Row>.BulkEditing)] = true;
            parameters[nameof(DataTable<Row>.EditingBusy)] = true;
            parameters[nameof(DataTable<Row>.AllEditSelected)] = true;
            parameters[nameof(DataTable<Row>.IsSelectedForEditing)] = (Func<Row, bool>)(_ => true);
            parameters[nameof(DataTable<Row>.OnRowOpen)] = EventCallback.Factory.Create<Row>(new object(), _ => opened++);
            parameters[nameof(DataTable<Row>.BulkEditCell)] = (RenderFragment<TableColumn<Row>>)(column => builder => builder.AddContent(0, "Edit " + column.Header));
            await WithTable(parameters, async (table, html) =>
            {
                Require(Regex.Matches(html(), "class=\"f-checkbox").Count == 2 && html().Contains("f-data-bulk-row", StringComparison.Ordinal), "Bulk editing did not use real Flourish selectors and editor cells.");
                Require(!await table.CanLeavePageAsync(), "Busy bulk editing permitted page navigation.");
                await table.OpenAsync(table.Items[0]);
                Require(opened == 0 && !html().Contains("f-data-openable", StringComparison.Ordinal), "Bulk editor kept an active record-opening action.");
            });
        }));
        tests.Add(("canonical order controls preserve fixed slots and imperative widths are finite and resettable", async () =>
        {
            var parameters = Parameters(pageSize: 1);
            parameters[nameof(DataTable<Row>.Columns)] = new[]
            {
                new TableColumn<Row>("name", "Name", row => row.Name),
                new TableColumn<Row>("fixed", "Fixed", row => row.Name, CanHide: false, CanReorder: false),
                new TableColumn<Row>("detail", "Detail", row => row.Detail)
            };
            await WithTable(parameters, async (table, html) =>
            {
                await table.Display!.ApplyAsync(["detail","fixed","name"],["name","fixed","detail"]);
                Require(Tags(html(), "col", "data-f-column").Select(tag => Attribute(tag, "data-f-column")).SequenceEqual(new[] { "detail", "fixed", "name" }), "A fixed column changed slots during keyboard ordering.");
                await table.Display!.ApplyAsync(["name","fixed","detail"],["name","fixed","detail"]);
                Require(Tags(html(), "col", "data-f-column").Select(tag => Attribute(tag, "data-f-column")).SequenceEqual(new[] { "name", "fixed", "detail" }), "Dragging forwards did not reach the original target slot.");
                await table.Display!.ApplyAsync(["detail","fixed","name"],["name","fixed","detail"]);
                Require(Tags(html(), "col", "data-f-column").Select(tag => Attribute(tag, "data-f-column")).SequenceEqual(new[] { "detail", "fixed", "name" }), "Dragging backwards did not preserve the fixed slot.");
                await table.Display!.ApplyAsync(["detail","name","fixed"],["name","fixed","detail"]);
                Require(Tags(html(), "col", "data-f-column").Select(tag => Attribute(tag, "data-f-column")).SequenceEqual(new[] { "detail", "fixed", "name" }), "Dragging into a fixed column moved it.");
                await table.SetColumnWidth("name", 300000);
                Require(Regex.IsMatch(html(), "<col[^>]*data-f-column=\"name\"[^>]*style=\"width:100000px\""), "Manual width did not enforce the finite maximum.");
                Require(Tags(html(), "button", "data-f-resize").Any(tag => Attribute(tag, "data-f-resize") == "name" && Attribute(tag, "aria-valuenow") == "100000"), "The manual width and accessible resize value diverged before JavaScript enhancement.");
                await table.SetColumnWidth("name", double.NaN);
                await table.ResetColumnWidth("name");
                Require(!Regex.IsMatch(html(), "<col[^>]*data-f-column=\"name\"[^>]*style="), "Reset did not release the canonical manual width.");
                Require(Tags(html(), "button", "data-f-resize").Any(tag => Attribute(tag, "data-f-resize") == "name" && Attribute(tag, "aria-valuenow") == "72"), "Reset did not restore the accessible initial measurement boundary.");
            });
        }));
        tests.Add(("canonical Pool retains every editor while only the current page is visible", async () =>
        {
            var parameters = Parameters(pageSize: 1);
            parameters[nameof(DataTable<Row>.Purpose)] = TablePurpose.Pool;
            parameters[nameof(DataTable<Row>.Columns)] = new[] { new TableColumn<Row>("name", "Name", row => row.Name, UsesTemplate: true) };
            parameters[nameof(DataTable<Row>.CellTemplate)] = (RenderFragment<TableCellContext<Row>>)(cell => builder =>
            {
                builder.OpenElement(0, "input"); builder.AddAttribute(1, "value", cell.Item.Name); builder.AddAttribute(2, "data-editor", cell.Item.Name); builder.CloseElement();
            });
            await WithTable(parameters, async (table, html) =>
            {
                Require(RowCount(html()) == 25 && Regex.Matches(html(), "data-editor=").Count == 25, "Pool discarded off-page editor instances.");
                Require(Regex.Matches(html(), "<tr[^>]* hidden").Count == 24, "Pool did not hide exactly its off-page rows.");
                await table.ChangeAsync("data-f-page", null, "2");
                Require(RowCount(html()) == 25 && Regex.Matches(html(), "data-editor=").Count == 25, "Changing a Pool page replaced the retained editors.");
                Require(Regex.Matches(html(), @"<tr\b(?![^>]* hidden)[^>]*>(?:(?!</tr>)[\s\S])*</tr>").Any(row => row.Value.Contains("data-editor=\"Name 2\"")), "The second editor did not become visible.");
            });
        }));
        tests.Add(("canonical typed column separates display sorting search and initial visibility", async () =>
        {
            var parameters = Parameters(pageSize: 50);
            var rows = new[] { new Row("2", "search-only"), new Row("10", "other") };
            parameters[nameof(DataTable<Row>.Items)] = rows;
            parameters[nameof(DataTable<Row>.Columns)] = new[]
            {
                new TableColumn<Row>("name", "Name", row => row.Name, SortValue: row => int.Parse(row.Name), SearchValue: row => row.Detail),
                new TableColumn<Row>("detail", "Detail", row => row.Detail, DefaultVisible: false)
            };
            parameters[nameof(DataTable<Row>.Searchable)] = true;
            await WithTable(parameters, async (table, html) =>
            {
                Require(!Regex.IsMatch(html(), "<col[^>]*data-f-column=\"detail\""), "Default hidden column was rendered.");
                await table.SortAsync("name", TableSortDirection.Descending);
                Require(html().IndexOf("title=\"10\"", StringComparison.Ordinal) < html().IndexOf("title=\"2\"", StringComparison.Ordinal), "Canonical sorting used display strings instead of typed values.");
                await table.QueryAsync("search-only");
                Require(RowCount(html()) == 1 && html().Contains("title=\"2\"", StringComparison.Ordinal), "Search ignored the explicit independent search value.");
            });
        }));
        tests.Add(("canonical native GET opening uses one real standard menu link and respects unavailable rows", async () =>
        {
            var parameters = Parameters(pageSize: 1);
            parameters[nameof(DataTable<Row>.RowOpenHref)] = (Func<Row, string?>)(row => "/records/" + row.Name);
            await WithTable(parameters, (_, html) =>
            {
                Require(html().Contains("data-record-open", StringComparison.Ordinal) && html().Contains("href=\"/records/Name 1\"", StringComparison.Ordinal), "Native opening did not render a genuine link.");
                Require(html().Contains("data-f-native-open=\"true\"", StringComparison.Ordinal), "Native opening did not select the canonical synchronous controller.");
                Require(Regex.Matches(html(), "<a[^>]*data-record-open").Count == 1
                    && Regex.Matches(html(), "href=\"/records/Name 1\"").Count == 1, "Default opening was duplicated.");
                return Task.CompletedTask;
            });
            parameters[nameof(DataTable<Row>.RowOpenAvailable)] = (Func<Row, bool>)(_ => false);
            await WithTable(parameters, (_, html) =>
            {
                Require(!html().Contains("data-record-open", StringComparison.Ordinal) && !html().Contains("f-data-openable", StringComparison.Ordinal), "Unavailable native row remained interactive.");
                return Task.CompletedTask;
            });
        }));
        tests.Add(("pager places previous and next before the current page control", async () =>
        {
            await WithTable(Parameters(pageSize: 1), (_, html) =>
            {
                var pagerStart = html().IndexOf("class=\"f-data-pager\"", StringComparison.Ordinal);
                var pagerEnd = html().IndexOf("</div>", pagerStart, StringComparison.Ordinal);
                Require(pagerStart >= 0 && pagerEnd > pagerStart, "The pager was not rendered.");
                var pager = html()[pagerStart..pagerEnd];
                var previous = pager.IndexOf("aria-label=\"Previous page\"", StringComparison.Ordinal);
                var next = pager.IndexOf("aria-label=\"Next page\"", StringComparison.Ordinal);
                var current = Regex.Match(pager, @"<input\b[^>]*\bdata-f-page(?:\s|=|>)[^>]*>").Index;
                Require(previous >= 0 && previous < next && next < current, "Pager controls are not ordered previous, next, current.");
                return Task.CompletedTask;
            });
        }));
        tests.Add(("display options and sortable headers use shared component semantics", async () =>
        {
            await WithTable(Parameters(pageSize: 1), (_, html) =>
            {
                var rendered = html();
                Require(rendered.Contains("f-multi-select-panel f-dropdown-panel", StringComparison.Ordinal), "The display selector did not use the shared dropdown panel.");
                Require(rendered.Contains("f-dropdown-item is-selected", StringComparison.Ordinal), "Visible columns did not expose the shared selected state.");
                var display = Regex.Matches(rendered, @"<details\b[^>]*data-f-table-selection[\s\S]*?</details>").Single().Value;
                var displayTrigger = Regex.Match(display, @"<summary\b[^>]*>[\s\S]*?</summary>").Value;
                Require(Attribute(displayTrigger, "class").Split(' ', StringSplitOptions.RemoveEmptyEntries).Contains("f-button-secondary")
                    && displayTrigger.Contains("data-icon=\"remove_red_eye\"", StringComparison.Ordinal)
                    && Regex.IsMatch(displayTrigger, @"<span[^>]*class=""f-sr-only""[^>]*data-f-selection-label[^>]*>Display</span>")
                    && !displayTrigger.Contains("f-expansion-indicator", StringComparison.Ordinal), "Display options lost the shared icon trigger, accessible label or icon-only presentation.");
                Require(rendered.Contains("f-button-underline", StringComparison.Ordinal)
                    && rendered.Contains("f-data-sort-label", StringComparison.Ordinal)
                    && rendered.Contains("f-data-sort-text", StringComparison.Ordinal),
                    "Sortable headers did not use Underline buttons with a local label interaction boundary.");
                return Task.CompletedTask;
            });
        }));
        tests.Add(("search and the footer page-size selector use the standard SelectBox style hooks", async () =>
        {
            var parameters = Parameters();
            parameters[nameof(DataTable<Row>.Searchable)] = true;
            await WithTable(parameters, (_, html) =>
            {
                var selects = Regex.Matches(html(), @"<select\b[^>]*>").Select(match => match.Value).ToArray();
                Require(selects.Length == 2 && selects.All(tag => Attribute(tag, "class").Split(' ', StringSplitOptions.RemoveEmptyEntries).Contains("f-input")
                    && Attribute(tag, "class").Split(' ', StringSplitOptions.RemoveEmptyEntries).Contains("f-select")),
                    "Search and footer page-size selectors are not styled as standard SelectBox controls.");
                return Task.CompletedTask;
            });
        }));
        tests.Add(("default item ranges omit the item prefix and quantity labels stay concise", async () =>
        {
            foreach (var progressive in new[] { false, true })
            {
                var parameters = Parameters(pageSize: 2);
                parameters[nameof(DataTable<Row>.Progressive)] = progressive;
                await WithTable(parameters, (_, html) =>
                {
                    var rendered = WebUtility.HtmlDecode(html());
                    var count = Regex.Match(rendered, @"<div class=""f-data-count"">([\s\S]*?)</div>").Groups[1].Value;
                    Require(count == "<span>1-2 / Total 25</span>", "The default item range regained an item prefix or lost its range/total.");
                    var toolbar = rendered[..rendered.IndexOf("f-data-scroll", StringComparison.Ordinal)];
                    var footer = rendered[rendered.IndexOf("f-data-footer", StringComparison.Ordinal)..];
                    Require(toolbar.Contains("f-data-count") && toolbar.Contains("data-f-page-next") && !toolbar.Contains("data-f-page-size"),
                        "The toolbar must pair a single item range with the page controls.");
                    Require(footer.Contains("data-f-page-next") && !footer.Contains("f-data-count")
                        && Regex.Matches(footer, @"<label class=""f-data-page-size"">\s*<span>Quantity</span>").Count == 1,
                        "The footer must pair its page controls with the only page-size selector.");
                    var switches = Tags(toolbar, "button", "data-f-view");
                    Require(switches.Count == 2 && switches.All(button => Attribute(button, "aria-label").Length > 0),
                        "The icon-only view controls lost their accessible names.");
                    Require(Regex.Matches(toolbar, @"<button[^>]*data-f-view[^>]*>[\s\S]*?</button>")
                        .All(button => button.Value.Contains("<svg") && !button.Value.Contains("<span")),
                        "The view switch regained a visible caption.");
                    Require(!rendered.Contains("f-data-spacer") && rendered.Contains("f-data-sort f-button f-button-underline"),
                        "The table kept a filler column or lost the Underline header trigger.");
                    if (progressive)
                        Require(!Attribute(Tags(rendered, "div", "data-f-range-format").Single(), "data-f-range-format").Contains("{0}", StringComparison.Ordinal), "The browser pager received a prefixed default range.");
                    return Task.CompletedTask;
                });
                parameters[nameof(DataTable<Row>.Items)] = Array.Empty<Row>();
                await WithTable(parameters, (_, html) =>
                {
                    Require(WebUtility.HtmlDecode(html()).Contains("<span>0-0 / Total 0</span>", StringComparison.Ordinal), "The empty default range lost its unprefixed zero values.");
                    return Task.CompletedTask;
                });
            }
        }));
        tests.Add(("selection survives search and paging and exposes only the checked rows to a toolbar action", async () =>
        {
            IReadOnlyList<Row> selected = [];
            var parameters = Parameters(pageSize: 2);
            parameters["Searchable"] = true;
            parameters["SelectionEnabled"] = true;
            parameters["SelectionActions"] = (RenderFragment)(builder => builder.AddContent(0, "Next step"));
            parameters["SelectionChanged"] = EventCallback.Factory.Create<IReadOnlyList<Row>>(new object(), value => selected = value);
            await WithTable(parameters, async (table, html) =>
            {
                Require(html().Contains("Next step") && Tags(html(), "input", "data-f-select-row").Count == 2, "Selection or its toolbar action was hidden before editing.");
                await table.InvokeTableAsync("ToggleSelectionAsync", table.Items[0]);
                await table.ChangeAsync("data-f-page", null, "2");
                await table.InvokeTableAsync("ToggleSelectionAsync", table.Items[2]);
                await table.FilterAsync("name", "Name 25");
                await table.InvokeTableAsync("ToggleAllSelectionAsync");
                Require(selected.SequenceEqual(new[] { table.Items[0], table.Items[2], table.Items[24] }), "Filtered selection overwrote choices outside the current result.");
                await table.InvokeTableAsync("ToggleAllSelectionAsync");
                await table.FilterAsync("name", "");
                await table.InvokeTableAsync("ChangeView", TableView.Cards);
                Require(selected.SequenceEqual(new[] { table.Items[0], table.Items[2] }) && Tags(html(), "input", "data-f-select-row").Any(input => input.Contains("checked")),
                    "View changes discarded selected records.");
            });
        }));
        tests.Add(("a filtered legacy select-all never forwards a whole-list write selection", async () =>
        {
            var selected = new HashSet<Row>();
            var wholeListCalls = 0;
            var parameters = Parameters(pageSize: 2);
            var rows = (IReadOnlyList<Row>)parameters["Items"]!;
            selected.Add(rows[0]);
            parameters["Searchable"] = true;
            parameters["SelectionEnabled"] = true;
            parameters["IsSelectedForEditing"] = (Func<Row, bool>)selected.Contains;
            parameters["ToggleEditSelection"] = EventCallback.Factory.Create<Row>(new object(), row => { if (!selected.Remove(row)) selected.Add(row); });
            parameters["ToggleAllEditSelection"] = EventCallback.Factory.Create(new object(), () => wholeListCalls++);
            await WithTable(parameters, async (table, html) =>
            {
                await table.FilterAsync("name", "25");
                await table.InvokeTableAsync("ToggleAllSelectionAsync");
                Require(selected.SetEquals(new[] { rows[0], rows[24] }) && wholeListCalls == 0, "The legacy adapter expanded a filtered selection.");
                await table.InvokeTableAsync("ToggleAllSelectionAsync");
                Require(selected.SetEquals(new[] { rows[0] }), "Clearing the filtered selection cleared records outside it.");
            });
        }));
        tests.Add(("withdrawn write callbacks cannot open host editors", async () =>
        {
            var calls = 0;
            var parameters = Parameters(pageSize: 2);
            parameters["BulkEditRequested"] = EventCallback.Factory.Create(new object(), () => calls++);
            parameters["BulkEditCell"] = (RenderFragment<TableColumn<Row>>)(_ => b => b.AddContent(0, "Writable field"));
            await WithTable(parameters, async (table, html) =>
            {
                await table.ParametersAsync(new() { ["BulkEditRequested"] = default(EventCallback) });
                await table.InvokeTableAsync("BeginBulkEditAsync", new MouseEventArgs());
                Require(calls == 0 && !html().Contains("Writable field") && html().Contains("Read-only fields"), "An old editing capability survived its withdrawal.");
            });
        }));
        tests.Add(("worklists and pools show temporary selection while editing", async () =>
        {
            foreach (var purpose in new[] { TablePurpose.Worklist, TablePurpose.Pool })
            {
                var parameters = Parameters(pageSize: 2);
                parameters["Purpose"] = purpose;
                await WithTable(parameters, async (table, html) =>
                {
                    Require(Tags(html(), "input", "data-f-select-row").Count == 0 && html().Contains("Edit in grid") && html().Contains("Bulk editing"), "A browsing worklist should expose edit commands with selection hidden.");
                    await table.InvokeTableAsync("BeginBulkEditAsync", new MouseEventArgs());
                    Require(Tags(html(), "input", "data-f-select-row").Count == 25 && html().Contains("Read-only fields"), "Worklist editing lost temporary selection or offered a write without an editor.");
                    await table.InvokeTableAsync("CloseLocalEditor");
                    Require(Tags(html(), "input", "data-f-select-row").Count == 0, "Closing the editor left temporary selection visible.");
                });
            }
        }));
        tests.Add(("grid editing reuses persistent selection and restores the configured visibility on close", async () =>
        {
            foreach (var persistent in new[] { false, true })
            {
                var parameters = Parameters(pageSize: 1);
                parameters["SelectionEnabled"] = persistent;
                await WithTable(parameters, async (table, html) =>
                {
                    int RowsWithSelection() => Tags(html(), "input", "data-f-select-row").Count;
                    Require(RowsWithSelection() == (persistent ? 1 : 0), "The browsing configuration was ignored.");
                    if (persistent) await table.InvokeTableAsync("ToggleSelectionAsync", table.Items[0]);
                    await table.InvokeTableAsync("BeginGridEditAsync");
                    Require(RowsWithSelection() == 1, "Grid editing must have exactly one selection column.");
                    if (persistent)
                        Require(Tags(html(), "input", "data-f-select-row").Single().Contains("checked"), "Editing lost the existing choice.");
                    await table.InvokeTableAsync("CloseLocalEditor");
                    Require(RowsWithSelection() == (persistent ? 1 : 0), "The original selection visibility was not restored.");
                });
            }
        }));
        tests.Add(("built-in bulk and grid editors open host input slots and respect getter-only fields", async () =>
        {
            foreach (var writable in new[] { false, true })
            {
                var parameters = Parameters(pageSize: 1);
                if (writable)
                {
                    parameters["BulkEditCell"] = (RenderFragment<TableColumn<Row>>)(column => b => b.AddContent(0, "Edit selected " + column.Header));
                    parameters["GridEditCell"] = (RenderFragment<TableCellContext<Row>>)(cell => b => b.AddContent(0, "Edit cell " + cell.Text));
                }
                await WithTable(parameters, async (table, html) =>
                {
                    await table.InvokeTableAsync("BeginBulkEditAsync", new MouseEventArgs());
                    Require(html().Contains(writable ? "Edit selected Name" : "Read-only fields"), "The default bulk editor lost its input row or read-only state.");
                    await table.InvokeTableAsync("BeginGridEditAsync");
                    Require(html().Contains(writable ? "Edit cell Name 1" : "Read-only fields") && !html().Contains("Edit selected Name"), "The grid editor did not switch modes.");
                    await table.InvokeTableAsync("CloseLocalEditor");
                    Require(!html().Contains("Read-only fields") && !html().Contains("Edit cell Name 1"), "Closing left the editor active.");
                });
            }
        }));
        tests.Add(("registries always offer both edit modes and route declared commands to their host", async () =>
        {
            foreach (var capabilities in new[] { 0, 1, 2, 3 })
            foreach (var state in new[] { "ready", "bulk", "busy" })
            {
                var requested = 0;
                var parameters = Parameters(pageSize: 2);
                parameters[nameof(DataTable<Row>.Searchable)] = true;
                parameters[nameof(DataTable<Row>.SearchContent)] = (RenderFragment)(builder => builder.AddContent(0, "Host search filter"));
                if ((capabilities & 1) != 0)
                    parameters[nameof(DataTable<Row>.BulkEditRequested)] = EventCallback.Factory.Create(new object(), () => requested++);
                if ((capabilities & 2) != 0)
                    parameters[nameof(DataTable<Row>.SpreadsheetEditHref)] = "/edit-grid?scope=selected";
                parameters[nameof(DataTable<Row>.BulkEditing)] = state == "bulk";
                parameters[nameof(DataTable<Row>.EditingBusy)] = state == "busy";
                await WithTable(parameters, async (table, html) =>
                {
                    var rendered = WebUtility.HtmlDecode(html());
                    var menus = Regex.Matches(rendered, @"<details\b[^>]*data-f-native-menu[\s\S]*?</details>");
                    Require(menus.Count == 1, "The advanced editing menu must be available on ordinary registries.");
                    var advanced = menus.Count == 0 ? string.Empty : menus[0].Value;
                    var search = rendered.IndexOf("class=\"f-data-search", StringComparison.Ordinal);
                    var toolbar = rendered.IndexOf("class=\"f-data-toolbar\"", StringComparison.Ordinal);
                    var tools = rendered.IndexOf("class=\"f-data-tools\"", toolbar, StringComparison.Ordinal);
                    var view = rendered.IndexOf("class=\"f-data-view\"", tools, StringComparison.Ordinal);
                    var displayControl = rendered.IndexOf("data-f-table-selection", view, StringComparison.Ordinal);
                    var searchFilter = rendered.IndexOf("Host search filter", StringComparison.Ordinal);
                    Require(search >= 0 && searchFilter > search && searchFilter < toolbar
                        && tools < menus[0].Index && menus[0].Index < view && view < displayControl,
                        "The host filter belongs to search and advanced editing belongs immediately before the view switch.");
                    var advancedTrigger = Regex.Match(advanced, @"<summary\b[^>]*>[\s\S]*?</summary>").Value;
                    var display = Regex.Matches(rendered, @"<details\b[^>]*data-f-table-selection[\s\S]*?</details>").Single().Value;
                    var displayTrigger = Regex.Match(display, @"<summary\b[^>]*>[\s\S]*?</summary>").Value;
                    foreach (var trigger in new[] { advancedTrigger, displayTrigger }.Where(trigger => trigger.Length > 0))
                        Require(Attribute(trigger, "class").Split(' ', StringSplitOptions.RemoveEmptyEntries).Contains("f-button-secondary")
                            && Attribute(trigger, "class").Split(' ', StringSplitOptions.RemoveEmptyEntries).Contains("f-button-icon"), "Table controls do not share the secondary icon variant.");
                    Require(advancedTrigger.Contains("data-icon=\"stylus_fountain_pen\"", StringComparison.Ordinal)
                            && !advancedTrigger.Contains(">Advanced editing<", StringComparison.Ordinal), "Advanced editing did not render only the requested icon.");
                    Require(displayTrigger.Contains("data-icon=\"remove_red_eye\"", StringComparison.Ordinal)
                        && Regex.IsMatch(displayTrigger, @"<span[^>]*class=""f-sr-only""[^>]*>Display</span>")
                        && !displayTrigger.Contains("f-expansion-indicator", StringComparison.Ordinal), "Display kept a visible caption or dropdown marker instead of its accessible icon trigger.");
                    var disabled = state != "ready";
                    Require(Attribute(advancedTrigger, "aria-disabled") == disabled.ToString().ToLowerInvariant()
                            && Regex.IsMatch(Regex.Match(advanced, @"<details\b[^>]*>").Value, @"\binert(?:\s|=|>)") == disabled, "Advanced editing disabled and inert boundaries disagree.");
                    var links = Tags(advanced, "a", "role");
                    Require(links.Count == ((capabilities & 2) != 0 ? 1 : 0), "Spreadsheet capability did not preserve exactly one native link.");
                    if (links.Count != 0)
                        Require(Attribute(links[0], "href") == (state == "ready" ? "/edit-grid?scope=selected" : string.Empty), "The spreadsheet link lost its destination or remained active while editing.");
                    var bulk = table.MenuButtons.First(button => button.OnClick.HasDelegate && button.Href is null
                        && button.AdditionalAttributes?.ContainsKey("role") == true);
                    Require(advanced.Contains("Bulk editing") && advanced.Contains("Edit in grid"), "The menu must expose both modes.");
                    if (bulk is not null)
                    {
                        await (Task)typeof(Button).GetMethod("ClickAsync", BindingFlags.Instance | BindingFlags.NonPublic)!.Invoke(bulk, [new MouseEventArgs()])!;
                        Require(requested == (state == "ready" && (capabilities & 1) != 0 ? 1 : 0), "The real bulk Button callback was lost or bypassed the disabled boundary.");
                    }
                });
            }
        }));
        tests.Add(("table panels share one gap and the toolbar uses the standard control height", () =>
        {
            var root = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../.."));
            var library = Path.Combine(root, "src/Flourish.Blazor");
            var framework = File.ReadAllText(Path.Combine(library, "Flourish.Blazor.Framework/wwwroot/framework.css"));
            var design = File.ReadAllText(Path.Combine(library, "Flourish.Blazor.Design/wwwroot/data.css"));
            var search = File.ReadAllText(Path.Combine(library, "Flourish.Blazor.Framework/wwwroot/data-search.css"));
            Require(Regex.IsMatch(framework, @"\.f-data\s*\{[^}]*gap:var\(--f-data-section-gap,")
                && Regex.IsMatch(framework, @"\.f-data > \.f-data-search\s*\{\s*margin-block-end:0;\s*\}")
                && !Regex.IsMatch(design, @"\.f-data-status,\s*\.f-data-empty\s*\{[^}]*\bmargin"),
                "Empty, loading and populated tables must use the same spacing between panels.");
            Require(Regex.IsMatch(design, @"\.f-data-view,\s*\.f-data-pager\s*\{[^}]*\bblock-size:var\(--f-control-height,")
                && Regex.IsMatch(design, @"\.f-data-count\s*\{[^}]*\bmin-block-size:var\(--f-control-height,")
                && Regex.IsMatch(search, @"\.f-data-search-content\s*\{[^}]*\bmin-block-size:var\(--f-control-height,"),
                "The search and toolbar controls must share the standard height.");
            return Task.CompletedTask;
        }));
        tests.Add(("row interaction colors include semantic row headings", () =>
        {
            var root = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../.."));
            var design = File.ReadAllText(Path.Combine(root, "src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/data.css"));
            foreach (var state in new[] { "hover", "active" })
                Require(design.Contains($".f-data-table > tbody > tr.f-data-openable:{state} > :is(th, td)", StringComparison.Ordinal),
                    "An interactive row must color its heading as well as its ordinary cells.");
            return Task.CompletedTask;
        }));
        tests.Add(("shared dropdown options remain left aligned at either physical popup anchor", () =>
        {
            var rootPath = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../.."));
            var framework = ExpandMenuCss(Path.Combine(rootPath, "src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/framework.css"));
            var design = ExpandMenuCss(Path.Combine(rootPath, "src/Flourish.Blazor/Flourish.Blazor.Design/wwwroot/design.css"));
            Require(MenuItemProperty(framework, "display") == "block", "Unskinned native menu items lost their block layout.");
            var combined = framework + "\n" + design;
            Require(MenuItemProperty(combined, "display") == "flex"
                && MenuItemProperty(combined, "justify-content", ordinaryButton: true) == "center", "The Design menu or ordinary Button lost its own layout contract.");
            foreach (var css in new[] { framework, combined })
            {
                Require(MenuItemProperty(css, "justify-content") == "left"
                    && MenuItemProperty(css, "text-align") == "left", "The dropdown cascade retained ordinary Button centering or changed content alignment to follow the popup anchor.");
                foreach (var alignment in new string?[] { null, "left", "right" })
                    Require(MenuPanelTextAlignment(css, alignment) == "left", "Anchoring the popup to either physical edge must keep its contents left aligned.");
            }
            return Task.CompletedTask;
        }));
        tests.Add(("item range supports localized spacing and unframed totals for populated and empty tables", async () =>
        {
            var parameters = Parameters();
            parameters[nameof(DataTable<Row>.Text)] = new TableText(Items: "项", Total: "共", ItemRangeFormat: "{0}{1}-{2} / {3}{4}");
            await WithTable(parameters, (_, html) =>
            {
                var count = Regex.Match(WebUtility.HtmlDecode(html()), @"<div class=""f-data-count"">([\s\S]*?)</div>").Groups[1].Value;
                Require(count == "<span>项1-10 / 共25</span>", "The localized item range contained extra frames or incorrect spacing.");
                return Task.CompletedTask;
            });
            parameters[nameof(DataTable<Row>.Items)] = Array.Empty<Row>();
            await WithTable(parameters, (_, html) =>
            {
                Require(WebUtility.HtmlDecode(html()).Contains("<span>项0-0 / 共0</span>", StringComparison.Ordinal),
                    "An empty successful table lost the zero item range.");
                return Task.CompletedTask;
            });
        }));
        tests.Add(("default and custom page sizes render in the footer selector", async () =>
        {
            await WithTable(Parameters(), (_, html) =>
            {
                var rendered = html();
                var selectors = Tags(rendered, "select", "data-f-page-size");
                Require(selectors.Count == 1 && Attribute(selectors[0], "value") == "10", "The footer did not select the default page size.");
                Require(RowCount(rendered) == 10, "The default page size did not limit the first page to 10 records.");
                return Task.CompletedTask;
            });
            await WithTable(Parameters(pageSize: 1), (_, html) =>
            {
                var rendered = html();
                var selectors = Tags(rendered, "select", "data-f-page-size");
                Require(selectors.Count == 1 && Attribute(selectors[0], "value") == "1", "The footer did not select the custom page size.");
                var customOptions = Regex.Matches(rendered, @"(<option\b[^>]*>)([\s\S]*?)</option>")
                    .Count(match => Attribute(match.Groups[1].Value, "value") == "1"
                        && WebUtility.HtmlDecode(match.Groups[2].Value) == "1");
                Require(customOptions == 1, "A nonstandard consumer page size was omitted from the available choices.");
                return Task.CompletedTask;
            });
        }));
        tests.Add(("changing the footer page-size selector resets paging and raises the bind callback", async () =>
        {
            var changed = 0;
            var parameters = Parameters(pageSize: 10);
            parameters[nameof(DataTable<Row>.PageSizeChanged)] = EventCallback.Factory.Create<int>(new object(), value => changed = value);
            await WithTable(parameters, async (table, html) =>
            {
                await table.ChangeAsync("data-f-page", null, "3");
                Require(Tags(html(), "input", "data-f-page").All(tag => Attribute(tag, "value") == "3"), "The setup did not reach the last page.");
                await table.ChangeAsync("data-f-page-size", null, "20");
                var rendered = html();
                Require(changed == 20, "PageSizeChanged did not receive the selected value.");
                Require(Tags(rendered, "select", "data-f-page-size").All(tag => Attribute(tag, "value") == "20"), "Top and bottom page-size controls diverged.");
                Require(Tags(rendered, "input", "data-f-page").All(tag => Attribute(tag, "value") == "1"), "Changing page size did not reset the current page to one.");
                Require(RowCount(rendered) == 20, "Changing page size did not rebuild the visible records.");
            });
        }));
        tests.Add(("hiding the last data column transfers the uncapped marker without involving spacer or actions", async () =>
        {
            await WithTable(Parameters(pageSize: 1, withActions: true), async (table, html) =>
            {
                Require(html().Contains("data-f-column=\"detail\" data-f-last-column=\"true\"", StringComparison.Ordinal), "The initial last visible data column was not marked.");
                await table.Display!.ApplyAsync(["name","detail"],["name"]);
                var rendered = html();
                Require(rendered.Contains("data-f-column=\"name\" data-f-last-column=\"true\"", StringComparison.Ordinal), "Hiding the last column did not transfer the uncapped marker.");
                Require(!Regex.IsMatch(rendered, @"<col\b[^>]*data-f-column=""detail"""), "The hidden data column remained in the sizing colgroup.");
                Require(!rendered.Contains("f-data-spacer", StringComparison.Ordinal), "A blank spacer column was rendered.");
                Require(!rendered.Contains("class=\"f-data-actions\" data-f-last-column", StringComparison.Ordinal), "The action column was treated as a data column.");
            });
        }));
        tests.Add(("native row templates use the same ActionMenu in table and cards without a duplicate Open", async () =>
        {
            var rootPath = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../.."));
            var framework = await File.ReadAllTextAsync(Path.Combine(rootPath, "src/Flourish.Blazor/Flourish.Blazor.Framework/wwwroot/framework.css"));
            Require(framework.Contains(".f-action-menu[data-f-native-menu]:not([data-f-enhanced])[open] > .f-menu-panel { display:block; position:static; inset:auto; }", StringComparison.Ordinal),
                "An unenhanced native menu must remain in flow so the last table row or card cannot clip its actions.");
            foreach (var view in new[] { TableView.Table, TableView.Cards })
            {
                var parameters = Parameters(pageSize: 2);
                parameters[nameof(DataTable<Row>.View)] = view;
                parameters[nameof(DataTable<Row>.OnRowOpen)] = EventCallback.Factory.Create<Row>(new object(), (Row _) => { });
                parameters[nameof(DataTable<Row>.RowActionsContent)] = (RenderFragment<Row>)NativeMenu;
                await WithTable(parameters, (_, html) =>
                {
                    var rendered = html();
                    Require(Regex.Matches(rendered, "class=\"f-action-menu ").Count == 3, "The editing controller and each visible native row must use the standard ActionMenu.");
                    var nativeMenus = Regex.Matches(rendered, @"<details\b[^>]*data-f-native-menu[\s\S]*?</details>").Where(menu => menu.Value.Contains("data-record-open", StringComparison.Ordinal)).ToArray();
                    Require(nativeMenus.Length == 2 && nativeMenus.All(menu => !menu.Value.Contains("popover=", StringComparison.Ordinal)), "Static native action slots were hidden behind a JavaScript-only popover.");
                    Require(!rendered.Contains("row-action-menu", StringComparison.Ordinal), "A second menu family entered the standard table.");
                    Require(Regex.Matches(rendered, "data-record-open").Count == 2, "The declared native opening transports were lost or duplicated.");
                    Require(rendered.Contains("href=\"/native-entry/?record=1\"", StringComparison.Ordinal)
                        && rendered.Contains("method=\"post\"", StringComparison.Ordinal)
                        && rendered.Contains("action=\"/native-entry/\"", StringComparison.Ordinal)
                        && rendered.Contains("target=\"_blank\"", StringComparison.Ordinal)
                        && rendered.Contains("data-enhance=\"false\"", StringComparison.Ordinal), "Native GET / POST / new-tab attributes were changed.");
                    Require(Regex.Matches(rendered, "data-f-native-open=\"true\"").Count == 2, "Both views lost their explicit native opening markers.");
                    Require(!rendered.Contains(">Open</button>", StringComparison.Ordinal), "The native template received a duplicate automatic Open action.");
                    return Task.CompletedTask;
                });
            }
        }));
        tests.Add(("row opening availability guards generated menus, markers and callback invocation", async () =>
        {
            foreach (var view in new[] { TableView.Table, TableView.Cards })
            {
                var opened = new List<Row>();
                var parameters = Parameters(pageSize: 2);
                parameters[nameof(DataTable<Row>.View)] = view;
                parameters[nameof(DataTable<Row>.OnRowOpen)] = EventCallback.Factory.Create<Row>(opened, (Row row) => opened.Add(row));
                parameters[nameof(DataTable<Row>.RowOpenAvailable)] = (Func<Row, bool>)(row => row.Name == "Name 1");
                await WithTable(parameters, async (table, html) =>
                {
                    Require(Regex.Matches(html(), "f-data-openable").Count == 1, "Unavailable rows were marked interactive.");
                    Require(Regex.Matches(html(), ">Open</button>").Count == 1, "Unavailable rows received the generated opening action.");
                    await table.OpenAsync(new("Name 2", "Detail 2"));
                    await table.OpenAsync(new("Name 1", "Detail 1"));
                    Require(opened.Count == 1 && opened[0].Name == "Name 1", "Opening bypassed the current per-row guard.");
                });
            }
        }));
        tests.Add(("native action content alone does not invent default row opening", async () =>
        {
            var parameters = Parameters(pageSize: 1);
            parameters[nameof(DataTable<Row>.RowActionsContent)] = (RenderFragment<Row>)NativeMenu;
            await WithTable(parameters, (_, html) =>
            {
                Require(html().Contains("data-record-open", StringComparison.Ordinal), "The native menu content was lost.");
                Require(!html().Contains("f-data-openable", StringComparison.Ordinal)
                    && !html().Contains("data-f-native-open", StringComparison.Ordinal), "Content alone invented an opening callback.");
                return Task.CompletedTask;
            });
        }));
        tests.Add(("standard table rejects competing structured and native menu bindings", async () =>
        {
            var parameters = Parameters(pageSize: 1, withActions: true);
            parameters[nameof(DataTable<Row>.RowActionsContent)] = (RenderFragment<Row>)NativeMenu;
            try { await WithTable(parameters, (_, _) => Task.CompletedTask); }
            catch (InvalidOperationException exception) when (exception.Message.Contains("Actions or RowActionsContent", StringComparison.Ordinal)) { return; }
            throw new InvalidOperationException("Competing action sources were accepted or silently discarded.");
        }));
        tests.Add(("standard table restores and saves sort with the existing scoped preference service", async () =>
        {
            ITablePreferences preferences = null!;
            var parameters = Parameters(pageSize: 2);
            parameters[nameof(DataTable<Row>.PreferenceKey)] = "account.directory";
            await WithTable(parameters, async (table, html) =>
            {
                Require(Regex.IsMatch(html(), @"<th\b[^>]*data-f-column=""name""[^>]*aria-sort=""ascending"""), "The stored ascending sort was not restored.");
                await table.SortAsync("name", TableSortDirection.Default);
                Require(!preferences.TryGetSort("account.directory", out _), "Default order did not remove the stored preference.");
                await table.SortAsync("detail", TableSortDirection.Descending);
                Require(preferences.TryGetSort("account.directory", out var stored)
                    && stored.SortKey == "detail" && stored.Descending, "Sorting did not use the existing service.");
                Require(!preferences.TryGetSort("account.other", out _), "A sibling list acquired another list's preference.");
            }, provider =>
            {
                preferences = provider.GetRequiredService<ITablePreferences>();
                preferences.SetSort("account.directory", new("name", false));
            });
        }));
        tests.Add(("changing a preference key isolates sort and invalid stored columns are removed", async () =>
        {
            ITablePreferences preferences = null!;
            var parameters = Parameters(pageSize: 1);
            parameters[nameof(DataTable<Row>.PreferenceKey)] = "account.first";
            await WithTable(parameters, async (table, html) =>
            {
                Require(html().Contains("aria-sort=\"descending\"", StringComparison.Ordinal), "The first list's sort was not restored.");
                await table.ParametersAsync(new() { [nameof(DataTable<Row>.PreferenceKey)] = "account.second" });
                Require(!html().Contains("aria-sort=\"descending\"", StringComparison.Ordinal), "The second list inherited the first list's sort.");
                Require(!preferences.TryGetSort("account.second", out _), "A missing column retained a stale preference.");
                Require(preferences.TryGetSort("account.first", out _), "Changing scopes erased the first list's preference.");
            }, provider =>
            {
                preferences = provider.GetRequiredService<ITablePreferences>();
                preferences.SetSort("account.first", new("name", true));
                preferences.SetSort("account.second", new("deleted-column", true));
            });
        }));
        tests.Add(("standard ActionMenu native content keeps disabled boundaries and rejects competing Actions", async () =>
        {
            var services = new ServiceCollection();
            services.AddLogging().AddFlourishFramework();
            services.AddSingleton<IJSRuntime, NoopJsRuntime>();
            using var provider = services.BuildServiceProvider();
            using var scope = provider.CreateScope();
            await using var renderer = new HtmlRenderer(scope.ServiceProvider, provider.GetRequiredService<ILoggerFactory>());
            await renderer.Dispatcher.InvokeAsync(async () =>
            {
                var native = NativeMenu(new("Name 1", "Detail 1"));
                var output = await renderer.RenderComponentAsync<ActionMenu>(ParameterView.FromDictionary(new Dictionary<string, object?>
                {
                    [nameof(ActionMenu.ChildContent)] = native,
                    [nameof(ActionMenu.Disabled)] = true
                }));
                var rendered = output.ToHtmlString();
                Require(rendered.Contains("class=\"f-action-menu ", StringComparison.Ordinal)
                    && Regex.IsMatch(rendered, @"<details\b[^>]*\binert(?:\s|=|>)"), "The native menu bypassed the shared disabled boundary.");
                try
                {
                    await renderer.RenderComponentAsync<ActionMenu>(ParameterView.FromDictionary(new Dictionary<string, object?>
                    {
                        [nameof(ActionMenu.ChildContent)] = native,
                        [nameof(ActionMenu.Actions)] = new[] { new MenuAction("Competing", () => Task.CompletedTask) }
                    }));
                }
                catch (InvalidOperationException exception) when (exception.Message.Contains("Actions or ChildContent", StringComparison.Ordinal)) { return; }
                throw new InvalidOperationException("ActionMenu accepted two independent content contracts at once.");
            });
        }));
        tests.Add(("unframed ActionMenu renders direct accessible tiles and retains layout through native enhancement", async () =>
        {
            var menu = new ActionMenuProbe();
            var javascript = new MenuJavaScript();
            await WithMenu(menu, javascript, async output =>
            {
                Require(!menu.Unframed && menu.PanelColumns is null, "Ordinary menus no longer default to their existing panel.");
                RenderFragment tiles = builder =>
                {
                    foreach (var name in new[] { "Foundation", "Liquidity", "People" })
                    {
                        builder.OpenComponent<UniformGridButton>(0);
                        builder.AddAttribute(1, nameof(UniformGridButton.Title), name);
                        builder.AddAttribute(2, nameof(UniformGridButton.Href), "/" + name.ToLowerInvariant() + "/");
                        builder.AddAttribute(3, nameof(UniformGridButton.Variant), UniformGridVariant.Elevated);
                        builder.AddAttribute(4, "role", "menuitem");
                        builder.CloseComponent();
                    }
                };
                await menu.ParametersAsync(new()
                {
                    [nameof(ActionMenu.Label)] = "Portals",
                    [nameof(ActionMenu.TriggerVariant)] = ButtonVariant.Quiet,
                    [nameof(ActionMenu.TriggerContent)] = (RenderFragment)(builder => builder.AddContent(0, "Portals")),
                    [nameof(ActionMenu.ChildContent)] = tiles,
                    [nameof(ActionMenu.Unframed)] = true,
                    [nameof(ActionMenu.PanelColumns)] = 3
                });
                void VerifyTiles()
                {
                    var html = output();
                    Require(html.Contains("f-menu-panel-unframed f-menu-panel-columns", StringComparison.Ordinal)
                        && html.Contains("style=\"--f-menu-panel-columns:3\"", StringComparison.Ordinal), "The actual panel lost its unframed three-column contract.");
                    Require(Regex.Matches(html, "<div\\b").Count == 1 && !html.Contains("f-uniform-grid ", StringComparison.Ordinal), "Tiles acquired a wrapping grid or decorative host surface.");
                    Require(Regex.Matches(html, "<a\\b[^>]*role=\"menuitem\"").Count == 3
                        && Regex.Matches(html, "f-uniform-variant-elevated").Count == 3, "Direct tiles lost native navigation, accessible menu roles or individual elevation.");
                    var trigger = Regex.Match(html, "<summary\\b[^>]*>").Value;
                    Require(trigger.Contains("f-disclosure-button-trigger f-button f-button-quiet", StringComparison.Ordinal)
                        && !trigger.Contains("f-menu-trigger", StringComparison.Ordinal)
                        && !trigger.Contains("f-button-icon", StringComparison.Ordinal), "A text trigger inherited a fixed icon-only menu width.");
                }
                VerifyTiles();
                await menu.AfterRenderAsync();
                await menu.AfterRenderAsync();
                VerifyTiles();
                Require(output().Contains("popover=\"manual\"", StringComparison.Ordinal)
                    && javascript.Module.Calls.SequenceEqual(new[] { "attachDisclosureMenu" }), "Tile presentation replaced the native menu controller or duplicated its subscription.");
                await menu.ParametersAsync(new() { [nameof(ActionMenu.Unframed)] = false, [nameof(ActionMenu.PanelColumns)] = null });
                Require(!output().Contains("f-menu-panel-unframed", StringComparison.Ordinal)
                    && !output().Contains("f-menu-panel-columns", StringComparison.Ordinal)
                    && !output().Contains("--f-menu-panel-columns", StringComparison.Ordinal), "Resetting panel options retained a stale class or grid column value.");
            });
        }));
        tests.Add(("generated ActionMenu actions share optional unframed columns without changing command state", async () =>
        {
            var menu = new ActionMenuProbe();
            await WithMenu(menu, new MenuJavaScript(), async output =>
            {
                await menu.ParametersAsync(new()
                {
                    [nameof(ActionMenu.ChildContent)] = null,
                    [nameof(ActionMenu.Actions)] = new[] { new MenuAction("Unavailable", () => Task.CompletedTask, Disabled: true) },
                    [nameof(ActionMenu.Unframed)] = true,
                    [nameof(ActionMenu.PanelColumns)] = 2
                });
                var html = output();
                Require(!html.Contains("<details", StringComparison.Ordinal)
                    && html.Contains("f-menu-panel-unframed f-menu-panel-columns", StringComparison.Ordinal)
                    && html.Contains("--f-menu-panel-columns:2", StringComparison.Ordinal), "Generated action panels did not expose the same supported layout contract.");
                Require(Regex.IsMatch(html, "<button\\b[^>]*role=\"menuitem\"[^>]*disabled"), "Panel layout changed an unavailable command's native disabled state.");
            });
        }));
        tests.Add(("ActionMenu rejects zero and negative panel column counts", async () =>
        {
            foreach (var columns in new[] { 0, -1 })
            {
                var invalid = new ActionMenuProbe();
                await WithMenu(invalid, new MenuJavaScript(), async _ =>
                {
                    try { await invalid.ParametersAsync(new() { [nameof(ActionMenu.PanelColumns)] = columns }); }
                    catch (ArgumentOutOfRangeException exception) when (exception.ParamName == nameof(ActionMenu.PanelColumns)) { return; }
                    throw new InvalidOperationException("Nonpositive popup columns escaped validation.");
                });
            }
        }));
        tests.Add(("native ActionMenu enhances one SSR DOM and detaches its old branch before switching", async () =>
        {
            var menu = new ActionMenuProbe();
            var javascript = new MenuJavaScript();
            await WithMenu(menu, javascript, async output =>
            {
                Require(output().Contains("<details", StringComparison.Ordinal) && !output().Contains("popover=", StringComparison.Ordinal), "SSR did not keep a usable native disclosure.");
                await menu.AfterRenderAsync();
                await menu.AfterRenderAsync();
                Require(javascript.Module.Calls.SequenceEqual(new[] { "attachDisclosureMenu" }), "The native branch did not use the existing disclosure controller.");
                Require(output().Contains("popover=\"manual\"", StringComparison.Ordinal)
                    && Regex.Matches(output(), "data-record-open").Count == 1, "Enhancement duplicated native content or did not adopt the top layer.");
                Require(!output().Contains("f-dropdown-surface", StringComparison.Ordinal), "The enhanced top layer retained static details geometry, including viewport-wide min-width.");
                await menu.ParametersAsync(new()
                {
                    [nameof(ActionMenu.ChildContent)] = null,
                    [nameof(ActionMenu.Actions)] = new[] { new MenuAction("Ordinary", () => Task.CompletedTask) }
                });
                await menu.AfterRenderAsync();
                await menu.ParametersAsync(new()
                {
                    [nameof(ActionMenu.Actions)] = Array.Empty<MenuAction>(),
                    [nameof(ActionMenu.ChildContent)] = NativeMenu(new("Name 1", "Detail 1"))
                });
                await menu.AfterRenderAsync();
                Require(javascript.Module.Calls.SequenceEqual(new[] { "attachDisclosureMenu", "detachMenu", "attachMenu", "detachMenu", "attachDisclosureMenu" }),
                    "Branch switching retained an old controller or changed the ordinary menu path.");
                await menu.DisposeAsync();
                await menu.DisposeAsync();
                Require(javascript.Module.Calls.Last() == "detachMenu" && javascript.Module.DisposeCount == 1, "The attached menu was not disposed exactly once.");
            });
        }));
        tests.Add(("native ActionMenu discards a delayed browser import after disposal", async () =>
        {
            var menu = new ActionMenuProbe();
            var javascript = new MenuJavaScript(delayed: true);
            await WithMenu(menu, javascript, async _ =>
            {
                var loading = menu.AfterRenderAsync();
                await menu.DisposeAsync();
#pragma warning disable BL0016 // Completing an in-process test double does not invoke browser interop.
                javascript.CompleteImport();
#pragma warning restore BL0016
                await loading;
                Require(javascript.Module.DisposeCount == 1 && javascript.Module.Calls.Count == 0,
                    "A late module was retained or reattached after the native menu left.");
            });
        }));
        tests.Add(("native hover ActionMenu preserves one usable disclosure and native command during SSR", async () =>
        {
            var services = new ServiceCollection();
            services.AddLogging().AddFlourishFramework();
            services.AddSingleton<IJSRuntime, NoopJsRuntime>();
            using var provider = services.BuildServiceProvider();
            using var scope = provider.CreateScope();
            await using var renderer = new HtmlRenderer(scope.ServiceProvider, provider.GetRequiredService<ILoggerFactory>());
            await renderer.Dispatcher.InvokeAsync(async () =>
            {
                var output = await renderer.RenderComponentAsync<ActionMenu>(ParameterView.FromDictionary(new Dictionary<string, object?>
                {
                    [nameof(ActionMenu.ChildContent)] = NativeMenu(new("Name 1", "Detail 1")),
                    [nameof(ActionMenu.OpenOnHover)] = true
                }));
                var html = output.ToHtmlString();
                Require(Regex.Matches(html, "<details\\b").Count == 1 && Regex.Matches(html, "<summary\\b").Count == 1,
                    "Hover replaced or duplicated the SSR disclosure trigger.");
                Require(!html.Contains("popover=", StringComparison.Ordinal) && !html.Contains("data-f-enhanced", StringComparison.Ordinal),
                    "SSR hover advertised browser enhancement before the native disclosure acquired a controller.");
                Require(Regex.Matches(html, "data-record-open").Count == 1 && html.Contains("href=\"/native-entry/?record=1\"", StringComparison.Ordinal)
                    && html.Contains("target=\"_blank\"", StringComparison.Ordinal) && html.Contains("rel=\"noopener\"", StringComparison.Ordinal),
                    "Hover changed the native command transport or rendered a competing action.");
            });
        }));
    }

    private static async Task WithMenu(ActionMenuProbe menu, MenuJavaScript javascript, Func<Func<string>, Task> verify)
    {
        var services = new ServiceCollection();
        services.AddLogging().AddFlourishFramework();
        services.AddSingleton<IJSRuntime>(javascript);
        services.AddSingleton<NavigationManager>(new TestNavigation());
        services.AddSingleton<IComponentActivator>(new MenuActivator(menu));
        using var provider = services.BuildServiceProvider();
        using var scope = provider.CreateScope();
        await using var renderer = new HtmlRenderer(scope.ServiceProvider, provider.GetRequiredService<ILoggerFactory>());
        await renderer.Dispatcher.InvokeAsync(async () =>
        {
            var output = await renderer.RenderComponentAsync<ActionMenuProbe>(ParameterView.FromDictionary(new Dictionary<string, object?>
            {
                [nameof(ActionMenu.ChildContent)] = NativeMenu(new("Name 1", "Detail 1"))
            }));
            await verify(output.ToHtmlString);
        });
    }

    private static RenderFragment NativeMenu(Row row) => builder =>
    {
        var link = row.Name == "Name 1";
        builder.OpenElement(0, link ? "a" : "form");
        if (link) builder.AddAttribute(1, "href", "/native-entry/?record=1");
        else
        {
            builder.AddAttribute(2, "method", "post");
            builder.AddAttribute(3, "action", "/native-entry/");
            builder.AddAttribute(4, "data-enhance", "false");
        }
        builder.AddAttribute(5, "target", "_blank");
        builder.AddAttribute(6, "rel", "noopener");
        builder.AddAttribute(7, "data-record-open", true);
        if (!link) { builder.OpenElement(8, "button"); builder.AddAttribute(9, "type", "submit"); }
        builder.AddAttribute(10, "role", "menuitem");
        builder.AddAttribute(11, "class", "f-menu-item f-dropdown-item");
        builder.AddContent(12, "Native open");
        if (!link) builder.CloseElement();
        builder.CloseElement();
    };

    private static Dictionary<string, object?> Parameters(int? pageSize = null, bool withActions = false)
    {
        var parameters = new Dictionary<string, object?>
        {
            [nameof(DataTable<Row>.Items)] = Enumerable.Range(1, 25).Select(index => new Row($"Name {index}", $"Detail {index}")).ToArray(),
            [nameof(DataTable<Row>.Columns)] = new[]
            {
                new TableColumn<Row>("name", "Name", row => row.Name),
                new TableColumn<Row>("detail", "Detail", row => row.Detail)
            },
            [nameof(DataTable<Row>.Actions)] = withActions
                ? new[] { new RowAction<Row>("Open", _ => Task.CompletedTask) }
                : Array.Empty<RowAction<Row>>(),
            [nameof(DataTable<Row>.Searchable)] = false
        };
        if (pageSize is not null) parameters[nameof(DataTable<Row>.PageSize)] = pageSize.Value;
        return parameters;
    }

    private static async Task WithTable(Dictionary<string, object?> parameters, Func<DataTableProbe, Func<string>, Task> verify,
        Action<IServiceProvider>? prepare = null)
    {
        var activator = new CapturingActivator();
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddSingleton<NavigationManager>(new TestNavigation());
        services.AddSingleton<IJSRuntime, NoopJsRuntime>();
        services.AddSingleton<IComponentActivator>(activator);
        services.AddFlourishFramework();
        using var provider = services.BuildServiceProvider();
        using var scope = provider.CreateScope();
        prepare?.Invoke(scope.ServiceProvider);
        await using var renderer = new HtmlRenderer(scope.ServiceProvider, provider.GetRequiredService<ILoggerFactory>());
        await renderer.Dispatcher.InvokeAsync(async () =>
        {
            var output = await renderer.RenderComponentAsync<DataTableProbe>(ParameterView.FromDictionary(parameters));
            await verify(activator.Table ?? throw new InvalidOperationException("The renderer did not construct the data table."), output.ToHtmlString);
        });
    }

    private static List<string> Tags(string html, string name, string attribute) =>
        Regex.Matches(html, $@"<{name}\b[^>]*\b{Regex.Escape(attribute)}(?:\s|=|>)[^>]*>").Select(match => match.Value).ToList();

    private static string Attribute(string tag, string name)
    {
        var match = Regex.Match(tag, $"\\b{Regex.Escape(name)}=\"([^\"]*)\"");
        return match.Success ? WebUtility.HtmlDecode(match.Groups[1].Value) : string.Empty;
    }

    private static string ExpandMenuCss(string path)
    {
        var source = Regex.Replace(File.ReadAllText(path), @"/\*[\s\S]*?\*/", string.Empty);
        return Regex.Replace(source, "@import\\s+url\\(['\"]([^'\"]+)['\"]\\)\\s*;", match =>
            ExpandMenuCss(Path.GetFullPath(Path.Combine(Path.GetDirectoryName(path)!, match.Groups[1].Value))));
    }

    // Resolve only the base declarations that apply to a Button menu item. State and
    // component-specific selectors are outside this alignment regression's scope.
    private static string MenuItemProperty(string css, string property, bool ordinaryButton = false)
    {
        var winner = string.Empty;
        var specificity = -1;
        foreach (Match rule in Regex.Matches(css, @"(?<selector>[^{}]+)\{(?<body>[^{}]*)\}"))
        foreach (var selector in rule.Groups["selector"].Value.Split(',').Select(value => Regex.Replace(value.Trim(), @"\s+", " ")))
        {
            var score = selector switch
            {
                ".f-button" => 1,
                ".f-menu-item" when !ordinaryButton => 1,
                ".f-dropdown-panel .f-dropdown-item" or ".f-menu-panel .f-menu-item"
                    or ".f-menu-panel .f-dropdown-item" or ".f-menu-panel > .f-button" when !ordinaryButton => 2,
                _ => -1
            };
            if (score < specificity || score < 0) continue;
            foreach (Match declaration in Regex.Matches(rule.Groups["body"].Value, $@"(?:^|;)\s*{Regex.Escape(property)}\s*:\s*(?<value>[^;}}]+)"))
            {
                winner = declaration.Groups["value"].Value.Trim();
                specificity = score;
            }
        }
        return winner;
    }

    private static string MenuPanelTextAlignment(string css, string? alignment)
    {
        var winner = string.Empty;
        var specificity = -1;
        foreach (Match rule in Regex.Matches(css, @"(?<selector>[^{}]+)\{(?<body>[^{}]*)\}"))
        {
            var selector = Regex.Replace(rule.Groups["selector"].Value.Trim(), @"\s+", " ");
            var score = alignment == "right" && selector == ":is(.f-menu-panel,.selection-panel,.search-autocomplete-options)[data-f-popup-align=\"right\"]"
                ? 2 : selector.Split(',').Any(arm => arm.Trim() == ".f-menu-panel") ? 1 : -1;
            if (score < specificity || score < 0) continue;
            foreach (Match declaration in Regex.Matches(rule.Groups["body"].Value, @"(?:^|;)\s*text-align\s*:\s*(?<value>[^;}]+)"))
            {
                winner = declaration.Groups["value"].Value.Trim();
                specificity = score;
            }
        }
        return winner;
    }

    private static int RowCount(string html)
    {
        var body = Regex.Match(html, @"<tbody>[\s\S]*?</tbody>");
        return body.Success ? Regex.Matches(body.Value, @"<tr\b").Count : 0;
    }

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }

    private sealed record Row(string Name, string Detail);

    private sealed class CapturingActivator : IComponentActivator
    {
        internal DataTableProbe? Table { get; private set; }
        public IComponent CreateInstance(Type componentType)
        {
            var component = (IComponent)Activator.CreateInstance(componentType)!;
            if (component is DataTableProbe table) Table = table;
            if (component is MultiSelectBox display && Table is not null) Table.Display = display;
            if (component is Button button && Table is not null) Table.MenuButtons.Add(button);
            return component;
        }
    }

    private sealed class DataTableProbe : DataTable<Row>
    {
        public DataTableProbe() { }
        internal MultiSelectBox? Display { get; set; }
        internal List<Button> MenuButtons { get; } = [];

        internal async Task InvokeTableAsync(string name, params object[] arguments)
        {
            if (typeof(DataTable<Row>).GetMethod(name, BindingFlags.Instance | BindingFlags.NonPublic)!.Invoke(this, arguments) is Task task) await task;
            StateHasChanged();
        }
        internal Task OpenAsync(Row row) => (Task)typeof(DataTable<Row>).GetMethod("Open", BindingFlags.Instance | BindingFlags.NonPublic)!.Invoke(this, [row])!;
        internal async Task QueryAsync(string value)
        {
            var column = (string)typeof(DataTable<Row>).GetField("_searchColumn", BindingFlags.Instance | BindingFlags.NonPublic)!.GetValue(this)!;
            await (Task)typeof(DataTable<Row>).GetMethod("ChangeSearchAsync", BindingFlags.Instance | BindingFlags.NonPublic)!.Invoke(this, [new TableSearchRequest(column, value)])!;
            StateHasChanged();
        }
        internal async Task FilterAsync(string key, string value)
        {
            await (Task)typeof(DataTable<Row>).GetMethod("ChangeColumnFilterAsync", BindingFlags.Instance | BindingFlags.NonPublic)!.Invoke(this, [key, value])!;
            StateHasChanged();
        }
        internal Task ParametersAsync(Dictionary<string, object?> parameters) => SetParametersAsync(ParameterView.FromDictionary(parameters));

        internal async Task SortAsync(string key, TableSortDirection direction)
        {
            await (Task)typeof(DataTable<Row>).GetMethod("SetColumnSortAsync", BindingFlags.Instance | BindingFlags.NonPublic)!.Invoke(this, [Columns.Single(column => column.Key == key), direction])!;
            StateHasChanged();
        }

#pragma warning disable BL0006
        internal Task ChangeAsync(string marker, string? expected, string value)
        {
            using var builder = new RenderTreeBuilder();
            base.BuildRenderTree(builder);
            var frames = builder.GetFrames();
            for (var markerIndex = 0; markerIndex < frames.Count; markerIndex++)
            {
                var markerFrame = frames.Array[markerIndex];
                if (markerFrame.FrameType != RenderTreeFrameType.Attribute || markerFrame.AttributeName != marker) continue;
                if (expected is not null && !string.Equals(Convert.ToString(markerFrame.AttributeValue), expected, StringComparison.Ordinal)) continue;
                var elementIndex = markerIndex - 1;
                while (elementIndex >= 0 && frames.Array[elementIndex].FrameType == RenderTreeFrameType.Attribute) elementIndex--;
                if (elementIndex < 0 || frames.Array[elementIndex].FrameType != RenderTreeFrameType.Element) continue;
                var end = elementIndex + frames.Array[elementIndex].ElementSubtreeLength;
                for (var index = elementIndex + 1; index < end && frames.Array[index].FrameType == RenderTreeFrameType.Attribute; index++)
                {
                    var frame = frames.Array[index];
                    if (frame.AttributeName != "onchange") continue;
                    var args = new ChangeEventArgs { Value = value };
                    return frame.AttributeValue switch
                    {
                        EventCallback<ChangeEventArgs> callback => callback.InvokeAsync(args),
                        EventCallback callback => callback.InvokeAsync(args),
                        MulticastDelegate callback => ((IHandleEvent)this).HandleEventAsync(new EventCallbackWorkItem(callback), args),
                        _ => throw new InvalidOperationException($"The {marker} control has no invocable change callback.")
                    };
                }
            }
            throw new InvalidOperationException($"The {marker} control was not rendered.");
        }
#pragma warning restore BL0006
    }

    private sealed class NoopJsRuntime : IJSRuntime
    {
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args) => ValueTask.FromResult(default(TValue)!);
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, CancellationToken cancellationToken, object?[]? args) => ValueTask.FromResult(default(TValue)!);
    }

    private sealed class ActionMenuProbe : ActionMenu
    {
        public ActionMenuProbe() { }
        internal Task AfterRenderAsync() => base.OnAfterRenderAsync(false);
        internal Task ParametersAsync(Dictionary<string, object?> parameters) => SetParametersAsync(ParameterView.FromDictionary(parameters));
    }

    private sealed class MenuActivator(ActionMenuProbe menu) : IComponentActivator
    {
        public IComponent CreateInstance(Type componentType) => componentType == typeof(ActionMenuProbe)
            ? menu : (IComponent)Activator.CreateInstance(componentType)!;
    }

    private sealed class MenuJavaScript(bool delayed = false) : IJSRuntime
    {
        private readonly TaskCompletionSource<IJSObjectReference> import = new(TaskCreationOptions.RunContinuationsAsynchronously);
        internal MenuModule Module { get; } = new();
        internal void CompleteImport() => import.TrySetResult(Module);
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args)
        {
            if (identifier != "import") throw new InvalidOperationException($"Unexpected browser call: {identifier}");
#pragma warning disable BL0016 // In-process JS doubles expose their failures to the test runner.
            return delayed ? new ValueTask<TValue>(AwaitImport<TValue>()) : ValueTask.FromResult((TValue)(object)Module);
        }
        private async Task<TValue> AwaitImport<TValue>() => (TValue)(object)await import.Task;
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, CancellationToken cancellationToken, object?[]? args) => InvokeAsync<TValue>(identifier, args);
    }

    private sealed class MenuModule : IJSObjectReference
    {
        internal List<string> Calls { get; } = [];
        internal int DisposeCount;
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, object?[]? args)
        {
            Calls.Add(identifier);
            return ValueTask.FromResult(default(TValue)!);
        }
        public ValueTask<TValue> InvokeAsync<TValue>(string identifier, CancellationToken cancellationToken, object?[]? args) => InvokeAsync<TValue>(identifier, args);
#pragma warning restore BL0016
        public ValueTask DisposeAsync() { DisposeCount++; return ValueTask.CompletedTask; }
    }
}
