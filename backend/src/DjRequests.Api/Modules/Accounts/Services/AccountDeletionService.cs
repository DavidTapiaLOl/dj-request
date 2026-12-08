using DjRequests.Api.Entities;
using DjRequests.Api.Modules.Profiles.Services;
using DjRequests.Api.Modules.Realtime;
using DjRequests.Api.Persistence;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace DjRequests.Api.Modules.Accounts.Services;

public enum DeleteAccountStatus
{
    Deleted,
    NotFound,
    InvalidPassword,
    LockedOut
}

public sealed record DeleteAccountResult(DeleteAccountStatus Status);

public interface IAccountDeletionService
{
    Task<DeleteAccountResult> DeleteAsync(
        Guid djId,
        string password,
        CancellationToken cancellationToken = default);
}

public sealed class AccountDeletionService(
    DjRequestsDbContext context,
    UserManager<DjAccount> userManager,
    SignInManager<DjAccount> signInManager,
    DjConnectionRegistry connectionRegistry,
    IFileStorage fileStorage,
    ILogger<AccountDeletionService> logger) : IAccountDeletionService
{
    public async Task<DeleteAccountResult> DeleteAsync(
        Guid djId,
        string password,
        CancellationToken cancellationToken = default)
    {
        var user = await context.Users
            .FirstOrDefaultAsync(u => u.Id == djId, cancellationToken);

        if (user is null)
        {
            return new DeleteAccountResult(DeleteAccountStatus.NotFound);
        }

        var passwordResult = await signInManager.CheckPasswordSignInAsync(
            user,
            password,
            lockoutOnFailure: true);

        if (passwordResult.IsLockedOut)
        {
            return new DeleteAccountResult(DeleteAccountStatus.LockedOut);
        }

        if (!passwordResult.Succeeded)
        {
            return new DeleteAccountResult(DeleteAccountStatus.InvalidPassword);
        }

        string? photoFileName;

        await using var transaction = await context.Database.BeginTransactionAsync(cancellationToken);
        await context.Database.ExecuteSqlInterpolatedAsync(
            $"SELECT 1 FROM djs WHERE \"Id\" = {djId} FOR UPDATE",
            cancellationToken);

        user = await context.Users
            .FirstOrDefaultAsync(u => u.Id == djId, cancellationToken);

        if (user is null)
        {
            await transaction.RollbackAsync(cancellationToken);
            return new DeleteAccountResult(DeleteAccountStatus.NotFound);
        }

        photoFileName = await context.PerfilesDj
            .Where(p => p.DjId == djId)
            .Select(p => p.FotoNombreArchivo)
            .FirstOrDefaultAsync(cancellationToken);

        await context.Salas
            .Where(s => s.DjId == djId)
            .ExecuteDeleteAsync(cancellationToken);

        var deleteResult = await userManager.DeleteAsync(user);
        if (!deleteResult.Succeeded)
        {
            await transaction.RollbackAsync(cancellationToken);

            var errors = string.Join(
                "; ",
                deleteResult.Errors.Select(e => $"{e.Code}: {e.Description}"));
            throw new InvalidOperationException($"No se pudo eliminar la cuenta ({errors}).");
        }

        await transaction.CommitAsync(cancellationToken);

        connectionRegistry.DisconnectDj(djId);

        if (!string.IsNullOrEmpty(photoFileName))
        {
            try
            {
                await fileStorage.DeleteAsync(photoFileName, cancellationToken);
            }
            catch (Exception ex)
            {
                logger.LogWarning(
                    ex,
                    "No se pudo eliminar la foto del DJ {DjId} después de borrar la cuenta.",
                    djId);
            }
        }

        return new DeleteAccountResult(DeleteAccountStatus.Deleted);
    }
}
