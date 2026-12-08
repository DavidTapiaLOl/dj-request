using System.Globalization;
using System.Net;
using System.Security.Cryptography.X509Certificates;
using System.Threading.RateLimiting;
using DjRequests.Api.Entities;
using DjRequests.Api.Modules.Accounts.Endpoints;
using DjRequests.Api.Modules.Administration;
using DjRequests.Api.Modules.Administration.Authentication;
using DjRequests.Api.Modules.Administration.Endpoints;
using DjRequests.Api.Modules.Administration.Options;
using DjRequests.Api.Modules.Accounts.Options;
using DjRequests.Api.Modules.Common;
using DjRequests.Api.Modules.Accounts.Policies;
using DjRequests.Api.Modules.Accounts.Services;
using DjRequests.Api.Modules.Genres.Endpoints;
using DjRequests.Api.Modules.Guests.Endpoints;
using DjRequests.Api.Modules.Guests.Options;
using DjRequests.Api.Modules.Guests.Services;
using DjRequests.Api.Modules.Health;
using DjRequests.Api.Modules.Playlists.Endpoints;
using DjRequests.Api.Modules.Playlists.Services;
using DjRequests.Api.Modules.Profiles.Endpoints;
using DjRequests.Api.Modules.Profiles.Options;
using DjRequests.Api.Modules.Profiles.Services;
using DjRequests.Api.Modules.Requests.Endpoints;
using DjRequests.Api.Modules.Requests.Services;
using DjRequests.Api.Modules.Realtime;
using DjRequests.Api.Modules.Retention.Options;
using DjRequests.Api.Modules.Retention.Services;
using DjRequests.Api.Modules.Rooms.Options;
using DjRequests.Api.Modules.Rooms.Services;
using DjRequests.Api.Modules.Rooms.Endpoints;
using DjRequests.Api.Persistence;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.BearerToken;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);

// El navegador puede transportar el bearer del hub en query string. Evitar que
// los logs de ciclo de petición registren URLs completas con esa credencial.
builder.Logging.AddFilter("Microsoft.AspNetCore.Hosting.Diagnostics", LogLevel.Warning);

builder.Services.AddDbContext<DjRequestsDbContext>(options =>
{
    options.UseNpgsql(builder.Configuration.GetConnectionString("DefaultConnection"));
});

// El key ring debe sobrevivir a reinicios y despliegues. En Render el disco es
// efímero, por lo que se persiste en PostgreSQL con una identidad estable.
var dataProtectionApplicationName = builder.Configuration["DataProtection:ApplicationName"];
if (string.IsNullOrWhiteSpace(dataProtectionApplicationName))
{
    dataProtectionApplicationName = "dj-requests";
}

var dataProtectionBuilder = builder.Services.AddDataProtection()
    .SetApplicationName(dataProtectionApplicationName)
    .PersistKeysToDbContext<DjRequestsDbContext>();

var dataProtectionCertificateBase64 = builder.Configuration["DataProtection:CertificateBase64"];
if (!string.IsNullOrWhiteSpace(dataProtectionCertificateBase64))
{
    try
    {
        var certificate = X509CertificateLoader.LoadPkcs12(
            Convert.FromBase64String(dataProtectionCertificateBase64),
            builder.Configuration["DataProtection:CertificatePassword"]);
        dataProtectionBuilder.ProtectKeysWithCertificate(certificate);
    }
    catch (Exception ex) when (ex is FormatException or System.Security.Cryptography.CryptographicException)
    {
        throw new InvalidOperationException(
            "DataProtection:CertificateBase64 o DataProtection:CertificatePassword no son válidos.", ex);
    }
}

var forwardedHeadersEnabled = builder.Configuration.GetValue<bool>("ForwardedHeaders:Enabled");
if (forwardedHeadersEnabled)
{
    var forwardLimit = builder.Configuration.GetValue<int?>("ForwardedHeaders:ForwardLimit") ?? 1;
    if (forwardLimit <= 0)
    {
        throw new InvalidOperationException("ForwardedHeaders:ForwardLimit debe ser mayor que 0.");
    }

    var knownProxies = builder.Configuration
        .GetSection("ForwardedHeaders:KnownProxies")
        .Get<string[]>() ?? Array.Empty<string>();
    var knownNetworks = builder.Configuration
        .GetSection("ForwardedHeaders:KnownNetworks")
        .Get<string[]>() ?? Array.Empty<string>();

    builder.Services.Configure<ForwardedHeadersOptions>(options =>
    {
        options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
        options.ForwardLimit = forwardLimit;
        options.KnownProxies.Clear();
        options.KnownIPNetworks.Clear();

        foreach (var rawProxy in knownProxies)
        {
            if (!IPAddress.TryParse(rawProxy, out var proxy))
            {
                throw new InvalidOperationException(
                    $"ForwardedHeaders:KnownProxies contiene una IP no válida: {rawProxy}.");
            }

            options.KnownProxies.Add(proxy);
        }

        foreach (var rawNetwork in knownNetworks)
        {
            if (!System.Net.IPNetwork.TryParse(rawNetwork, out var network))
            {
                throw new InvalidOperationException(
                    $"ForwardedHeaders:KnownNetworks contiene una red no válida: {rawNetwork}.");
            }

            options.KnownIPNetworks.Add(network);
        }
    });
}

