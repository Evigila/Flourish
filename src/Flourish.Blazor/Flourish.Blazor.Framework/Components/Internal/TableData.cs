using System.Globalization;

namespace ArkheideSystem.Flourish.Blazor.Components;

/// <summary>Pure local-data operations shared by both visual modes.</summary>
public static class TableData<TItem>
{
    public static IReadOnlyList<TItem> Filter(
        IReadOnlyList<TItem> items,
        IReadOnlyList<TableColumn<TItem>> columns,
        string? query,
        string? columnKey,
        CultureInfo culture) => Filter(items, columns, query, columnKey, culture, null);

    /// <summary>Requires every active column filter and at least one match in the top search's scope.</summary>
    public static IReadOnlyList<TItem> Filter(
        IReadOnlyList<TItem> items,
        IReadOnlyList<TableColumn<TItem>> columns,
        string? query,
        string? columnKey,
        CultureInfo culture,
        IReadOnlyDictionary<string, string>? columnFilters)
    {
        var text = query?.Trim();
        var hasSearch = !string.IsNullOrEmpty(text);
        if (!hasSearch && columnFilters is not { Count: > 0 }) return items;

        var filteredColumns = new List<(TableColumn<TItem> Column, string Filter, bool InSearchScope)>();
        var remainingSearchColumns = new List<TableColumn<TItem>>();
        foreach (var column in columns)
        {
            if (!column.Searchable) continue;
            var inScope = hasSearch && (string.IsNullOrEmpty(columnKey) || column.Key == columnKey);
            if (columnFilters is not null && columnFilters.TryGetValue(column.Key, out var filter)
                && !string.IsNullOrWhiteSpace(filter))
                filteredColumns.Add((column, filter.Trim(), inScope));
            else if (inScope)
                remainingSearchColumns.Add(column);
        }
        if (!hasSearch && filteredColumns.Count == 0) return items;

        var comparison = culture.CompareInfo;
        bool Contains(string value, string pattern) => comparison.IndexOf(value, pattern,
            CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace) >= 0;
        string SearchText(TItem item, TableColumn<TItem> column) => column.SearchValue?.Invoke(item) ?? Display(item, column, culture);

        bool Matches(TItem item)
        {
            // Test mandatory terms first. Reuse their cell text when the top search covers the same column.
            var searchMatched = !hasSearch;
            foreach (var (column, filter, inScope) in filteredColumns)
            {
                var value = SearchText(item, column);
                if (!Contains(value, filter)) return false;
                if (!searchMatched && inScope) searchMatched = Contains(value, text!);
            }
            if (searchMatched) return true;
            foreach (var column in remainingSearchColumns)
                if (Contains(SearchText(item, column), text!)) return true;
            return false;
        }

        var matches = new List<TItem>();
        foreach (var item in items)
            if (Matches(item)) matches.Add(item);
        return matches;
    }

    public static IReadOnlyList<TItem> Sort(
        IReadOnlyList<TItem> items,
        TableColumn<TItem>? column,
        TableSortDirection direction,
        CultureInfo culture)
    {
        if (column is null || !column.Sortable || direction == TableSortDirection.Default) return items;
        var rows = items.Select((item, index) => (Item: item, Index: index, Value: (column.SortValue ?? column.Value)(item))).ToArray();
        Array.Sort(rows, (left, right) =>
        {
            // Null is always last; reversing a single composite comparer would break that guarantee.
            var order = left.Value is null ? (right.Value is null ? 0 : 1)
                : right.Value is null ? -1
                : Math.Sign(CompareNonNull(left.Value, right.Value, culture)) * (direction == TableSortDirection.Descending ? -1 : 1);
            return order == 0 ? left.Index.CompareTo(right.Index) : order;
        });
        return rows.Select(row => row.Item).ToArray();
    }

    public static string Display(TItem item, TableColumn<TItem> column, CultureInfo culture)
    {
        if (column.Format is not null) return column.Format(item) ?? string.Empty;
        return column.Value(item) switch
        {
            null => string.Empty,
            DateTime date => date.ToString("d", culture),
            DateTimeOffset date => date.ToString("g", culture),
            DateOnly date => date.ToString("d", culture),
            IFormattable value => value.ToString(null, culture) ?? string.Empty,
            var value => value.ToString() ?? string.Empty
        };
    }

    public static int ClampPage(int page, int itemCount, int pageSize)
    {
        ArgumentOutOfRangeException.ThrowIfLessThan(pageSize, 1);
        return Math.Clamp(page, 1, Math.Max(1, (int)Math.Ceiling(itemCount / (double)pageSize)));
    }

    private static int CompareNonNull(object left, object right, CultureInfo culture)
    {
        if (IsNumber(left) && IsNumber(right))
        {
            if (left is float or double || right is float or double)
                return Convert.ToDouble(left, CultureInfo.InvariantCulture).CompareTo(Convert.ToDouble(right, CultureInfo.InvariantCulture));
            return Convert.ToDecimal(left, CultureInfo.InvariantCulture).CompareTo(Convert.ToDecimal(right, CultureInfo.InvariantCulture));
        }
        if (left is string leftText && right is string rightText)
            return culture.CompareInfo.Compare(leftText, rightText, CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace);
        if (left is DateTimeOffset leftOffset && right is DateTimeOffset rightOffset) return leftOffset.CompareTo(rightOffset);
        if (left is DateTime leftDate && right is DateTime rightDate) return leftDate.CompareTo(rightDate);
        if (left is DateOnly leftDay && right is DateOnly rightDay) return leftDay.CompareTo(rightDay);
        if (left is TimeOnly leftTime && right is TimeOnly rightTime) return leftTime.CompareTo(rightTime);
        if (left.GetType() == right.GetType() && left is IComparable comparable)
            return Math.Sign(comparable.CompareTo(right));
        return culture.CompareInfo.Compare(Convert.ToString(left, culture), Convert.ToString(right, culture),
            CompareOptions.IgnoreCase | CompareOptions.IgnoreNonSpace);
    }

    private static bool IsNumber(object value) => value is byte or sbyte or short or ushort or int or uint or long or ulong or float or double or decimal;
}
