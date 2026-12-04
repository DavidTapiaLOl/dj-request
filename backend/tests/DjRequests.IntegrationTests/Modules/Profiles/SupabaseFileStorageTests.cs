using System.Net;
using System.Net.Http.Headers;
using System.Text;
using DjRequests.Api.Modules.Profiles.Options;
using DjRequests.Api.Modules.Profiles.Services;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;

namespace DjRequests.IntegrationTests.Modules.Profiles;

public class SupabaseFileStorageTests
{
    private const string Bucket = "profile-photos";
    private const string ServiceRoleKey = "service-role-key";

    private static SupabaseFileStorage CreateStorage(RecordingHandler handler)
    {
        var httpClient = new HttpClient(handler)
        {
            BaseAddress = new Uri("https://project.supabase.co/")
        };

        return new SupabaseFileStorage(
            httpClient,
            Options.Create(new SupabaseStorageOptions
            {
                Url = "https://project.supabase.co",
                ServiceRoleKey = ServiceRoleKey,
                StorageBucket = Bucket,
                TimeoutSeconds = 30
            }),
            NullLogger<SupabaseFileStorage>.Instance);
    }

    [Fact]
    public async Task SaveAsync_envia_la_foto_procesada_al_bucket_privado()
    {
        var handler = new RecordingHandler
        {
            Response = new HttpResponseMessage(HttpStatusCode.OK)
        };
        var storage = CreateStorage(handler);

        var fileName = await storage.SaveAsync([1, 2, 3], ".png");

        Assert.Matches("^[a-f0-9]{32}\\.png$", fileName);
        Assert.NotNull(handler.LastRequest);
        Assert.Equal(HttpMethod.Post, handler.LastRequest!.Method);
        Assert.Equal(
            $"https://project.supabase.co/storage/v1/object/{Bucket}/{fileName}",
            handler.LastRequest.RequestUri!.ToString());
        Assert.Equal(ServiceRoleKey, handler.LastRequest.Headers.GetValues("apikey").Single());
        Assert.Equal(
            new AuthenticationHeaderValue("Bearer", ServiceRoleKey),
            handler.LastRequest.Headers.Authorization);
        Assert.Equal("false", handler.LastRequest.Headers.GetValues("x-upsert").Single());
        Assert.Equal("image/png", handler.LastRequest.Content!.Headers.ContentType!.MediaType);
        Assert.Equal(new byte[] { 1, 2, 3 }, handler.LastBody);
    }

    [Fact]
    public async Task SaveAsync_falla_si_Supabase_rechaza_la_subida()
    {
        var handler = new RecordingHandler
        {
            Response = new HttpResponseMessage(HttpStatusCode.BadRequest)
        };
        var storage = CreateStorage(handler);

        await Assert.ThrowsAsync<IOException>(() => storage.SaveAsync([1], ".jpg"));
    }

    [Fact]
    public async Task OpenReadAsync_devuelve_el_contenido_y_null_si_no_existe()
    {
        var handler = new RecordingHandler
        {
            Response = new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new ByteArrayContent([9, 8, 7])
            }
        };
        var storage = CreateStorage(handler);
        var fileName = $"{Guid.NewGuid():N}.jpg";

        await using var stream = await storage.OpenReadAsync(fileName);

        Assert.NotNull(stream);
        using var buffer = new MemoryStream();
        await stream!.CopyToAsync(buffer);
        Assert.Equal(new byte[] { 9, 8, 7 }, buffer.ToArray());
        Assert.Equal(
            $"https://project.supabase.co/storage/v1/object/{Bucket}/{fileName}",
            handler.LastRequest!.RequestUri!.ToString());

        var notFoundHandler = new RecordingHandler
        {
            Response = new HttpResponseMessage(HttpStatusCode.NotFound)
        };
        var notFoundStorage = CreateStorage(notFoundHandler);

        Assert.Null(await notFoundStorage.OpenReadAsync(fileName));
    }

    [Fact]
    public async Task OpenReadAsync_falla_si_Supabase_devuelve_error()
    {
        var handler = new RecordingHandler
        {
            Response = new HttpResponseMessage(HttpStatusCode.InternalServerError)
        };
        var storage = CreateStorage(handler);

        await Assert.ThrowsAsync<IOException>(
            () => storage.OpenReadAsync($"{Guid.NewGuid():N}.jpg"));
    }

    [Fact]
    public async Task DeleteAsync_es_tolerante_a_404_y_errores()
    {
        var notFoundHandler = new RecordingHandler
        {
            Response = new HttpResponseMessage(HttpStatusCode.NotFound)
        };
        await CreateStorage(notFoundHandler).DeleteAsync($"{Guid.NewGuid():N}.png");
        Assert.Equal(HttpMethod.Delete, notFoundHandler.LastRequest!.Method);

        var errorHandler = new RecordingHandler
        {
            Response = new HttpResponseMessage(HttpStatusCode.InternalServerError)
        };
        await CreateStorage(errorHandler).DeleteAsync($"{Guid.NewGuid():N}.png");
    }

    [Fact]
    public async Task Operaciones_ignoran_nombres_invalidos_sin_llamar_a_Supabase()
    {
        var handler = new RecordingHandler();
        var storage = CreateStorage(handler);

        Assert.Null(await storage.OpenReadAsync("../secreto.jpg"));
        await storage.DeleteAsync("../secreto.jpg");

        Assert.Null(handler.LastRequest);
    }

    [Fact]
    public void GetPublicUrl_usa_el_endpoint_controlado_de_la_api()
    {
        var storage = CreateStorage(new RecordingHandler());
        var fileName = $"{Guid.NewGuid():N}.jpg";

        Assert.Equal($"/api/profile-photos/{fileName}", storage.GetPublicUrl(fileName));
    }

    private sealed class RecordingHandler : HttpMessageHandler
    {
        public HttpRequestMessage? LastRequest { get; private set; }

        public byte[]? LastBody { get; private set; }

        public HttpResponseMessage Response { get; set; } = new(HttpStatusCode.OK);

        protected override async Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            LastRequest = request;
            if (request.Content is not null)
            {
                LastBody = await request.Content.ReadAsByteArrayAsync(cancellationToken);
            }

            return Response;
        }
    }
}
