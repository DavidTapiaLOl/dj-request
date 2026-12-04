using System.Security.Claims;
using DjRequests.Api.Modules.Common;
using DjRequests.Api.Modules.Requests.Dtos;
using DjRequests.Api.Modules.Requests.Services;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace DjRequests.Api.Modules.Requests.Endpoints;

public static class GenreInsightsEndpoints
{
    public static void MapGenreInsightsEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/rooms/{roomId:guid}/genre-insights", GetAsync)
            .WithTags("Requests")
            .RequireAuthorization("ActiveDj")
            .WithNoStore()
            .WithName("GetRoomGenreInsights")
            .Produces<GenreInsightsResponse>(StatusCodes.Status200OK)
            .Produces<ProblemDetails>(StatusCodes.Status401Unauthorized)
            .Produces<ProblemDetails>(StatusCodes.Status403Forbidden)
            .Produces<ProblemDetails>(StatusCodes.Status404NotFound);
    }

    private static Guid GetDjId(ClaimsPrincipal user)
    {
        var userId = user.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return Guid.Parse(userId!);
    }

    private static async Task<IResult> GetAsync(
        Guid roomId,
        ClaimsPrincipal user,
        IGenreInsightsService genreInsightsService,
        TimeProvider timeProvider,
        CancellationToken cancellationToken)
    {
        var djId = GetDjId(user);
        var result = await genreInsightsService.GetForDjAsync(
            roomId,
            djId,
            timeProvider,
            cancellationToken);

        if (!result.Success || result.Response is null)
        {
            return Results.Problem(
                detail: result.ErrorMessage,
                statusCode: StatusCodes.Status404NotFound,
                title: "Sala no encontrada",
                type: "https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.5");
        }

        return Results.Ok(result.Response);
    }
}
