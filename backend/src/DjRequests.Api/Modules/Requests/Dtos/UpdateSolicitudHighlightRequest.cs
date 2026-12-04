namespace DjRequests.Api.Modules.Requests.Dtos;

public sealed record UpdateSolicitudHighlightRequest(
    bool? IsHighlighted,
    long Version
);
