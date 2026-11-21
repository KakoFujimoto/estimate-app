using EstimateApp.Api.Contracts;
using EstimateApp.Api.Data;
using EstimateApp.Api.Domain;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EstimateApp.Api.Controllers;

/// <summary>
/// Master data of the caller's company. Reads are open to any signed-in user,
/// writes require an administrator.
/// </summary>
[Route("api/masters")]
[Authorize]
public class MastersController(AppDbContext db) : ApiControllerBase
{
    // ---------------------------------------------------------------- company
    [HttpGet("company")]
    public async Task<ActionResult<CompanyDto>> GetCompany()
    {
        var company = await db.Companies.AsNoTracking().FirstOrDefaultAsync(c => c.Id == CurrentCompanyId);
        return company is null ? NotFoundMessage("会社が見つかりません") : Ok(ToDto(company));
    }

    [HttpPut("company")]
    [Authorize(Policy = "Admin")]
    public async Task<ActionResult<CompanyDto>> UpdateCompany([FromBody] CompanyDto input)
    {
        var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == CurrentCompanyId);
        if (company is null)
        {
            return NotFoundMessage("会社が見つかりません");
        }

        if (input.DefaultTemplateHeaderId is { } templateId)
        {
            var ok = await db.Headers.AnyAsync(h =>
                h.Id == templateId && h.CompaniesId == CurrentCompanyId && h.IsTemplate);
            if (!ok)
            {
                return BadRequestMessage("デフォルトテンプレートは自社のテンプレート見積を指定してください");
            }
        }

