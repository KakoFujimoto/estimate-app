using System.ComponentModel.DataAnnotations;

namespace EstimateApp.Api.Domain;

/// <summary>Columns of companies. Shared by the live table and companies_deleted.</summary>
public abstract class CompanyBase
{
    public int Id { get; set; }

    [MaxLength(50)]
    public string? Name { get; set; }

    [MaxLength(100)]
    public string? Address { get; set; }

    [MaxLength(20)]
    public string? Tel { get; set; }

    [MaxLength(20)]
    public string? Fax { get; set; }

    [MaxLength(14)]
    public string? InvoiceNumber { get; set; }

    [MaxLength(100)]
    public string? SealUrl { get; set; }

    [MaxLength(100)]
    public string? LogoUrl { get; set; }

    /// <summary>Japanese postal code, e.g. 150-0001.</summary>
    [MaxLength(8)]
    public string? PostalCode { get; set; }

    /// <summary>Optional default template (estimation_headers.is_template = true) for this company.</summary>
    public int? DefaultTemplateHeaderId { get; set; }
}

public class Company : CompanyBase
{
}

public class CompanyDeleted : CompanyBase, IDeletedRecord
{
    public DateTime DeletedAt { get; set; }
    public int? DeletedBy { get; set; }
}
