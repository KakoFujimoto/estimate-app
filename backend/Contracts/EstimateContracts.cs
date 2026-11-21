using System.ComponentModel.DataAnnotations;

namespace EstimateApp.Api.Contracts;

public class EstimateListItemDto
{
    public int Id { get; set; }
    public string? Title { get; set; }
    public string? EstimateNumber { get; set; }
    public string? EstimateName { get; set; }
    public string? AddressName { get; set; }
    public int? PersonInChargeId { get; set; }
    public string? PersonInChargeName { get; set; }
    public DateOnly? IssueDate { get; set; }
    public bool IsTemplate { get; set; }
    public DateTime? UpdatedAt { get; set; }

    /// <summary>Deletion time (UTC). Only set for items of the trash list, null for live estimates.</summary>
    public DateTime? DeletedAt { get; set; }

    // Derived
    public decimal Subtotal { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal Total { get; set; }
    public decimal GrossProfitRate { get; set; }
}

/// <summary>One estimate line = one breakdown + one item (1:1).</summary>
public class EstimateLineDto
{
    /// <summary>estimation_breakdowns.id</summary>
    public int Id { get; set; }

    /// <summary>estimation_items.id</summary>
    public int? ItemId { get; set; }

    /// <summary>Parent breakdown id (null = root).</summary>
    public int? ParentId { get; set; }

    public int SortOrder { get; set; }
    public string? Name { get; set; }
    public string? ConstructionType { get; set; }
    public string? ConstructionSite { get; set; }
    public string? Summary { get; set; }
    public string? Memo1 { get; set; }
    public string? Memo2 { get; set; }
    public decimal? Amount { get; set; }
    public int UnitId { get; set; }
    public string? UnitName { get; set; }
    public int? BasicUnitPrice { get; set; }
    public int? EstimatedUnitPrice { get; set; }
    public decimal? PlannedGrossProfitRate { get; set; }
    public bool IsStatutoryWelfareExpenses { get; set; }
    public bool IsTaxExempt { get; set; }
    public decimal TaxRate { get; set; }

    // Derived
    public decimal CostAmount { get; set; }
    public decimal EstimatedAmount { get; set; }
}

/// <summary>科目内訳: estimated amount per root breakdown (including descendants).</summary>
public class BreakdownSummaryDto
{
    public int BreakdownId { get; set; }
    public string? Name { get; set; }
    public decimal Amount { get; set; }
}

public class EstimateDetailDto
{
    public int Id { get; set; }
    public int CompaniesId { get; set; }
    public string? Title { get; set; }
    public string? AddressName { get; set; }
    public int? PersonInChargeId { get; set; }
    public string? PersonInChargeName { get; set; }
    public DateOnly? ConstructionStartDate { get; set; }
    public DateOnly? ConstructionEndDate { get; set; }
    public string? EstimateNumber { get; set; }
    public string? EstimateName { get; set; }
    public string? EstimateAddress { get; set; }
    public DateOnly? IssueDate { get; set; }
    public DateOnly? DateOfExpiry { get; set; }
    public bool IsTemplate { get; set; }
    public string? Remarks { get; set; }
    public string? CompanyAddress { get; set; }
    public string? CompanySealUrl { get; set; }
    public string? CompanyLogoUrl { get; set; }
    public string? CompanyInvoiceNumber { get; set; }
    public string? CompanyPostalCode { get; set; }
    public decimal? ContingencyCostRate { get; set; }
    public DateTime? CreatedAt { get; set; }
    public int? CreatedBy { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public int? UpdatedBy { get; set; }

    // Derived (not stored)
    public decimal CostTotal { get; set; }
    public decimal Subtotal { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal Total { get; set; }
    public decimal StatutoryWelfareExpenses { get; set; }
    public decimal GrossProfitRate { get; set; }
    public List<BreakdownSummaryDto> BreakdownSummary { get; set; } = [];

    public List<EstimateLineDto> Items { get; set; } = [];
}

public class EstimateLineInputDto
{
    /// <summary>Existing breakdown id when updating a saved line; omit/0 for new lines.</summary>
    public int? Id { get; set; }

    /// <summary>Client-side key of this line (falls back to its index in the list).</summary>
    public int? ClientKey { get; set; }

    /// <summary>ClientKey of the parent line (null = root).</summary>
    public int? ParentClientKey { get; set; }

    /// <summary>Alternative to ParentClientKey: id of an already saved parent line.</summary>
    public int? ParentId { get; set; }

    [StringLength(100)]
    public string? Name { get; set; }

    [StringLength(100)]
    public string? ConstructionType { get; set; }

    [StringLength(100)]
    public string? ConstructionSite { get; set; }

    [StringLength(100)]
    public string? Summary { get; set; }

    [StringLength(1000)]
    public string? Memo1 { get; set; }

    [StringLength(1000)]
    public string? Memo2 { get; set; }

    public decimal? Amount { get; set; }

    [Required]
    public int? UnitId { get; set; }

    public int? BasicUnitPrice { get; set; }

    /// <summary>If omitted, derived from BasicUnitPrice and PlannedGrossProfitRate when both are given.</summary>
    public int? EstimatedUnitPrice { get; set; }

    [Range(0, 0.999)]
    public decimal? PlannedGrossProfitRate { get; set; }

    public bool IsStatutoryWelfareExpenses { get; set; }
    public bool IsTaxExempt { get; set; }

    [Range(0, 100)]
    public decimal TaxRate { get; set; } = 10;

    public int? SortOrder { get; set; }
}

public class EstimateWriteDto
{
    [StringLength(50)]
    public string? Title { get; set; }

    [StringLength(50)]
    public string? AddressName { get; set; }

    public int? PersonInChargeId { get; set; }
    public DateOnly? ConstructionStartDate { get; set; }
    public DateOnly? ConstructionEndDate { get; set; }

    /// <summary>Auto-numbered (EST-yyyy-nnn) on create when blank and not a template.</summary>
    [StringLength(50)]
    public string? EstimateNumber { get; set; }

    [StringLength(100)]
    public string? EstimateName { get; set; }

    [StringLength(100)]
    public string? EstimateAddress { get; set; }

    public DateOnly? IssueDate { get; set; }
    public DateOnly? DateOfExpiry { get; set; }
    public bool IsTemplate { get; set; }

    [StringLength(100)]
    public string? Remarks { get; set; }

    // Snapshot fields. Omit to take the current company values (create) / keep stored values (update).
    [StringLength(100)]
    public string? CompanyAddress { get; set; }

    [StringLength(100)]
    public string? CompanySealUrl { get; set; }

    [StringLength(100)]
    public string? CompanyLogoUrl { get; set; }

    [StringLength(14)]
    public string? CompanyInvoiceNumber { get; set; }

    [StringLength(8)]
    public string? CompanyPostalCode { get; set; }

    [Range(0, 0.999)]
    public decimal? ContingencyCostRate { get; set; }

    public List<EstimateLineInputDto> Items { get; set; } = [];
}

public class EstimateCopyRequest
{
    /// <summary>true = save the copy as a template; false (default) = a normal estimate.</summary>
    public bool AsTemplate { get; set; }
}
