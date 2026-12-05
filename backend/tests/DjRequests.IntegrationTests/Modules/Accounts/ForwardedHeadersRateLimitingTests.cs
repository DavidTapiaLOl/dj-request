using System.Net;
using System.Net.Http.Json;
using DjRequests.Api.Modules.Accounts.Dtos;
using DjRequests.IntegrationTests.Fixtures;
using Xunit;

namespace DjRequests.IntegrationTests.Modules.Accounts;

[Collection(IntegrationCollection.Name)]
public class ForwardedHeadersRateLimitingTests : IAsyncLifetime
{
    private const string KnownProxy = "203.0.113.10";

    private readonly PostgresFixture _postgres;
    private WebAppFactory _factory = null!;
    private string? _previousEnabled;
    private string? _previousForwardLimit;
    private string? _previousKnownProxy;

    public ForwardedHeadersRateLimitingTests(PostgresFixture postgres)
    {
        _postgres = postgres;
    }

    public async Task InitializeAsync()
    {
        _previousEnabled = Environment.GetEnvironmentVariable("ForwardedHeaders__Enabled");
        _previousForwardLimit = Environment.GetEnvironmentVariable("ForwardedHeaders__ForwardLimit");
        _previousKnownProxy = Environment.GetEnvironmentVariable("ForwardedHeaders__KnownProxies__0");

        Environment.SetEnvironmentVariable("ForwardedHeaders__Enabled", "true");
        Environment.SetEnvironmentVariable("ForwardedHeaders__ForwardLimit", "1");
        Environment.SetEnvironmentVariable("ForwardedHeaders__KnownProxies__0", KnownProxy);

        _factory = new WebAppFactory(
            _postgres,
            new Dictionary<string, string?>
            {
                ["ForwardedHeaders:Enabled"] = "true",
                ["ForwardedHeaders:ForwardLimit"] = "1",
                ["ForwardedHeaders:KnownProxies:0"] = KnownProxy
            });
        await _factory.InitializeAsync();
    }

    public async Task DisposeAsync()
    {
        await _factory.DisposeAsync();

        Environment.SetEnvironmentVariable("ForwardedHeaders__Enabled", _previousEnabled);
        Environment.SetEnvironmentVariable("ForwardedHeaders__ForwardLimit", _previousForwardLimit);
        Environment.SetEnvironmentVariable("ForwardedHeaders__KnownProxies__0", _previousKnownProxy);
    }

    [Fact]
    public async Task ProxyConocido_UsaLaIpDeXForwardedForParaElRateLimit()
    {
        using var client = CreateClient(KnownProxy);

        for (var i = 0; i < 5; i++)
        {
            using var response = await client.SendAsync(RegisterWithForwardedFor(
                $"proxy-known-{i}@test.com",
                "198.51.100.20"));
            Assert.NotEqual(HttpStatusCode.TooManyRequests, response.StatusCode);
        }

        using var limited = await client.SendAsync(RegisterWithForwardedFor(
            "proxy-known-limited@test.com",
            "198.51.100.20"));
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);

        using var otherClientIp = await client.SendAsync(RegisterWithForwardedFor(
            "proxy-known-other@test.com",
            "198.51.100.21"));
        Assert.NotEqual(HttpStatusCode.TooManyRequests, otherClientIp.StatusCode);
    }

    [Fact]
    public async Task ClienteDirectoNoConocido_IgnoraXForwardedForParaElRateLimit()
    {
        using var client = CreateClient("203.0.113.99");

        for (var i = 0; i < 5; i++)
        {
            using var response = await client.SendAsync(RegisterWithForwardedFor(
                $"proxy-unknown-{i}@test.com",
                $"198.51.100.{30 + i}"));
            Assert.NotEqual(HttpStatusCode.TooManyRequests, response.StatusCode);
        }

        using var limited = await client.SendAsync(RegisterWithForwardedFor(
            "proxy-unknown-limited@test.com",
            "198.51.100.99"));
        Assert.Equal(HttpStatusCode.TooManyRequests, limited.StatusCode);
    }

    private HttpClient CreateClient(string directClientIp)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Add("X-Test-Client-IP", directClientIp);
        return client;
    }

    private static HttpRequestMessage RegisterWithForwardedFor(
        string email,
        string forwardedFor)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/auth/register")
        {
            Content = JsonContent.Create(new RegisterRequest(
                email,
                "validpassphrase123",
                "DJ Proxy"))
        };
        request.Headers.Add("X-Forwarded-For", forwardedFor);
        return request;
    }
}
