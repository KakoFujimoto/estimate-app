using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using EstimateApp.Api.Domain;
using Microsoft.IdentityModel.Tokens;

namespace EstimateApp.Api.Services;

public static class ClaimNames
{
    public const string UserId = "sub";
    public const string CompanyId = "companyId";
    public const string LoginId = "loginId";
    public const string Name = "name";
    public const string IsAdministrator = "isAdministrator";
}

public class TokenService(IConfiguration config)
{
    public string Create(User user)
    {
        var key = config["Jwt:Key"] ?? throw new InvalidOperationException("Jwt:Key is missing");
        var issuer = config["Jwt:Issuer"] ?? "estimate-app";
        var credentials = new SigningCredentials(
            new SymmetricSecurityKey(Encoding.UTF8.GetBytes(key)),
            SecurityAlgorithms.HmacSha256);

        var claims = new[]
        {
            new Claim(ClaimNames.UserId, user.Id.ToString()),
            new Claim(ClaimNames.CompanyId, user.CompaniesId.ToString()),
            new Claim(ClaimNames.LoginId, user.LoginId),
            new Claim(ClaimNames.Name, user.Name),
            new Claim(ClaimNames.IsAdministrator, user.IsAdministrator ? "true" : "false"),
        };

        var token = new JwtSecurityToken(
            issuer,
            issuer,
            claims,
            expires: DateTime.UtcNow.AddDays(7),
            signingCredentials: credentials);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
