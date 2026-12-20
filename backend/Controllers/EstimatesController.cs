using EstimateApp.Api.Contracts;
using EstimateApp.Api.Data;
using EstimateApp.Api.Domain;
using EstimateApp.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EstimateApp.Api.Controllers;

/// <summary>
/// Estimates (見積表紙). Every line of an estimate is stored as one breakdown (tree node)
/// plus exactly one item (1:1). Templates are headers with IsTemplate = true.
/// </summary>
[Route("api/estimates")]
[Authorize]
public class EstimatesController(
    AppDbContext db,
    EstimateTotalsService totalsService,
    EstimateExcelExporter excelExporter,
    EstimateExcelImporter excelImporter,
    EstimatePdfExporter pdfExporter) : ApiControllerBase
{
    // ------------------------------------------------------------------ list
    /// <summary>Normal estimates (templates excluded). Use template=true for templates only.</summary>
    [HttpGet]
    public async Task<ActionResult<List<EstimateListItemDto>>> List(
        [FromQuery] int? recent,
        [FromQuery] bool template = false,
        [FromQuery] string? q = null,
        [FromQuery] int? personInChargeId = null,
        [FromQuery] DateOnly? updatedFrom = null,
        [FromQuery] DateOnly? updatedTo = null,
        [FromQuery] decimal? minTotal = null,
        [FromQuery] decimal? maxTotal = null,
        [FromQuery] decimal? maxGrossProfitRate = null,
        [FromQuery] string? sortBy = null,
        [FromQuery] string? sortDir = null) =>
        Ok(await ListCore(template, recent, q, personInChargeId, updatedFrom, updatedTo, minTotal, maxTotal, maxGrossProfitRate, sortBy, sortDir));

    [HttpGet("templates")]
    public async Task<ActionResult<List<EstimateListItemDto>>> Templates([FromQuery] string? q = null) =>
        Ok(await ListCore(true, null, q));

    private async Task<List<EstimateListItemDto>> ListCore(
        bool template,
        int? recent,
        string? keyword,
        int? personInChargeId = null,
        DateOnly? updatedFrom = null,
        DateOnly? updatedTo = null,
        decimal? minTotal = null,
        decimal? maxTotal = null,
        decimal? maxGrossProfitRate = null,
        string? sortBy = null,
        string? sortDir = null)
    {
        var companyId = CurrentCompanyId;
        var query = db.Headers.AsNoTracking().Where(h => h.CompaniesId == companyId && h.IsTemplate == template);

        if (!string.IsNullOrWhiteSpace(keyword))
        {
            var terms = keyword.Split([' ', '\u3000'], StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            foreach (var k in terms)
            {
                query = query.Where(h =>
                    (h.Title != null && h.Title.Contains(k)) ||
                    (h.EstimateName != null && h.EstimateName.Contains(k)) ||
                    (h.EstimateNumber != null && h.EstimateNumber.Contains(k)) ||
                    (h.AddressName != null && h.AddressName.Contains(k)) ||
                    (h.EstimateAddress != null && h.EstimateAddress.Contains(k)) ||
                    (h.Remarks != null && h.Remarks.Contains(k)) ||
                    (h.PersonInCharge != null && h.PersonInCharge.Name.Contains(k)) ||
                    h.Breakdowns.Any(b =>
                        (b.Name != null && b.Name.Contains(k)) ||
                        b.Items.Any(i => i.Name != null && i.Name.Contains(k))));
            }
        }

        if (personInChargeId.HasValue)
        {
            query = query.Where(h => h.PersonInChargeId == personInChargeId.Value);
        }

        if (updatedFrom.HasValue)
        {
            var fromDt = updatedFrom.Value.ToDateTime(TimeOnly.MinValue);
            query = query.Where(h => h.UpdatedAt != null && h.UpdatedAt >= fromDt);
        }

        if (updatedTo.HasValue)
        {
            var toDt = updatedTo.Value.AddDays(1).ToDateTime(TimeOnly.MinValue);
            query = query.Where(h => h.UpdatedAt != null && h.UpdatedAt < toDt);
        }

        var needsTotalFilterOrSort =
            minTotal.HasValue ||
            maxTotal.HasValue ||
            maxGrossProfitRate.HasValue ||
            sortBy is "total" or "grossProfitRate";

        var asc = string.Equals(sortDir, "asc", StringComparison.OrdinalIgnoreCase);

        IQueryable<EstimationHeader> baseQuery = query;
        if (!needsTotalFilterOrSort)
        {
            baseQuery = sortBy switch
            {
                "estimateNumber" => asc
                    ? baseQuery.OrderBy(h => h.EstimateNumber).ThenByDescending(h => h.Id)
                    : baseQuery.OrderByDescending(h => h.EstimateNumber).ThenByDescending(h => h.Id),
                _ => asc
                    ? baseQuery.OrderBy(h => h.UpdatedAt).ThenBy(h => h.Id)
                    : baseQuery.OrderByDescending(h => h.UpdatedAt).ThenByDescending(h => h.Id),
            };
            if (recent is > 0) baseQuery = baseQuery.Take(recent.Value);
        }

        var rows = await baseQuery
            .Select(h => new EstimateListItemDto
            {
                Id = h.Id,
                Title = h.Title,
                EstimateNumber = h.EstimateNumber,
                EstimateName = h.EstimateName,
                AddressName = h.AddressName,
                PersonInChargeId = h.PersonInChargeId,
                PersonInChargeName = h.PersonInCharge != null ? h.PersonInCharge.Name : null,
                IssueDate = h.IssueDate,
                IsTemplate = h.IsTemplate,
                UpdatedAt = h.UpdatedAt,
            })
            .ToListAsync();

        var totals = await totalsService.LoadAsync(rows.Select(r => r.Id).ToList());
        foreach (var row in rows)
        {
            var t = totals[row.Id];
            row.Subtotal = t.Subtotal;
            row.TaxAmount = t.TaxAmount;
            row.Total = t.Total;
            row.GrossProfitRate = t.GrossProfitRate;
        }

        if (needsTotalFilterOrSort)
        {
            IEnumerable<EstimateListItemDto> filtered = rows;
            if (minTotal.HasValue) filtered = filtered.Where(r => r.Total >= minTotal.Value);
            if (maxTotal.HasValue) filtered = filtered.Where(r => r.Total <= maxTotal.Value);
            if (maxGrossProfitRate.HasValue) filtered = filtered.Where(r => r.GrossProfitRate < maxGrossProfitRate.Value);

            filtered = sortBy switch
            {
                "total" => asc ? filtered.OrderBy(r => r.Total).ThenByDescending(r => r.Id) : filtered.OrderByDescending(r => r.Total).ThenByDescending(r => r.Id),
                "grossProfitRate" => asc ? filtered.OrderBy(r => r.GrossProfitRate).ThenByDescending(r => r.Id) : filtered.OrderByDescending(r => r.GrossProfitRate).ThenByDescending(r => r.Id),
                "estimateNumber" => asc ? filtered.OrderBy(r => r.EstimateNumber).ThenByDescending(r => r.Id) : filtered.OrderByDescending(r => r.EstimateNumber).ThenByDescending(r => r.Id),
                _ => asc ? filtered.OrderBy(r => r.UpdatedAt).ThenBy(r => r.Id) : filtered.OrderByDescending(r => r.UpdatedAt).ThenByDescending(r => r.Id),
            };

            if (recent is > 0) filtered = filtered.Take(recent.Value);
            rows = filtered.ToList();
        }

        return rows;
    }

    // ------------------------------------------------------------------- get
    [HttpGet("{id:int}")]
    public async Task<ActionResult<EstimateDetailDto>> Get(int id)
    {
        var header = await LoadHeader(id, tracked: false);
        return header is null ? NotFoundMessage("見積が見つかりません") : Ok(ToDetail(header));
    }

    // ---------------------------------------------------------- export excel
    [HttpGet("{id:int}/excel")]
    public async Task<IActionResult> ExportExcel(int id)
    {
        var header = await LoadHeader(id, tracked: false);
        if (header is null) return NotFoundMessage("見積が見つかりません");

        var detail = ToDetail(header);
        var companyName = await db.Companies.AsNoTracking()
            .Where(c => c.Id == header.CompaniesId)
            .Select(c => c.Name)
            .FirstOrDefaultAsync();

        var bytes = excelExporter.Export(detail, companyName);

        var rawTitle = !string.IsNullOrWhiteSpace(detail.Title) ? detail.Title : (detail.EstimateName ?? $"estimate_{id}");
        var numPart = string.IsNullOrWhiteSpace(detail.EstimateNumber) ? "" : $"{detail.EstimateNumber}_";
        var safeName = SanitizeFileName($"御見積書_{numPart}{rawTitle}") + ".xlsx";

        return File(
            bytes,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            safeName);
    }

    // ------------------------------------------------------------ export pdf
    [HttpGet("{id:int}/pdf")]
    public async Task<IActionResult> ExportPdf(int id)
    {
        var header = await LoadHeader(id, tracked: false);
        if (header is null) return NotFoundMessage("見積が見つかりません");

        var detail = ToDetail(header);
        var companyName = await db.Companies.AsNoTracking()
            .Where(c => c.Id == header.CompaniesId)
            .Select(c => c.Name)
            .FirstOrDefaultAsync();

        var bytes = pdfExporter.Export(detail, companyName);

        var rawTitle = !string.IsNullOrWhiteSpace(detail.Title) ? detail.Title : (detail.EstimateName ?? $"estimate_{id}");
        var numPart = string.IsNullOrWhiteSpace(detail.EstimateNumber) ? "" : $"{detail.EstimateNumber}_";
        var safeName = SanitizeFileName($"御見積書_{numPart}{rawTitle}") + ".pdf";

        Response.Headers.ContentDisposition = $"inline; filename*=UTF-8''{Uri.EscapeDataString(safeName)}";
        return File(bytes, "application/pdf");
    }

    // --------------------------------------------------------- import excel
    [HttpGet("import-template")]
    public IActionResult DownloadImportTemplate()
    {
        var bytes = excelImporter.CreateTemplate(withSampleData: true);
        return File(
            bytes,
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "見積インポート用テンプレート.xlsx");
    }

    [HttpPost("import-excel")]
    [RequestSizeLimit(10 * 1024 * 1024)]
    public async Task<ActionResult<ImportExcelResultDto>> ImportExcel(IFormFile? file)
    {
        if (file is null || file.Length == 0)
            return BadRequestMessage("Excel ファイルを選択してください");

        if (!file.FileName.EndsWith(".xlsx", StringComparison.OrdinalIgnoreCase))
            return BadRequestMessage(".xlsx 形式の Excel ファイルを選択してください");

        var companyId = CurrentCompanyId;
        var units = await db.Units.AsNoTracking()
            .Where(u => u.CompaniesId == companyId)
            .OrderBy(u => u.SortOrder)
            .ThenBy(u => u.Id)
            .ToListAsync();

        try
        {
            await using var stream = file.OpenReadStream();
            var result = excelImporter.Parse(stream, file.FileName, units);
            if (result.Items.Count == 0)
                return BadRequestMessage("取り込める明細行が見つかりませんでした");
            return Ok(result);
        }
        catch (Exception)
        {
            return BadRequestMessage("Excel ファイルの読み込みに失敗しました。破損していない .xlsx ファイルか確認してください");
        }
    }

    private static string SanitizeFileName(string name)
    {
        var invalid = Path.GetInvalidFileNameChars();
        var cleaned = new string(name.Select(ch => invalid.Contains(ch) ? '_' : ch).ToArray()).Trim();
        return string.IsNullOrEmpty(cleaned) ? "御見積書" : cleaned;
    }

    // ---------------------------------------------------------------- create
    [HttpPost]
    public async Task<ActionResult<EstimateDetailDto>> Create([FromBody] EstimateWriteDto input)
    {
        var error = await ValidateReferences(input);
        if (error is not null)
        {
            return BadRequestMessage(error);
        }

        var companyId = CurrentCompanyId;
        var company = await db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == companyId);

        var header = new EstimationHeader { CompaniesId = companyId };
        ApplyHeader(header, input);
        ApplyCompanySnapshot(header, input, company, keepExisting: false);

        header.EstimateNumber = NullIfBlank(input.EstimateNumber)
            ?? (input.IsTemplate ? null : await NextEstimateNumber());
        if (header.EstimateNumber is not null && await NumberExists(header.EstimateNumber, null))
        {
            return ConflictMessage("この見積番号は既に使われています");
        }

        await EnsureConstructionMastersAsync(companyId, input.Items);

        error = ApplyLines(header, [], input.Items);
        if (error is not null)
        {
            return BadRequestMessage(error);
        }

        header.StampCreated(CurrentUserId);
        StampLines(header, isNew: true);
        db.Headers.Add(header);
        await db.SaveChangesAsync();

        return Ok(ToDetail((await LoadHeader(header.Id, tracked: false))!));
    }

    // ---------------------------------------------------------------- update
    [HttpPut("{id:int}")]
    public async Task<ActionResult<EstimateDetailDto>> Update(int id, [FromBody] EstimateWriteDto input)
    {
        var header = await LoadHeader(id, tracked: true);
        if (header is null)
        {
            return NotFoundMessage("見積が見つかりません");
        }

        var error = await ValidateReferences(input);
        if (error is not null)
        {
            return BadRequestMessage(error);
        }

        var company = await db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == header.CompaniesId);
        ApplyHeader(header, input);
        ApplyCompanySnapshot(header, input, company, keepExisting: true);

        var number = NullIfBlank(input.EstimateNumber)
            ?? header.EstimateNumber
            ?? (input.IsTemplate ? null : await NextEstimateNumber());
        if (number is not null && number != header.EstimateNumber && await NumberExists(number, id))
        {
            return ConflictMessage("この見積番号は既に使われています");
        }

        header.EstimateNumber = number;

        await EnsureConstructionMastersAsync(header.CompaniesId, input.Items);

        error = ApplyLines(header, header.Breakdowns.ToList(), input.Items);
        if (error is not null)
        {
            return BadRequestMessage(error);
        }

        header.StampUpdated(CurrentUserId);
        StampLines(header, isNew: false);
        await db.SaveChangesAsync();

        return Ok(ToDetail((await LoadHeader(id, tracked: false))!));
    }

    // ---------------------------------------------------------------- delete
    /// <summary>Copies the header, its breakdowns and items to the *_deleted tables, then removes them.</summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var header = await LoadHeader(id, tracked: true);
        if (header is null)
        {
            return NotFoundMessage("見積が見つかりません");
        }

        if (await db.Bindings.AnyAsync(b => b.ParentHeaderId == id) ||
            await db.BindingChildren.AnyAsync(c => c.ChildHeaderId == id))
        {
            return ConflictMessage("親見積紐付けで使用されている見積は削除できません");
        }

        // Clear company default-template pointer before archiving the header.
        foreach (var company in await db.Companies.Where(c => c.DefaultTemplateHeaderId == id).ToListAsync())
        {
            company.DefaultTemplateHeaderId = null;
        }

        // One shared timestamp identifies every row of this delete (see MatchedBreakdowns).
        var by = CurrentUserId;
        var deletedAt = DateTime.UtcNow;
        foreach (var breakdown in ChildrenFirst(header.Breakdowns))
        {
            foreach (var item in breakdown.Items.ToList())
            {
                db.SoftDelete<EstimationItem, EstimationItemDeleted>(item, by, deletedAt);
            }

            db.SoftDelete<EstimationBreakdown, EstimationBreakdownDeleted>(breakdown, by, deletedAt);
        }

        db.SoftDelete<EstimationHeader, EstimationHeaderDeleted>(header, by, deletedAt);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ----------------------------------------------------------------- trash
    /// <summary>Deleted estimates (templates with template=true) of the caller's company, newest deletion first.</summary>
    [HttpGet("trash")]
    public async Task<ActionResult<List<EstimateListItemDto>>> Trash(
        [FromQuery] string? q = null, [FromQuery] bool template = false)
    {
        var companyId = CurrentCompanyId;
        var query = db.HeadersDeleted.AsNoTracking()
            .Where(h => h.CompaniesId == companyId && h.IsTemplate == template);

        if (!string.IsNullOrWhiteSpace(q))
        {
            var k = q.Trim();
            query = query.Where(h =>
                (h.Title != null && h.Title.Contains(k)) ||
                (h.EstimateName != null && h.EstimateName.Contains(k)) ||
                (h.EstimateNumber != null && h.EstimateNumber.Contains(k)) ||
                (h.AddressName != null && h.AddressName.Contains(k)));
        }

        var headers = await query.OrderByDescending(h => h.DeletedAt).ThenByDescending(h => h.Id).ToListAsync();

        var userIds = headers.Where(h => h.PersonInChargeId != null).Select(h => h.PersonInChargeId!.Value).Distinct().ToList();
        var userNames = await db.Users.AsNoTracking()
            .Where(u => userIds.Contains(u.Id))
            .ToDictionaryAsync(u => u.Id, u => u.Name);

        var breakdowns = MatchedBreakdowns(query);
        var figures = await db.ItemsDeleted.AsNoTracking()
            // 子を持つ行はラベル項目 (金額は子の合算) なので、末端の行だけを集計する
            .Join(breakdowns.Where(b => !breakdowns.Any(c => c.ParentId == b.Id)),
                i => i.BreakdownsId, b => b.Id, (i, b) => new
            {
                HeaderId = b.HeadersId,
                i.Amount,
                i.BasicUnitPrice,
                i.EstimatedUnitPrice,
                i.TaxRate,
                i.IsTaxExempt,
                i.IsStatutoryWelfareExpenses,
            })
            .ToListAsync();
        var totalsByHeader = figures
            .GroupBy(f => f.HeaderId)
            .ToDictionary(
                g => g.Key,
                g => EstimateCalculator.Calculate(g.Select(f => new LineFigures(
                    f.Amount, f.BasicUnitPrice, f.EstimatedUnitPrice, f.TaxRate, f.IsTaxExempt,
                    f.IsStatutoryWelfareExpenses))));

        return Ok(headers.Select(h =>
        {
            var t = totalsByHeader.GetValueOrDefault(h.Id, EstimateTotals.Empty);
            return new EstimateListItemDto
            {
                Id = h.Id,
                Title = h.Title,
                EstimateNumber = h.EstimateNumber,
                EstimateName = h.EstimateName,
                AddressName = h.AddressName,
                PersonInChargeId = h.PersonInChargeId,
                PersonInChargeName = h.PersonInChargeId is { } uid ? userNames.GetValueOrDefault(uid) : null,
                IssueDate = h.IssueDate,
                IsTemplate = h.IsTemplate,
                UpdatedAt = h.UpdatedAt,
                DeletedAt = h.DeletedAt,
                Subtotal = t.Subtotal,
                TaxAmount = t.TaxAmount,
                Total = t.Total,
                GrossProfitRate = t.GrossProfitRate,
            };
        }).ToList());
    }

    /// <summary>Re-creates a deleted estimate (new identity ids) and removes it from the *_deleted tables.</summary>
    [HttpPost("trash/{id:int}/restore")]
    public async Task<ActionResult<EstimateDetailDto>> Restore(int id)
    {
        var deleted = await LoadDeleted(id);
        if (deleted is null)
        {
            return NotFoundMessage("削除済みの見積が見つかりません");
        }

        var companyId = CurrentCompanyId;
        var unitIds = deleted.Items.Select(i => i.UnitId).Distinct().ToList();
        var existingUnits = await db.Units.CountAsync(u => u.CompaniesId == companyId && unitIds.Contains(u.Id));
        if (existingUnits != unitIds.Count)
        {
            return ConflictMessage("削除済みの単位が使われているため、見積を元に戻せません");
        }

        var d = deleted.Header;
        var header = new EstimationHeader
        {
            CompaniesId = d.CompaniesId,
            Title = d.Title,
            AddressName = d.AddressName,
            PersonInChargeId = d.PersonInChargeId,
            ConstructionStartDate = d.ConstructionStartDate,
            ConstructionEndDate = d.ConstructionEndDate,
            EstimateNumber = d.EstimateNumber,
            EstimateName = d.EstimateName,
            EstimateAddress = d.EstimateAddress,
            IssueDate = d.IssueDate,
            DateOfExpiry = d.DateOfExpiry,
            IsTemplate = d.IsTemplate,
            Remarks = d.Remarks,
            CompanyAddress = d.CompanyAddress,
            CompanySealUrl = d.CompanySealUrl,
            CompanyLogoUrl = d.CompanyLogoUrl,
            CompanyInvoiceNumber = d.CompanyInvoiceNumber,
            CompanyPostalCode = d.CompanyPostalCode,
            ContingencyCostRate = d.ContingencyCostRate,
            CreatedAt = d.CreatedAt,
            CreatedBy = d.CreatedBy,
        };

        if (header.PersonInChargeId is { } userId &&
            !await db.Users.AnyAsync(u => u.Id == userId && u.CompaniesId == companyId))
        {
            header.PersonInChargeId = null;
        }

        if (header.EstimateNumber is null ? !header.IsTemplate : await NumberExists(header.EstimateNumber, null))
        {
            header.EstimateNumber = await NextEstimateNumber();
        }

        var map = new Dictionary<int, EstimationBreakdown>();
        foreach (var b in deleted.Breakdowns.OrderBy(b => b.Id))
        {
            var nb = new EstimationBreakdown
            {
                Header = header,
                Name = b.Name,
                SortOrder = b.SortOrder,
                CreatedAt = b.CreatedAt,
                CreatedBy = b.CreatedBy,
            };
            map[b.Id] = nb;
            header.Breakdowns.Add(nb);
        }

        foreach (var b in deleted.Breakdowns)
        {
            if (b.ParentId is { } parentId && map.TryGetValue(parentId, out var parent))
            {
                map[b.Id].Parent = parent;
            }
        }

        foreach (var i in deleted.Items.OrderBy(i => i.Id))
        {
            var nb = map[i.BreakdownsId];
            nb.Items.Add(new EstimationItem
            {
                Breakdown = nb,
                Name = i.Name,
                ConstructionType = i.ConstructionType,
                ConstructionSite = i.ConstructionSite,
                Summary = i.Summary,
                Memo1 = i.Memo1,
                Memo2 = i.Memo2,
                Amount = i.Amount,
                UnitId = i.UnitId,
                BasicUnitPrice = i.BasicUnitPrice,
                EstimatedUnitPrice = i.EstimatedUnitPrice,
                PlannedGrossProfitRate = i.PlannedGrossProfitRate,
                IsStatutoryWelfareExpenses = i.IsStatutoryWelfareExpenses,
                IsTaxExempt = i.IsTaxExempt,
                TaxRate = i.TaxRate,
                SortOrder = i.SortOrder,
                CreatedAt = i.CreatedAt,
                CreatedBy = i.CreatedBy,
            });
        }

        // Created* is carried over from the archive; the restore itself counts as an update.
        var by = CurrentUserId;
        header.StampUpdated(by);
        foreach (var nb in header.Breakdowns)
        {
            nb.StampUpdated(by);
            foreach (var item in nb.Items)
            {
                item.StampUpdated(by);
            }
        }

        db.Headers.Add(header);
        RemoveDeleted(deleted);
        await db.SaveChangesAsync();

        return Ok(ToDetail((await LoadHeader(header.Id, tracked: false))!));
    }

    /// <summary>Permanently removes a deleted estimate (and the rows archived with it).</summary>
    [HttpDelete("trash/{id:int}")]
    public async Task<IActionResult> PurgeDeleted(int id)
    {
        var deleted = await LoadDeleted(id);
        if (deleted is null)
        {
            return NotFoundMessage("削除済みの見積が見つかりません");
        }

        RemoveDeleted(deleted);
        await db.SaveChangesAsync();
        return NoContent();
    }

    /// <summary>
    /// Children before parents. Removing a tracked parent clears the ParentId of its tracked children
    /// (relationship fixup), so a child must be archived before its parent is removed or the archive
    /// would lose the hierarchy.
    /// </summary>
    private static List<EstimationBreakdown> ChildrenFirst(IEnumerable<EstimationBreakdown> breakdowns)
    {
        var list = breakdowns.ToList();
        int Depth(EstimationBreakdown b)
        {
            var depth = 0;
            for (var p = b.Parent; p is not null && depth <= list.Count; p = p.Parent)
            {
                depth++;
            }

            return depth;
        }

        return list.OrderByDescending(Depth).ToList();
    }

    private sealed record DeletedEstimate(
        EstimationHeaderDeleted Header,
        List<EstimationBreakdownDeleted> Breakdowns,
        List<EstimationItemDeleted> Items);

    /// <summary>
    /// The one place that decides which archived rows belong to a deleted header: breakdowns with the same
    /// estimation_headers_id AND the same DeletedAt (lines removed earlier via PUT carry an older DeletedAt
    /// and are not part of the deleted estimate). Items belong via their breakdown.
    /// </summary>
    private IQueryable<EstimationBreakdownDeleted> MatchedBreakdowns(IQueryable<EstimationHeaderDeleted> headers) =>
        db.BreakdownsDeleted.Where(b => headers.Any(h => h.Id == b.HeadersId && h.DeletedAt == b.DeletedAt));

    /// <summary>Loads (tracked) a deleted header of the caller's company with its matching breakdowns and items.</summary>
    private async Task<DeletedEstimate?> LoadDeleted(int id)
    {
        var headerQuery = db.HeadersDeleted.Where(h => h.Id == id && h.CompaniesId == CurrentCompanyId);
        var header = await headerQuery.FirstOrDefaultAsync();
        if (header is null)
        {
            return null;
        }

        var breakdownQuery = MatchedBreakdowns(headerQuery);
        var breakdowns = await breakdownQuery.ToListAsync();
        var items = await db.ItemsDeleted
            .Where(i => breakdownQuery.Any(b => b.Id == i.BreakdownsId))
            .ToListAsync();
        return new DeletedEstimate(header, breakdowns, items);
    }

    private void RemoveDeleted(DeletedEstimate deleted)
    {
        db.ItemsDeleted.RemoveRange(deleted.Items);
        db.BreakdownsDeleted.RemoveRange(deleted.Breakdowns);
        db.HeadersDeleted.Remove(deleted.Header);
    }

    // ------------------------------------------------------------------ copy
    /// <summary>
    /// Duplicates an estimate or template under the caller's company. The template flag of the copy is
    /// set from the request (default: off), company snapshot fields are refreshed.
    /// </summary>
    [HttpPost("{id:int}/copy")]
    public async Task<ActionResult<EstimateDetailDto>> Copy(int id, [FromBody] EstimateCopyRequest? request)
    {
        var source = await LoadHeader(id, tracked: false);
        if (source is null)
        {
            return NotFoundMessage("見積が見つかりません");
        }

        var asTemplate = request?.AsTemplate ?? false;
        var company = await db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == CurrentCompanyId);

        var copy = new EstimationHeader
        {
            CompaniesId = CurrentCompanyId,
            Title = !source.IsTemplate && !asTemplate ? Truncate($"{source.Title} (コピー)", 50) : source.Title,
            AddressName = source.AddressName,
            PersonInChargeId = source.PersonInChargeId,
            ConstructionStartDate = source.ConstructionStartDate,
            ConstructionEndDate = source.ConstructionEndDate,
            EstimateName = source.EstimateName,
            EstimateAddress = source.EstimateAddress,
            IssueDate = asTemplate ? source.IssueDate : DateOnly.FromDateTime(DateTime.Today),
            DateOfExpiry = source.DateOfExpiry,
            IsTemplate = asTemplate,
            Remarks = source.Remarks,
            ContingencyCostRate = source.ContingencyCostRate,
            EstimateNumber = asTemplate ? null : await NextEstimateNumber(),
        };
        ApplyCompanySnapshot(copy, new EstimateWriteDto(), company, keepExisting: false);

        var map = new Dictionary<int, EstimationBreakdown>();
        foreach (var b in source.Breakdowns)
        {
            var nb = new EstimationBreakdown { Header = copy, Name = b.Name, SortOrder = b.SortOrder };
            foreach (var i in b.Items)
            {
                nb.Items.Add(new EstimationItem
                {
                    Breakdown = nb,
                    Name = i.Name,
                    ConstructionType = i.ConstructionType,
                    ConstructionSite = i.ConstructionSite,
                    Summary = i.Summary,
                    Memo1 = i.Memo1,
                    Memo2 = i.Memo2,
                    Amount = i.Amount,
                    UnitId = i.UnitId,
                    BasicUnitPrice = i.BasicUnitPrice,
                    EstimatedUnitPrice = i.EstimatedUnitPrice,
                    PlannedGrossProfitRate = i.PlannedGrossProfitRate,
                    IsStatutoryWelfareExpenses = i.IsStatutoryWelfareExpenses,
                    IsTaxExempt = i.IsTaxExempt,
                    TaxRate = i.TaxRate,
                    SortOrder = i.SortOrder,
                });
            }

            map[b.Id] = nb;
            copy.Breakdowns.Add(nb);
        }

        foreach (var b in source.Breakdowns)
        {
            if (b.ParentId is { } parentId && map.TryGetValue(parentId, out var parent))
            {
                map[b.Id].Parent = parent;
            }
        }

        copy.StampCreated(CurrentUserId);
        StampLines(copy, isNew: true);
        db.Headers.Add(copy);
        await db.SaveChangesAsync();

        return Ok(ToDetail((await LoadHeader(copy.Id, tracked: false))!));
    }

    // ------------------------------------------------------- write helpers
    private async Task<EstimationHeader?> LoadHeader(int id, bool tracked)
    {
        IQueryable<EstimationHeader> query = db.Headers
            .Include(h => h.PersonInCharge)
            .Include(h => h.Breakdowns).ThenInclude(b => b.Items).ThenInclude(i => i.Unit);
        if (!tracked)
        {
            query = query.AsNoTracking();
        }

        return await query.FirstOrDefaultAsync(h => h.Id == id && h.CompaniesId == CurrentCompanyId);
    }

    private async Task<string?> ValidateReferences(EstimateWriteDto input)
    {
        var companyId = CurrentCompanyId;

        if (input.PersonInChargeId is { } userId &&
            !await db.Users.AnyAsync(u => u.Id == userId && u.CompaniesId == companyId))
        {
            return "担当者が見つかりません";
        }

        var unitIds = input.Items.Where(i => i.UnitId.HasValue).Select(i => i.UnitId!.Value).Distinct().ToList();
        if (unitIds.Count > 0)
        {
            var found = await db.Units.CountAsync(u => u.CompaniesId == companyId && unitIds.Contains(u.Id));
            if (found != unitIds.Count)
            {
                return "存在しない単位が指定されています";
            }
        }

        return null;
    }

    /// <summary>
    /// 明細の工事種類・工事場所をマスタへ自動登録（未登録の名称のみ）。見積保存と同時に行う。
    /// </summary>
    private async Task EnsureConstructionMastersAsync(int companyId, List<EstimateLineInputDto> lines)
    {
        var typeNames = lines
            .Select(l => NullIfBlank(l.ConstructionType))
            .OfType<string>()
            .Distinct(StringComparer.Ordinal)
            .ToList();
        var siteNames = lines
            .Select(l => NullIfBlank(l.ConstructionSite))
            .OfType<string>()
            .Distinct(StringComparer.Ordinal)
            .ToList();

        if (typeNames.Count > 0)
        {
            var existing = await db.ConstructionTypes.AsNoTracking()
                .Where(t => t.CompaniesId == companyId && t.Name != null && typeNames.Contains(t.Name))
                .Select(t => t.Name!)
                .ToListAsync();
            var existingSet = existing.ToHashSet(StringComparer.Ordinal);
            var nextOrder = (await db.ConstructionTypes
                .Where(t => t.CompaniesId == companyId)
                .MaxAsync(t => (int?)t.SortOrder) ?? 0) + 1;
            foreach (var name in typeNames.Where(n => !existingSet.Contains(n)))
            {
                db.ConstructionTypes.Add(new ConstructionType
                {
                    CompaniesId = companyId,
                    Name = Truncate(name, 100),
                    SortOrder = nextOrder++,
                });
            }
        }

        if (siteNames.Count > 0)
        {
            var existing = await db.ConstructionSites.AsNoTracking()
                .Where(s => s.CompaniesId == companyId && s.Name != null && siteNames.Contains(s.Name))
                .Select(s => s.Name!)
                .ToListAsync();
            var existingSet = existing.ToHashSet(StringComparer.Ordinal);
            var nextOrder = (await db.ConstructionSites
                .Where(s => s.CompaniesId == companyId)
                .MaxAsync(s => (int?)s.SortOrder) ?? 0) + 1;
            foreach (var name in siteNames.Where(n => !existingSet.Contains(n)))
            {
                db.ConstructionSites.Add(new ConstructionSite
                {
                    CompaniesId = companyId,
                    Name = Truncate(name, 100),
                    SortOrder = nextOrder++,
                });
            }
        }
    }

    private static void ApplyHeader(EstimationHeader h, EstimateWriteDto input)
    {
        h.Title = input.Title;
        h.AddressName = input.AddressName;
        h.PersonInChargeId = input.PersonInChargeId;
        h.ConstructionStartDate = input.ConstructionStartDate;
        h.ConstructionEndDate = input.ConstructionEndDate;
        h.EstimateName = input.EstimateName;
        h.EstimateAddress = input.EstimateAddress;
        h.IssueDate = input.IssueDate;
        h.DateOfExpiry = input.DateOfExpiry;
        h.IsTemplate = input.IsTemplate;
        h.Remarks = input.Remarks;
        h.ContingencyCostRate = input.ContingencyCostRate;
    }

    /// <summary>Company snapshot at issue time: explicit input wins, then (create only) the current company.</summary>
    private static void ApplyCompanySnapshot(
        EstimationHeader h, EstimateWriteDto input, Company? company, bool keepExisting)
    {
        h.CompanyAddress = input.CompanyAddress ?? (keepExisting ? h.CompanyAddress : company?.Address);
        h.CompanySealUrl = input.CompanySealUrl ?? (keepExisting ? h.CompanySealUrl : company?.SealUrl);
        h.CompanyLogoUrl = input.CompanyLogoUrl ?? (keepExisting ? h.CompanyLogoUrl : company?.LogoUrl);
        h.CompanyInvoiceNumber = input.CompanyInvoiceNumber
            ?? (keepExisting ? h.CompanyInvoiceNumber : company?.InvoiceNumber);
        h.CompanyPostalCode = input.CompanyPostalCode
            ?? (keepExisting ? h.CompanyPostalCode : company?.PostalCode);
    }

    /// <summary>
    /// Turns the flat list of lines into breakdown + item pairs. Existing breakdowns (matched by Id) are
    /// updated, new lines are inserted, existing breakdowns that are no longer sent are moved to the
    /// deletion tables. Returns an error message or null.
    /// </summary>
    private string? ApplyLines(
        EstimationHeader header, List<EstimationBreakdown> existing, List<EstimateLineInputDto> lines)
    {
        var existingById = existing.ToDictionary(b => b.Id);
        var entries = new List<(EstimateLineInputDto Input, EstimationBreakdown Breakdown)>();
        var byKey = new Dictionary<int, EstimationBreakdown>();
        var byId = new Dictionary<int, EstimationBreakdown>();

        for (var index = 0; index < lines.Count; index++)
        {
            var line = lines[index];
            var key = line.ClientKey ?? index;
            if (byKey.ContainsKey(key))
            {
                return $"clientKey {key} が重複しています";
            }

            EstimationBreakdown breakdown;
            if (line.Id is > 0)
            {
                if (!existingById.TryGetValue(line.Id.Value, out breakdown!))
                {
                    return $"明細 id={line.Id} は この見積に存在しません";
                }

                if (!byId.TryAdd(breakdown.Id, breakdown))
                {
                    return $"明細 id={line.Id} が重複しています";
                }
            }
            else
            {
                breakdown = new EstimationBreakdown { Header = header };
                header.Breakdowns.Add(breakdown);
            }

            byKey[key] = breakdown;
            entries.Add((line, breakdown));
        }

        // fill values
        for (var index = 0; index < entries.Count; index++)
        {
            var (line, breakdown) = entries[index];
            var sortOrder = line.SortOrder ?? index;

            breakdown.Name = Truncate(line.Name, 50);
            breakdown.SortOrder = sortOrder;

            var item = breakdown.Items.OrderBy(i => i.Id).FirstOrDefault();
            if (item is null)
            {
                item = new EstimationItem { Breakdown = breakdown };
                breakdown.Items.Add(item);
            }

            item.Name = line.Name;
            item.ConstructionType = Truncate(NullIfBlank(line.ConstructionType), 100);
            item.ConstructionSite = Truncate(NullIfBlank(line.ConstructionSite), 100);
            item.Summary = line.Summary;
            item.Memo1 = line.Memo1;
            item.Memo2 = line.Memo2;
            item.Amount = line.Amount;
            item.UnitId = line.UnitId!.Value;
            item.BasicUnitPrice = line.BasicUnitPrice;
            item.PlannedGrossProfitRate = line.PlannedGrossProfitRate;
            item.EstimatedUnitPrice = line.EstimatedUnitPrice
                ?? EstimateCalculator.UnitPriceFromRate(line.BasicUnitPrice, line.PlannedGrossProfitRate);
            item.IsStatutoryWelfareExpenses = line.IsStatutoryWelfareExpenses;
            item.IsTaxExempt = line.IsTaxExempt;
            item.TaxRate = line.TaxRate;
            item.SortOrder = sortOrder;
        }

        // parents
        foreach (var (line, breakdown) in entries)
        {
            EstimationBreakdown? parent = null;
            if (line.ParentClientKey is { } parentKey)
            {
                if (!byKey.TryGetValue(parentKey, out parent))
                {
                    return $"parentClientKey {parentKey} に対応する行がありません";
                }
            }
            else if (line.ParentId is > 0)
            {
                if (!byId.TryGetValue(line.ParentId.Value, out parent))
                {
                    return $"parentId {line.ParentId} に対応する行がありません";
                }
            }

            breakdown.Parent = parent;
        }

        // 子を持つ行はラベル項目: 自身の数量・単価は持たない (金額は子の合算で、集計にも使わない)
        foreach (var labelItem in entries
                     .Select(e => e.Breakdown.Parent)
                     .OfType<EstimationBreakdown>()
                     .Distinct()
                     .SelectMany(p => p.Items))
        {
            labelItem.Amount = null;
            labelItem.BasicUnitPrice = null;
            labelItem.EstimatedUnitPrice = null;
            labelItem.PlannedGrossProfitRate = null;
        }

        foreach (var (_, breakdown) in entries)
        {
            var steps = 0;
            for (var p = breakdown.Parent; p is not null; p = p.Parent)
            {
                if (ReferenceEquals(p, breakdown) || ++steps > entries.Count)
                {
                    return "行の親子関係が循環しています";
                }
            }
        }

        // lines that are gone -> deletion tables
        var by = CurrentUserId;
        foreach (var gone in ChildrenFirst(existing.Where(b => !byId.ContainsKey(b.Id))))
        {
            foreach (var item in gone.Items.ToList())
            {
                db.SoftDelete<EstimationItem, EstimationItemDeleted>(item, by);
            }

            db.SoftDelete<EstimationBreakdown, EstimationBreakdownDeleted>(gone, by);
        }

        return null;
    }

    private void StampLines(EstimationHeader header, bool isNew)
    {
        var by = CurrentUserId;
        foreach (var breakdown in header.Breakdowns)
        {
            var entry = db.Entry(breakdown);
            if (entry.State == EntityState.Deleted)
            {
                continue;
            }

            if (isNew || entry.State == EntityState.Added || entry.State == EntityState.Detached)
            {
                breakdown.StampCreated(by);
            }
            else
            {
                breakdown.StampUpdated(by);
            }

            foreach (var item in breakdown.Items)
            {
                var itemEntry = db.Entry(item);
                if (itemEntry.State == EntityState.Deleted)
                {
                    continue;
                }

                if (isNew || itemEntry.State == EntityState.Added || itemEntry.State == EntityState.Detached)
                {
                    item.StampCreated(by);
                }
                else
                {
                    item.StampUpdated(by);
                }
            }
        }
    }

    private async Task<bool> NumberExists(string number, int? exceptId) =>
        await db.Headers.AnyAsync(h =>
            h.CompaniesId == CurrentCompanyId && h.EstimateNumber == number && (exceptId == null || h.Id != exceptId));

    private async Task<string> NextEstimateNumber()
    {
        var prefix = $"EST-{DateTime.Today.Year}-";
        var numbers = await db.Headers
            .Where(h => h.CompaniesId == CurrentCompanyId && h.EstimateNumber != null && h.EstimateNumber.StartsWith(prefix))
            .Select(h => h.EstimateNumber!)
            .ToListAsync();
        var max = numbers
            .Select(n => int.TryParse(n[prefix.Length..], out var v) ? v : 0)
            .DefaultIfEmpty(0)
            .Max();
        return $"{prefix}{max + 1:000}";
    }

    // --------------------------------------------------------------- mapping
    private static EstimateDetailDto ToDetail(EstimationHeader h)
    {
        var ids = h.Breakdowns.Select(b => b.Id).ToHashSet();
        var childrenOf = h.Breakdowns.ToLookup(b => b.ParentId is { } p && ids.Contains(p) ? p : (int?)null);

        // 子を持つ行はラベル項目: 原価・見積金額は子 (末端) の合算。自身の数量・単価は集計に使わない。
        var rollups = new Dictionary<int, (decimal Cost, decimal Estimated)>();
        (decimal Cost, decimal Estimated) Rollup(EstimationBreakdown node)
        {
            if (rollups.TryGetValue(node.Id, out var cached))
            {
                return cached;
            }

            var children = childrenOf[node.Id].ToList();
            var result = children.Count == 0
                ? (node.Items.Sum(i => EstimateCalculator.CostAmount(i.Amount, i.BasicUnitPrice)),
                    node.Items.Sum(i => EstimateCalculator.EstimatedAmount(i.Amount, i.EstimatedUnitPrice)))
                : (children.Sum(c => Rollup(c).Cost), children.Sum(c => Rollup(c).Estimated));
            rollups[node.Id] = result;
            return result;
        }

        var lines = new List<EstimateLineDto>();
        void Visit(EstimationBreakdown node)
        {
            var rollup = Rollup(node);
            lines.Add(ToLine(node, rollup.Cost, rollup.Estimated));
            foreach (var child in Ordered(childrenOf[node.Id]))
            {
                Visit(child);
            }
        }

        var roots = Ordered(childrenOf[null]).ToList();
        foreach (var root in roots)
        {
            Visit(root);
        }

        decimal SubtreeAmount(EstimationBreakdown node) => Rollup(node).Estimated;

        var totals = EstimateCalculator.Calculate(
            h.Breakdowns
                .Where(b => !childrenOf[b.Id].Any())
                .SelectMany(b => b.Items)
                .Select(EstimateCalculator.ToFigures));

        return new EstimateDetailDto
        {
            Id = h.Id,
            CompaniesId = h.CompaniesId,
            Title = h.Title,
            AddressName = h.AddressName,
            PersonInChargeId = h.PersonInChargeId,
            PersonInChargeName = h.PersonInCharge?.Name,
            ConstructionStartDate = h.ConstructionStartDate,
            ConstructionEndDate = h.ConstructionEndDate,
            EstimateNumber = h.EstimateNumber,
            EstimateName = h.EstimateName,
            EstimateAddress = h.EstimateAddress,
            IssueDate = h.IssueDate,
            DateOfExpiry = h.DateOfExpiry,
            IsTemplate = h.IsTemplate,
            Remarks = h.Remarks,
            CompanyAddress = h.CompanyAddress,
            CompanySealUrl = h.CompanySealUrl,
            CompanyLogoUrl = h.CompanyLogoUrl,
            CompanyInvoiceNumber = h.CompanyInvoiceNumber,
            CompanyPostalCode = h.CompanyPostalCode,
            ContingencyCostRate = h.ContingencyCostRate,
            CreatedAt = h.CreatedAt,
            CreatedBy = h.CreatedBy,
            UpdatedAt = h.UpdatedAt,
            UpdatedBy = h.UpdatedBy,
            CostTotal = totals.CostTotal,
            Subtotal = totals.Subtotal,
            TaxAmount = totals.TaxAmount,
            Total = totals.Total,
            StatutoryWelfareExpenses = totals.StatutoryWelfareExpenses,
            GrossProfitRate = totals.GrossProfitRate,
            BreakdownSummary = roots
                .Select(r => new BreakdownSummaryDto { BreakdownId = r.Id, Name = r.Name, Amount = SubtreeAmount(r) })
                .ToList(),
            Items = lines,
        };
    }

    private static IEnumerable<EstimationBreakdown> Ordered(IEnumerable<EstimationBreakdown> source) =>
        source.OrderBy(b => b.SortOrder ?? 0).ThenBy(b => b.Id);

    /// <param name="costAmount">原価 (ラベル項目は子の合算)</param>
    /// <param name="estimatedAmount">見積金額 (ラベル項目は子の合算)</param>
    private static EstimateLineDto ToLine(EstimationBreakdown b, decimal costAmount, decimal estimatedAmount)
    {
        var item = b.Items.OrderBy(i => i.Id).FirstOrDefault();
        return new EstimateLineDto
        {
            Id = b.Id,
            ItemId = item?.Id,
            ParentId = b.ParentId,
            SortOrder = b.SortOrder ?? 0,
            Name = item?.Name ?? b.Name,
            ConstructionType = item?.ConstructionType,
            ConstructionSite = item?.ConstructionSite,
            Summary = item?.Summary,
            Memo1 = item?.Memo1,
            Memo2 = item?.Memo2,
            Amount = item?.Amount,
            UnitId = item?.UnitId ?? 0,
            UnitName = item?.Unit?.Name,
            BasicUnitPrice = item?.BasicUnitPrice,
            EstimatedUnitPrice = item?.EstimatedUnitPrice,
            PlannedGrossProfitRate = item?.PlannedGrossProfitRate,
            IsStatutoryWelfareExpenses = item?.IsStatutoryWelfareExpenses ?? false,
            IsTaxExempt = item?.IsTaxExempt ?? false,
            TaxRate = item?.TaxRate ?? 0,
            CostAmount = costAmount,
            EstimatedAmount = estimatedAmount,
        };
    }

    private static string? NullIfBlank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();

    private static string? Truncate(string? value, int max) =>
        value is null || value.Length <= max ? value : value[..max];
}
