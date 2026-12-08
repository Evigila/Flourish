using System.Globalization;

namespace ArkheideSystem.Flourish.Blazor.Components;

/// <summary>Presentation metadata; the caller retains business and authorization decisions.</summary>
public sealed record TableColumn<TItem>(
    string Key,
    string Header,
    Func<TItem, object?> Value,
    bool Sortable = true,
    bool Searchable = true,
    bool CanHide = true,
    Func<TItem, string?>? Format = null,
    bool DefaultVisible = true,
    TableCardField CardField = TableCardField.Detail,
    bool? CanReorder = null,
    Func<TItem, object?>? SortValue = null,
    Func<TItem, string?>? SearchValue = null,
    bool UsesTemplate = false);

/// <summary>A read-only cell and its culture-formatted text, using the shared table column contract.</summary>
public sealed record TableCellContext<TItem>(TItem Item, TableColumn<TItem> Column, string Text);

/// <summary>A record action supplied by the consumer, without built-in routes or business rules.</summary>
public sealed record RowAction<TItem>(
    string Label,
    Func<TItem, Task> OnClick,
    Func<TItem, bool>? IsAvailable = null,
    bool Destructive = false,
    bool Disabled = false);

public enum TableView { Table, Cards }

public enum TablePurpose { Registry, Pool, Worklist }
public enum TableCardField { Detail, Image, Title, Identifier, Metric }
public enum TableSearchMode { Local, Remote }

/// <summary>A presentation query; remote filtering, cancellation and authorization remain host-owned.</summary>
public sealed record TableSearchRequest(string? ColumnKey, string Value)
{
    /// <summary>Additional per-column terms combined with this search using AND.</summary>
    public IReadOnlyDictionary<string, string>? ColumnFilters { get; init; }
}

public enum TableSortDirection { Default, Descending, Ascending }

/// <summary>A controlled server-page request; the host owns fetching, authorization and accepting the resulting state.</summary>
public sealed record TableQueryRequest(int Page, int PageSize, string? SortColumnKey,
    TableSortDirection SortDirection, string? SearchColumnKey, string SearchQuery)
{
    /// <summary>Additional per-column terms to apply before sorting, counting and paging.</summary>
    public IReadOnlyDictionary<string, string>? ColumnFilters { get; init; }
}

/// <summary>Replace visible table captions without coupling the library to a product locale.</summary>
public sealed record TableText(
    string SearchBy = "Search by",
    string AllColumns = "All columns",
    string SearchContent = "Content",
    string List = "List",
    string Cards = "Cards",
    string Display = "Display",
    string Actions = "Actions",
    string Open = "Open",
    string Items = "Items",
    string Of = "of",
    string Page = "Page",
    string PreviousPage = "Previous page",
    string NextPage = "Next page",
    string Width = "Width",
    string SortDescending = "sort descending",
    string SortAscending = "sort ascending",
    string SortDefault = "restore default order",
    string ResizeHint = "Drag or use arrow keys; Shift changes 50 px; Home restores; Escape cancels.",
    string ItemsPerPage = "Quantity",
    string Total = "Total",
    string ItemRangeFormat = "{1}-{2} / {3} {4}");
