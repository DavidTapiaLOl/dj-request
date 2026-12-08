using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DjRequests.Api.Entities;
using DjRequests.Api.Modules.Accounts.Dtos;
using DjRequests.IntegrationTests.Fixtures;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace DjRequests.IntegrationTests.Modules.Accounts;

[Collection(IntegrationCollection.Name)]
public class AccountDeletionTests : IAsyncLifetime
{
    private const string Password = "validpassphrase123";
    private readonly PostgresFixture _postgres;
    private readonly string _storageDir = Path.Combine(
        Path.GetTempPath(),
        "dj-requests-tests",
        Guid.NewGuid().ToString("N"));
    private WebAppFactory _factory = null!;
    private HttpClient _client = null!;

    public AccountDeletionTests(PostgresFixture postgres)
    {
        _postgres = postgres;
    }

    public async Task InitializeAsync()
    {
        Directory.CreateDirectory(_storageDir);

        _factory = new WebAppFactory(_postgres, new Dictionary<string, string?>
        {
            ["FileStorage:Path"] = _storageDir
        });
        await _factory.InitializeAsync();
    }

    public async Task DisposeAsync()
    {
        _client?.Dispose();
        await _factory.DisposeAsync();

        try
        {
            Directory.Delete(_storageDir, recursive: true);
        }
        catch
        {
        }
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

    private FakeTimeProvider FakeTime =>
        (FakeTimeProvider)_factory.Services.GetRequiredService<TimeProvider>();

    private async Task<(Guid DjId, TokenResponse Tokens)> RegisterAndLoginAsync(
        string email = "dj@test.com")
    {
        var registerResponse = await Client.PostAsJsonAsync("/api/auth/register",
            new RegisterRequest(email, Password, "DJ Test"));
        Assert.Equal(HttpStatusCode.Created, registerResponse.StatusCode);
        var register = await registerResponse.Content.ReadFromJsonAsync<RegisterResponse>();
        Assert.NotNull(register);

        var loginResponse = await Client.PostAsJsonAsync("/api/auth/login",
            new LoginRequest(email, Password));
        Assert.Equal(HttpStatusCode.OK, loginResponse.StatusCode);
        var tokens = await loginResponse.Content.ReadFromJsonAsync<TokenResponse>();
        Assert.NotNull(tokens);

        Client.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", tokens.AccessToken);

        return (register.Id, tokens);
    }

    private async Task<Guid> SeedAccountDataAsync(Guid djId)
    {
        var now = FakeTime.GetUtcNow();
        var roomId = Guid.NewGuid();
        var sessionId = Guid.NewGuid();

        await using var context = await _factory.CreateDbContextAsync();

        context.Salas.Add(new Sala
        {
            Id = roomId,
            DjId = djId,
            Nombre = "Sala de prueba",
            Codigo = $"T{Guid.NewGuid():N}"[..12],
            Estado = "abierta",
            StartsAt = now.AddHours(1),
            EndsAt = now.AddHours(4),
            Timezone = "America/Mexico_City",
            PurgeAt = now.AddDays(7),
            MaxSolicitudesSesion = 10,
            MaxPlaylistsSesion = 2,
            IntervaloEnvioSegundos = 30,
            Version = 1,
            CreatedAt = now,
            UpdatedAt = now
        });

        context.SesionesInvitado.Add(new SesionInvitado
        {
            Id = sessionId,
            SalaId = roomId,
            TokenHash = new string('a', 64),
            CreatedAt = now,
            ExpiresAt = now.AddHours(2)
        });

        context.Solicitudes.Add(new Solicitud
        {
            Id = Guid.NewGuid(),
            SalaId = roomId,
            SesionId = sessionId,
            Nombre = "Cancion de prueba",
            Estado = "pendiente",
            IdempotencyKey = Guid.NewGuid(),
            Version = 1,
            CreatedAt = now,
            UpdatedAt = now
        });

        context.PlaylistsCompartidas.Add(new PlaylistCompartida
        {
            Id = Guid.NewGuid(),
            SalaId = roomId,
            SesionId = sessionId,
            Nombre = "Playlist de prueba",
            Enlace = "https://open.spotify.com/playlist/abc",
            IdempotencyKey = Guid.NewGuid(),
            CreatedAt = now
        });

        context.PerfilesDj.Add(new DjProfile
        {
            Id = Guid.NewGuid(),
            DjId = djId,
            Descripcion = "Perfil de prueba",
            CreatedAt = now,
            UpdatedAt = now
        });

        await context.SaveChangesAsync();
        return roomId;
    }

    private static HttpRequestMessage DeleteAccountRequest(string password)
    {
        return new HttpRequestMessage(HttpMethod.Delete, "/api/auth/account")
        {
            Content = JsonContent.Create(new DeleteAccountRequest(password))
        };
    }

    [Fact]
    public async Task DeleteAccount_WithoutToken_Returns401()
    {
        var response = await Client.SendAsync(DeleteAccountRequest(Password));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task DeleteAccount_WithoutPassword_Returns400AndKeepsAccount()
    {
        var (djId, _) = await RegisterAndLoginAsync();

        var response = await Client.SendAsync(DeleteAccountRequest(string.Empty));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.NotNull(problem);
        Assert.Contains("Password", problem.Errors.Keys);

        await using var context = await _factory.CreateDbContextAsync();
        Assert.True(await context.Users.AnyAsync(u => u.Id == djId));
    }

    [Fact]
    public async Task DeleteAccount_WrongPassword_Returns400AndKeepsData()
    {
        var (djId, _) = await RegisterAndLoginAsync();
        var roomId = await SeedAccountDataAsync(djId);

        var response = await Client.SendAsync(DeleteAccountRequest("not-the-password"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var problem = await response.Content.ReadFromJsonAsync<ValidationProblemDetails>();
        Assert.NotNull(problem);
        Assert.Contains("Password", problem.Errors.Keys);

        await using var context = await _factory.CreateDbContextAsync();
        Assert.True(await context.Users.AnyAsync(u => u.Id == djId));
        Assert.True(await context.Salas.AnyAsync(s => s.Id == roomId));
        Assert.True(await context.PerfilesDj.AnyAsync(p => p.DjId == djId));
    }

    [Fact]
    public async Task DeleteAccount_ValidPassword_DeletesAccountAndAllOwnedData()
    {
        var (djId, tokens) = await RegisterAndLoginAsync();
        var roomId = await SeedAccountDataAsync(djId);

        var photoFileName = $"{Guid.NewGuid():N}.jpg";
        var photoPath = Path.Combine(_storageDir, photoFileName);
        await File.WriteAllBytesAsync(photoPath, new byte[] { 1, 2, 3 });

        await using (var context = await _factory.CreateDbContextAsync())
        {
            var profile = await context.PerfilesDj.SingleAsync(p => p.DjId == djId);
            profile.FotoNombreArchivo = photoFileName;
            await context.SaveChangesAsync();
        }

        var response = await Client.SendAsync(DeleteAccountRequest(Password));

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.False(File.Exists(photoPath));

        await using (var context = await _factory.CreateDbContextAsync())
        {
            Assert.False(await context.Users.AnyAsync(u => u.Id == djId));
            Assert.False(await context.PerfilesDj.AnyAsync(p => p.DjId == djId));
            Assert.False(await context.Salas.AnyAsync(s => s.Id == roomId));
            Assert.False(await context.SesionesInvitado.AnyAsync(s => s.SalaId == roomId));
            Assert.False(await context.Solicitudes.AnyAsync(s => s.SalaId == roomId));
            Assert.False(await context.PlaylistsCompartidas.AnyAsync(p => p.SalaId == roomId));
        }

        var refreshResponse = await Client.PostAsJsonAsync("/api/auth/refresh",
            new RefreshRequest(tokens.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, refreshResponse.StatusCode);
    }
}
