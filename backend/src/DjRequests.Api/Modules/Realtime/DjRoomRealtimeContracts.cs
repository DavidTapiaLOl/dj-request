namespace DjRequests.Api.Modules.Realtime;

public static class RequestChangeKinds
{
    public const string Created = "created";
    public const string StateChanged = "stateChanged";
    public const string HighlightChanged = "highlightChanged";
}

public sealed record RequestChangedEvent(
    Guid RoomId,
    Guid RequestId,
    long Version,
    string Kind);

public interface IDjRoomsClient
{
    Task RequestChanged(RequestChangedEvent payload);
}

internal static class DjRoomGroups
{
    public static string ForRoom(Guid roomId) => $"dj-rooms:room:{roomId:N}";
}
