using DjRequests.Api.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DjRequests.Api.Modules.Common;

public static class MigrationCommand
{
    public static bool IsRequested(string[] args)
    {
        return args.Any(a => string.Equals(a, "--migrate", StringComparison.OrdinalIgnoreCase));
    }

    public static async Task<int> RunAsync(IServiceProvider services)
    {
        try
        {
            using var scope = services.CreateScope();

            var djRequestsContext = scope.ServiceProvider.GetRequiredService<DjRequestsDbContext>();
            await djRequestsContext.Database.MigrateAsync();

            var adminContext = scope.ServiceProvider.GetRequiredService<AdminDbContext>();
            await adminContext.Database.MigrateAsync();

            Console.WriteLine("Migraciones aplicadas correctamente.");
            return 0;
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine($"No se pudieron aplicar las migraciones: {ex.Message}");
            return 1;
        }
    }
}
