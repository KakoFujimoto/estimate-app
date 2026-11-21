using EstimateApp.Api.Contracts;
using EstimateApp.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace EstimateApp.Api.Controllers;

[ApiController]
public abstract class ApiControllerBase : ControllerBase
{
    protected int CurrentUserId => int.Parse(HttpContext.User.FindFirst(ClaimNames.UserId)?.Value ?? "0");

    protected int CurrentCompanyId => int.Parse(HttpContext.User.FindFirst(ClaimNames.CompanyId)?.Value ?? "0");

    protected ActionResult NotFoundMessage(string message) => NotFound(new MessageResponse { Message = message });

    protected ActionResult BadRequestMessage(string message) => BadRequest(new MessageResponse { Message = message });

    protected ActionResult ConflictMessage(string message) => Conflict(new MessageResponse { Message = message });
}
