using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using DjRequests.Api.Entities;
using DjRequests.Api.Modules.Accounts.Dtos;
using DjRequests.Api.Modules.Requests.Dtos;
using DjRequests.Api.Modules.Rooms.Dtos;
using DjRequests.Api.Persistence;
using DjRequests.IntegrationTests.Fixtures;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace DjRequests.IntegrationTests.Modules.Requests;

[Collection(IntegrationCollection.Name)]
public class GenreInsightsEndpointsTests : IAsyncLifetime
{
    private const string Password = "validpassphrase123";
    private readonly PostgresFixture _postgres;
    private WebAppFactory _factory = null!;
    private HttpClient _client = null!;

    public GenreInsightsEndpointsTests(PostgresFixture postgres)
    {
        _postgres = postgres;
    }

    public async Task InitializeAsync()
    {
        _factory = new WebAppFactory(_postgres);
        await _factory.InitializeAsync();
    }

    public async Task DisposeAsync()
    {
        _client?.Dispose();
        await _factory.DisposeAsync();
    }

    private HttpClient Client
    {
        get
        {
            if (_client == null)
            {
                _client = _factory.CreateClient();
                _client.DefaultRequestHeaders.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
            }
            return _client;
        }
    }

    private FakeTimeProvider FakeTime => (FakeTimeProvider)_factory.Services.GetRequiredService<TimeProvider>();

    private static string FormatIso(DateTimeOffset value) => value.ToString("O");

    private static void AssertNoStore(HttpResponseMessage response)
    {
        Assert.True(response.Headers.CacheControl?.NoStore, "Falta Cache-Control: no-store.");
    }

    private async Task RegisterAndLoginAsync(HttpClient client, string email = "dj@test.com")
    {
        var registerResponse = await client.PostAsJsonAsync("/api/auth/register",
            new RegisterRequest(email, Password, "DJ Test"));
        Assert.Equal(HttpStatusCode.Created, registerResponse.StatusCode);

        await LoginAsync(client, email);
    }

    private async Task LoginAsync(HttpClient client, string email = "dj@test.com")
    {
        var loginResponse = await client.PostAsJsonAsync("/api/auth/login",
            new LoginRequest(email, Password));
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);

