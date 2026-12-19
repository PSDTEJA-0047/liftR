using System.Security.Claims;
using Liftr.Api.Data;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Liftr.Api.Controllers;

[ApiController]
[Route("api/admin")]
[Authorize]
public class AdminController : ControllerBase
{
    private readonly ApplicationDbContext _db;
    private readonly IConfiguration _configuration;

    public AdminController(
        ApplicationDbContext db,
        IConfiguration configuration)
    {
        _db = db;
        _configuration = configuration;
    }

    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard(
        [FromQuery] string? search,
        CancellationToken cancellationToken)
    {
        var adminEmail = _configuration["Admin:Email"]?.Trim();

        if (string.IsNullOrWhiteSpace(adminEmail))
            return StatusCode(500, new { message = "Admin email is not configured." });

        var userIdValue = User.FindFirstValue(ClaimTypes.NameIdentifier);

        if (!Guid.TryParse(userIdValue, out var userId))
            return Unauthorized();

        var isAdmin = await _db.Users.AnyAsync(
            user => user.Id == userId &&
                    user.Email == adminEmail.ToLower(),
            cancellationToken);

        if (!isAdmin)
            return Forbid();

        var indiaTimeZone = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kolkata");
        var nowInIndia = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, indiaTimeZone);
        var todayStart = new DateTimeOffset(
            nowInIndia.Year, nowInIndia.Month, nowInIndia.Day,
            0, 0, 0, nowInIndia.Offset);
        var todayStartUtc = todayStart.ToUniversalTime();

        var totalUsers = await _db.Users.CountAsync(cancellationToken);

        var newUsersToday = await _db.Users.CountAsync(
            user => user.CreatedAt >= todayStartUtc,
            cancellationToken);

        var usersQuery = _db.Users.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();

            usersQuery = usersQuery.Where(user =>
                user.FullName.ToLower().Contains(term) ||
                user.Email.ToLower().Contains(term));
        }

        var users = await usersQuery
            .OrderByDescending(user => user.CreatedAt)
            .Select(user => new
            {
                user.Id,
                user.FullName,
                user.Email,
                user.CreatedAt,
                user.EmailVerified,
                ActivePlan = user.WorkoutPlans
                    .Where(plan => plan.IsActive)
                    .Select(plan => new
                    {
                        plan.PlanName,
                        plan.SplitName
                    })
                    .FirstOrDefault()
            })
            .ToListAsync(cancellationToken);

        return Ok(new
        {
            totalUsers,
            newUsersToday,
            users = users.Select(user => new
            {
                user.Id,
                user.FullName,
                user.Email,
                user.CreatedAt,
                user.EmailVerified,
                activePlanName = user.ActivePlan?.PlanName,
                activeSplitName = user.ActivePlan?.SplitName
            })
        });
    }
}
