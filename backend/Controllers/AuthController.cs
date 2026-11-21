using EstimateApp.Api.Contracts;
using EstimateApp.Api.Data;
using EstimateApp.Api.Domain;
using EstimateApp.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EstimateApp.Api.Controllers;

[Route("api/auth")]
public class AuthController(AppDbContext db, TokenService tokens) : ApiControllerBase
{
    // Verified against when no user matches, so response time does not reveal valid login ids.
    private static readonly string DummyHash = BCrypt.Net.BCrypt.HashPassword("dummy-password");

    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<ActionResult<LoginResponse>> Login([FromBody] LoginRequest request)
    {
        var query = db.Users.AsNoTracking().Where(u => u.LoginId == request.LoginId);
        if (request.CompanyId is { } companyId)
        {
            query = query.Where(u => u.CompaniesId == companyId);
        }

        var candidates = await query.ToListAsync();
        User? user = null;
        foreach (var candidate in candidates)
        {
            if (BCrypt.Net.BCrypt.Verify(request.Password, candidate.PasswordBcrypt))
            {
                user = candidate;
                break;
            }
        }

        if (user is null)
        {
            if (candidates.Count == 0)
            {
                BCrypt.Net.BCrypt.Verify(request.Password, DummyHash);
            }

            return Unauthorized(new MessageResponse { Message = "ログインIDまたはパスワードが正しくありません" });
        }

        return Ok(new LoginResponse
        {
            AccessToken = tokens.Create(user),
            User = await ToAuthUser(user),
        });
    }

    [HttpGet("me")]
    [Authorize]
    public async Task<ActionResult<AuthUserDto>> Me()
    {
        var user = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == CurrentUserId);
        if (user is null)
        {
            return Unauthorized(new MessageResponse { Message = "ユーザーが存在しません" });
        }

        return Ok(await ToAuthUser(user));
    }

    private async Task<AuthUserDto> ToAuthUser(User user)
    {
        var companyName = await db.Companies
            .AsNoTracking()
            .Where(c => c.Id == user.CompaniesId)
            .Select(c => c.Name)
            .FirstOrDefaultAsync();

        return new AuthUserDto
        {
            Id = user.Id,
            CompaniesId = user.CompaniesId,
            CompanyName = companyName,
            LoginId = user.LoginId,
            Name = user.Name,
            PhoneNumber = user.PhoneNumber,
            IsAdministrator = user.IsAdministrator,
        };
    }
}
