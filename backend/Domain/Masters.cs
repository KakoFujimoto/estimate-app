using System.ComponentModel.DataAnnotations;

namespace EstimateApp.Api.Domain;

// units (単位)
public abstract class UnitBase
{
    public int Id { get; set; }
    public int CompaniesId { get; set; }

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
public abstract class ConstructionTypeBase
{
    public int Id { get; set; }
    public int CompaniesId { get; set; }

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
public abstract class ConstructionSiteBase
{
    public int Id { get; set; }
    public int CompaniesId { get; set; }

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
