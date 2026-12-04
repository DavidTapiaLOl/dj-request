using System.Collections.Concurrent;

namespace DjRequests.Api.Modules.Realtime;

public sealed record DjConnectionSnapshot(
    string ConnectionId,
    Guid DjId,
    string SecurityStamp,
    DateTimeOffset? ExpiresAt,
    Guid? RoomId,
    long Revision);

public sealed class DjConnectionRegistry
{
    private readonly ConcurrentDictionary<string, ConnectionEntry> _connections = new();

    public void Register(
        string connectionId,
        Guid djId,
        string securityStamp,
        DateTimeOffset? expiresAt,
        Action abort)
    {
        _connections[connectionId] = new ConnectionEntry(djId, securityStamp, expiresAt, abort);
    }

    public Guid? SetRoom(string connectionId, Guid? roomId)
    {
        if (!_connections.TryGetValue(connectionId, out var entry))
        {
            return null;
        }

        lock (entry.Sync)
        {
            var previous = entry.RoomId;
            entry.RoomId = roomId;
            entry.Revision++;
            return previous;
        }
    }

    public void Remove(string connectionId) => _connections.TryRemove(connectionId, out _);

    public IReadOnlyList<DjConnectionSnapshot> Snapshot()
    {
        var snapshots = new List<DjConnectionSnapshot>(_connections.Count);
        foreach (var pair in _connections)
        {
            var entry = pair.Value;
            lock (entry.Sync)
            {
                snapshots.Add(new DjConnectionSnapshot(
                    pair.Key,
                    entry.DjId,
                    entry.SecurityStamp,
                    entry.ExpiresAt,
                    entry.RoomId,
                    entry.Revision));
            }
        }

        return snapshots;
    }

    public void DisconnectDj(Guid djId)
    {
        foreach (var entry in _connections.Values.Where(entry => entry.DjId == djId))
        {
            entry.Abort();
        }
    }

    public void DisconnectIfCurrent(DjConnectionSnapshot snapshot)
    {
        if (!_connections.TryGetValue(snapshot.ConnectionId, out var entry))
        {
            return;
        }

        lock (entry.Sync)
        {
            if (entry.Revision == snapshot.Revision)
            {
                entry.Abort();
            }
        }
    }

    private sealed class ConnectionEntry(
        Guid djId,
        string securityStamp,
        DateTimeOffset? expiresAt,
        Action abort)
    {
        public object Sync { get; } = new();
        public Guid DjId { get; } = djId;
        public string SecurityStamp { get; } = securityStamp;
        public DateTimeOffset? ExpiresAt { get; } = expiresAt;
        public Action Abort { get; } = abort;
        public Guid? RoomId { get; set; }
        public long Revision { get; set; }
    }
}