builder.Services.AddProblemDetails();

builder.Services.Configure<FormOptions>(options =>
{
    var maxFileSize = builder.Configuration
        .GetSection(FileStorageOptions.SectionName)
        .GetValue<int?>("MaxFileSizeBytes") ?? 5 * 1024 * 1024;
    options.MultipartBodyLengthLimit = maxFileSize + (1024 * 1024);
});

builder.Services.AddIdentity<DjAccount, IdentityRole<Guid>>(options =>
{
    options.Password.RequiredLength = 12;
    options.Password.RequireDigit = false;
    options.Password.RequireLowercase = false;
    options.Password.RequireNonAlphanumeric = false;
    options.Password.RequireUppercase = false;
    options.User.RequireUniqueEmail = true;
    options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(15);
    options.Lockout.MaxFailedAccessAttempts = 5;
    options.Lockout.AllowedForNewUsers = true;
})
    .AddEntityFrameworkStores<DjRequestsDbContext>()
    .AddDefaultTokenProviders();

builder.Services.AddAuthentication(options =>
{
    options.DefaultAuthenticateScheme = IdentityConstants.BearerScheme;
    options.DefaultChallengeScheme = IdentityConstants.BearerScheme;
    options.DefaultForbidScheme = IdentityConstants.BearerScheme;
})
    .AddBearerToken(IdentityConstants.BearerScheme, options =>
    {
        options.BearerTokenExpiration = TimeSpan.FromMinutes(15);
        options.RefreshTokenExpiration = TimeSpan.FromDays(7);
        options.Events.OnMessageReceived = context =>
        {
            if (!context.HttpContext.Request.Path.StartsWithSegments(
                    DjRoomsHub.Path,
                    StringComparison.OrdinalIgnoreCase)
                || context.Request.Headers.Authorization.Count != 0
                || !context.Request.Query.TryGetValue("access_token", out var values)
                || values.Count != 1
                || string.IsNullOrWhiteSpace(values[0]))
            {
                return Task.CompletedTask;
            }

            context.Token = values[0];
            return Task.CompletedTask;
        };
    });

builder.Services.AddOptions<BearerTokenOptions>(IdentityConstants.BearerScheme)
    .Configure<TimeProvider>((options, timeProvider) => options.TimeProvider = timeProvider);

builder.Services.AddAdministration(builder.Configuration);

builder.Services.AddAuthorization(options =>
{
    options.AddPolicy("ActiveDj", policy =>
        policy.AddRequirements(new ActiveDjRequirement()));
});

builder.Services.AddScoped<IAuthorizationHandler, ActiveDjHandler>();

builder.Services.Configure<AuthRateLimitOptions>(
    builder.Configuration.GetSection("AuthRateLimits"));

builder.Services.AddOptions<FrontendUrlOptions>()
    .Bind(builder.Configuration.GetSection(FrontendUrlOptions.SectionName))
    .ValidateOnStart();
builder.Services.AddSingleton<IValidateOptions<FrontendUrlOptions>, FrontendUrlOptionsValidator>();

var additionalExpoOrigins = builder.Configuration
    .GetSection("Cors:AdditionalOrigins")
    .Get<string[]>()
    ?? Array.Empty<string>();

