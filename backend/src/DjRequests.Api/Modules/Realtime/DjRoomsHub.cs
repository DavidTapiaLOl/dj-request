using System.Security.Claims;
using DjRequests.Api.Persistence;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace DjRequests.Api.Modules.Realtime;

[Authorize(Policy = "ActiveDj")]
public sealed class DjRoomsHub : Hub<IDjRoomsClient>
{
    public const string Path = "/hubs/dj-rooms";

    private readonly DjRequestsDbContext _dbContext;
    private readonly DjConnectionRegistry _connections;
    private readonly TimeProvider _timeProvider;
    private readonly IdentityOptions _identityOptions;

    public DjRoomsHub(
        DjRequestsDbContext dbContext,
        DjConnectionRegistry connections,
        TimeProvider timeProvider,
        IOptions<IdentityOptions> identityOptions)
    {
        _dbContext = dbContext;
        _connections = connections;
        _timeProvider = timeProvider;
        _identityOptions = identityOptions.Value;
    }

    public override async Task OnConnectedAsync()
    {
        var djId = GetDjId();
        var securityStamp = Context.User!.FindFirstValue(
            _identityOptions.ClaimsIdentity.SecurityStampClaimType);

        if (string.IsNullOrEmpty(securityStamp))
        {
            Context.Abort();
            return;
        }

        var expiresAt = Context.GetHttpContext()?
            .Features.Get<IAuthenticateResultFeature>()?
            .AuthenticateResult?
            .Properties?
            .ExpiresUtc;

        _connections.Register(Context.ConnectionId, djId, securityStamp, expiresAt, Context.Abort);

        // Revalidar tras registrar para cerrar la carrera si una suspensión confirmó antes de Register.
        var isCurrentActiveDj = await _dbContext.Users
            .AsNoTracking()
            .AnyAsync(dj =>
                dj.Id == djId
                && dj.Estado == "activo"
                && dj.SecurityStamp == securityStamp);

        if (!isCurrentActiveDj)
        {
            _connections.Remove(Context.ConnectionId);
            Context.Abort();
            return;
        }

        await base.OnConnectedAsync();
    }

    public override Task OnDisconnectedAsync(Exception? exception)
    {
        _connections.Remove(Context.ConnectionId);
        return base.OnDisconnectedAsync(exception);
    }

    public async Task<bool> SubscribeRoom(Guid roomId)
    {
        var djId = GetDjId();
        var securityStamp = Context.User!.FindFirstValue(
            _identityOptions.ClaimsIdentity.SecurityStampClaimType);
        if (string.IsNullOrEmpty(securityStamp))
        {
            Context.Abort();
            return false;
        }

        var now = _timeProvider.GetUtcNow();
        var canSubscribe = await _dbContext.Salas
            .AsNoTracking()
            .AnyAsync(room =>
                room.Id == roomId
                && room.DjId == djId
                && room.PurgeAt > now
                && room.Dj != null
                && room.Dj.Estado == "activo"
                && room.Dj.SecurityStamp == securityStamp);

        if (!canSubscribe)
        {
            return false;
        }

        var previousRoomId = _connections.SetRoom(Context.ConnectionId, roomId);
        if (previousRoomId.HasValue && previousRoomId.Value != roomId)
        {
            await Groups.RemoveFromGroupAsync(
                Context.ConnectionId,
                DjRoomGroups.ForRoom(previousRoomId.Value));
        }

        await Groups.AddToGroupAsync(Context.ConnectionId, DjRoomGroups.ForRoom(roomId));

        // Revalidar tras añadir al grupo para no dejar una suscripción de sala caducada o DJ suspendido.
        var stillValid = await _dbContext.Salas
            .AsNoTracking()
            .AnyAsync(room =>
                room.Id == roomId
                && room.DjId == djId
                && room.PurgeAt > _timeProvider.GetUtcNow()
                && room.Dj != null
                && room.Dj.Estado == "activo"
                && room.Dj.SecurityStamp == securityStamp);

        if (!stillValid)
        {
            _connections.SetRoom(Context.ConnectionId, null);
            await Groups.RemoveFromGroupAsync(
                Context.ConnectionId,
                DjRoomGroups.ForRoom(roomId));
            return false;
        }

        return true;
    }

    public async Task UnsubscribeRoom()
    {
        var previousRoomId = _connections.SetRoom(Context.ConnectionId, null);
        if (previousRoomId.HasValue)
        {
            await Groups.RemoveFromGroupAsync(
                Context.ConnectionId,
                DjRoomGroups.ForRoom(previousRoomId.Value));
        }
    }

    private Guid GetDjId() => Guid.Parse(
        Context.User!.FindFirstValue(ClaimTypes.NameIdentifier)!);
}
