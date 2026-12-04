namespace DjRequests.Api.Modules.Realtime;

public sealed class DjConnectionRevalidationOptions
{
    public const string SectionName = "DjConnectionRevalidation";

    public bool Enabled { get; set; } = true;
    public int IntervalSeconds { get; set; } = 60;
}