static string? NormalizeOrigin(string? rawOrigin)
{
    if (string.IsNullOrWhiteSpace(rawOrigin)
        || !Uri.TryCreate(rawOrigin.Trim(), UriKind.Absolute, out var uri)
        || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
    {
        return null;
    }

    return uri.GetLeftPart(UriPartial.Authority);
}

var allowedClientOrigins = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
if (builder.Environment.IsDevelopment())
{
    allowedClientOrigins.Add("http://localhost:8081");
}

foreach (var origin in additionalExpoOrigins)
{
    var normalized = NormalizeOrigin(origin);
    if (normalized is not null)
    {
        allowedClientOrigins.Add(normalized);
    }
}

var configuredFrontendOrigin = NormalizeOrigin(
    builder.Configuration.GetSection(FrontendUrlOptions.SectionName).GetValue<string>("BaseUrl"));
if (configuredFrontendOrigin is not null)
{
    allowedClientOrigins.Add(configuredFrontendOrigin);
}

builder.Services.AddCors(options =>
    {
        options.AddPolicy("ExplicitClients", policy =>
        {
            policy
                .WithOrigins(allowedClientOrigins.ToArray())
                .WithMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .WithHeaders("Content-Type", "Authorization", "X-Requested-With", "X-SignalR-User-Agent", "X-Guest-Token")
                .WithExposedHeaders("Retry-After");
        });
    });

builder.Services.Configure<GuestRateLimitOptions>(
    builder.Configuration.GetSection("GuestRateLimits"));

builder.Services.AddRateLimiter(options =>
{
    var authOptions = builder.Configuration.GetSection("AuthRateLimits").Get<AuthRateLimitOptions>()
        ?? new AuthRateLimitOptions();

    var adminAuthOptions = builder.Configuration.GetSection("AdminAuthRateLimits").Get<AdminAuthRateLimitOptions>()
        ?? new AdminAuthRateLimitOptions();

    var guestOptions = builder.Configuration.GetSection("GuestRateLimits").Get<GuestRateLimitOptions>()
        ?? new GuestRateLimitOptions();

    var window = TimeSpan.FromMinutes(authOptions.WindowMinutes);
    var adminWindow = TimeSpan.FromMinutes(adminAuthOptions.WindowMinutes);
    var guestWindow = TimeSpan.FromMinutes(guestOptions.WindowMinutes);

    static Func<HttpContext, RateLimitPartition<string>> PartitionByClientIp(int permitLimit, TimeSpan window)
    {
        return context =>
        {
            var clientIp = context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
            return RateLimitPartition.GetFixedWindowLimiter(clientIp, _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = permitLimit,
                Window = window,
                QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
                QueueLimit = 0
            });
        };
    }

    Func<HttpContext, RateLimitPartition<string>> PartitionGuestGet = context =>
    {
        var partitionKey = context.Items["GuestRateLimitPartition"] as string ?? (context.Connection.RemoteIpAddress?.ToString() ?? "unknown");
        return RateLimitPartition.GetFixedWindowLimiter(partitionKey, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = guestOptions.GetPermitLimit,
            Window = guestWindow,
            QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
            QueueLimit = 0
        });
    };

    Func<HttpContext, RateLimitPartition<string>> PartitionGuestPost = context =>
    {
        var clientIp = context.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        return RateLimitPartition.GetFixedWindowLimiter(clientIp, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = guestOptions.PostPermitLimit,
            Window = guestWindow,
            QueueProcessingOrder = QueueProcessingOrder.OldestFirst,
            QueueLimit = 0
        });
    };

    options.AddPolicy("register", PartitionByClientIp(authOptions.RegisterPermitLimit, window));
    options.AddPolicy("login", PartitionByClientIp(authOptions.LoginPermitLimit, window));
    options.AddPolicy("refresh", PartitionByClientIp(authOptions.RefreshPermitLimit, window));
    options.AddPolicy(
        "delete-account",
        PartitionByClientIp(authOptions.DeleteAccountPermitLimit, window));
    options.AddPolicy(
        AdminAuthenticationDefaults.LoginRateLimitPolicy,
        PartitionByClientIp(adminAuthOptions.LoginPermitLimit, adminWindow));
    options.AddPolicy(
        AdminAuthenticationDefaults.RefreshRateLimitPolicy,
        PartitionByClientIp(adminAuthOptions.RefreshPermitLimit, adminWindow));
    options.AddPolicy("guest-create", PartitionGuestPost);
    options.AddPolicy("guest-get", PartitionGuestGet);

    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.OnRejected = async (context, _) =>
    {
        if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out TimeSpan retryAfter))
        {
            var seconds = Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds));
            context.HttpContext.Response.Headers.RetryAfter = seconds.ToString(CultureInfo.InvariantCulture);
        }

        if (!context.HttpContext.Response.HasStarted)
        {
            context.HttpContext.Response.Headers.CacheControl = NoStoreResults.CacheControlValue;
        }

        var problemDetailsService = context.HttpContext.RequestServices.GetService<IProblemDetailsService>();
        if (problemDetailsService is not null)
        {
            await problemDetailsService.WriteAsync(new ProblemDetailsContext
            {
                HttpContext = context.HttpContext,
                ProblemDetails = new ProblemDetails
                {
                    Title = "Demasiadas solicitudes",
                    Detail = "Se ha excedido el limite de solicitudes. Intente de nuevo mas tarde.",
                    Status = StatusCodes.Status429TooManyRequests,
                    Type = "https://tools.ietf.org/html/rfc6585#section-4"
                }
            });
        }
    };
});

