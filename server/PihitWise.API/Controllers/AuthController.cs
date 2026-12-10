using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using PihitWise.Infrastructure.Persistence;
using PihitWise.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using PihitWise.Application.Auth;
using PihitWise.Application.Admin;
using Microsoft.AspNetCore.Authorization;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;

namespace PihitWise.API.Controllers
{
    [ApiController]
    [Route("api/auth")]
    public class AuthController : ControllerBase
    {

        private readonly IAuthService _authService;
        private readonly IAdminService _adminService;

        public AuthController(IAuthService authService, IAdminService adminService)
        {
            _authService = authService;
            _adminService = adminService;
        }

        [HttpPost("register")]  // POST /api/auth/register
        public async Task<IActionResult> Register(RegisterRequest request)
        {
            var userResponse = await _authService.RegisterAsync(request);
            if (userResponse == null)
            {
                return BadRequest("Email is already in use.");
            }
            return Ok(userResponse);
        }

        [HttpPost("login")]  // POST /api/auth/login
        public async Task<IActionResult> Login(LoginRequest request)
        {
            var loginResponse = await _authService.LoginAsync(request);
            if (loginResponse == null)
            {
                return Unauthorized("Invalid email or password.");
            }
            return Ok(loginResponse);
        }

        [Authorize]
        [HttpGet("me")]
        public IActionResult Me()
        {
            var id = User.FindFirstValue(JwtRegisteredClaimNames.Sub);
            var email = User.FindFirstValue(JwtRegisteredClaimNames.Email);
            var name = User.FindFirstValue(JwtRegisteredClaimNames.Name);

            // isAdmin shows the Admin page in the app; the admin endpoints check it again themselves.
            return Ok(new { id, email, name, isAdmin = _adminService.IsAdmin(email) });
        }

        [Authorize]
        [HttpPut("me")]  // PUT /api/auth/me
        public async Task<IActionResult> UpdateProfile(UpdateProfileRequest request)
        {
            if (string.IsNullOrWhiteSpace(request.FullName))
                return BadRequest("Name is required.");

            var result = await _authService.UpdateProfileAsync(GetUserId(), request);
            return result.Error switch
            {
                AccountError.NotFound => NotFound(),
                AccountError.EmailTaken => BadRequest("Email is already in use."),
                _ => Ok(result.Login)
            };
        }

        // Keeps an active rider signed in: a still-valid token is swapped for a new one with a full lifetime.
        // An expired token can't be renewed (the request is rejected before it gets here).
        [Authorize]
        [HttpPost("refresh")]  // POST /api/auth/refresh
        public async Task<IActionResult> Refresh(RefreshRequest request)
        {
            var login = await _authService.RefreshAsync(GetUserId(), request.RememberMe);
            return login is null ? Unauthorized() : Ok(login);
        }

        [Authorize]
        [HttpPut("password")]  // PUT /api/auth/password
        public async Task<IActionResult> ChangePassword(ChangePasswordRequest request)
        {
            var error = await _authService.ChangePasswordAsync(GetUserId(), request);
            return error switch
            {
                AccountError.NotFound => NotFound(),
                AccountError.WrongPassword => BadRequest("Current password is incorrect."),
                _ => NoContent()
            };
        }

        [HttpPost("forgot-password")]  // POST /api/auth/forgot-password
        public async Task<IActionResult> ForgotPassword(ForgotPasswordRequest request)
        {
            // Same answer whether or not the email has an account.
            await _authService.RequestPasswordResetAsync(request);
            return NoContent();
        }

        [HttpPost("reset-password")]  // POST /api/auth/reset-password
        public async Task<IActionResult> ResetPassword(ResetPasswordRequest request)
        {
            if (!await _authService.ResetPasswordAsync(request))
                return BadRequest("This reset link is invalid or has expired. Ask for a new one.");
            return NoContent();
        }

        private Guid GetUserId() =>
            Guid.Parse(User.FindFirstValue(JwtRegisteredClaimNames.Sub)!);
    }
}
