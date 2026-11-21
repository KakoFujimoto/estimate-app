namespace EstimateApp.Api.Domain;

/// <summary>Audit columns shared by most live tables (created_at / created_by / updated_at / updated_by).</summary>
public interface IAuditable
{
    DateTime? CreatedAt { get; set; }
    int? CreatedBy { get; set; }
    DateTime? UpdatedAt { get; set; }
    int? UpdatedBy { get; set; }
}

/// <summary>Extra columns carried by every *_deleted table.</summary>
public interface IDeletedRecord
{
    DateTime DeletedAt { get; set; }
    int? DeletedBy { get; set; }
}

public static class AuditExtensions
{
    public static void StampCreated(this IAuditable entity, int? userId)
    {
        var now = DateTime.UtcNow;
        entity.CreatedAt = now;
        entity.CreatedBy = userId;
        entity.UpdatedAt = now;
        entity.UpdatedBy = userId;
    }

    public static void StampUpdated(this IAuditable entity, int? userId)
    {
        entity.UpdatedAt = DateTime.UtcNow;
        entity.UpdatedBy = userId;
    }
}