builder.Services.AddSingleton<TimeProvider>(TimeProvider.System);
builder.Services.AddSingleton<IRoomCodeGenerator, RoomCodeGenerator>();
builder.Services.AddSingleton<IGuestTokenGenerator, GuestTokenGenerator>();
builder.Services.AddScoped<IGuestSessionService, GuestSessionService>();
builder.Services.AddScoped<ISolicitudService, SolicitudService>();
builder.Services.AddScoped<IGenreInsightsService, GenreInsightsService>();
builder.Services.AddScoped<IPlaylistService, PlaylistService>();
builder.Services.AddSignalR();
builder.Services.AddSingleton<DjConnectionRegistry>();
builder.Services.AddSingleton<IDjRoomRequestPublisher, DjRoomRequestPublisher>();
builder.Services.AddOptions<DjConnectionRevalidationOptions>()
    .Bind(builder.Configuration.GetSection(DjConnectionRevalidationOptions.SectionName))
    .Validate(options => options.IntervalSeconds > 0,
        "DjConnectionRevalidation:IntervalSeconds debe ser mayor que 0.")
    .ValidateOnStart();
builder.Services.AddHostedService<DjConnectionRevalidationWorker>();

builder.Services.AddOptions<FileStorageOptions>()
    .Bind(builder.Configuration.GetSection(FileStorageOptions.SectionName))
    .Validate(o => !string.IsNullOrWhiteSpace(o.Path), "FileStorage:Path es obligatorio.")
    .Validate(o => o.MaxFileSizeBytes > 0, "FileStorage:MaxFileSizeBytes debe ser positivo.")
    .Validate(o => o.MaxDimensionPx >= 256, "FileStorage:MaxDimensionPx debe ser al menos 256.")
    .Validate(o => o.MaxSourcePixels > 0, "FileStorage:MaxSourcePixels debe ser positivo.")
    .ValidateOnStart();

var fileStorageProvider = builder.Configuration.GetValue<string>("FileStorage:Provider");
if (string.IsNullOrWhiteSpace(fileStorageProvider))
{
    fileStorageProvider = FileStorageOptions.LocalProvider;
}

if (string.Equals(fileStorageProvider, FileStorageOptions.SupabaseProvider, StringComparison.OrdinalIgnoreCase))
{
    builder.Services.AddOptions<SupabaseStorageOptions>()
        .Bind(builder.Configuration.GetSection(SupabaseStorageOptions.SectionName))
        .Validate(
            o => Uri.TryCreate(o.Url, UriKind.Absolute, out var uri) && uri.Scheme == Uri.UriSchemeHttps,
            "Supabase:Url debe ser una URL HTTPS absoluta.")
        .Validate(o => !string.IsNullOrWhiteSpace(o.ServiceRoleKey), "Supabase:ServiceRoleKey es obligatorio.")
        .Validate(o => !string.IsNullOrWhiteSpace(o.StorageBucket), "Supabase:StorageBucket es obligatorio.")
        .Validate(o => o.TimeoutSeconds > 0, "Supabase:TimeoutSeconds debe ser positivo.")
        .ValidateOnStart();

    builder.Services.AddHttpClient<IFileStorage, SupabaseFileStorage>((services, client) =>
    {
        var options = services.GetRequiredService<IOptions<SupabaseStorageOptions>>().Value;
        client.BaseAddress = new Uri($"{options.Url.TrimEnd('/')}/");
        client.Timeout = TimeSpan.FromSeconds(options.TimeoutSeconds);
    });
}
else if (string.Equals(fileStorageProvider, FileStorageOptions.LocalProvider, StringComparison.OrdinalIgnoreCase))
{
    builder.Services.AddSingleton<IFileStorage, FileStorage>();
}
else
{
    throw new InvalidOperationException(
        $"FileStorage:Provider debe ser '{FileStorageOptions.LocalProvider}' o '{FileStorageOptions.SupabaseProvider}'.");
}

