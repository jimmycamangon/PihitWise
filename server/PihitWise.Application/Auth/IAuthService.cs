namespace PihitWise.Application.Auth
{
    public interface IAuthService
    {
        Task<UserResponse?> RegisterAsync(RegisterRequest request);
        Task<LoginResponse?> LoginAsync(LoginRequest request);
        Task<AccountResult> UpdateProfileAsync(Guid userId, UpdateProfileRequest request);
        Task<AccountError> ChangePasswordAsync(Guid userId, ChangePasswordRequest request);
        Task RequestPasswordResetAsync(ForgotPasswordRequest request);
        Task<bool> ResetPasswordAsync(ResetPasswordRequest request);
        /// <summary>A fresh sign-in token for a rider who is still signed in (null if the account is gone).</summary>
        Task<LoginResponse?> RefreshAsync(Guid userId, bool remember);
    }
}
