using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;

namespace EstimateApp.Api.Domain;

// ---------------------------------------------------------------------------
// estimation_headers (見積表紙)
// Derived attributes in the ER (法定福利費 / 合計金額 / 科目内訳) are NOT stored.
// ---------------------------------------------------------------------------
public abstract class EstimationHeaderBase : IAuditable
{
    public int Id { get; set; }

    public int CompaniesId { get; set; }

    [MaxLength(50)]
    public string? Title { get; set; }

    [MaxLength(50)]
    public string? AddressName { get; set; }

    public int? PersonInChargeId { get; set; }

    public DateOnly? ConstructionEndDate { get; set; }

    [MaxLength(50)]
    public string? EstimateNumber { get; set; }

    [MaxLength(100)]
    public string? EstimateName { get; set; }

    [MaxLength(100)]
    public string? EstimateAddress { get; set; }

    public DateOnly? IssueDate { get; set; }

    public DateOnly? ConstructionStartDate { get; set; }

    public DateOnly? DateOfExpiry { get; set; }

    /// <summary>Template flag. Templates are excluded from the normal estimate list.</summary>
    public bool IsTemplate { get; set; }

    public DateTime? CreatedAt { get; set; }
    public int? CreatedBy { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public int? UpdatedBy { get; set; }

    [MaxLength(100)]
    public string? Remarks { get; set; }

    // Snapshot of company data at issue time.
    [MaxLength(100)]
    public string? CompanyAddress { get; set; }

    [MaxLength(100)]
    public string? CompanySealUrl { get; set; }

    [MaxLength(100)]
    public string? CompanyLogoUrl { get; set; }

    [MaxLength(14)]
    public string? CompanyInvoiceNumber { get; set; }

    [MaxLength(8)]
    public string? CompanyPostalCode { get; set; }

    [Column(TypeName = "decimal(4,3)")]
    public decimal? ContingencyCostRate { get; set; }
}

public class EstimationHeader : EstimationHeaderBase
{
    public User? PersonInCharge { get; set; }
    public List<EstimationBreakdown> Breakdowns { get; set; } = [];
}

public class EstimationHeaderDeleted : EstimationHeaderBase, IDeletedRecord
{
    public DateTime DeletedAt { get; set; }
    public int? DeletedBy { get; set; }
}

// ---------------------------------------------------------------------------
// estimation_breakdowns (内訳階層)
// ---------------------------------------------------------------------------
public abstract class EstimationBreakdownBase : IAuditable
{
    public int Id { get; set; }

    /// <summary>estimation_headers_id</summary>
    public int HeadersId { get; set; }

    [MaxLength(50)]
    public string? Name { get; set; }

    public int? ParentId { get; set; }

    public int? SortOrder { get; set; }

    public DateTime? CreatedAt { get; set; }
    public int? CreatedBy { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public int? UpdatedBy { get; set; }
}

public class EstimationBreakdown : EstimationBreakdownBase
{
    public EstimationHeader Header { get; set; } = null!;
    public EstimationBreakdown? Parent { get; set; }
    public List<EstimationItem> Items { get; set; } = [];
}

public class EstimationBreakdownDeleted : EstimationBreakdownBase, IDeletedRecord
{
    public DateTime DeletedAt { get; set; }
    public int? DeletedBy { get; set; }
}

// ---------------------------------------------------------------------------
// estimation_items (明細)
// ---------------------------------------------------------------------------
public abstract class EstimationItemBase : IAuditable
{
    public int Id { get; set; }

    /// <summary>estimation_breakdowns_id</summary>
    public int BreakdownsId { get; set; }

    [MaxLength(100)]
    public string? Name { get; set; }

    [MaxLength(100)]
    public string? ConstructionType { get; set; }

    [MaxLength(100)]
    public string? ConstructionSite { get; set; }

    [MaxLength(100)]
    public string? Summary { get; set; }

    [MaxLength(1000)]
    public string? Memo1 { get; set; }

    [MaxLength(1000)]
    public string? Memo2 { get; set; }

    [Column(TypeName = "decimal(12,4)")]
    public decimal? Amount { get; set; }

    /// <summary>Column "unit" (FK units.id).</summary>
    public int UnitId { get; set; }

    public int? BasicUnitPrice { get; set; }

    public int? EstimatedUnitPrice { get; set; }

    [Column(TypeName = "decimal(4,3)")]
    public decimal? PlannedGrossProfitRate { get; set; }

    public bool IsStatutoryWelfareExpenses { get; set; }

    public bool IsTaxExempt { get; set; }

    /// <summary>Tax rate (%) snapshot at issue time. Not a reference to the master.</summary>
    [Column(TypeName = "decimal(5,2)")]
    public decimal TaxRate { get; set; }

    public DateTime? CreatedAt { get; set; }
    public int? CreatedBy { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public int? UpdatedBy { get; set; }

    public int? SortOrder { get; set; }
}

public class EstimationItem : EstimationItemBase
{
    public EstimationBreakdown Breakdown { get; set; } = null!;
    public Unit Unit { get; set; } = null!;
}

public class EstimationItemDeleted : EstimationItemBase, IDeletedRecord
{
    public DateTime DeletedAt { get; set; }
    public int? DeletedBy { get; set; }
}