builder.Services.AddScoped<IProfileService, ProfileService>();
builder.Services.AddScoped<IAccountDeletionService, AccountDeletionService>();

builder.Services.AddOptions<RetentionOptions>()
    .Bind(builder.Configuration.GetSection(RetentionOptions.SectionName))
    .ValidateOnStart();
builder.Services.AddSingleton<IValidateOptions<RetentionOptions>, RetentionOptionsValidator>();
builder.Services.AddScoped<IRetentionService, RetentionService>();
builder.Services.AddHostedService<RetentionWorker>();

builder.Services.Configure<TimeZoneValidatorOptions>(
    config => config.DefaultTimezone = "America/Mexico_City");

try
{
    TimeZoneInfo.FindSystemTimeZoneById("America/Mexico_City");
}
catch (Exception ex) when (ex is TimeZoneNotFoundException or InvalidTimeZoneException)
{
    throw new InvalidOperationException(
        "La zona horaria predeterminada \"America/Mexico_City\" no esta disponible en el sistema.", ex);
}

builder.Services.AddEndpointsApiExplorer();

var app = builder.Build();

if (forwardedHeadersEnabled)
{
    app.UseForwardedHeaders();
}

app.UseRouting();
app.UseEndpointNoStore();
app.UseAdminAuthNoStore();

app.UseCors("ExplicitClients");

app.UseGuestSessionValidation();

app.UseRateLimiter();

app.Use(async (context, next) =>
{
    await next();

    var statusCode = context.Response.StatusCode;
    if (statusCode is not (StatusCodes.Status401Unauthorized or StatusCodes.Status403Forbidden))
    {
        return;
    }

    if (context.Response.HasStarted
        || context.Response.ContentType is not null
        || context.Response.ContentLength > 0)
    {
        return;
    }

    context.Response.ContentLength = null;

    var problemDetailsService = context.RequestServices.GetService<IProblemDetailsService>();
    if (problemDetailsService is null)
    {
        return;
    }

    await problemDetailsService.WriteAsync(new ProblemDetailsContext
    {
        HttpContext = context,
        ProblemDetails = new ProblemDetails
        {
            Title = statusCode == StatusCodes.Status401Unauthorized ? "No autorizado" : "Prohibido",
            Detail = statusCode == StatusCodes.Status401Unauthorized
                ? "La solicitud no supero la autenticacion."
                : "La solicitud no tiene permisos para acceder al recurso.",
            Status = statusCode,
            Type = statusCode == StatusCodes.Status401Unauthorized
                ? "https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.2"
                : "https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.4"
        }
    });
});

app.Use(async (context, next) =>
{
    if (context.WebSockets.IsWebSocketRequest
        && context.Request.Path.StartsWithSegments(DjRoomsHub.Path, StringComparison.OrdinalIgnoreCase)
        && context.Request.Headers.TryGetValue("Origin", out var originHeaders))
    {
        var rawOrigin = originHeaders.Count == 1 ? originHeaders[0] : null;
        var normalizedOrigin = NormalizeOrigin(rawOrigin);
        var requestOrigin = NormalizeOrigin($"{context.Request.Scheme}://{context.Request.Host.Value}");

        var allowed = normalizedOrigin is not null
            && (allowedClientOrigins.Contains(normalizedOrigin)
                || (requestOrigin is not null
                    && string.Equals(normalizedOrigin, requestOrigin, StringComparison.OrdinalIgnoreCase)));

        if (!allowed)
        {
            context.Response.StatusCode = StatusCodes.Status403Forbidden;
            context.Response.Headers.CacheControl = NoStoreResults.CacheControlValue;
            return;
        }
    }

    await next();
});

app.UseAuthentication();
app.UseAuthorization();

app.MapHealthEndpoints();
app.MapGeneroEndpoints();
app.MapAuthEndpoints();
app.MapAdminAuthEndpoints();
app.MapAdminDjEndpoints();
app.MapRoomEndpoints();
app.MapGuestEndpoints();
app.MapSolicitudEndpoints();
app.MapGenreInsightsEndpoints();
app.MapPlaylistEndpoints();
app.MapProfileEndpoints();
app.MapHub<DjRoomsHub>(DjRoomsHub.Path, options =>
        options.CloseOnAuthenticationExpiration = true)
    .WithNoStore();

if (MigrationCommand.IsRequested(args))
{
    return await MigrationCommand.RunAsync(app.Services);
}

if (AdminProvisioningCommand.IsRequested(args))
{
    return await AdminProvisioningCommand.RunAsync(app.Services);
}

app.Run();
return 0;

public partial class Program { }
