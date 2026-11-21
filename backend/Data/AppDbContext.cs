using System.Text.RegularExpressions;
using EstimateApp.Api.Domain;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

namespace EstimateApp.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    // Live tables
    public DbSet<Company> Companies => Set<Company>();
    public DbSet<User> Users => Set<User>();
    public DbSet<EstimationHeader> Headers => Set<EstimationHeader>();
    public DbSet<EstimationBreakdown> Breakdowns => Set<EstimationBreakdown>();
    public DbSet<EstimationItem> Items => Set<EstimationItem>();
    public DbSet<Unit> Units => Set<Unit>();
    public DbSet<ConstructionType> ConstructionTypes => Set<ConstructionType>();
    public DbSet<ConstructionSite> ConstructionSites => Set<ConstructionSite>();
    public DbSet<ParentEstimateBinding> Bindings => Set<ParentEstimateBinding>();
    public DbSet<ParentEstimateBindingChild> BindingChildren => Set<ParentEstimateBindingChild>();

    // Deletion tables (same columns + deleted_at + deleted_by)
    public DbSet<CompanyDeleted> CompaniesDeleted => Set<CompanyDeleted>();
    public DbSet<UserDeleted> UsersDeleted => Set<UserDeleted>();
    public DbSet<EstimationHeaderDeleted> HeadersDeleted => Set<EstimationHeaderDeleted>();
    public DbSet<EstimationBreakdownDeleted> BreakdownsDeleted => Set<EstimationBreakdownDeleted>();
    public DbSet<EstimationItemDeleted> ItemsDeleted => Set<EstimationItemDeleted>();
    public DbSet<UnitDeleted> UnitsDeleted => Set<UnitDeleted>();
    public DbSet<ConstructionTypeDeleted> ConstructionTypesDeleted => Set<ConstructionTypeDeleted>();
    public DbSet<ConstructionSiteDeleted> ConstructionSitesDeleted => Set<ConstructionSiteDeleted>();
    public DbSet<ParentEstimateBindingDeleted> BindingsDeleted => Set<ParentEstimateBindingDeleted>();
    public DbSet<ParentEstimateBindingChildDeleted> BindingChildrenDeleted => Set<ParentEstimateBindingChildDeleted>();

    /// <summary>
    /// Deletion-table pattern: copies <paramref name="live"/> into its *_deleted table
    /// (same values + DeletedAt/DeletedBy) and removes the live row. Both changes are
    /// committed by the caller's next SaveChanges (one transaction).
    /// Pass the same <paramref name="deletedAt"/> for every row of one logical delete (default: UtcNow)
    /// so the rows belonging together can be identified later.
    /// </summary>
    public TDeleted SoftDelete<TLive, TDeleted>(TLive live, int? deletedBy, DateTime? deletedAt = null)
        where TLive : class
        where TDeleted : class, IDeletedRecord, new()
    {
        var deleted = new TDeleted
        {
            DeletedAt = deletedAt ?? DateTime.UtcNow,
            DeletedBy = deletedBy,
        };
        // The key must be set before Add (several deleted rows of one type can be tracked at once).
        var originalId = typeof(TLive).GetProperty("Id")!.GetValue(live);
        typeof(TDeleted).GetProperty("Id")!.SetValue(deleted, originalId);
        Add(deleted);
        // Copies every scalar column with a matching property name (including Id).
        Entry(deleted).CurrentValues.SetValues(live);
        Remove(live);
        return deleted;
    }

    protected override void OnModelCreating(ModelBuilder b)
    {
        // ---- live tables -------------------------------------------------
        b.Entity<Company>(e =>
        {
            e.ToTable("companies");
            e.HasKey(x => x.Id);
            // default_template_header_id is a logical FK to estimation_headers (templates only).
            // No DB FK: companies ↔ headers would otherwise form a create-order cycle.
            // Integrity is enforced in MastersController / EstimatesController.Delete.
        });

        b.Entity<User>(e =>
        {
            e.ToTable("users");
            e.HasKey(x => x.Id);
            e.HasOne<Company>().WithMany().HasForeignKey(x => x.CompaniesId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.CompaniesId, x.LoginId }).IsUnique().HasDatabaseName("users_UK01");
        });

        b.Entity<Unit>(e =>
        {
            e.ToTable("units");
            e.HasKey(x => x.Id);
            e.HasOne<Company>().WithMany().HasForeignKey(x => x.CompaniesId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<ConstructionType>(e =>
        {
            e.ToTable("construction_types");
            e.HasKey(x => x.Id);
            e.HasOne<Company>().WithMany().HasForeignKey(x => x.CompaniesId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.CompaniesId, x.Name })
                .IsUnique()
                .HasDatabaseName("construction_types_UK1")
                .HasFilter("[name] IS NOT NULL");
        });

        b.Entity<ConstructionSite>(e =>
        {
            e.ToTable("construction_sites");
            e.HasKey(x => x.Id);
            e.HasOne<Company>().WithMany().HasForeignKey(x => x.CompaniesId).OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.CompaniesId, x.Name })
                .IsUnique()
                .HasDatabaseName("construction_sites_UK1")
                .HasFilter("[name] IS NOT NULL");
        });

        b.Entity<EstimationHeader>(e =>
        {
            e.ToTable("estimation_headers");
            e.HasKey(x => x.Id);
            e.HasOne<Company>().WithMany().HasForeignKey(x => x.CompaniesId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.PersonInCharge).WithMany().HasForeignKey(x => x.PersonInChargeId)
                .OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.CompaniesId, x.EstimateNumber })
                .IsUnique()
                .HasDatabaseName("estimation_headers_UK1")
                .HasFilter("[estimate_number] IS NOT NULL");
        });

        b.Entity<EstimationBreakdown>(e =>
        {
            e.ToTable("estimation_breakdowns");
            e.HasKey(x => x.Id);
            e.HasOne(x => x.Header).WithMany(h => h.Breakdowns).HasForeignKey(x => x.HeadersId)
                .OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Parent).WithMany().HasForeignKey(x => x.ParentId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<EstimationItem>(e =>
        {
            e.ToTable("estimation_items");
            e.HasKey(x => x.Id);
            e.HasOne(x => x.Breakdown).WithMany(x => x.Items).HasForeignKey(x => x.BreakdownsId)
                .OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.Unit).WithMany().HasForeignKey(x => x.UnitId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<ParentEstimateBinding>(e =>
        {
            e.ToTable("parent_estimate_bindings");
            e.HasKey(x => x.Id);
            e.HasOne<Company>().WithMany().HasForeignKey(x => x.CompaniesId).OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.ParentHeader).WithMany().HasForeignKey(x => x.ParentHeaderId)
                .OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.CompaniesId, x.BindingNumber })
                .IsUnique()
                .HasDatabaseName("parent_estimate_bindings_UK1")
                .HasFilter("[binding_number] IS NOT NULL");
        });

        b.Entity<ParentEstimateBindingChild>(e =>
        {
            e.ToTable("parent_estimate_binding_children");
            e.HasKey(x => x.Id);
            e.HasOne(x => x.Binding).WithMany(x => x.Children).HasForeignKey(x => x.BindingId)
                .OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.ChildHeader).WithMany().HasForeignKey(x => x.ChildHeaderId)
                .OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.BindingId, x.ChildHeaderId })
                .IsUnique()
                .HasDatabaseName("parent_estimate_binding_children_UK1");
        });

        // ---- deletion tables (no FKs: they are an archive; Id keeps the original value) ----
        ConfigureDeleted<CompanyDeleted>(b, "companies_deleted");
        ConfigureDeleted<UserDeleted>(b, "users_deleted");
        ConfigureDeleted<UnitDeleted>(b, "units_deleted");
        ConfigureDeleted<ConstructionTypeDeleted>(b, "construction_types_deleted");
        ConfigureDeleted<ConstructionSiteDeleted>(b, "construction_sites_deleted");
        ConfigureDeleted<EstimationHeaderDeleted>(b, "estimation_headers_deleted");
        ConfigureDeleted<EstimationBreakdownDeleted>(b, "estimation_breakdowns_deleted");
        ConfigureDeleted<EstimationItemDeleted>(b, "estimation_items_deleted");
        ConfigureDeleted<ParentEstimateBindingDeleted>(b, "parent_estimate_bindings_deleted");
        ConfigureDeleted<ParentEstimateBindingChildDeleted>(b, "parent_estimate_binding_children_deleted");

        ApplyColumnConventions(b);
    }

    private static void ConfigureDeleted<T>(ModelBuilder b, string table) where T : class
    {
        b.Entity<T>(e =>
        {
            e.ToTable(table);
            e.HasKey("Id");
            e.Property<int>("Id").ValueGeneratedNever();
        });
    }

    /// <summary>
    /// snake_case column names as in the ER (with the few ER names that differ from the C# names),
    /// and bool properties stored as SMALLINT (ER: SMALLINT flags).
    /// </summary>
    private static void ApplyColumnConventions(ModelBuilder b)
    {
        var overrides = new Dictionary<string, string>
        {
            ["HeadersId"] = "estimation_headers_id",
            ["BreakdownsId"] = "estimation_breakdowns_id",
            ["BindingId"] = "parent_estimate_bindings_id",
            ["UnitId"] = "unit",
        };

        foreach (var entity in b.Model.GetEntityTypes())
        {
            foreach (var property in entity.GetProperties())
            {
                property.SetColumnName(
                    overrides.TryGetValue(property.Name, out var mapped) ? mapped : ToSnakeCase(property.Name));

                if (property.ClrType == typeof(bool))
                {
                    property.SetValueConverter(new BoolToZeroOneConverter<short>());
                    property.SetColumnType("smallint");
                }
            }
        }
    }

    private static string ToSnakeCase(string name) =>
        Regex.Replace(name, "([a-z0-9])([A-Z])", "$1_$2").ToLowerInvariant();
}
