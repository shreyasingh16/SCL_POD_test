using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace Backend.Models
{
    public class EntityRecord
    {
        [Key]
        public Guid RecordId { get; set; }

        [Required]
        public string AppId { get; set; } = string.Empty;

        [Required]
        public string EntityName { get; set; } = string.Empty;

        [Required]
        [Column(TypeName = "TEXT")]
        public string DataJson { get; set; } = "{}";

        public DateTime CreatedAt { get; set; }

        public DateTime UpdatedAt { get; set; }
    }
}
