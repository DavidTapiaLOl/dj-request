using System.Text.RegularExpressions;

namespace DjRequests.Api.Modules.Profiles.Services;

public static partial class ProfilePhotoFileName
{
    public static string NormalizeExtension(string extension)
    {
        return extension.Equals(".png", StringComparison.OrdinalIgnoreCase) ? ".png" : ".jpg";
    }

    public static bool IsValid(string? fileName)
    {
        return !string.IsNullOrWhiteSpace(fileName) && GeneratedFileNamePattern().IsMatch(fileName);
    }

    public static string GetContentType(string fileName)
    {
        return fileName.EndsWith(".png", StringComparison.OrdinalIgnoreCase)
            ? "image/png"
            : "image/jpeg";
    }

    [GeneratedRegex("^[a-f0-9]{32}\\.(jpg|png)$", RegexOptions.CultureInvariant)]
    private static partial Regex GeneratedFileNamePattern();
}
