
using System.Security.Claims;
using Liftr.Api.Data;
using Liftr.Api.DTOs.User;
using Liftr.Api.Entities.User;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Liftr.Api.Controllers;

[ApiController]
[Route("api/user")]
[Authorize]
public class UserController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public UserController(ApplicationDbContext db)
    {
        _db = db;
    }

    private Guid? CurrentUserId
    {
        get
        {
            var value = User.FindFirstValue(ClaimTypes.NameIdentifier);
            return Guid.TryParse(value, out var id) ? id : null;
        }
    }

    // GET: api/user/profile
    [HttpGet("profile")]
    public async Task<ActionResult<UserProfileResponse>> GetProfile()
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var profile = await _db.UserProfiles
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId);

        if (profile is null)
            return Ok(new UserProfileResponse());

        return Ok(ToProfileResponse(profile));
    }

    // PUT: api/user/profile
    [HttpPut("profile")]
    public async Task<ActionResult<UserProfileResponse>> UpdateProfile(
        UserProfileRequest request)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var profile = await _db.UserProfiles
            .FirstOrDefaultAsync(p => p.UserId == userId);

        if (profile is null)
        {
            profile = new UserProfile
            {
                UserId = userId
            };

            _db.UserProfiles.Add(profile);
        }

        profile.Age = request.Age;
        profile.HeightCm = request.HeightCm;
        profile.CurrentWeightKg = request.CurrentWeightKg;
        profile.Goal = request.Goal?.Trim();
        profile.ExperienceLevel = request.ExperienceLevel?.Trim();
        profile.UpdatedAt = DateTimeOffset.UtcNow;

        await _db.SaveChangesAsync();

        return Ok(ToProfileResponse(profile));
    }

    // GET: api/user/preferences
    [HttpGet("preferences")]
    public async Task<ActionResult<UserPreferenceResponse>> GetPreferences()
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var preferences = await _db.UserPreferences
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.UserId == userId);

        if (preferences is null)
        {
            return Ok(new UserPreferenceResponse
            {
                Theme = "dark",
                WeightUnit = "kg",
                RemindersEnabled = true,
                RestTimerEnabled = true,
                DefaultRestSeconds = 90
            });
        }

        return Ok(ToPreferenceResponse(preferences));
    }

    // PUT: api/user/preferences
    [HttpPut("preferences")]
    public async Task<ActionResult<UserPreferenceResponse>> UpdatePreferences(
        UserPreferenceRequest request)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var preferences = await _db.UserPreferences
            .FirstOrDefaultAsync(p => p.UserId == userId);

        if (preferences is null)
        {
            preferences = new UserPreference
            {
                UserId = userId
            };

            _db.UserPreferences.Add(preferences);
        }

        preferences.Theme = request.Theme.Trim();
        preferences.WeightUnit = request.WeightUnit;
        preferences.RemindersEnabled = request.RemindersEnabled;
        preferences.RestTimerEnabled = request.RestTimerEnabled;
        preferences.DefaultRestSeconds = request.DefaultRestSeconds;

        await _db.SaveChangesAsync();

        return Ok(ToPreferenceResponse(preferences));
    }

    private static UserProfileResponse ToProfileResponse(
        UserProfile profile)
    {
        return new UserProfileResponse
        {
            Age = profile.Age,
            HeightCm = profile.HeightCm,
            CurrentWeightKg = profile.CurrentWeightKg,
            Goal = profile.Goal,
            ExperienceLevel = profile.ExperienceLevel,
            UpdatedAt = profile.UpdatedAt
        };
    }

    private static UserPreferenceResponse ToPreferenceResponse(
        UserPreference preferences)
    {
        return new UserPreferenceResponse
        {
            Theme = preferences.Theme,
            WeightUnit = preferences.WeightUnit,
            RemindersEnabled = preferences.RemindersEnabled,
            RestTimerEnabled = preferences.RestTimerEnabled,
            DefaultRestSeconds = preferences.DefaultRestSeconds
        };
    }
}
