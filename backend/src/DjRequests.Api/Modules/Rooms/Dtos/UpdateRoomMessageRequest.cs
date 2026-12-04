using System.Text.Json;

namespace DjRequests.Api.Modules.Rooms.Dtos;

public sealed record UpdateRoomMessageRequest(
    JsonElement Message,
    long Version
);
