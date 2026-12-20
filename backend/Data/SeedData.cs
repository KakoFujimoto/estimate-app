using EstimateApp.Api.Domain;
using EstimateApp.Api.Services;
using Microsoft.EntityFrameworkCore;

namespace EstimateApp.Api.Data;

public static class SeedData
{
    public const string AdminLoginId = "admin";
    public const string AdminPassword = "password";

    public static async Task EnsureSeededAsync(AppDbContext db)
    {
        if (await db.Companies.AnyAsync())
        {
            return;
        }

        // ---- company, admin, masters -------------------------------------
        var company = new Company
        {
            Name = "サンプル建設株式会社",
            PostalCode = "100-0001",
            Address = "東京都千代田区サンプル町1-2-3",
            Tel = "03-1234-5678",
            Fax = "03-1234-5679",
            InvoiceNumber = "T1234567890123",
            SealUrl = "https://example.com/assets/seal.png",
            LogoUrl = "https://example.com/assets/logo.png",
        };
        db.Companies.Add(company);
        await db.SaveChangesAsync();

        var admin = new User
        {
            CompaniesId = company.Id,
            LoginId = AdminLoginId,
            PasswordBcrypt = BCrypt.Net.BCrypt.HashPassword(AdminPassword),
            Name = "管理者",
            PhoneNumber = "03-1234-5678",
            IsAdministrator = true,
        };
        admin.StampCreated(null);
        db.Users.Add(admin);
        await db.SaveChangesAsync();
        admin.CreatedBy = admin.Id;
        admin.UpdatedBy = admin.Id;

        var units = new[] { "式", "ケ所", "m2", "m", "台", "個", "本", "人工" }
            .Select((name, i) => new Unit { CompaniesId = company.Id, Name = name, SortOrder = i + 1 })
            .ToDictionary(u => u.Name!);
        db.Units.AddRange(units.Values);

        var constructionTypes = new[]
            {
                "電気工事", "給排水工事", "空調工事", "左官工事",
                "大工工事", "塗装工事", "内装工事", "外構工事", "外装工事",
            }
            .Select((name, i) => new ConstructionType { CompaniesId = company.Id, Name = name, SortOrder = i + 1 });
        db.ConstructionTypes.AddRange(constructionTypes);

        var constructionSites = new[]
            {
                "玄関", "リビング", "キッチン", "浴室", "洗面所", "トイレ", "廊下", "屋外",
                "外周", "屋根", "執務室",
            }
            .Select((name, i) => new ConstructionSite { CompaniesId = company.Id, Name = name, SortOrder = i + 1 });
        db.ConstructionSites.AddRange(constructionSites);

        await db.SaveChangesAsync();

        // ---- sample estimates --------------------------------------------
        var now = DateTime.UtcNow;
        var today = DateOnly.FromDateTime(DateTime.Today);
        var ctx = new Ctx(company, admin, units);

        var kitchen = NewHeader(ctx, "A様邸 キッチン改修", "EST-2026-001", "A様", "A様邸 キッチン改修工事",
            "東京都千代田区サンプル町4-5-6", today.AddDays(-20), now.AddDays(-2));
        kitchen.Remarks = "夜間作業は別途見積とします。";
        kitchen.ConstructionStartDate = today.AddDays(10);
        kitchen.ConstructionEndDate = today.AddDays(30);
        kitchen.ContingencyCostRate = 0.050m;
        var electric = Line(ctx, kitchen, null, 0, "電灯コンセント工事", "電気工事", "キッチン", 2, "ケ所", 7800, 11700);
        electric.Items[0].Memo1 = "ELPA-22B";
        Line(ctx, kitchen, electric, 1, "電灯工事", "電気工事", "トイレ", 1, "式", 50230, 75345);
        // 子を持つ行はラベル項目: 自身の数量・単価は持たず、金額は子の合算
        var electricItem = electric.Items[0];
        electricItem.Amount = null;
        electricItem.BasicUnitPrice = null;
        electricItem.EstimatedUnitPrice = null;
        electricItem.PlannedGrossProfitRate = null;
        Line(ctx, kitchen, null, 2, "内装仕上げ", "内装工事", "キッチン", 12, "m2", 8000, 12000);

        var reform = NewHeader(ctx, "B様邸 リフォーム工事", "EST-2026-002", "B様", "B様邸 外装リフォーム",
            "東京都港区サンプル1-1-1", today.AddDays(-12), now.AddDays(-12));
        Line(ctx, reform, null, 0, "外壁塗装", "外装工事", "外周", 100, "m2", 3000, 4500);
        Line(ctx, reform, null, 1, "屋根工事", "外装工事", "屋根", 60, "m2", 5500, 8000);

        var office = NewHeader(ctx, "C社 事務所改修", "EST-2026-003", "サンプル商事株式会社", "C社 本社事務所改修",
            "東京都千代田区サンプル町2-3-4", today.AddDays(-8), now.AddDays(-8));
        Line(ctx, office, null, 0, "内装仕上げ", "内装工事", "執務室", 80, "m2", 8000, 12000);
        Line(ctx, office, null, 1, "電気工事", "電気工事", "執務室", 1, "式", 180000, 270000);

        var plumbing = NewHeader(ctx, "D様邸 水回り改修", "EST-2026-004", "D様", "D様邸 水回り改修工事",
            "神奈川県横浜市サンプル2-2-2", today.AddDays(-4), now.AddDays(-4));
        Line(ctx, plumbing, null, 0, "給排水工事", "設備工事", "キッチン", 1, "式", 120000, 180000);
        Line(ctx, plumbing, null, 1, "衛生器具", "設備工事", "トイレ", 2, "台", 45000, 67500);
        var welfare = Line(ctx, plumbing, null, 2, "法定福利費", "諸経費", "", 1, "式", 0, 12000);
        welfare.Items[0].IsStatutoryWelfareExpenses = true;
        welfare.Items[0].IsTaxExempt = false;

        var template = NewHeader(ctx, "標準 電気工事テンプレート", null, null, "電気工事 標準セット",
            null, null, now.AddDays(-1));
        template.IsTemplate = true;
        template.IssueDate = null;
        template.DateOfExpiry = null;
        Line(ctx, template, null, 0, "電灯工事", "電気工事", "", 1, "式", 50000, 75000);
        Line(ctx, template, null, 1, "コンセント増設", "電気工事", "", 1, "ケ所", 7800, 11700);

        db.Headers.AddRange(kitchen, reform, office, plumbing, template);
        await db.SaveChangesAsync();

        company.DefaultTemplateHeaderId = template.Id;
        await db.SaveChangesAsync();

        // ---- one parent estimate binding ---------------------------------
        var binding = new ParentEstimateBinding
        {
            CompaniesId = company.Id,
            Title = "A様邸 総合工事 合体見積",
            BindingNumber = "BND-2026-001",
            ParentHeaderId = kitchen.Id,
            IssueDate = today,
            DateOfExpiry = today.AddDays(30),
            Remarks = "A様邸キッチン改修を親とし、関連工事を子として束ねる",
        };
        binding.StampCreated(admin.Id);
        AddChild(binding, reform.Id, 0, admin.Id);
        AddChild(binding, office.Id, 1, admin.Id);
        db.Bindings.Add(binding);
        await db.SaveChangesAsync();
    }

