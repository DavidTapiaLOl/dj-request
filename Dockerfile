# syntax=docker/dockerfile:1

FROM mcr.microsoft.com/dotnet/sdk:10.0.401 AS build
WORKDIR /src

COPY global.json ./
COPY backend/src/DjRequests.Api/DjRequests.Api.csproj backend/src/DjRequests.Api/
RUN dotnet restore backend/src/DjRequests.Api/DjRequests.Api.csproj

COPY backend/src/DjRequests.Api/ backend/src/DjRequests.Api/
RUN dotnet publish backend/src/DjRequests.Api/DjRequests.Api.csproj \
    -c Release -o /app/publish --no-restore /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0.15 AS final
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production \
    ASPNETCORE_URLS=http://0.0.0.0:10000 \
    DOTNET_RUNNING_IN_CONTAINER=true

EXPOSE 10000

COPY --from=build /app/publish ./
RUN mkdir -p /app/storage/profiles && chown -R "$APP_UID:$APP_UID" /app/storage

USER $APP_UID

ENTRYPOINT ["dotnet", "DjRequests.Api.dll"]
