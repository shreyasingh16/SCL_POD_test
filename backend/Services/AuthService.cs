using Backend.Data;
using Backend.Helpers;
using Backend.Models;
using Microsoft.EntityFrameworkCore;
using System.Text.Json.Nodes;

namespace Backend.Services
{
    public class AuthService
    {
        private readonly AppDbContext _db;
        private readonly JwtService _jwtService;

        public AuthService(AppDbContext db, JwtService jwtService)
        {
            _db = db;
            _jwtService = jwtService;
        }

        public async Task<JsonObject?> GetUserByEmailAsync(string appId, string email)
        {
            var record = await _db.Entities
                .FirstOrDefaultAsync(e => e.AppId == appId && e.EntityName == "User")
                .ConfigureAwait(false);

            if (record == null)
            {
                return null;
            }

            var data = JsonHelper.ParseObject(record.DataJson);
            if (!data.TryGetPropertyValue("email", out var storedEmail))
            {
                return null;
            }

            if (!string.Equals(storedEmail?.ToString(), email, StringComparison.OrdinalIgnoreCase))
            {
                return null;
            }

            return data;
        }

        public async Task<JsonObject?> FindUserByEmailAsync(string appId, string email)
        {
            var record = await _db.Entities
                .Where(e => e.AppId == appId && e.EntityName == "User")
                .AsAsyncEnumerable()
                .FirstOrDefaultAsync(e => string.Equals(JsonHelper.ParseObject(e.DataJson)["email"]?.ToString(), email, StringComparison.OrdinalIgnoreCase))
                .ConfigureAwait(false);

            return record is null ? null : JsonHelper.ParseObject(record.DataJson);
        }

        private async Task<EntityRecord?> GetUserRecordAsync(string appId, string email)
        {
            var record = await _db.Entities
                .Where(e => e.AppId == appId && e.EntityName == "User")
                .AsAsyncEnumerable()
                .FirstOrDefaultAsync(e => string.Equals(JsonHelper.ParseObject(e.DataJson)["email"]?.ToString(), email, StringComparison.OrdinalIgnoreCase))
                .ConfigureAwait(false);
            return record;
        }

        private async Task<EntityRecord?> GetUserRecordByIdAsync(string appId, string id)
        {
            if (!Guid.TryParse(id, out var guid))
            {
                return null;
            }

            return await _db.Entities.FirstOrDefaultAsync(e => e.AppId == appId && e.EntityName == "User" && e.RecordId == guid);
        }

        public async Task<JsonObject> RegisterAsync(string appId, string email, string password)
        {
            var existing = await GetUserRecordAsync(appId, email).ConfigureAwait(false);
            var otpCode = SecurityHelper.GenerateRandomCode(6);
            var expiresAt = DateTime.UtcNow.AddMinutes(10);

            if (existing != null)
            {
                var existingData = JsonHelper.ParseObject(existing.DataJson);
                existingData["otp_code"] = otpCode;
                existingData["otp_expires_at"] = expiresAt.ToString("o");
                existingData["is_verified"] = false;
                existingData["password_hash"] = SecurityHelper.HashPassword(password);
                existing.UpdatedAt = DateTime.UtcNow;
                existing.DataJson = existingData.ToJsonString();
                await _db.SaveChangesAsync().ConfigureAwait(false);
                return JsonHelper.SanitizeUserData(existingData);
            }

            var entityId = Guid.NewGuid();
            var userData = new JsonObject
            {
                ["id"] = entityId.ToString(),
                ["email"] = email,
                ["password_hash"] = SecurityHelper.HashPassword(password),
                ["is_verified"] = false,
                ["otp_code"] = otpCode,
                ["otp_expires_at"] = expiresAt.ToString("o"),
                ["created_date"] = DateTime.UtcNow.ToString("o")
            };

            var record = new EntityRecord
            {
                RecordId = entityId,
                AppId = appId,
                EntityName = "User",
                DataJson = userData.ToJsonString(),
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };

            _db.Entities.Add(record);
            await _db.SaveChangesAsync().ConfigureAwait(false);
            return JsonHelper.SanitizeUserData(userData);
        }