        company.Name = input.Name;
        company.Address = input.Address;
        company.Tel = input.Tel;
        company.Fax = input.Fax;
        company.InvoiceNumber = input.InvoiceNumber;
        company.SealUrl = input.SealUrl;
        company.LogoUrl = input.LogoUrl;
        company.PostalCode = input.PostalCode;
        company.DefaultTemplateHeaderId = input.DefaultTemplateHeaderId;
        await db.SaveChangesAsync();
        return Ok(ToDto(company));
    }

    /// <summary>
    /// Archives the company into companies_deleted. Only possible once nothing else belongs to it
    /// (users, units, tax rates, estimates, bindings), otherwise 409.
    /// </summary>
    [HttpDelete("company")]
    [Authorize(Policy = "Admin")]
    public async Task<IActionResult> DeleteCompany()
    {
        var id = CurrentCompanyId;
        var company = await db.Companies.FirstOrDefaultAsync(c => c.Id == id);
        if (company is null)
        {
            return NotFoundMessage("会社が見つかりません");
        }

        var inUse = await db.Users.AnyAsync(u => u.CompaniesId == id)
            || await db.Units.AnyAsync(u => u.CompaniesId == id)
            || await db.ConstructionTypes.AnyAsync(t => t.CompaniesId == id)
            || await db.ConstructionSites.AnyAsync(s => s.CompaniesId == id)
            || await db.Headers.AnyAsync(h => h.CompaniesId == id)
            || await db.Bindings.AnyAsync(b => b.CompaniesId == id);
        if (inUse)
        {
            return ConflictMessage("ユーザー・単位・見積などが残っているため会社を削除できません");
        }

        db.SoftDelete<Company, CompanyDeleted>(company, CurrentUserId);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ------------------------------------------------------------------ units
    [HttpGet("units")]
    public async Task<ActionResult<List<UnitDto>>> Units() =>
        Ok(await db.Units.AsNoTracking()
            .Where(u => u.CompaniesId == CurrentCompanyId)
            .OrderBy(u => u.Id)
            .Select(u => new UnitDto { Id = u.Id, Name = u.Name })
            .ToListAsync());

    [HttpPost("units")]
    [Authorize(Policy = "Admin")]
    public async Task<ActionResult<UnitDto>> CreateUnit([FromBody] UnitDto input)
    {
        var entity = new Unit { CompaniesId = CurrentCompanyId, Name = input.Name };
        db.Units.Add(entity);
        await db.SaveChangesAsync();
        return Ok(new UnitDto { Id = entity.Id, Name = entity.Name });
    }

    [HttpPut("units/{id:int}")]
    [Authorize(Policy = "Admin")]
    public async Task<ActionResult<UnitDto>> UpdateUnit(int id, [FromBody] UnitDto input)
    {
        var entity = await db.Units.FirstOrDefaultAsync(u => u.Id == id && u.CompaniesId == CurrentCompanyId);
        if (entity is null)
        {
            return NotFoundMessage("単位が見つかりません");
        }

        entity.Name = input.Name;
        await db.SaveChangesAsync();
        return Ok(new UnitDto { Id = entity.Id, Name = entity.Name });
    }

    [HttpDelete("units/{id:int}")]
    [Authorize(Policy = "Admin")]
    public async Task<IActionResult> DeleteUnit(int id)
    {
        var entity = await db.Units.FirstOrDefaultAsync(u => u.Id == id && u.CompaniesId == CurrentCompanyId);
        if (entity is null)
        {
            return NotFoundMessage("単位が見つかりません");
        }

        if (await db.Items.AnyAsync(i => i.UnitId == id))
        {
            return ConflictMessage("この単位は明細で使用されているため削除できません");
        }

        db.SoftDelete<Unit, UnitDeleted>(entity, CurrentUserId);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // -------------------------------------------------------- construction types
    [HttpGet("construction-types")]
    public async Task<ActionResult<List<ConstructionTypeDto>>> ConstructionTypes() =>
        Ok(await db.ConstructionTypes.AsNoTracking()
            .Where(t => t.CompaniesId == CurrentCompanyId)
            .OrderBy(t => t.Name)
            .Select(t => new ConstructionTypeDto { Id = t.Id, Name = t.Name })
            .ToListAsync());

    [HttpPost("construction-types")]
    [Authorize(Policy = "Admin")]
    public async Task<ActionResult<ConstructionTypeDto>> CreateConstructionType([FromBody] ConstructionTypeDto input)
    {
        var name = input.Name?.Trim();
        if (string.IsNullOrEmpty(name))
        {
            return BadRequestMessage("名称を入力してください");
        }

        if (await db.ConstructionTypes.AnyAsync(t => t.CompaniesId == CurrentCompanyId && t.Name == name))
        {
            return ConflictMessage("同じ工事種類が既に登録されています");
        }

        var entity = new ConstructionType { CompaniesId = CurrentCompanyId, Name = name };
        db.ConstructionTypes.Add(entity);
        await db.SaveChangesAsync();
        return Ok(new ConstructionTypeDto { Id = entity.Id, Name = entity.Name });
    }

    [HttpPut("construction-types/{id:int}")]
    [Authorize(Policy = "Admin")]
    public async Task<ActionResult<ConstructionTypeDto>> UpdateConstructionType(int id, [FromBody] ConstructionTypeDto input)
    {
        var entity = await db.ConstructionTypes.FirstOrDefaultAsync(t => t.Id == id && t.CompaniesId == CurrentCompanyId);
        if (entity is null)
        {
            return NotFoundMessage("工事種類が見つかりません");
        }

        var name = input.Name?.Trim();
        if (string.IsNullOrEmpty(name))
        {
            return BadRequestMessage("名称を入力してください");
        }

        if (await db.ConstructionTypes.AnyAsync(t => t.CompaniesId == CurrentCompanyId && t.Name == name && t.Id != id))
        {
            return ConflictMessage("同じ工事種類が既に登録されています");
        }

        entity.Name = name;
        await db.SaveChangesAsync();
        return Ok(new ConstructionTypeDto { Id = entity.Id, Name = entity.Name });
    }

    [HttpDelete("construction-types/{id:int}")]
    [Authorize(Policy = "Admin")]
    public async Task<IActionResult> DeleteConstructionType(int id)
    {
        var entity = await db.ConstructionTypes.FirstOrDefaultAsync(t => t.Id == id && t.CompaniesId == CurrentCompanyId);
        if (entity is null)
        {
            return NotFoundMessage("工事種類が見つかりません");
        }

        var name = entity.Name;
        var used = !string.IsNullOrEmpty(name) && await (
            from i in db.Items
            join b in db.Breakdowns on i.BreakdownsId equals b.Id
            join h in db.Headers on b.HeadersId equals h.Id
            where h.CompaniesId == CurrentCompanyId && i.ConstructionType == name
            select i.Id).AnyAsync();
        if (used)
        {
            return ConflictMessage("この工事種類は明細で使用されているため削除できません");
        }

        db.SoftDelete<ConstructionType, ConstructionTypeDeleted>(entity, CurrentUserId);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // -------------------------------------------------------- construction sites
    [HttpGet("construction-sites")]
    public async Task<ActionResult<List<ConstructionSiteDto>>> ConstructionSites() =>
        Ok(await db.ConstructionSites.AsNoTracking()
            .Where(s => s.CompaniesId == CurrentCompanyId)
            .OrderBy(s => s.Name)
            .Select(s => new ConstructionSiteDto { Id = s.Id, Name = s.Name })
            .ToListAsync());

    [HttpPost("construction-sites")]
    [Authorize(Policy = "Admin")]
    public async Task<ActionResult<ConstructionSiteDto>> CreateConstructionSite([FromBody] ConstructionSiteDto input)
    {
        var name = input.Name?.Trim();
        if (string.IsNullOrEmpty(name))
        {
            return BadRequestMessage("名称を入力してください");
        }

        if (await db.ConstructionSites.AnyAsync(s => s.CompaniesId == CurrentCompanyId && s.Name == name))
        {
            return ConflictMessage("同じ工事場所が既に登録されています");
        }

        var entity = new ConstructionSite { CompaniesId = CurrentCompanyId, Name = name };
        db.ConstructionSites.Add(entity);
        await db.SaveChangesAsync();
        return Ok(new ConstructionSiteDto { Id = entity.Id, Name = entity.Name });
    }

    [HttpPut("construction-sites/{id:int}")]
    [Authorize(Policy = "Admin")]
    public async Task<ActionResult<ConstructionSiteDto>> UpdateConstructionSite(int id, [FromBody] ConstructionSiteDto input)
    {
        var entity = await db.ConstructionSites.FirstOrDefaultAsync(s => s.Id == id && s.CompaniesId == CurrentCompanyId);
        if (entity is null)
        {
            return NotFoundMessage("工事場所が見つかりません");
        }

        var name = input.Name?.Trim();
        if (string.IsNullOrEmpty(name))
        {
            return BadRequestMessage("名称を入力してください");
        }

        if (await db.ConstructionSites.AnyAsync(s => s.CompaniesId == CurrentCompanyId && s.Name == name && s.Id != id))
        {
            return ConflictMessage("同じ工事場所が既に登録されています");
        }

        entity.Name = name;
        await db.SaveChangesAsync();
        return Ok(new ConstructionSiteDto { Id = entity.Id, Name = entity.Name });
    }

    [HttpDelete("construction-sites/{id:int}")]
    [Authorize(Policy = "Admin")]
    public async Task<IActionResult> DeleteConstructionSite(int id)
    {
        var entity = await db.ConstructionSites.FirstOrDefaultAsync(s => s.Id == id && s.CompaniesId == CurrentCompanyId);
        if (entity is null)
        {
            return NotFoundMessage("工事場所が見つかりません");
        }

        var name = entity.Name;
        var used = !string.IsNullOrEmpty(name) && await (
            from i in db.Items
            join b in db.Breakdowns on i.BreakdownsId equals b.Id
            join h in db.Headers on b.HeadersId equals h.Id
            where h.CompaniesId == CurrentCompanyId && i.ConstructionSite == name
            select i.Id).AnyAsync();
        if (used)
        {
            return ConflictMessage("この工事場所は明細で使用されているため削除できません");
        }

        db.SoftDelete<ConstructionSite, ConstructionSiteDeleted>(entity, CurrentUserId);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ------------------------------------------------------------------ users
    [HttpGet("users")]
    public async Task<ActionResult<List<UserDto>>> Users() =>
        Ok(await db.Users.AsNoTracking()
            .Where(u => u.CompaniesId == CurrentCompanyId)
            .OrderBy(u => u.Id)
            .Select(u => new UserDto
            {
                Id = u.Id,
                CompaniesId = u.CompaniesId,
                LoginId = u.LoginId,
                Name = u.Name,
                PhoneNumber = u.PhoneNumber,
                IsAdministrator = u.IsAdministrator,
            })
            .ToListAsync());

    [HttpGet("users/{id:int}")]
    public async Task<ActionResult<UserDto>> GetUser(int id)
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == id && u.CompaniesId == CurrentCompanyId);
        return user is null ? NotFoundMessage("ユーザーが見つかりません") : Ok(ToDto(user));
    }

    [HttpPost("users")]
    [Authorize(Policy = "Admin")]
    public async Task<ActionResult<UserDto>> CreateUser([FromBody] UserWriteDto input)
    {
        if (string.IsNullOrWhiteSpace(input.Password))
        {
            return BadRequestMessage("パスワードは必須です");
        }

        if (await db.Users.AnyAsync(u => u.CompaniesId == CurrentCompanyId && u.LoginId == input.LoginId))
        {
            return ConflictMessage("このログインIDは既に使われています");
        }

        var user = new User
        {
            CompaniesId = CurrentCompanyId,
            LoginId = input.LoginId,
            PasswordBcrypt = BCrypt.Net.BCrypt.HashPassword(input.Password),
            Name = input.Name,
            PhoneNumber = input.PhoneNumber,
            IsAdministrator = input.IsAdministrator,
        };
        user.StampCreated(CurrentUserId);
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return Ok(ToDto(user));
    }

    [HttpPut("users/{id:int}")]
    [Authorize(Policy = "Admin")]
    public async Task<ActionResult<UserDto>> UpdateUser(int id, [FromBody] UserWriteDto input)
    {
        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id && u.CompaniesId == CurrentCompanyId);
        if (user is null)
        {
            return NotFoundMessage("ユーザーが見つかりません");
        }

        if (await db.Users.AnyAsync(u =>
                u.CompaniesId == CurrentCompanyId && u.LoginId == input.LoginId && u.Id != id))
        {
            return ConflictMessage("このログインIDは既に使われています");
        }

        if (id == CurrentUserId && !input.IsAdministrator)
        {
            return BadRequestMessage("自分自身の管理者権限は外せません");
        }

        user.LoginId = input.LoginId;
        user.Name = input.Name;
        user.PhoneNumber = input.PhoneNumber;
        user.IsAdministrator = input.IsAdministrator;
        if (!string.IsNullOrWhiteSpace(input.Password))
        {
            user.PasswordBcrypt = BCrypt.Net.BCrypt.HashPassword(input.Password);
        }

        user.StampUpdated(CurrentUserId);
        await db.SaveChangesAsync();
        return Ok(ToDto(user));
    }

    [HttpDelete("users/{id:int}")]
    [Authorize(Policy = "Admin")]
    public async Task<IActionResult> DeleteUser(int id)
    {
        if (id == CurrentUserId)
        {
            return BadRequestMessage("自分自身は削除できません");
        }

        var user = await db.Users.FirstOrDefaultAsync(u => u.Id == id && u.CompaniesId == CurrentCompanyId);
        if (user is null)
        {
            return NotFoundMessage("ユーザーが見つかりません");
        }

        // Estimates keep existing, they just lose their person in charge.
        var headers = await db.Headers.Where(h => h.PersonInChargeId == id).ToListAsync();
        foreach (var header in headers)
        {
            header.PersonInChargeId = null;
            header.StampUpdated(CurrentUserId);
        }

        db.SoftDelete<User, UserDeleted>(user, CurrentUserId);
        await db.SaveChangesAsync();
        return NoContent();
    }

    // ---------------------------------------------------------------- mapping
    private static CompanyDto ToDto(Company c) => new()
    {
        Id = c.Id,
        Name = c.Name,
        Address = c.Address,
        Tel = c.Tel,
        Fax = c.Fax,
        InvoiceNumber = c.InvoiceNumber,
        SealUrl = c.SealUrl,
        LogoUrl = c.LogoUrl,
        PostalCode = c.PostalCode,
        DefaultTemplateHeaderId = c.DefaultTemplateHeaderId,
    };

    private static UserDto ToDto(User u) => new()
    {
        Id = u.Id,
        CompaniesId = u.CompaniesId,
        LoginId = u.LoginId,
        Name = u.Name,
        PhoneNumber = u.PhoneNumber,
        IsAdministrator = u.IsAdministrator,
    };
}
