using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using DjRequests.Api.Persistence;
using DjRequests.IntegrationTests.Fixtures;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace DjRequests.IntegrationTests.Persistence;

[Collection(DatabaseCollection.Name)]
public class DataProtectionPersistenceTests
{
    private readonly DatabaseFixture _database;

    public DataProtectionPersistenceTests(DatabaseFixture database)
    {
        _database = database;
    }

    [Fact]
    public async Task Las_claves_persisten_y_un_payload_sigue_valido_tras_recrear_el_host()
    {
        await using var context = await _database.CrearContextoAisladoAsync();
        var connectionString = context.Database.GetConnectionString()
            ?? throw new InvalidOperationException("El contexto no expone cadena de conexion.");

        var protectedPayload = Protect(connectionString, "token-opaco-de-prueba");

        Assert.Equal(
            "token-opaco-de-prueba",
            Unprotect(connectionString, protectedPayload));

        await using var verificationContext = new DjRequestsDbContext(
            new DbContextOptionsBuilder<DjRequestsDbContext>()
                .UseNpgsql(connectionString)
                .Options);

        Assert.True(await verificationContext.DataProtectionKeys.AnyAsync());
    }

    [Fact]
    public async Task Las_claves_cifradas_con_certificado_se_leen_tras_recrear_el_host()
    {
        await using var context = await _database.CrearContextoAisladoAsync();
        var connectionString = context.Database.GetConnectionString()
            ?? throw new InvalidOperationException("El contexto no expone cadena de conexion.");

        using var certificate = CreateCertificate();
        const string original = "token-opaco-cifrado-de-prueba";

        var protectedPayload = Protect(connectionString, certificate, original);

        await using var verificationContext = new DjRequestsDbContext(
            new DbContextOptionsBuilder<DjRequestsDbContext>()
                .UseNpgsql(connectionString)
                .Options);

        var storedXml = await verificationContext.DataProtectionKeys
            .Select(key => key.Xml)
            .SingleAsync();

        Assert.DoesNotContain(original, storedXml);
        Assert.Contains("encryptedSecret", storedXml);
        Assert.Equal(
            original,
            Unprotect(connectionString, certificate, protectedPayload));
    }

    private static string Protect(string connectionString, string value)
    {
        return Protect(connectionString, certificate: null, value);
    }

    private static string Protect(
        string connectionString,
        X509Certificate2? certificate,
        string value)
    {
        using var provider = BuildProvider(connectionString, certificate);
        return provider
            .GetRequiredService<IDataProtectionProvider>()
            .CreateProtector("dj-requests-test")
            .Protect(value);
    }

    private static string Unprotect(string connectionString, string payload)
    {
        return Unprotect(connectionString, certificate: null, payload);
    }

    private static string Unprotect(
        string connectionString,
        X509Certificate2? certificate,
        string payload)
    {
        using var provider = BuildProvider(connectionString, certificate);
        return provider
            .GetRequiredService<IDataProtectionProvider>()
            .CreateProtector("dj-requests-test")
            .Unprotect(payload);
    }

    private static ServiceProvider BuildProvider(
        string connectionString,
        X509Certificate2? certificate)
    {
        var services = new ServiceCollection();
        services.AddLogging(builder => builder.SetMinimumLevel(LogLevel.Warning));
        services.AddDbContext<DjRequestsDbContext>(options => options.UseNpgsql(connectionString));

        var dataProtection = services
            .AddDataProtection()
            .SetApplicationName("dj-requests-test")
            .PersistKeysToDbContext<DjRequestsDbContext>();

        if (certificate is not null)
        {
            dataProtection.ProtectKeysWithCertificate(certificate);
        }

        return services.BuildServiceProvider();
    }

    private static X509Certificate2 CreateCertificate()
    {
        using var rsa = RSA.Create(2048);
        var request = new CertificateRequest(
            "CN=dj-requests-data-protection-test",
            rsa,
            HashAlgorithmName.SHA256,
            RSASignaturePadding.Pkcs1);

        using var created = request.CreateSelfSigned(
            DateTimeOffset.UtcNow.AddMinutes(-5),
            DateTimeOffset.UtcNow.AddHours(1));

        return X509CertificateLoader.LoadPkcs12(
            created.Export(X509ContentType.Pfx, "test-password"),
            "test-password",
            X509KeyStorageFlags.Exportable);
    }
}
