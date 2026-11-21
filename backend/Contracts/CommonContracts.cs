using System.ComponentModel.DataAnnotations;

namespace EstimateApp.Api.Contracts;

public class MessageResponse
{
    public string Message { get; set; } = string.Empty;
}

public class LoginRequest
{
    [Required]
    public string LoginId { get; set; } = string.Empty;

    [Required]
    public string Password { get; set; } = string.Empty;

    /// <summary>Optional. login_id is only unique per company; pass this if two companies share a login id.</summary>
    public int? CompanyId { get; set; }
}

public class AuthUserDto
{
    public int Id { get; set; }
    public int CompaniesId { get; set; }
    public string? CompanyName { get; set; }
    public string LoginId { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? PhoneNumber { get; set; }
    public bool IsAdministrator { get; set; }
}

public class LoginResponse
{
    public string AccessToken { get; set; } = string.Empty;
    public AuthUserDto User { get; set; } = null!;
}
