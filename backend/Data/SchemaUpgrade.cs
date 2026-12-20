using Microsoft.EntityFrameworkCore;

namespace EstimateApp.Api.Data;

/// <summary>
/// EnsureCreated never alters an existing schema, so columns added after the first release are patched in here
/// (idempotent; no-op on a freshly created database).
/// </summary>
public static class SchemaUpgrade
{
    // table, ORDER BY used to number the rows that already exist (= the order the old screen showed them in)
    private static readonly (string Table, string InitialOrder)[] SortableMasters =
    [
        ("units", "id"),
        ("construction_types", "name, id"),
        ("construction_sites", "name, id"),
    ];

    public static async Task EnsureAsync(AppDbContext db)
    {
        foreach (var (table, initialOrder) in SortableMasters)
        {
            // live table: add sort_order and number the existing rows per company
            await db.Database.ExecuteSqlRawAsync($@"
IF COL_LENGTH('{table}', 'sort_order') IS NULL
BEGIN
    ALTER TABLE [{table}] ADD [sort_order] INT NOT NULL CONSTRAINT [DF_{table}_sort_order] DEFAULT 0;
    EXEC('UPDATE t SET t.sort_order = r.rn
          FROM [{table}] t
          JOIN (SELECT id, ROW_NUMBER() OVER (PARTITION BY companies_id ORDER BY {initialOrder}) AS rn
                FROM [{table}]) r ON r.id = t.id');
END");

            // deletion table: same columns as the live table
            await db.Database.ExecuteSqlRawAsync($@"
IF OBJECT_ID('{table}_deleted') IS NOT NULL AND COL_LENGTH('{table}_deleted', 'sort_order') IS NULL
    ALTER TABLE [{table}_deleted] ADD [sort_order] INT NOT NULL CONSTRAINT [DF_{table}_deleted_sort_order] DEFAULT 0;");
        }
    }
}
