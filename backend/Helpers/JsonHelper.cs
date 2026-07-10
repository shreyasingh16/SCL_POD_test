using System.Text.Json;
using System.Text.Json.Nodes;

namespace Backend.Helpers
{
    public static class JsonHelper
    {
        public static JsonObject ParseObject(string json)
        {
            var node = JsonNode.Parse(json);
            return node?.AsObject() ?? new JsonObject();
        }

        public static JsonObject MergeObject(JsonObject existing, JsonObject updates)
        {
            foreach (var kvp in updates)
            {
                existing[kvp.Key] = kvp.Value;
            }
            return existing;
        }

        public static JsonObject SanitizeUserData(JsonObject data)
        {
            var sanitized = new JsonObject();
            foreach (var kvp in data)
            {
                if (kvp.Key is "password_hash" or "otp_code" or "otp_expires_at" or "reset_token" or "reset_token_expires_at")
                {
                    continue;
                }
                sanitized[kvp.Key] = kvp.Value;
            }
            return sanitized;
        }

        public static JsonObject ProjectFields(JsonObject source, string[] fields)
        {
            var item = new JsonObject();
            foreach (var field in fields)
            {
                if (source.TryGetPropertyValue(field, out var value))
                {
                    item[field] = value;
                }
            }
            return item;
        }

        public static bool MatchesQuery(JsonObject source, JsonObject query)
        {
            foreach (var kvp in query)
            {
                if (!source.TryGetPropertyValue(kvp.Key, out var existingValue))
                {
                    return false;
                }

                if (!JsonValueEquals(existingValue, kvp.Value))
                {
                    return false;
                }
            }
            return true;
        }

        public static bool JsonValueEquals(JsonNode? a, JsonNode? b)
        {
            if (a == null && b == null)
            {
                return true;
            }

            if (a == null || b == null)
            {
                return false;
            }

            var aText = a.ToJsonString();
            var bText = b.ToJsonString();
            return string.Equals(aText, bText, StringComparison.Ordinal);
        }

        public static object? GetSortKey(JsonObject source, string fieldName)
        {
            if (!source.TryGetPropertyValue(fieldName, out var value) || value == null)
            {
                return null;
            }

            if (value is JsonValue jsonValue)
            {
                if (jsonValue.TryGetValue(out long l))
                {
                    return l;
                }
                if (jsonValue.TryGetValue(out double d))
                {
                    return d;
                }
                if (jsonValue.TryGetValue(out bool b))
                {
                    return b ? 1 : 0;
                }
                if (jsonValue.TryGetValue(out string? s) && DateTime.TryParse(s, out var date))
                {
                    return date;
                }
                return jsonValue.ToString();
            }

            return value.ToJsonString();
        }
    }
}
