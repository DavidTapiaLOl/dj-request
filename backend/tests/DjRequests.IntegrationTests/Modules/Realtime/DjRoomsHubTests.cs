using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DjRequests.Api.Modules.Accounts.Dtos;
using DjRequests.Api.Modules.Guests.Dtos;
using DjRequests.Api.Modules.Realtime;
using DjRequests.Api.Modules.Requests.Dtos;
using DjRequests.Api.Modules.Rooms.Dtos;
using DjRequests.IntegrationTests.Fixtures;
using Microsoft.AspNetCore.Http.Connections;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.Extensions.DependencyInjection;

namespace DjRequests.IntegrationTests.Modules.Realtime;

[Collection(IntegrationCollection.Name)]
public sealed class DjRoomsHubTests : IAsyncLifetime
{
    private const string Password = "validpassphrase123";
    private readonly PostgresFixture _postgres;
    private WebAppFactory _factory = null!;
    private HttpClient _client = null!;

    public DjRoomsHubTests(PostgresFixture postgres)
    {
        _postgres = postgres;
    }

    public async Task InitializeAsync()
    {
        _factory = new WebAppFactory(_postgres);
        await _factory.InitializeAsync();
        _client = _factory.CreateClient();
    }

    public async Task DisposeAsync()
    {
        _client.Dispose();
        await _factory.DisposeAsync();
    }

    private FakeTimeProvider FakeTime =>
        (FakeTimeProvider)_factory.Services.GetRequiredService<TimeProvider>();

    private async Task<string> RegisterAndLoginAsync(string email)
    {
        using var register = await _client.PostAsJsonAsync(
            "/api/auth/register",
            new RegisterRequest(email, Password, "DJ Realtime"));
        Assert.Equal(HttpStatusCode.Created, register.StatusCode);

        using var login = await _client.PostAsJsonAsync(
            "/api/auth/login",
            new LoginRequest(email, Password));
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var tokens = await login.Content.ReadFromJsonAsync<TokenResponse>();
        Assert.NotNull(tokens);
        return tokens.AccessToken;
    }

    private async Task<RoomResponse> CreateRoomAsync(string accessToken, string name)
    {
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/rooms")
        {
            Content = JsonContent.Create(new CreateRoomRequest(
                name,
                FakeTime.UtcNow.AddMinutes(1).ToString("O"),
                FakeTime.UtcNow.AddHours(4).ToString("O"),
                null))
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        using var response = await _client.SendAsync(request);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        return (await response.Content.ReadFromJsonAsync<RoomResponse>())!;
    }

    private HubConnection CreateConnection(string? accessToken)
    {
        return new HubConnectionBuilder()
            .WithUrl(new Uri(_factory.Server.BaseAddress, DjRoomsHub.Path), options =>
            {
                options.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
                options.Transports = HttpTransportType.LongPolling;
                if (accessToken is not null)
                {
                    options.AccessTokenProvider = () => Task.FromResult<string?>(accessToken);
                }
            })
            .Build();
    }

    [Fact]
    public async Task LongPolling_OwnerReceivesCommittedCreation_AndForeignDjDoesNot()
    {
        var ownerToken = await RegisterAndLoginAsync("owner-realtime@test.com");
        var foreignToken = await RegisterAndLoginAsync("foreign-realtime@test.com");
        var room = await CreateRoomAsync(ownerToken, "Sala realtime");
        var foreignRoom = await CreateRoomAsync(foreignToken, "Otra sala realtime");

        await using var ownerConnection = CreateConnection(ownerToken);
        await using var foreignConnection = CreateConnection(foreignToken);
        var ownerEvent = new TaskCompletionSource<RequestChangedEvent>(
            TaskCreationOptions.RunContinuationsAsynchronously);
        var foreignEventCount = 0;
        ownerConnection.On<RequestChangedEvent>("RequestChanged", payload => ownerEvent.TrySetResult(payload));
        foreignConnection.On<RequestChangedEvent>("RequestChanged", _ => Interlocked.Increment(ref foreignEventCount));

        await ownerConnection.StartAsync();
        await foreignConnection.StartAsync();
        Assert.True(await ownerConnection.InvokeAsync<bool>("SubscribeRoom", room.Id));
        Assert.False(await foreignConnection.InvokeAsync<bool>("SubscribeRoom", room.Id));
        Assert.True(await foreignConnection.InvokeAsync<bool>("SubscribeRoom", foreignRoom.Id));

        using var guestSessionResponse = await _client.PostAsJsonAsync(
            "/api/guest-sessions",
            new CreateGuestSessionRequest(room.Codigo));
        Assert.Equal(HttpStatusCode.Created, guestSessionResponse.StatusCode);
        var guestSession = await guestSessionResponse.Content.ReadFromJsonAsync<GuestSessionResponse>();
        Assert.NotNull(guestSession);

        var idempotencyKey = Guid.NewGuid();
        using var creation = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/guest/rooms/{room.Id}/requests")
        {
            Content = JsonContent.Create(new CreateSolicitudRequest(
                "Solicitud por SignalR",
                null,
                null,
                null,
                idempotencyKey))
        };
        creation.Headers.Add("X-Guest-Token", guestSession.GuestToken);
        using var creationResponse = await _client.SendAsync(creation);
        Assert.Equal(HttpStatusCode.Created, creationResponse.StatusCode);
        var created = await creationResponse.Content.ReadFromJsonAsync<GuestSolicitudResponse>();
        Assert.NotNull(created);

        var received = await ownerEvent.Task.WaitAsync(TimeSpan.FromSeconds(5));
        Assert.Equal(room.Id, received.RoomId);
        Assert.Equal(created.Id, received.RequestId);
        Assert.Equal(RequestChangeKinds.Created, received.Kind);
        Assert.Equal(created.Version, received.Version);

        await Task.Delay(250);
        Assert.Equal(0, Volatile.Read(ref foreignEventCount));
    }

    [Fact]
    public async Task AnonymousConnectionIsRejected_AndPurgedRoomCannotBeSubscribed()
    {
        await using var anonymousConnection = CreateConnection(null);
        await Assert.ThrowsAnyAsync<Exception>(() => anonymousConnection.StartAsync());

        var token = await RegisterAndLoginAsync("purged-realtime@test.com");
        var room = await CreateRoomAsync(token, "Sala purgada");
        await using (var context = await _factory.CreateDbContextAsync())
        {
            var entity = await context.Salas.FindAsync(room.Id);
            Assert.NotNull(entity);
            entity.StartsAt = FakeTime.UtcNow.AddDays(-9);
            entity.EndsAt = FakeTime.UtcNow.AddDays(-8);
            entity.PurgeAt = FakeTime.UtcNow;
            await context.SaveChangesAsync();
        }

        await using var connection = CreateConnection(token);
        await connection.StartAsync();
        Assert.False(await connection.InvokeAsync<bool>("SubscribeRoom", room.Id));
    }

    [Fact]
    public async Task BrowserQueryAccessToken_IsAcceptedOnlyOnHubRoute()
    {
        var token = await RegisterAndLoginAsync("query-token-realtime@test.com");
        using var negotiate = await _client.PostAsync(
            $"{DjRoomsHub.Path}/negotiate?negotiateVersion=1&access_token={Uri.EscapeDataString(token)}",
            content: null);
        Assert.Equal(HttpStatusCode.OK, negotiate.StatusCode);

        using var invalidToken = await _client.PostAsync(
            $"{DjRoomsHub.Path}/negotiate?negotiateVersion=1&access_token=guest-token",
            content: null);
        Assert.Equal(HttpStatusCode.Unauthorized, invalidToken.StatusCode);
    }
}
