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

    private static string Protect(string connectionString, string value)
    {
        using var provider = BuildProvider(connectionString);
        return provider
            .GetRequiredService<IDataProtectionProvider>()
            .CreateProtector("dj-requests-test")
            .Protect(value);
    }

    private static string Unprotect(string connectionString, string payload)
    {
        using var provider = BuildProvider(connectionString);
        return provider
            .GetRequiredService<IDataProtectionProvider>()
            .CreateProtector("dj-requests-test")
            .Unprotect(payload);
    }

    private static ServiceProvider BuildProvider(string connectionString)
    {
        var services = new ServiceCollection();
        services.AddLogging(builder => builder.SetMinimumLevel(LogLevel.Warning));
        services.AddDbContext<DjRequestsDbContext>(options => options.UseNpgsql(connectionString));
        services
            .AddDataProtection()
            .SetApplicationName("dj-requests-test")
            .PersistKeysToDbContext<DjRequestsDbContext>();

        return services.BuildServiceProvider();
    }
}
