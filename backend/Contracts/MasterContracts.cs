using System.ComponentModel.DataAnnotations;

namespace EstimateApp.Api.Contracts;

public class CompanyDto
{
    public int Id { get; set; }

    [StringLength(50)]
    public string? Name { get; set; }

    [StringLength(100)]
    public string? Address { get; set; }

    [StringLength(20)]
    public string? Tel { get; set; }

    [StringLength(20)]
    public string? Fax { get; set; }

    [StringLength(14)]
    public string? InvoiceNumber { get; set; }

    [StringLength(100)]
    public string? SealUrl { get; set; }

    [StringLength(100)]
    public string? LogoUrl { get; set; }

    [StringLength(8)]
    public string? PostalCode { get; set; }

    /// <summary>estimation_headers.id of the company default template (null = none).</summary>
    public int? DefaultTemplateHeaderId { get; set; }
}

public class UnitDto
{
    public int Id { get; set; }

    /// <summary>Display order (read-only; change via the reorder endpoint).</summary>
    public int SortOrder { get; set; }

    [Required, StringLength(100)]
    public string? Name { get; set; }
}

public class ConstructionTypeDto
{
    public int Id { get; set; }

    /// <summary>Display order (read-only; change via the reorder endpoint).</summary>
    public int SortOrder { get; set; }

    [Required, StringLength(100)]
    public string? Name { get; set; }
}

public class ConstructionSiteDto
{
    public int Id { get; set; }

    /// <summary>Display order (read-only; change via the reorder endpoint).</summary>
    public int SortOrder { get; set; }

    [Required, StringLength(100)]
    public string? Name { get; set; }
}

public class UserDto
{
    public int Id { get; set; }
    public int CompaniesId { get; set; }
    public string LoginId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }
    public bool IsAdministrator { get; set; }
}

public class UserWriteDto
{
    [Required, StringLength(20)]
    public string LoginId { get; set; } = string.Empty;

    /// <summary>Required on create. On update, omit to keep the current password.</summary>
    [StringLength(72, MinimumLength = 4)]
    public string? Password { get; set; }

    [Required, StringLength(50)]
    public string Name { get; set; } = string.Empty;

    [StringLength(20)]
    public string? PhoneNumber { get; set; }

    public bool IsAdministrator { get; set; }
}

/// <summary>New display order of a master list: every id of the company, first = top.</summary>
public class ReorderDto
{
    [Required]
    public List<int> Ids { get; set; } = [];
}
