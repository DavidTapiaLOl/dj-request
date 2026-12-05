using System.Net;
using System.Net.Http.Headers;
using DjRequests.Api.Modules.Profiles.Options;
using Microsoft.Extensions.Options;

namespace DjRequests.Api.Modules.Profiles.Services;

public sealed class SupabaseFileStorage : IFileStorage
{
    private readonly HttpClient _httpClient;
    private readonly SupabaseStorageOptions _options;
    private readonly ILogger<SupabaseFileStorage> _logger;

    public SupabaseFileStorage(
        HttpClient httpClient,
        IOptions<SupabaseStorageOptions> options,
        ILogger<SupabaseFileStorage> logger)
    {
        _httpClient = httpClient;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<string> SaveAsync(
        byte[] content,
        string extension,
        CancellationToken cancellationToken = default)
    {
        var fileName = $"{Guid.NewGuid():N}{ProfilePhotoFileName.NormalizeExtension(extension)}";

        using var request = new HttpRequestMessage(HttpMethod.Post, BuildObjectPath(fileName));
        request.Content = new ByteArrayContent(content);
        request.Content.Headers.ContentType =
            new MediaTypeHeaderValue(ProfilePhotoFileName.GetContentType(fileName));
        AddAuthenticationHeaders(request);
        request.Headers.TryAddWithoutValidation("x-upsert", "false");

        using var response = await _httpClient.SendAsync(
            request,
            HttpCompletionOption.ResponseHeadersRead,
            cancellationToken);

        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning(
                "Supabase Storage rechazó la subida de una foto con estado {StatusCode}.",
                (int)response.StatusCode);
            throw new IOException("No se pudo guardar la foto del perfil.");
        }

        return fileName;
    }

    public async Task DeleteAsync(string fileName, CancellationToken cancellationToken = default)
    {
        if (!ProfilePhotoFileName.IsValid(fileName))
        {
            return;
        }

        try
        {
            using var request = new HttpRequestMessage(HttpMethod.Delete, BuildObjectPath(fileName));
            AddAuthenticationHeaders(request);

            using var response = await _httpClient.SendAsync(
                request,
                HttpCompletionOption.ResponseHeadersRead,
                cancellationToken);

            if (!response.IsSuccessStatusCode && response.StatusCode != HttpStatusCode.NotFound)
            {
                _logger.LogWarning(
                    "Supabase Storage no pudo eliminar una foto con estado {StatusCode}.",
                    (int)response.StatusCode);
            }
        }
        catch (HttpRequestException)
        {
            _logger.LogWarning("No se pudo contactar a Supabase Storage para eliminar una foto.");
        }
        catch (TaskCanceledException)
        {
            _logger.LogWarning("La eliminación de una foto en Supabase Storage agotó el tiempo de espera.");
        }
    }

    public string GetPublicUrl(string fileName)
    {
        return $"/api/profile-photos/{fileName}";
    }

    public async Task<Stream?> OpenReadAsync(
        string fileName,
        CancellationToken cancellationToken = default)
    {
        if (!ProfilePhotoFileName.IsValid(fileName))
        {
            return null;
        }

        using var request = new HttpRequestMessage(HttpMethod.Get, BuildObjectPath(fileName));
        AddAuthenticationHeaders(request);

        using var response = await _httpClient.SendAsync(
            request,
            HttpCompletionOption.ResponseHeadersRead,
            cancellationToken);

        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }

        if (!response.IsSuccessStatusCode)
        {
            _logger.LogWarning(
                "Supabase Storage rechazó la lectura de una foto con estado {StatusCode}.",
                (int)response.StatusCode);
            throw new IOException("No se pudo leer la foto del perfil.");
        }

        var bytes = await response.Content.ReadAsByteArrayAsync(cancellationToken);
        return new MemoryStream(bytes, writable: false);
    }

    private string BuildObjectPath(string fileName)
    {
        return $"storage/v1/object/{Uri.EscapeDataString(_options.StorageBucket)}/{fileName}";
    }

    private void AddAuthenticationHeaders(HttpRequestMessage request)
    {
        request.Headers.TryAddWithoutValidation("apikey", _options.ServiceRoleKey);

        if (IsLegacyJwtKey(_options.ServiceRoleKey))
        {
            request.Headers.Authorization =
                new AuthenticationHeaderValue("Bearer", _options.ServiceRoleKey);
        }
    }

    private static bool IsLegacyJwtKey(string key)
    {
        return !key.StartsWith("sb_", StringComparison.Ordinal);
    }
}
