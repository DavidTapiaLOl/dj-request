namespace DjRequests.Api.Modules.Requests.Dtos;

public sealed record GuestSolicitudPageResponse(
    IReadOnlyList<GuestSolicitudResponse> Items,
    int Page,
    int PageSize,
    int TotalCount,
    bool HasMore
);
