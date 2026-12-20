using System.ComponentModel.DataAnnotations;

namespace EstimateApp.Api.Domain;

/// <summary>Company master rows that the user can reorder (units / construction types / sites).</summary>
public interface IOrderedMaster
{
    int Id { get; set; }
    int CompaniesId { get; set; }

    /// <summary>Display order inside the company (ascending, 1-based). Maintained by the master screen.</summary>
    int SortOrder { get; set; }
}

// units (単位)
public abstract class UnitBase : IOrderedMaster
{
    public int Id { get; set; }
    public int CompaniesId { get; set; }
    public int SortOrder { get; set; }

    [MaxLength(100)]
    public string? Name { get; set; }
}

public class Unit : UnitBase
{
}

public class UnitDeleted : UnitBase, IDeletedRecord
{
    public DateTime DeletedAt { get; set; }
    public int? DeletedBy { get; set; }
}

// construction_types (工事種類)
public abstract class ConstructionTypeBase : IOrderedMaster
{
    public int Id { get; set; }
    public int CompaniesId { get; set; }
    public int SortOrder { get; set; }

    [MaxLength(100)]
    public string? Name { get; set; }
}

public class ConstructionType : ConstructionTypeBase
{
}

public class ConstructionTypeDeleted : ConstructionTypeBase, IDeletedRecord
{
    public DateTime DeletedAt { get; set; }
    public int? DeletedBy { get; set; }
}

// construction_sites (工事場所)
public abstract class ConstructionSiteBase : IOrderedMaster
{
    public int Id { get; set; }
    public int CompaniesId { get; set; }
    public int SortOrder { get; set; }

    [MaxLength(100)]
    public string? Name { get; set; }
}

public class ConstructionSite : ConstructionSiteBase
{
}

public class ConstructionSiteDeleted : ConstructionSiteBase, IDeletedRecord
{
    public DateTime DeletedAt { get; set; }
    public int? DeletedBy { get; set; }
}
