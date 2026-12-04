using DjRequests.Api.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace DjRequests.Api.Modules.Realtime;

public sealed class DjConnectionRevalidationWorker : BackgroundService
{
    private readonly DjConnectionRegistry _connections;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly TimeProvider _timeProvider;
    private readonly IOptions<DjConnectionRevalidationOptions> _options;
    private readonly ILogger<DjConnectionRevalidationWorker> _logger;

    public DjConnectionRevalidationWorker(
        DjConnectionRegistry connections,
        IServiceScopeFactory scopeFactory,
        TimeProvider timeProvider,
        IOptions<DjConnectionRevalidationOptions> options,
        ILogger<DjConnectionRevalidationWorker> logger)
    {
        _connections = connections;
        _scopeFactory = scopeFactory;
        _timeProvider = timeProvider;
        _options = options;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var options = _options.Value;
        if (!options.Enabled)
        {
            return;
        }

        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                await Task.Delay(
                    TimeSpan.FromSeconds(options.IntervalSeconds),
                    _timeProvider,
                    stoppingToken);
                await RevalidateAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Fallo al revalidar conexiones SignalR de DJs.");
            }
        }
    }

    internal async Task RevalidateAsync(CancellationToken cancellationToken)
    {
        var snapshots = _connections.Snapshot();
        if (snapshots.Count == 0)
        {
            return;
        }

        using var scope = _scopeFactory.CreateScope();
        var context = scope.ServiceProvider.GetRequiredService<DjRequestsDbContext>();
        var djIds = snapshots.Select(snapshot => snapshot.DjId).Distinct().ToArray();
        var roomIds = snapshots
            .Where(snapshot => snapshot.RoomId.HasValue)
            .Select(snapshot => snapshot.RoomId!.Value)
            .Distinct()
            .ToArray();

        var djs = await context.Users
            .AsNoTracking()
            .Where(dj => djIds.Contains(dj.Id))
            .Select(dj => new { dj.Id, dj.Estado, dj.SecurityStamp })
            .ToDictionaryAsync(dj => dj.Id, cancellationToken);

        var rooms = await context.Salas
            .AsNoTracking()
            .Where(room => roomIds.Contains(room.Id))
            .Select(room => new { room.Id, room.DjId, room.PurgeAt })
            .ToDictionaryAsync(room => room.Id, cancellationToken);

        var now = _timeProvider.GetUtcNow();
        foreach (var snapshot in snapshots)
        {
            var validExpiration = !snapshot.ExpiresAt.HasValue || snapshot.ExpiresAt.Value > now;
            var validDj = djs.TryGetValue(snapshot.DjId, out var dj)
                && dj.Estado == "activo"
                && string.Equals(dj.SecurityStamp, snapshot.SecurityStamp, StringComparison.Ordinal);
            var validRoom = !snapshot.RoomId.HasValue
                || (rooms.TryGetValue(snapshot.RoomId.Value, out var room)
                    && room.DjId == snapshot.DjId
                    && room.PurgeAt > now);

            if (!validExpiration || !validDj || !validRoom)
            {
                _connections.DisconnectIfCurrent(snapshot);
            }
        }
    }
}
