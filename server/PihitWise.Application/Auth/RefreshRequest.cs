namespace PihitWise.Application.Auth
{
    // Renewing a sign-in keeps its kind: "Remember me" (long) or this browser session only (short).
    public record RefreshRequest(bool RememberMe = false);
}
