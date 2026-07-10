namespace Backend.Models
{
    public class JwtSettings
    {
        public string Key { get; set; } = "super-secret-development-key";
        public string Issuer { get; set; } = "SCL_POD_test";
        public string Audience { get; set; } = "SCL_POD_test";
        public int TokenLifetimeMinutes { get; set; } = 1440;
    }
}
