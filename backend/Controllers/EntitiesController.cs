using Backend.Data;
using Backend.Helpers;
using Backend.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using System.Text.Json.Nodes;

namespace Backend.Controllers
{
    [ApiController]
    [Route("api/apps/{appId}/entities/{entityName}")]
    public class EntitiesController : ControllerBase
    {
        private readonly AppDbContext _db;

        public EntitiesController(AppDbContext db)
        {
            _db = db;
        }

        [HttpGet]
        public async Task<IActionResult> ListEntities(
            string appId,
            string entityName,
            [FromQuery] string? q,
            [FromQuery] string? sort,
            [FromQuery] int? limit,
            [FromQuery] int? skip,
            [FromQuery] string? fields)
        {
            var query = _db.Entities
                .Where(e => e.AppId == appId && e.EntityName == entityName);

            var items = await query.ToListAsync().ConfigureAwait(false);
            var parsed = items.Select(e => JsonHelper.ParseObject(e.DataJson)).ToList();

            if (!string.IsNullOrWhiteSpace(q))
            {
                var filter = JsonNode.Parse(q)?.AsObject() ?? new JsonObject();
                parsed = parsed.Where(item => JsonHelper.MatchesQuery(item, filter)).ToList();
            }

            if (!string.IsNullOrWhiteSpace(sort))
            {
                parsed = ApplySort(parsed, sort).ToList();
            }

            if (skip.HasValue)
            {
                parsed = parsed.Skip(skip.Value).ToList();
            }

            if (limit.HasValue)
            {
                parsed = parsed.Take(limit.Value).ToList();
            }

            if (!string.IsNullOrWhiteSpace(fields))
            {
                var selectedFields = fields.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToHashSet(StringComparer.OrdinalIgnoreCase);
                parsed = parsed.Select(item => ProjectFields(item, selectedFields)).ToList();
            }

            return Ok(parsed);
        }

        [HttpGet("{id}")]
        public async Task<IActionResult> GetEntityById(string appId, string entityName, string id)
        {
            if (!Guid.TryParse(id, out var recordId))
            {
                return NotFound();
            }

            var record = await _db.Entities
                .FirstOrDefaultAsync(e => e.AppId == appId && e.EntityName == entityName && e.RecordId == recordId)
                .ConfigureAwait(false);

            if (record == null)
            {
                return NotFound();
            }

            return Ok(JsonHelper.ParseObject(record.DataJson));
        }

        [HttpPost]
        public async Task<IActionResult> CreateEntity(string appId, string entityName, [FromBody] JsonObject data)
        {
            var entityId = Guid.NewGuid();
            var record = new EntityRecord
            {
                RecordId = entityId,
                AppId = appId,
                EntityName = entityName,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };

            var normalized = NormalizeEntityData(data, entityId);
            record.DataJson = normalized.ToJsonString();
            _db.Entities.Add(record);
            await _db.SaveChangesAsync().ConfigureAwait(false);
            return Created(string.Empty, normalized);
        }

