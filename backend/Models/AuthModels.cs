using System.Text.Json.Nodes;
using System.Text.Json.Serialization;

namespace Backend.Models
{
    public class AuthLoginRequest
    {
        [JsonPropertyName("email")]
        public string Email { get; set; } = string.Empty;

        [JsonPropertyName("password")]
        public string Password { get; set; } = string.Empty;

        [JsonPropertyName("turnstile_token")]
        public string? TurnstileToken { get; set; }
    }

    public class AuthRegisterRequest
    {
        [JsonPropertyName("email")]
        public string Email { get; set; } = string.Empty;

        [JsonPropertyName("password")]
        public string Password { get; set; } = string.Empty;

        [JsonPropertyName("additional_data")]
        public JsonObject? AdditionalData { get; set; }
    }

    public class VerifyOtpRequest
    {
        [JsonPropertyName("email")]
        public string Email { get; set; } = string.Empty;

        [JsonPropertyName("otp_code")]
        public string OtpCode { get; set; } = string.Empty;
    }

    public class ResendOtpRequest
    {
        [JsonPropertyName("email")]
        public string Email { get; set; } = string.Empty;
    }

    public class ResetPasswordRequest
    {
        [JsonPropertyName("reset_token")]
        public string ResetToken { get; set; } = string.Empty;

        [JsonPropertyName("new_password")]
        public string NewPassword { get; set; } = string.Empty;
    }

    public class JwtResponse
    {
        [JsonPropertyName("access_token")]
        public string AccessToken { get; set; } = string.Empty;

        [JsonPropertyName("user")]
        public JsonObject? User { get; set; }
    }
}
