using System.ComponentModel.DataAnnotations;

namespace EstimateApp.Api.Contracts;

public class BindingChildDto
{
    public int Id { get; set; }
    public int ChildHeaderId { get; set; }
    public int SortOrder { get; set; }
    public string? Title { get; set; }
    public string? EstimateNumber { get; set; }
    public string? EstimateName { get; set; }
    public decimal Subtotal { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal Total { get; set; }
}

public class BindingListItemDto
{
    public int Id { get; set; }
    public string Title { get; set; } = string.Empty;
    public string? BindingNumber { get; set; }
    public int ParentHeaderId { get; set; }
    public string? ParentHeaderTitle { get; set; }
    public DateOnly? IssueDate { get; set; }
    public DateOnly? DateOfExpiry { get; set; }
    public int ChildCount { get; set; }
    public DateTime? UpdatedAt { get; set; }

    // Derived from the children
    public decimal Subtotal { get; set; }
    public decimal TaxAmount { get; set; }
    public decimal Total { get; set; }
}

public class BindingDetailDto : BindingListItemDto
{
    public int CompaniesId { get; set; }
    public string? Remarks { get; set; }
    public DateTime? CreatedAt { get; set; }
    public int? CreatedBy { get; set; }
    public int? UpdatedBy { get; set; }
    public List<BindingChildDto> Children { get; set; } = [];
}

public class BindingChildInputDto
{
    [Required]
    public int? ChildHeaderId { get; set; }

    public int? SortOrder { get; set; }
}

public class BindingWriteDto
{
    [Required, StringLength(100)]
    public string Title { get; set; } = string.Empty;

    /// <summary>Auto-numbered (BND-yyyy-nnn) on create when blank.</summary>
    [StringLength(50)]
    public string? BindingNumber { get; set; }

    [Required]
    public int? ParentHeaderId { get; set; }

    public DateOnly? IssueDate { get; set; }
    public DateOnly? DateOfExpiry { get; set; }

    [StringLength(100)]
    public string? Remarks { get; set; }

    public List<BindingChildInputDto> Children { get; set; } = [];
}
