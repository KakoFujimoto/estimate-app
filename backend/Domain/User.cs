using System.ComponentModel.DataAnnotations;

namespace EstimateApp.Api.Domain;

/// <summary>Columns of users (no is_deleted: deletions move the row to users_deleted).</summary>
public abstract class UserBase : IAuditable
{
    public int Id { get; set; }

    public int CompaniesId { get; set; }

    [Required, MaxLength(20)]
    public string LoginId { get; set; } = string.Empty;

    [Required, MaxLength(255)]
    public string PasswordBcrypt { get; set; } = string.Empty;

    [Required, MaxLength(50)]
    public string Name { get; set; } = string.Empty;

    [MaxLength(20)]
    public string? PhoneNumber { get; set; }

    public bool IsAdministrator { get; set; }

    public DateTime? CreatedAt { get; set; }
    public int? CreatedBy { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public int? UpdatedBy { get; set; }
}

public class User : UserBase
{
}

public class UserDeleted : UserBase, IDeletedRecord
{
    public DateTime DeletedAt { get; set; }
    public int? DeletedBy { get; set; }
}