    private static void AddChild(ParentEstimateBinding binding, int childHeaderId, int sortOrder, int userId)
    {
        var child = new ParentEstimateBindingChild
        {
            Binding = binding,
            ChildHeaderId = childHeaderId,
            SortOrder = sortOrder,
        };
        child.StampCreated(userId);
        binding.Children.Add(child);
    }

    private record Ctx(Company Company, User Admin, Dictionary<string, Unit> Units);

    private static EstimationHeader NewHeader(
        Ctx ctx, string title, string? number, string? addressName, string estimateName,
        string? estimateAddress, DateOnly? issueDate, DateTime updatedAt)
    {
        var header = new EstimationHeader
        {
            CompaniesId = ctx.Company.Id,
            Title = title,
            EstimateNumber = number,
            AddressName = addressName,
            PersonInChargeId = ctx.Admin.Id,
            EstimateName = estimateName,
            EstimateAddress = estimateAddress,
            IssueDate = issueDate,
            DateOfExpiry = issueDate?.AddDays(30),
            CompanyAddress = ctx.Company.Address,
            CompanySealUrl = ctx.Company.SealUrl,
            CompanyLogoUrl = ctx.Company.LogoUrl,
            CompanyInvoiceNumber = ctx.Company.InvoiceNumber,
            CompanyPostalCode = ctx.Company.PostalCode,
        };
        header.StampCreated(ctx.Admin.Id);
        header.CreatedAt = updatedAt.AddDays(-3);
        header.UpdatedAt = updatedAt;
        return header;
    }

    /// <summary>One line = one breakdown + one item.</summary>
    private static EstimationBreakdown Line(
        Ctx ctx, EstimationHeader header, EstimationBreakdown? parent, int sortOrder, string name,
        string constructionType, string site, decimal quantity, string unit, int basicPrice, int estimatedPrice)
    {
        var breakdown = new EstimationBreakdown
        {
            Header = header,
            Parent = parent,
            Name = name,
            SortOrder = sortOrder,
        };
        breakdown.StampCreated(ctx.Admin.Id);

        var item = new EstimationItem
        {
            Breakdown = breakdown,
            Name = name,
            ConstructionType = constructionType,
            ConstructionSite = site,
            Amount = quantity,
            Unit = ctx.Units[unit],
            BasicUnitPrice = basicPrice,
            EstimatedUnitPrice = estimatedPrice,
            PlannedGrossProfitRate = estimatedPrice == 0
                ? null
                : Math.Round((estimatedPrice - basicPrice) / (decimal)estimatedPrice, 3, MidpointRounding.AwayFromZero),
            TaxRate = 10,
            SortOrder = sortOrder,
        };
        item.StampCreated(ctx.Admin.Id);
        breakdown.Items.Add(item);

        header.Breakdowns.Add(breakdown);
        return breakdown;
    }
}