        [HttpPut("{id}")]
        public async Task<IActionResult> UpdateEntity(string appId, string entityName, string id, [FromBody] JsonObject data)
        {
            if (!Guid.TryParse(id, out var recordId))
            {
                return NotFound();
            }

            var record = await _db.Entities
                .FirstOrDefaultAsync(e => e.AppId == appId && e.EntityName == entityName && e.RecordId == recordId)
                .ConfigureAwait(false);

            if (record == null)
            {
                return NotFound();
            }

            var existing = JsonHelper.ParseObject(record.DataJson);
            foreach (var kvp in data)
            {
                existing[kvp.Key] = kvp.Value;
            }

            var normalized = NormalizeEntityData(existing, recordId);
            record.DataJson = normalized.ToJsonString();
            record.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync().ConfigureAwait(false);
            return Ok(normalized);
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteEntity(string appId, string entityName, string id)
        {
            if (!Guid.TryParse(id, out var recordId))
            {
                return NotFound();
            }

            var record = await _db.Entities
                .FirstOrDefaultAsync(e => e.AppId == appId && e.EntityName == entityName && e.RecordId == recordId)
                .ConfigureAwait(false);

            if (record == null)
            {
                return NotFound();
            }

            _db.Entities.Remove(record);
            await _db.SaveChangesAsync().ConfigureAwait(false);
            return NoContent();
        }

        [HttpDelete]
        public async Task<IActionResult> DeleteMany(string appId, string entityName, [FromBody] JsonObject query)
        {
            var items = await _db.Entities
                .Where(e => e.AppId == appId && e.EntityName == entityName)
                .ToListAsync()
                .ConfigureAwait(false);

            var matching = items.Where(item => JsonHelper.MatchesQuery(JsonHelper.ParseObject(item.DataJson), query)).ToList();
            _db.Entities.RemoveRange(matching);
            await _db.SaveChangesAsync().ConfigureAwait(false);
            return NoContent();
        }

        [HttpPost("bulk")]
        public async Task<IActionResult> BulkCreate(string appId, string entityName, [FromBody] JsonArray records)
        {
            var created = new List<JsonObject>();
            foreach (var item in records)
            {
                if (item is not JsonObject data)
                {
                    continue;
                }

                var entityId = Guid.NewGuid();
                var record = new EntityRecord
                {
                    RecordId = entityId,
                    AppId = appId,
                    EntityName = entityName,
                    CreatedAt = DateTime.UtcNow,
                    UpdatedAt = DateTime.UtcNow
                };

                var normalized = NormalizeEntityData(data, entityId);
                record.DataJson = normalized.ToJsonString();
                _db.Entities.Add(record);
                created.Add(normalized);
            }

            await _db.SaveChangesAsync().ConfigureAwait(false);
            return Ok(created);
        }

        [HttpPut("bulk")]
        public async Task<IActionResult> BulkUpdate(string appId, string entityName, [FromBody] JsonArray updates)
        {
            var updated = new List<JsonObject>();

            foreach (var item in updates)
            {
                if (item is not JsonObject updateObject || !updateObject.TryGetPropertyValue("id", out var idValue) || idValue is null)
                {
                    continue;
                }

                var idString = idValue.ToString();
                if (!Guid.TryParse(idString, out var recordId))
                {
                    continue;
                }

                var record = await _db.Entities
                    .FirstOrDefaultAsync(e => e.AppId == appId && e.EntityName == entityName && e.RecordId == recordId)
                    .ConfigureAwait(false);
                if (record == null)
                {
                    continue;
                }

                var existing = JsonHelper.ParseObject(record.DataJson);
                foreach (var kvp in updateObject)
                {
                    if (kvp.Key == "id")
                    {
                        continue;
                    }
                    existing[kvp.Key] = kvp.Value;
                }

                var normalized = NormalizeEntityData(existing, recordId);
                record.DataJson = normalized.ToJsonString();
                record.UpdatedAt = DateTime.UtcNow;
                updated.Add(normalized);
            }

            await _db.SaveChangesAsync().ConfigureAwait(false);
            return Ok(updated);
        }

        [HttpPatch("update-many")]
        public async Task<IActionResult> UpdateMany(string appId, string entityName, [FromBody] JsonObject body)
        {
            var query = body["query"]?.AsObject() ?? new JsonObject();
            var data = body["data"]?.AsObject() ?? new JsonObject();
            var items = await _db.Entities
                .Where(e => e.AppId == appId && e.EntityName == entityName)
                .ToListAsync()
                .ConfigureAwait(false);

            var updated = new List<JsonObject>();
            foreach (var item in items)
            {
                var recordJson = JsonHelper.ParseObject(item.DataJson);
                if (!JsonHelper.MatchesQuery(recordJson, query))
                {
                    continue;
                }

                foreach (var kvp in data)
                {
                    recordJson[kvp.Key] = kvp.Value;
                }

                item.DataJson = NormalizeEntityData(recordJson, item.RecordId).ToJsonString();
                item.UpdatedAt = DateTime.UtcNow;
                updated.Add(JsonHelper.ParseObject(item.DataJson));
            }

            await _db.SaveChangesAsync().ConfigureAwait(false);
            return Ok(updated);
        }

        [HttpPost("import")]
        public IActionResult ImportEntities() => StatusCode(501, new { message = "Import not implemented in this backend." });

        [HttpGet("me")]
        public async Task<IActionResult> GetCurrentUser(string appId, string entityName)
        {
            if (!string.Equals(entityName, "User", StringComparison.OrdinalIgnoreCase))
            {
                return NotFound();
            }

            var record = await _db.Entities
                .Where(e => e.AppId == appId && e.EntityName == "User")
                .AsAsyncEnumerable()
                .FirstOrDefaultAsync()
                .ConfigureAwait(false);

            if (record == null)
            {
                return NotFound();
            }

            return Ok(JsonHelper.SanitizeUserData(JsonHelper.ParseObject(record.DataJson)));
        }

        [HttpPut("me")]
        public async Task<IActionResult> UpdateCurrentUser(string appId, string entityName, [FromBody] JsonObject updates)
        {
            if (!string.Equals(entityName, "User", StringComparison.OrdinalIgnoreCase))
            {
                return NotFound();
            }

            var record = await _db.Entities
                .Where(e => e.AppId == appId && e.EntityName == "User")
                .AsAsyncEnumerable()
                .FirstOrDefaultAsync()
                .ConfigureAwait(false);

            if (record == null)
            {
                return NotFound();
            }

            var existing = JsonHelper.ParseObject(record.DataJson);
            foreach (var kvp in updates)
            {
                if (kvp.Key is "password" or "password_hash" or "otp_code" or "otp_expires_at" or "reset_token" or "reset_token_expires_at")
                {
                    continue;
                }
                existing[kvp.Key] = kvp.Value;
            }

            record.DataJson = existing.ToJsonString();
            record.UpdatedAt = DateTime.UtcNow;
            await _db.SaveChangesAsync().ConfigureAwait(false);
            return Ok(JsonHelper.SanitizeUserData(existing));
        }

        private static JsonObject NormalizeEntityData(JsonObject data, Guid entityId)
        {
            var normalized = new JsonObject();
            foreach (var kvp in data)
            {
                normalized[kvp.Key] = kvp.Value?.DeepClone();
            }

            normalized["id"] = entityId.ToString();
            return normalized;
        }

        private static JsonObject ProjectFields(JsonObject source, HashSet<string> fields)
        {
            var result = new JsonObject();
            foreach (var field in fields)
            {
                if (source.TryGetPropertyValue(field, out var value))
                {
                    result[field] = value;
                }
            }
            if (!result.ContainsKey("id") && source.TryGetPropertyValue("id", out var idValue))
            {
                result["id"] = idValue;
            }
            return result;
        }

        private static IEnumerable<JsonObject> ApplySort(IEnumerable<JsonObject> source, string sort)
        {
            var descending = sort.StartsWith("-");
            var field = descending ? sort[1..] : sort;
            var ordered = descending
                ? source.OrderByDescending(item => JsonHelper.GetSortKey(item, field), Comparer<object?>.Create(CompareSortKeys))
                : source.OrderBy(item => JsonHelper.GetSortKey(item, field), Comparer<object?>.Create(CompareSortKeys));
            return ordered;
        }

        private static int CompareSortKeys(object? a, object? b)
        {
            if (a == null && b == null)
            {
                return 0;
            }
            if (a == null)
            {
                return 1;
            }
            if (b == null)
            {
                return -1;
            }

            if (a is IComparable comparableA && b is IComparable comparableB && a.GetType() == b.GetType())
            {
                return comparableA.CompareTo(comparableB);
            }

            return string.Compare(a.ToString(), b.ToString(), StringComparison.Ordinal);
        }
    }
}
