using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace DjRequests.Api.Modules.Common;

public sealed class NoStoreEndpointMetadata
{
}

public static class NoStoreEndpointExtensions
{
    public static TBuilder WithNoStore<TBuilder>(this TBuilder builder)
        where TBuilder : IEndpointConventionBuilder
    {
        return builder.WithMetadata(new NoStoreEndpointMetadata());
    }
}

public static class NoStoreEndpointMiddleware
{
    public static IApplicationBuilder UseEndpointNoStore(this IApplicationBuilder app)
    {
        return app.Use(async (context, next) =>
        {
            if (!context.WebSockets.IsWebSocketRequest
                && context.GetEndpoint()?.Metadata.GetMetadata<NoStoreEndpointMetadata>() is not null)
            {
                context.Response.Headers.CacheControl = NoStoreResults.CacheControlValue;
                context.Response.OnStarting(() =>
                {
                    context.Response.Headers.CacheControl = NoStoreResults.CacheControlValue;
                    return Task.CompletedTask;
                });
            }

            await next();
        });
    }
}
