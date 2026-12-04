using DjRequests.Api.Modules.Requests.Dtos;
using DjRequests.Api.Persistence;
using Microsoft.EntityFrameworkCore;

namespace DjRequests.Api.Modules.Requests.Services;

public sealed record GenreInsightsResult(
    bool Success,
    GenreInsightsResponse? Response,
    string? ErrorCode,
    string? ErrorMessage);

public interface IGenreInsightsService
{
    Task<GenreInsightsResult> GetForDjAsync(
        Guid roomId,
        Guid djId,
        TimeProvider timeProvider,
        CancellationToken cancellationToken = default);
}

public sealed class GenreInsightsService : IGenreInsightsService
{
    private const int TopGenreCount = 4;

    private readonly DjRequestsDbContext _context;

    public GenreInsightsService(DjRequestsDbContext context)
    {
        _context = context;
    }

    public async Task<GenreInsightsResult> GetForDjAsync(
        Guid roomId,
        Guid djId,
        TimeProvider timeProvider,
        CancellationToken cancellationToken = default)
    {
        var now = timeProvider.GetUtcNow();

        // Una sola consulta agregada: la sala autorizada hace de raiz, de modo que
        // una sala inexistente, ajena o purgada no produce filas y se resuelve como 404.
        var rows = await (
            from sala in _context.Salas.AsNoTracking()
            where sala.Id == roomId && sala.DjId == djId && sala.PurgeAt > now
            join solicitud in _context.Solicitudes.AsNoTracking()
                on sala.Id equals solicitud.SalaId into solicitudes
            from solicitud in solicitudes.DefaultIfEmpty()
            join genero in _context.Generos.AsNoTracking()
                on solicitud.GeneroId equals (short?)genero.Id into generos
            from genero in generos.DefaultIfEmpty()
            group new { solicitud, genero } by new
            {
                solicitud.GeneroId,
                Nombre = genero == null ? null : genero.Nombre
            } into agrupado
            select new GenreAggregateRow
            {
                GeneroId = agrupado.Key.GeneroId,
                GeneroNombre = agrupado.Key.Nombre,
                RequestCount = agrupado.Count(x => x.solicitud != null)
            })
            .ToListAsync(cancellationToken);

        if (rows.Count == 0)
        {
            return new GenreInsightsResult(
                false,
                null,
                "RoomNotFound",
                "Sala no encontrada, ajena o caducada.");
        }

        var totalRequests = rows.Sum(r => r.RequestCount);
        var withoutGenre = rows
            .Where(r => r.GeneroId is null)
            .Sum(r => r.RequestCount);

        var topGenres = rows
            .Where(r => r.GeneroId is not null && r.RequestCount > 0)
            .OrderByDescending(r => r.RequestCount)
            .ThenBy(r => r.GeneroNombre, StringComparer.Ordinal)
            .ThenBy(r => r.GeneroId)
            .Take(TopGenreCount)
            .Select(r => new GenreInsightItem(
                r.GeneroId!.Value,
                r.GeneroNombre ?? string.Empty,
                r.RequestCount))
            .ToList();

        var response = new GenreInsightsResponse(
            totalRequests,
            totalRequests - withoutGenre,
            withoutGenre,
            topGenres);

        return new GenreInsightsResult(true, response, null, null);
    }

    private sealed class GenreAggregateRow
    {
        public short? GeneroId { get; set; }
        public string? GeneroNombre { get; set; }
        public int RequestCount { get; set; }
    }
}
