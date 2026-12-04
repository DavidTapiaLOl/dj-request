namespace DjRequests.Api.Modules.Profiles.Options;

public sealed class SupabaseStorageOptions
{
    public const string SectionName = "Supabase";

    public string Url { get; set; } = string.Empty;

    public string ServiceRoleKey { get; set; } = string.Empty;

    public string StorageBucket { get; set; } = "profile-photos";

    public int TimeoutSeconds { get; set; } = 30;
}
