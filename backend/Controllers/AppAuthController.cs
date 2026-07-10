using Microsoft.AspNetCore.Mvc;

namespace Backend.Controllers
{
    [ApiController]
    [Route("api/apps/auth")]
    public class AppAuthController : ControllerBase
    {
        [HttpGet("login")]
        public IActionResult Login([FromQuery] string? app_id, [FromQuery] string? from_url)
        {
            var redirectUrl = string.IsNullOrWhiteSpace(from_url) ? "/login" : from_url;
            var query = new List<string>();
            if (!string.IsNullOrWhiteSpace(app_id))
            {
                query.Add($"app_id={Uri.EscapeDataString(app_id)}");
            }
            if (!string.IsNullOrWhiteSpace(from_url))
            {
                query.Add($"from_url={Uri.EscapeDataString(from_url)}");
            }

            var target = "/login" + (query.Count > 0 ? "?" + string.Join("&", query) : string.Empty);
            return Redirect(target);
        }

        [HttpGet("logout")]
        public IActionResult Logout([FromQuery] string? from_url)
        {
            var target = string.IsNullOrWhiteSpace(from_url) ? "/login" : from_url;
            return Redirect(target);
        }

        [HttpGet("sso/login")]
        public IActionResult SsoLogin([FromQuery] string? app_id, [FromQuery] string? from_url)
        {
            return Login(app_id, from_url);
        }

        [HttpPost("login")]
        public IActionResult PostLogin() => StatusCode(501, new { message = "Provider-based login is not supported by this local backend." });
    }
}
