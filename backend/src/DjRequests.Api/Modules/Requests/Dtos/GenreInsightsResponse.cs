namespace DjRequests.Api.Modules.Requests.Dtos;

public sealed record GenreInsightsResponse(
    long TotalRequests,
    long RequestsWithGenre,
    long RequestsWithoutGenre,
    IReadOnlyList<GenreInsightItem> TopGenres);

public sealed record GenreInsightItem(
    short GenreId,
    string Name,
    long RequestCount);
