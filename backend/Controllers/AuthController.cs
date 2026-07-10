using Backend.Models;
using Backend.Services;
using Microsoft.AspNetCore.Mvc;
using System.Text.Json.Nodes;

namespace Backend.Controllers
{
    [ApiController]
    [Route("api/apps/{appId}/auth")]
    public class AuthController : ControllerBase
    {
        private readonly AuthService _authService;

        public AuthController(AuthService authService)
        {
            _authService = authService;
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login(string appId, [FromBody] AuthLoginRequest request)
        {
            try
            {
                var user = await _authService.AuthenticateAsync(appId, request.Email, request.Password).ConfigureAwait(false);
                var token = await _authService.GenerateTokenForUserAsync(user, appId).ConfigureAwait(false);
                return Ok(new JwtResponse { AccessToken = token, User = user });
            }
            catch (InvalidOperationException ex)
            {
                return Unauthorized(new { message = ex.Message });
            }
        }

        [HttpPost("register")]
        public async Task<IActionResult> Register(string appId, [FromBody] AuthRegisterRequest request)
        {
            try
            {
                var user = await _authService.RegisterAsync(appId, request.Email, request.Password).ConfigureAwait(false);
                return Ok(user);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("verify-otp")]
        public async Task<IActionResult> VerifyOtp(string appId, [FromBody] VerifyOtpRequest request)
        {
            try
            {
                var user = await _authService.VerifyOtpAsync(appId, request.Email, request.OtpCode).ConfigureAwait(false);
                var token = await _authService.GenerateTokenForUserAsync(user, appId).ConfigureAwait(false);
                return Ok(new JwtResponse { AccessToken = token, User = user });
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("resend-otp")]
        public async Task<IActionResult> ResendOtp(string appId, [FromBody] ResendOtpRequest request)
        {
            try
            {
                var user = await _authService.ResendOtpAsync(appId, request.Email).ConfigureAwait(false);
                return Ok(user);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("reset-password-request")]
        public async Task<IActionResult> ResetPasswordRequest(string appId, [FromBody] ResendOtpRequest request)
        {
            try
            {
                var result = await _authService.CreatePasswordResetTokenAsync(appId, request.Email).ConfigureAwait(false);
                return Ok(result);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("reset-password")]
        public async Task<IActionResult> ResetPassword(string appId, [FromBody] ResetPasswordRequest request)
        {
            try
            {
                var user = await _authService.ResetPasswordAsync(appId, request.ResetToken, request.NewPassword).ConfigureAwait(false);
                return Ok(user);
            }
            catch (InvalidOperationException ex)
            {
                return BadRequest(new { message = ex.Message });
            }
        }

        [HttpPost("change-password")]
        public IActionResult ChangePassword(string appId)
        {
            return StatusCode(501, new { message = "Change password is not implemented." });
        }

        [HttpPost("sso/login")]
        public IActionResult SsoLogin(string appId)
        {
            return StatusCode(501, new { message = "SSO login is not implemented." });
        }

        [HttpGet("logout")]
        public IActionResult Logout(string appId, [FromQuery] string? from_url)
        {
            return Ok(new { message = "Logout completed." });
        }
    }
}
