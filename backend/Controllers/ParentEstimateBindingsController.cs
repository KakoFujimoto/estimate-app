using EstimateApp.Api.Contracts;
using EstimateApp.Api.Data;
using EstimateApp.Api.Domain;
using EstimateApp.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EstimateApp.Api.Controllers;

/// <summary>
/// Parent estimate bindings (親見積紐付け / 合体見積): one parent header plus its direct child headers.
/// Amounts are derived from the children and never stored.
/// </summary>
[Route("api/parent-estimate-bindings")]
[Authorize]
public class ParentEstimateBindingsController(AppDbContext db, EstimateTotalsService totalsService)
    : ApiControllerBase
{
    [HttpGet]
    public async Task<ActionResult<List<BindingListItemDto>>> List()
    {
        var rows = await db.Bindings
            .AsNoTracking()
            .Where(b => b.CompaniesId == CurrentCompanyId)
            .OrderByDescending(b => b.UpdatedAt).ThenByDescending(b => b.Id)
            .Select(b => new
            {
                b.Id,
                b.Title,
                b.BindingNumber,
                b.ParentHeaderId,
                ParentTitle = b.ParentHeader.Title ?? b.ParentHeader.EstimateName,
                b.IssueDate,
                b.DateOfExpiry,
                b.UpdatedAt,
                ChildIds = b.Children.Select(c => c.ChildHeaderId).ToList(),
            })
            .ToListAsync();

        var totals = await totalsService.LoadAsync(rows.SelectMany(r => r.ChildIds).Distinct().ToList());

        return Ok(rows.Select(r =>
        {
            var sum = EstimateTotals.Sum(r.ChildIds.Select(id => totals[id]));
            return new BindingListItemDto
            {
                Id = r.Id,
                Title = r.Title,
                BindingNumber = r.BindingNumber,
                ParentHeaderId = r.ParentHeaderId,
                ParentHeaderTitle = r.ParentTitle,
                IssueDate = r.IssueDate,
                DateOfExpiry = r.DateOfExpiry,
                ChildCount = r.ChildIds.Count,
                UpdatedAt = r.UpdatedAt,
                Subtotal = sum.Subtotal,
                TaxAmount = sum.TaxAmount,
                Total = sum.Total,
            };
        }).ToList());
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<BindingDetailDto>> Get(int id)
    {
        var binding = await Load(id, tracked: false);
        return binding is null ? NotFoundMessage("親見積紐付けが見つかりません") : Ok(await ToDetail(binding));
    }

    [HttpPost]
    public async Task<ActionResult<BindingDetailDto>> Create([FromBody] BindingWriteDto input)
    {
        var error = await Validate(input);
        if (error is not null)
        {
            return BadRequestMessage(error);
        }

        var number = string.IsNullOrWhiteSpace(input.BindingNumber)
            ? await NextBindingNumber()
            : input.BindingNumber.Trim();
        if (await NumberExists(number, null))
        {
            return ConflictMessage("この紐付け番号は既に使われています");
        }

        var binding = new ParentEstimateBinding { CompaniesId = CurrentCompanyId, BindingNumber = number };
        ApplyBinding(binding, input);
        binding.StampCreated(CurrentUserId);
        ApplyChildren(binding, input);
        db.Bindings.Add(binding);
        await db.SaveChangesAsync();

        return Ok(await ToDetail((await Load(binding.Id, tracked: false))!));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<BindingDetailDto>> Update(int id, [FromBody] BindingWriteDto input)
    {
        var binding = await Load(id, tracked: true);
        if (binding is null)
        {
            return NotFoundMessage("親見積紐付けが見つかりません");
        }

        var error = await Validate(input);
        if (error is not null)
        {
            return BadRequestMessage(error);
        }

        var number = string.IsNullOrWhiteSpace(input.BindingNumber)
            ? binding.BindingNumber ?? await NextBindingNumber()
            : input.BindingNumber.Trim();
        if (number != binding.BindingNumber && await NumberExists(number, id))
        {
            return ConflictMessage("この紐付け番号は既に使われています");
        }

        binding.BindingNumber = number;
        ApplyBinding(binding, input);
        binding.StampUpdated(CurrentUserId);
        ApplyChildren(binding, input);
        await db.SaveChangesAsync();

        return Ok(await ToDetail((await Load(id, tracked: false))!));
    }

    /// <summary>Copies the binding and its children to the *_deleted tables, then removes them.</summary>
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var binding = await Load(id, tracked: true);
        if (binding is null)
        {
            return NotFoundMessage("親見積紐付けが見つかりません");
        }

        var by = CurrentUserId;
        foreach (var child in binding.Children.ToList())
        {
            db.SoftDelete<ParentEstimateBindingChild, ParentEstimateBindingChildDeleted>(child, by);
        }

        db.SoftDelete<ParentEstimateBinding, ParentEstimateBindingDeleted>(binding, by);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // --------------------------------------------------------------- helpers
    private async Task<ParentEstimateBinding?> Load(int id, bool tracked)
    {
        IQueryable<ParentEstimateBinding> query = db.Bindings
            .Include(b => b.ParentHeader)
            .Include(b => b.Children).ThenInclude(c => c.ChildHeader);
        if (!tracked)
        {
            query = query.AsNoTracking();
        }

        return await query.FirstOrDefaultAsync(b => b.Id == id && b.CompaniesId == CurrentCompanyId);
    }

    private async Task<string?> Validate(BindingWriteDto input)
    {
        var companyId = CurrentCompanyId;
        var parentId = input.ParentHeaderId!.Value;

        var parent = await db.Headers.AsNoTracking()
            .Where(h => h.Id == parentId && h.CompaniesId == companyId)
            .Select(h => new { h.IsTemplate })
            .FirstOrDefaultAsync();
        if (parent is null)
        {
            return "親見積が見つかりません";
        }

        if (parent.IsTemplate)
        {
            return "テンプレートは親見積に指定できません";
        }

        var childIds = input.Children.Select(c => c.ChildHeaderId!.Value).ToList();
        if (childIds.Distinct().Count() != childIds.Count)
        {
            return "同じ子見積を重複して指定できません";
        }

        if (childIds.Contains(parentId))
        {
            return "親見積自身は子見積に含められません";
        }

        if (childIds.Count > 0)
        {
            var children = await db.Headers.AsNoTracking()
                .Where(h => h.CompaniesId == companyId && childIds.Contains(h.Id))
                .Select(h => new { h.Id, h.IsTemplate })
                .ToListAsync();
            if (children.Count != childIds.Count)
            {
                return "存在しない子見積が指定されています";
            }

            if (children.Any(c => c.IsTemplate))
            {
                return "テンプレートは子見積に指定できません";
            }
        }

        return null;
    }

    private static void ApplyBinding(ParentEstimateBinding binding, BindingWriteDto input)
    {
        binding.Title = input.Title;
        binding.ParentHeaderId = input.ParentHeaderId!.Value;
        binding.IssueDate = input.IssueDate;
        binding.DateOfExpiry = input.DateOfExpiry;
        binding.Remarks = input.Remarks;
    }

    private void ApplyChildren(ParentEstimateBinding binding, BindingWriteDto input)
    {
        var by = CurrentUserId;
        var existing = binding.Children.ToDictionary(c => c.ChildHeaderId);
        var kept = new HashSet<int>();

        for (var index = 0; index < input.Children.Count; index++)
        {
            var row = input.Children[index];
            var childHeaderId = row.ChildHeaderId!.Value;
            var sortOrder = row.SortOrder ?? index;
            kept.Add(childHeaderId);

            if (existing.TryGetValue(childHeaderId, out var child))
            {
                child.SortOrder = sortOrder;
                child.StampUpdated(by);
            }
            else
            {
                child = new ParentEstimateBindingChild
                {
                    Binding = binding,
                    ChildHeaderId = childHeaderId,
                    SortOrder = sortOrder,
                };
                child.StampCreated(by);
                binding.Children.Add(child);
            }
        }

        foreach (var gone in existing.Values.Where(c => !kept.Contains(c.ChildHeaderId)))
        {
            db.SoftDelete<ParentEstimateBindingChild, ParentEstimateBindingChildDeleted>(gone, by);
        }
    }

    private async Task<bool> NumberExists(string number, int? exceptId) =>
        await db.Bindings.AnyAsync(b =>
            b.CompaniesId == CurrentCompanyId && b.BindingNumber == number && (exceptId == null || b.Id != exceptId));

    private async Task<string> NextBindingNumber()
    {
        var prefix = $"BND-{DateTime.Today.Year}-";
        var numbers = await db.Bindings
            .Where(b => b.CompaniesId == CurrentCompanyId && b.BindingNumber != null && b.BindingNumber.StartsWith(prefix))
            .Select(b => b.BindingNumber!)
            .ToListAsync();
        var max = numbers
            .Select(n => int.TryParse(n[prefix.Length..], out var v) ? v : 0)
            .DefaultIfEmpty(0)
            .Max();
        return $"{prefix}{max + 1:000}";
    }

    private async Task<BindingDetailDto> ToDetail(ParentEstimateBinding b)
    {
        var childIds = b.Children.Select(c => c.ChildHeaderId).ToList();
        var totals = await totalsService.LoadAsync(childIds);
        var sum = EstimateTotals.Sum(childIds.Select(id => totals[id]));

        return new BindingDetailDto
        {
            Id = b.Id,
            CompaniesId = b.CompaniesId,
            Title = b.Title,
            BindingNumber = b.BindingNumber,
            ParentHeaderId = b.ParentHeaderId,
            ParentHeaderTitle = b.ParentHeader.Title ?? b.ParentHeader.EstimateName,
            IssueDate = b.IssueDate,
            DateOfExpiry = b.DateOfExpiry,
            Remarks = b.Remarks,
            ChildCount = b.Children.Count,
            CreatedAt = b.CreatedAt,
            CreatedBy = b.CreatedBy,
            UpdatedAt = b.UpdatedAt,
            UpdatedBy = b.UpdatedBy,
            Subtotal = sum.Subtotal,
            TaxAmount = sum.TaxAmount,
            Total = sum.Total,
            Children = b.Children
                .OrderBy(c => c.SortOrder).ThenBy(c => c.Id)
                .Select(c => new BindingChildDto
                {
                    Id = c.Id,
                    ChildHeaderId = c.ChildHeaderId,
                    SortOrder = c.SortOrder,
                    Title = c.ChildHeader.Title,
                    EstimateNumber = c.ChildHeader.EstimateNumber,
                    EstimateName = c.ChildHeader.EstimateName,
                    Subtotal = totals[c.ChildHeaderId].Subtotal,
                    TaxAmount = totals[c.ChildHeaderId].TaxAmount,
                    Total = totals[c.ChildHeaderId].Total,
                })
                .ToList(),
        };
    }
}
