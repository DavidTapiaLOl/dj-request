using System.Net;
using DjRequests.IntegrationTests.Fixtures;
using Xunit;

namespace DjRequests.IntegrationTests.Modules.Common;

[Collection(IntegrationCollection.Name)]
public class CorsTests : IAsyncLifetime
{
    private const string FrontendOrigin = "https://frontend.example.com";

    private readonly PostgresFixture _postgres;
    private WebAppFactory _factory = null!;
    private string? _previousFrontendBaseUrl;

    public CorsTests(PostgresFixture postgres)
    {
        _postgres = postgres;
    }

    public async Task InitializeAsync()
    {
        _previousFrontendBaseUrl = Environment.GetEnvironmentVariable("Frontend__BaseUrl");
        Environment.SetEnvironmentVariable("Frontend__BaseUrl", FrontendOrigin);

        _factory = new WebAppFactory(
            _postgres,
            new Dictionary<string, string?>
            {
                ["Frontend:BaseUrl"] = FrontendOrigin
            });
        await _factory.InitializeAsync();
    }

    public async Task DisposeAsync()
    {
        await _factory.DisposeAsync();
        Environment.SetEnvironmentVariable("Frontend__BaseUrl", _previousFrontendBaseUrl);
    }

    [Fact]
    public async Task Preflight_DesdeOrigenConfigurado_PermiteContentTypeYGuestToken()
    {
        using var client = _factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Options, "/api/guest-sessions");
        request.Headers.Add("Origin", FrontendOrigin);
        request.Headers.Add("Access-Control-Request-Method", "POST");
        request.Headers.Add("Access-Control-Request-Headers", "content-type,x-guest-token");

        using var response = await client.SendAsync(request);

        Assert.Equal(HttpStatusCode.NoContent, response.StatusCode);
        Assert.Equal(
            FrontendOrigin,
            response.Headers.GetValues("Access-Control-Allow-Origin").Single());
        var allowedHeaders = response.Headers
            .GetValues("Access-Control-Allow-Headers")
            .Single();
        Assert.Contains("content-type", allowedHeaders, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("x-guest-token", allowedHeaders, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task Preflight_DesdeOrigenNoPermitido_NoDevuelveAutorizacion()
    {
        using var client = _factory.CreateClient();
        using var request = new HttpRequestMessage(HttpMethod.Options, "/api/guest-sessions");
        request.Headers.Add("Origin", "https://no-permitido.example.com");
        request.Headers.Add("Access-Control-Request-Method", "POST");
        request.Headers.Add("Access-Control-Request-Headers", "content-type,x-guest-token");

        using var response = await client.SendAsync(request);

        Assert.False(response.Headers.Contains("Access-Control-Allow-Origin"));
        Assert.False(response.Headers.Contains("Access-Control-Allow-Headers"));
    }
}
