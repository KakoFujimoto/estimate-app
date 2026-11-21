using System.ComponentModel.DataAnnotations;

namespace EstimateApp.Api.Domain;

// parent_estimate_bindings (親見積紐付け)
// The total amount is derived from the children and is not stored.
public abstract class ParentEstimateBindingBase : IAuditable
{
    public int Id { get; set; }

    public int CompaniesId { get; set; }

    [Required, MaxLength(100)]
    public string Title { get; set; } = string.Empty;

    [MaxLength(50)]
    public string? BindingNumber { get; set; }

    public int ParentHeaderId { get; set; }

    public DateOnly? IssueDate { get; set; }

    public DateOnly? DateOfExpiry { get; set; }

    [MaxLength(100)]
    public string? Remarks { get; set; }

    public DateTime? CreatedAt { get; set; }
    public int? CreatedBy { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public int? UpdatedBy { get; set; }
}

public class ParentEstimateBinding : ParentEstimateBindingBase
{
    public EstimationHeader ParentHeader { get; set; } = null!;
    public List<ParentEstimateBindingChild> Children { get; set; } = [];
}

public class ParentEstimateBindingDeleted : ParentEstimateBindingBase, IDeletedRecord
{
    public DateTime DeletedAt { get; set; }
    public int? DeletedBy { get; set; }
}

// parent_estimate_binding_children (親見積紐付け子)
public abstract class ParentEstimateBindingChildBase : IAuditable
{
    public int Id { get; set; }

    /// <summary>parent_estimate_bindings_id</summary>
    public int BindingId { get; set; }

    public int ChildHeaderId { get; set; }

    public int SortOrder { get; set; }

    public DateTime? CreatedAt { get; set; }
    public int? CreatedBy { get; set; }
    public DateTime? UpdatedAt { get; set; }
    public int? UpdatedBy { get; set; }
}

public class ParentEstimateBindingChild : ParentEstimateBindingChildBase
{
    public ParentEstimateBinding Binding { get; set; } = null!;
    public EstimationHeader ChildHeader { get; set; } = null!;
}

public class ParentEstimateBindingChildDeleted : ParentEstimateBindingChildBase, IDeletedRecord
{
    public DateTime DeletedAt { get; set; }
    public int? DeletedBy { get; set; }
}
