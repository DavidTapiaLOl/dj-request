using DjRequests.Api.Persistence;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;

namespace DjRequests.Api.Modules.Realtime;

public interface IDjRoomRequestPublisher
{
    Task PublishAsync(
        Guid roomId,
        Guid requestId,
        long version,
        string kind,
        CancellationToken cancellationToken = default);
}

public sealed class DjRoomRequestPublisher : IDjRoomRequestPublisher
{
    private readonly IHubContext<DjRoomsHub, IDjRoomsClient> _hubContext;
    private readonly DjConnectionRegistry _connections;
    private readonly IServiceScopeFactory _scopeFactory;
    private readonly TimeProvider _timeProvider;
    private readonly ILogger<DjRoomRequestPublisher> _logger;

    public DjRoomRequestPublisher(
        IHubContext<DjRoomsHub, IDjRoomsClient> hubContext,
        DjConnectionRegistry connections,
        IServiceScopeFactory scopeFactory,
        TimeProvider timeProvider,
        ILogger<DjRoomRequestPublisher> logger)
    {
        _hubContext = hubContext;
        _connections = connections;
        _scopeFactory = scopeFactory;
        _timeProvider = timeProvider;
        _logger = logger;
    }

    public async Task PublishAsync(
        Guid roomId,
        Guid requestId,
        long version,
        string kind,
        CancellationToken cancellationToken = default)
    {
        try
        {
            var snapshots = _connections.Snapshot()
                .Where(connection => connection.RoomId == roomId)
                .ToArray();
            if (snapshots.Length == 0)
            {
                return;
            }

            using var scope = _scopeFactory.CreateScope();
            var context = scope.ServiceProvider.GetRequiredService<DjRequestsDbContext>();
            var room = await context.Salas
                .AsNoTracking()
                .Where(candidate => candidate.Id == roomId)
                .Select(candidate => new
                {
                    candidate.DjId,
                    candidate.PurgeAt,
                    DjEstado = candidate.Dj!.Estado,
                    candidate.Dj.SecurityStamp
                })
                .SingleOrDefaultAsync(cancellationToken);

            var now = _timeProvider.GetUtcNow();
            var validConnectionIds = snapshots
                .Where(connection =>
                    room is not null
                    && room.PurgeAt > now
                    && room.DjId == connection.DjId
                    && room.DjEstado == "activo"
                    && string.Equals(room.SecurityStamp, connection.SecurityStamp, StringComparison.Ordinal)
                    && (!connection.ExpiresAt.HasValue || connection.ExpiresAt > now))
                .Select(connection => connection.ConnectionId)
                .ToArray();

            foreach (var invalidConnection in snapshots
                         .Where(connection => !validConnectionIds.Contains(connection.ConnectionId)))
            {
                _connections.DisconnectIfCurrent(invalidConnection);
            }

            if (validConnectionIds.Length > 0)
            {
                await _hubContext.Clients
                    .Clients(validConnectionIds)
                    .RequestChanged(new RequestChangedEvent(roomId, requestId, version, kind));
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(
                ex,
                "No se pudo publicar la invalidacion SignalR de la solicitud {RequestId}.",
                requestId);
        }
    }
}