        var tokens = await loginResponse.Content.ReadFromJsonAsync<TokenResponse>();
        Assert.NotNull(tokens);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens.AccessToken);
    }

    private async Task<RoomResponse> CreateRoomAsync(HttpClient client)
    {
        var now = FakeTime.UtcNow;
        var request = new CreateRoomRequest(
            "Sala Test",
            FormatIso(now.AddHours(1)),
            FormatIso(now.AddHours(4)),
            null);

        var response = await client.PostAsJsonAsync("/api/rooms", request);
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        var room = await response.Content.ReadFromJsonAsync<RoomResponse>();
        Assert.NotNull(room);
        return room;
    }

    private async Task<(Guid RoomId, Guid DjId)> CreateRoomAndGetIdsAsync()
    {
        await RegisterAndLoginAsync(Client);
        var room = await CreateRoomAsync(Client);
        return (room.Id, room.DjId);
    }

    private static async Task<Guid> SeedSessionAsync(WebAppFactory factory, Guid salaId, DateTimeOffset now, DateTimeOffset expiresAt)
    {
        var id = Guid.NewGuid();
        await using var db = await factory.CreateDbContextAsync();
        db.SesionesInvitado.Add(new SesionInvitado
        {
            Id = id,
            SalaId = salaId,
            TokenHash = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant(),
            CreatedAt = now,
            ExpiresAt = expiresAt,
            RevokedAt = null,
            UltimoEnvioAt = null
        });
        await db.SaveChangesAsync();
        return id;
    }

    private static async Task SeedSolicitudesAsync(
        WebAppFactory factory,
        Guid salaId,
        Guid sesionId,
        IEnumerable<(short? GeneroId, string Estado, string Nombre)> solicitudes,
        DateTimeOffset now)
    {
        await using var db = await factory.CreateDbContextAsync();
        var index = 0;
        foreach (var item in solicitudes)
        {
            index++;
            db.Solicitudes.Add(new Solicitud
            {
                Id = Guid.NewGuid(),
                SalaId = salaId,
                SesionId = sesionId,
                Nombre = $"{item.Nombre} {index}",
                GeneroId = item.GeneroId,
                Estado = item.Estado,
                IdempotencyKey = Guid.NewGuid(),
                Version = 1,
                CreatedAt = now.AddSeconds(-index),
                UpdatedAt = now.AddSeconds(-index)
            });
        }
        await db.SaveChangesAsync();
    }

    private static IEnumerable<(short? GeneroId, string Estado, string Nombre)> Repeat(
        short? generoId,
        string estado,
        int count,
        string nombre)
    {
        return Enumerable.Range(0, count).Select(_ => (generoId, estado, nombre));
    }

    private static async Task SeedPlaylistsAsync(
        WebAppFactory factory,
        Guid salaId,
        Guid sesionId,
        int count,
        DateTimeOffset now)
    {
        await using var db = await factory.CreateDbContextAsync();
        for (var i = 0; i < count; i++)
        {
            db.PlaylistsCompartidas.Add(new PlaylistCompartida
            {
                Id = Guid.NewGuid(),
                SalaId = salaId,
                SesionId = sesionId,
                Nombre = $"Playlist {i}",
                Enlace = "https://example.com/playlist",
                IdempotencyKey = Guid.NewGuid(),
                CreatedAt = now.AddMinutes(-i)
            });
        }
        await db.SaveChangesAsync();
    }

    private static HttpRequestMessage DjGetInsights(Guid roomId)
    {
        return new HttpRequestMessage(HttpMethod.Get, $"/api/rooms/{roomId}/genre-insights");
    }

    private async Task<GenreInsightsResponse> GetInsightsAsync(Guid roomId)
    {
        var response = await Client.SendAsync(DjGetInsights(roomId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        AssertNoStore(response);
        var insights = await response.Content.ReadFromJsonAsync<GenreInsightsResponse>();
        Assert.NotNull(insights);
        return insights;
    }

    [Fact]
    public async Task Get_ValidRoom_AggregatesAllStatusesByGenre()
    {
        var (roomId, _) = await CreateRoomAndGetIdsAsync();
        var sessionId = await SeedSessionAsync(_factory, roomId, FakeTime.UtcNow, FakeTime.UtcNow.AddHours(4));

        var states = new[] { "pendiente", "aceptada", "reproducida", "rechazada" };
        await SeedSolicitudesAsync(_factory, roomId, sessionId,
            states.Select(estado => ((short?)3, estado, "Regueton"))
                .Append(((short?)1, "pendiente", "Pop")),
            FakeTime.UtcNow);

        var insights = await GetInsightsAsync(roomId);

        Assert.Equal(5, insights.TotalRequests);
        Assert.Equal(5, insights.RequestsWithGenre);
        Assert.Equal(0, insights.RequestsWithoutGenre);
        Assert.Equal(2, insights.TopGenres.Count);
        Assert.Equal((short)3, insights.TopGenres[0].GenreId);
        Assert.Equal("Reguetón", insights.TopGenres[0].Name);
        Assert.Equal(4, insights.TopGenres[0].RequestCount);
        Assert.Equal((short)1, insights.TopGenres[1].GenreId);
        Assert.Equal(1, insights.TopGenres[1].RequestCount);
    }

    [Fact]
    public async Task Get_MoreThanFourGenres_ReturnsTopFourInOrder()
    {
        var (roomId, _) = await CreateRoomAndGetIdsAsync();
        var sessionId = await SeedSessionAsync(_factory, roomId, FakeTime.UtcNow, FakeTime.UtcNow.AddHours(4));

        var rows = new List<(short?, string, string)>();
        for (short genreId = 1; genreId <= 6; genreId++)
        {
            rows.AddRange(Repeat(genreId, "pendiente", 7 - genreId, $"Genero {genreId}"));
        }
        rows.AddRange(Repeat(null, "pendiente", 2, "Sin genero"));

        await SeedSolicitudesAsync(_factory, roomId, sessionId, rows, FakeTime.UtcNow);

        var insights = await GetInsightsAsync(roomId);

        Assert.Equal(23, insights.TotalRequests);
        Assert.Equal(21, insights.RequestsWithGenre);
        Assert.Equal(2, insights.RequestsWithoutGenre);
        Assert.Equal(4, insights.TopGenres.Count);
        Assert.Equal(new short[] { 1, 2, 3, 4 }, insights.TopGenres.Select(g => g.GenreId));
        Assert.Equal(new long[] { 6, 5, 4, 3 }, insights.TopGenres.Select(g => g.RequestCount));
    }

    [Fact]
    public async Task Get_TiedCounts_OrderIsDeterministicByName()
    {
        var (roomId, _) = await CreateRoomAndGetIdsAsync();
        var sessionId = await SeedSessionAsync(_factory, roomId, FakeTime.UtcNow, FakeTime.UtcNow.AddHours(4));

        var rows = new List<(short?, string, string)>();
        rows.AddRange(Repeat(5, "pendiente", 3, "Electronica"));
        rows.AddRange(Repeat(2, "aceptada", 3, "Rock"));
        rows.AddRange(Repeat(1, "rechazada", 3, "Pop"));

        await SeedSolicitudesAsync(_factory, roomId, sessionId, rows, FakeTime.UtcNow);

        var insights = await GetInsightsAsync(roomId);

        Assert.Equal(new short[] { 5, 1, 2 }, insights.TopGenres.Select(g => g.GenreId));
        Assert.Equal(new[] { "Electrónica", "Pop", "Rock" }, insights.TopGenres.Select(g => g.Name));
    }

    [Fact]
    public async Task Get_FewerThanFourGenres_ReturnsOnlyAvailable()
    {
        var (roomId, _) = await CreateRoomAndGetIdsAsync();
        var sessionId = await SeedSessionAsync(_factory, roomId, FakeTime.UtcNow, FakeTime.UtcNow.AddHours(4));

        await SeedSolicitudesAsync(_factory, roomId, sessionId, new[]
        {
            ((short?)1, "pendiente", "Pop"),
            ((short?)1, "aceptada", "Pop"),
            ((short?)6, "reproducida", "Salsa")
        }, FakeTime.UtcNow);

        var insights = await GetInsightsAsync(roomId);

        Assert.Equal(3, insights.TotalRequests);
        Assert.Equal(2, insights.TopGenres.Count);
        Assert.Equal(new short[] { 1, 6 }, insights.TopGenres.Select(g => g.GenreId));
    }

    [Fact]
    public async Task Get_RequestsWithoutGenre_CountSeparatelyAndDoNotCompete()
    {
        var (roomId, _) = await GetOrCreateRoomAsync();
        var sessionId = await SeedSessionAsync(_factory, roomId, FakeTime.UtcNow, FakeTime.UtcNow.AddHours(4));

        await SeedSolicitudesAsync(_factory, roomId, sessionId, new[]
        {
            ((short?)null, "pendiente", "Sin genero"),
            ((short?)null, "rechazada", "Sin genero"),
            ((short?)1, "aceptada", "Pop")
        }, FakeTime.UtcNow);

        var insights = await GetInsightsAsync(roomId);

        Assert.Equal(3, insights.TotalRequests);
        Assert.Equal(1, insights.RequestsWithGenre);
        Assert.Equal(2, insights.RequestsWithoutGenre);
        Assert.Single(insights.TopGenres);
        Assert.Equal((short)1, insights.TopGenres[0].GenreId);
    }

    [Fact]
    public async Task Get_EmptyRoom_ReturnsZerosAndEmptyRanking()
    {
        var (roomId, _) = await GetOrCreateRoomAsync();

        var insights = await GetInsightsAsync(roomId);

        Assert.Equal(0, insights.TotalRequests);
        Assert.Equal(0, insights.RequestsWithGenre);
        Assert.Equal(0, insights.RequestsWithoutGenre);
        Assert.Empty(insights.TopGenres);
    }

    [Fact]
    public async Task Get_InactiveGenreWithPreviousRequests_StillCounts()
    {
        var (roomId, _) = await GetOrCreateRoomAsync();
        var sessionId = await SeedSessionAsync(_factory, roomId, FakeTime.UtcNow, FakeTime.UtcNow.AddHours(4));

        await using (var db = await _factory.CreateDbContextAsync())
        {
            db.Generos.Add(new Genero { Id = 99, Nombre = "Inactivo", Activo = false });
            await db.SaveChangesAsync();
        }

        await SeedSolicitudesAsync(_factory, roomId, sessionId, new[]
        {
            ((short?)99, "pendiente", "Genero inactivo"),
            ((short?)99, "rechazada", "Genero inactivo")
        }, FakeTime.UtcNow);

        var insights = await GetInsightsAsync(roomId);

        Assert.Equal(2, insights.TotalRequests);
        Assert.Single(insights.TopGenres);
        Assert.Equal((short)99, insights.TopGenres[0].GenreId);
        Assert.Equal("Inactivo", insights.TopGenres[0].Name);
    }

    [Fact]
    public async Task Get_Playlists_AreExcluded()
    {
        var (roomId, _) = await GetOrCreateRoomAsync();
        var sessionId = await SeedSessionAsync(_factory, roomId, FakeTime.UtcNow, FakeTime.UtcNow.AddHours(4));

        await SeedPlaylistsAsync(_factory, roomId, sessionId, 3, FakeTime.UtcNow);
        await SeedSolicitudesAsync(_factory, roomId, sessionId, new[]
        {
            ((short?)1, "pendiente", "Pop"),
            ((short?)1, "aceptada", "Pop")
        }, FakeTime.UtcNow);

        var insights = await GetInsightsAsync(roomId);

        Assert.Equal(2, insights.TotalRequests);
        Assert.Equal(2, insights.TopGenres[0].RequestCount);
    }

    [Fact]
    public async Task Get_MoreRequestsThanMobilePage_ReturnsCompleteTotals()
    {
        var (roomId, _) = await GetOrCreateRoomAsync();
        var sessionId = await SeedSessionAsync(_factory, roomId, FakeTime.UtcNow, FakeTime.UtcNow.AddHours(4));

        var rows = new List<(short?, string, string)>();
        rows.AddRange(Repeat(1, "pendiente", 21, "Pop"));
        rows.AddRange(Repeat(2, "aceptada", 4, "Rock"));
        rows.AddRange(Repeat(null, "rechazada", 3, "Sin genero"));

        await SeedSolicitudesAsync(_factory, roomId, sessionId, rows, FakeTime.UtcNow);

        var insights = await GetInsightsAsync(roomId);

        Assert.Equal(28, insights.TotalRequests);
        Assert.Equal(25, insights.RequestsWithGenre);
        Assert.Equal(3, insights.RequestsWithoutGenre);
        Assert.Equal(21, insights.TopGenres[0].RequestCount);
        Assert.Equal(4, insights.TopGenres[1].RequestCount);
    }

    [Fact]
    public async Task Get_WithoutAuth_Returns401WithNoStore()
    {
        var (roomId, _) = await GetOrCreateRoomAsync();

        var anonymous = _factory.CreateClient();
        var response = await anonymous.SendAsync(DjGetInsights(roomId));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        AssertNoStore(response);
    }

    [Fact]
    public async Task Get_SuspendedDj_Returns403WithNoStore()
    {
        var (roomId, _) = await GetOrCreateRoomAsync();

        await using (var db = await _factory.CreateDbContextAsync())
        {
            var dj = await db.Users.FirstAsync(u => u.Email == "dj@test.com");
            dj.Estado = "suspendido";
            await db.SaveChangesAsync();
        }

        var response = await Client.SendAsync(DjGetInsights(roomId));

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        AssertNoStore(response);
    }

    [Fact]
    public async Task Get_UnknownRoom_Returns404WithNoStore()
    {
        await RegisterAndLoginAsync(Client);

        var response = await Client.SendAsync(DjGetInsights(Guid.NewGuid()));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        AssertNoStore(response);
    }

    [Fact]
    public async Task Get_OtherDjRoom_Returns404WithNoStore()
    {
        var (roomId, _) = await GetOrCreateRoomAsync();

        var client2 = _factory.CreateClient();
        await RegisterAndLoginAsync(client2, "dj2@test.com");
        var response = await client2.SendAsync(DjGetInsights(roomId));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        AssertNoStore(response);
    }

    [Fact]
    public async Task Get_AfterEndsBeforePurge_Returns200WithExistingData()
    {
        var (roomId, _) = await GetOrCreateRoomAsync();
        var sessionId = await SeedSessionAsync(_factory, roomId, FakeTime.UtcNow, FakeTime.UtcNow.AddHours(4));

        await SeedSolicitudesAsync(_factory, roomId, sessionId, new[]
        {
            ((short?)1, "pendiente", "Pop")
        }, FakeTime.UtcNow);

        FakeTime.Advance(TimeSpan.FromHours(5));
        await LoginAsync(Client);

        var insights = await GetInsightsAsync(roomId);

        Assert.Equal(1, insights.TotalRequests);
        Assert.Single(insights.TopGenres);
    }

    [Fact]
    public async Task Get_AtPurgeAt_Returns404WithNoStore()
    {
        var (roomId, _) = await GetOrCreateRoomAsync();

        await using (var db = await _factory.CreateDbContextAsync())
        {
            var room = await db.Salas.SingleAsync(s => s.Id == roomId);
            FakeTime.UtcNow = room.PurgeAt.AddMinutes(1);
        }
        await LoginAsync(Client);

        var response = await Client.SendAsync(DjGetInsights(roomId));

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        AssertNoStore(response);
    }

    [Fact]
    public async Task Get_Response_DoesNotExposePrivateRoomOrSessionData()
    {
        var (roomId, _) = await GetOrCreateRoomAsync();
        var sessionId = await SeedSessionAsync(_factory, roomId, FakeTime.UtcNow, FakeTime.UtcNow.AddHours(4));
        await SeedSolicitudesAsync(_factory, roomId, sessionId, new[]
        {
            ((short?)1, "pendiente", "Pop")
        }, FakeTime.UtcNow);

        var response = await Client.SendAsync(DjGetInsights(roomId));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await response.Content.ReadAsStringAsync();

        Assert.DoesNotContain("salaId", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("sesion", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("idempotency", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("nombre", json, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("enlace", json, StringComparison.OrdinalIgnoreCase);
    }

    private async Task<(Guid RoomId, Guid DjId)> GetOrCreateRoomAsync()
    {
        return await CreateRoomAndGetIdsAsync();
    }
}