        public async Task<JsonObject> VerifyOtpAsync(string appId, string email, string otpCode)
        {
            var record = await GetUserRecordAsync(appId, email).ConfigureAwait(false);
            if (record == null)
            {
                throw new InvalidOperationException("User not found.");
            }

            var data = JsonHelper.ParseObject(record.DataJson);
            if (!data.TryGetPropertyValue("otp_code", out var storedOtp) || !string.Equals(storedOtp?.ToString(), otpCode, StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("OTP code is invalid.");
            }

            if (!data.TryGetPropertyValue("otp_expires_at", out var expiresAtValue) || !DateTime.TryParse(expiresAtValue?.ToString(), out var expiresAt) || expiresAt < DateTime.UtcNow)
            {
                throw new InvalidOperationException("OTP code has expired.");
            }

            data["is_verified"] = true;
            data.Remove("otp_code");
            data.Remove("otp_expires_at");
            data["updated_date"] = DateTime.UtcNow.ToString("o");
            record.DataJson = data.ToJsonString();
            record.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync().ConfigureAwait(false);

            return JsonHelper.SanitizeUserData(data);
        }

        public async Task<JsonObject> AuthenticateAsync(string appId, string email, string password)
        {
            var record = await GetUserRecordAsync(appId, email).ConfigureAwait(false);
            if (record == null)
            {
                throw new InvalidOperationException("Invalid email or password.");
            }

            var data = JsonHelper.ParseObject(record.DataJson);
            var passwordHash = data["password_hash"]?.ToString();
            var isVerified = data["is_verified"]?.GetValue<bool>() ?? false;

            if (string.IsNullOrEmpty(passwordHash) || !SecurityHelper.VerifyPassword(password, passwordHash))
            {
                throw new InvalidOperationException("Invalid email or password.");
            }

            if (!isVerified)
            {
                throw new InvalidOperationException("Email address is not verified.");
            }

            return JsonHelper.SanitizeUserData(data);
        }

        public async Task<string> GenerateTokenForUserAsync(JsonObject userData, string appId)
        {
            var userId = userData["id"]?.ToString() ?? string.Empty;
            var email = userData["email"]?.ToString() ?? string.Empty;
            return _jwtService.GenerateToken(userId, email, appId);
        }

        public async Task<JsonObject> ResendOtpAsync(string appId, string email)
        {
            var record = await GetUserRecordAsync(appId, email).ConfigureAwait(false);
            if (record == null)
            {
                throw new InvalidOperationException("User not found.");
            }

            var data = JsonHelper.ParseObject(record.DataJson);
            if (data["is_verified"]?.GetValue<bool>() == true)
            {
                return JsonHelper.SanitizeUserData(data);
            }

            var otpCode = SecurityHelper.GenerateRandomCode(6);
            var expiresAt = DateTime.UtcNow.AddMinutes(10);
            data["otp_code"] = otpCode;
            data["otp_expires_at"] = expiresAt.ToString("o");
            record.DataJson = data.ToJsonString();
            record.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync().ConfigureAwait(false);
            return JsonHelper.SanitizeUserData(data);
        }

        public async Task<JsonObject> CreatePasswordResetTokenAsync(string appId, string email)
        {
            var record = await GetUserRecordAsync(appId, email).ConfigureAwait(false);
            if (record == null)
            {
                throw new InvalidOperationException("User not found.");
            }

            var data = JsonHelper.ParseObject(record.DataJson);
            var resetToken = Guid.NewGuid().ToString("N");
            var expiresAt = DateTime.UtcNow.AddHours(1);
            data["reset_token"] = resetToken;
            data["reset_token_expires_at"] = expiresAt.ToString("o");
            record.DataJson = data.ToJsonString();
            record.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync().ConfigureAwait(false);
            return new JsonObject
            {
                ["reset_token"] = resetToken
            };
        }

        public async Task<JsonObject> ResetPasswordAsync(string appId, string resetToken, string newPassword)
        {
            var record = await _db.Entities
                .AsAsyncEnumerable()
                .FirstOrDefaultAsync(e => e.AppId == appId && e.EntityName == "User" && JsonHelper.ParseObject(e.DataJson)["reset_token"]?.ToString() == resetToken)
                .ConfigureAwait(false);

            if (record == null)
            {
                throw new InvalidOperationException("Reset token is invalid or expired.");
            }

            var data = JsonHelper.ParseObject(record.DataJson);
            if (!data.TryGetPropertyValue("reset_token_expires_at", out var expiresAtValue) || !DateTime.TryParse(expiresAtValue?.ToString(), out var expiresAt) || expiresAt < DateTime.UtcNow)
            {
                throw new InvalidOperationException("Reset token is invalid or expired.");
            }

            data["password_hash"] = SecurityHelper.HashPassword(newPassword);
            data["is_verified"] = true;
            data.Remove("reset_token");
            data.Remove("reset_token_expires_at");
            record.DataJson = data.ToJsonString();
            record.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync().ConfigureAwait(false);
            return JsonHelper.SanitizeUserData(data);
        }

        public async Task<JsonObject?> GetUserByIdAsync(string appId, string id)
        {
            var record = await GetUserRecordByIdAsync(appId, id).ConfigureAwait(false);
            return record is null ? null : JsonHelper.SanitizeUserData(JsonHelper.ParseObject(record.DataJson));
        }

        public async Task<JsonObject> UpdateCurrentUserAsync(string appId, string userId, JsonObject updates)
        {
            var record = await GetUserRecordByIdAsync(appId, userId).ConfigureAwait(false);
            if (record == null)
            {
                throw new InvalidOperationException("User not found.");
            }

            var data = JsonHelper.ParseObject(record.DataJson);
            foreach (var kvp in updates)
            {
                if (kvp.Key is "password" or "password_hash" or "otp_code" or "otp_expires_at" or "reset_token" or "reset_token_expires_at")
                {
                    continue;
                }
                data[kvp.Key] = kvp.Value;
            }

            record.DataJson = data.ToJsonString();
            record.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync().ConfigureAwait(false);
            return JsonHelper.SanitizeUserData(data);
        }
    }
}
