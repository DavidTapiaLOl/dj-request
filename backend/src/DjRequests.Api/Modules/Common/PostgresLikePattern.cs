namespace DjRequests.Api.Modules.Common;

public static class PostgresLikePattern
{
    public const string EscapeCharacter = "\\";

    public static string ContainsLiteral(string value)
    {
        var escaped = value
            .Replace("\\", "\\\\", StringComparison.Ordinal)
            .Replace("%", "\\%", StringComparison.Ordinal)
            .Replace("_", "\\_", StringComparison.Ordinal);

        return $"%{escaped}%";
    }
}
