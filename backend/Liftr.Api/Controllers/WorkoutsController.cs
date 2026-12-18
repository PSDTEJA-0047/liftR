
using System.Security.Claims;
using System.Text.Json;
using Liftr.Api.Data;
using Liftr.Api.DTOs.Workout;
using Liftr.Api.Entities.Workout;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Liftr.Api.Controllers;

[ApiController]
[Route("api/workouts")]
[Authorize]
public class WorkoutsController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public WorkoutsController(ApplicationDbContext db)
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

    // GET: api/workouts
    [HttpGet]
    public async Task<ActionResult<List<WorkoutPlanResponse>>> GetPlans()
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var plans = await _db.WorkoutPlans
            .AsNoTracking()
            .Where(p => p.UserId == userId)
            .Include(p => p.Days)
            .ThenInclude(d => d.Exercises)
            .OrderByDescending(p => p.CreatedAt)
            .ToListAsync();

        return Ok(plans.Select(ToResponse).ToList());
    }

    // GET: api/workouts/active
    [HttpGet("active")]
    public async Task<ActionResult<WorkoutPlanResponse>> GetActivePlan()
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var plan = await _db.WorkoutPlans
            .AsNoTracking()
            .Where(p => p.UserId == userId && p.IsActive)
            .Include(p => p.Days)
            .ThenInclude(d => d.Exercises)
            .FirstOrDefaultAsync();

        if (plan is null)
            return NotFound(new { message = "No active workout plan found." });

        return Ok(ToResponse(plan));
    }

    // GET: api/workouts/{id}
    [HttpGet("{id:guid}")]
    public async Task<ActionResult<WorkoutPlanResponse>> GetPlan(Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var plan = await _db.WorkoutPlans
            .AsNoTracking()
            .Where(p => p.Id == id && p.UserId == userId)
            .Include(p => p.Days)
            .ThenInclude(d => d.Exercises)
            .FirstOrDefaultAsync();

        if (plan is null)
            return NotFound();

        return Ok(ToResponse(plan));
    }

    // POST: api/workouts
    [HttpPost]
    public async Task<ActionResult<WorkoutPlanResponse>> CreatePlan(
        WorkoutPlanRequest request)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var validationError = ValidatePlan(request);
        if (validationError is not null)
            return BadRequest(new { message = validationError });

        var plan = new WorkoutPlan
        {
            UserId = userId,
            PlanName = request.PlanName.Trim(),
            SplitName = request.SplitName.Trim(),
            CycleLength = request.CycleLength,
            IsActive = false,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        ApplyProgression(plan, request.Progression);
        AddDays(plan, request.Days);

        _db.WorkoutPlans.Add(plan);
        await _db.SaveChangesAsync();

        return CreatedAtAction(
            nameof(GetPlan),
            new { id = plan.Id },
            ToResponse(plan));
    }

    // PUT: api/workouts/{id}
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<WorkoutPlanResponse>> UpdatePlan(
        Guid id,
        WorkoutPlanRequest request)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var validationError = ValidatePlan(request);
        if (validationError is not null)
            return BadRequest(new { message = validationError });

        var plan = await _db.WorkoutPlans
            .Include(p => p.Days)
            .ThenInclude(d => d.Exercises)
            .FirstOrDefaultAsync(p =>
                p.Id == id && p.UserId == userId);

        if (plan is null)
            return NotFound();

        plan.PlanName = request.PlanName.Trim();
        plan.SplitName = request.SplitName.Trim();
        plan.CycleLength = request.CycleLength;
        plan.UpdatedAt = DateTimeOffset.UtcNow;

        ApplyProgression(plan, request.Progression);

        _db.WorkoutExercises.RemoveRange(
            plan.Days.SelectMany(d => d.Exercises));

        _db.WorkoutDays.RemoveRange(plan.Days);
        plan.Days.Clear();

        AddDays(plan, request.Days);

        await _db.SaveChangesAsync();

        return Ok(ToResponse(plan));
    }

    // PUT: api/workouts/{id}/activate
    [HttpPut("{id:guid}/activate")]
    public async Task<ActionResult<WorkoutPlanResponse>> ActivatePlan(
        Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var plan = await _db.WorkoutPlans
            .Include(p => p.Days)
            .ThenInclude(d => d.Exercises)
            .FirstOrDefaultAsync(p =>
                p.Id == id && p.UserId == userId);

        if (plan is null)
            return NotFound();

        var existingActivePlans = await _db.WorkoutPlans
            .Where(p => p.UserId == userId && p.IsActive)
            .ToListAsync();

        foreach (var existingPlan in existingActivePlans)
        {
            existingPlan.IsActive = false;
            existingPlan.UpdatedAt = DateTimeOffset.UtcNow;
        }

        plan.IsActive = true;
        plan.ActivationDate = DateTimeOffset.UtcNow;
        plan.UpdatedAt = DateTimeOffset.UtcNow;

        await _db.SaveChangesAsync();

        return Ok(ToResponse(plan));
    }

    // DELETE: api/workouts/{id}
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeletePlan(Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var plan = await _db.WorkoutPlans
            .FirstOrDefaultAsync(p =>
                p.Id == id && p.UserId == userId);

        if (plan is null)
            return NotFound();

        _db.WorkoutPlans.Remove(plan);
        await _db.SaveChangesAsync();

        return NoContent();
    }

    private static string? ValidatePlan(WorkoutPlanRequest request)
    {
        if (request.Days.Count == 0)
            return "A workout plan must contain at least one day.";

        if (request.Days
            .GroupBy(d => d.DayNumber)
            .Any(g => g.Count() > 1))
            return "Workout day numbers must be unique.";

        foreach (var day in request.Days)
        {
            if (day.DayType == "rest" && day.Exercises.Count > 0)
                return "Rest days cannot contain exercises.";

            if (day.DayType == "training" && day.Exercises.Count == 0)
                return "Training days must contain at least one exercise.";

            if (day.MuscleGroups.Any(string.IsNullOrWhiteSpace))
                return "Muscle group names cannot be empty.";

            if (day.Exercises.Any(e => string.IsNullOrWhiteSpace(e.Name)))
                return "Exercise names cannot be empty.";
        }

        return null;
    }

    private static void ApplyProgression(
        WorkoutPlan plan,
        ProgressionSettingsRequest? progression)
    {
        plan.ProgressionEnabled = progression?.Enabled ?? false;
        plan.ProgressionMethod =
            progression?.Method ?? "performance-based";

        plan.UpperBodyIncrementKg =
            progression?.UpperBodyIncrementKg ?? 2.5m;

        plan.LowerBodyIncrementKg =
            progression?.LowerBodyIncrementKg ?? 2.5m;

        plan.IsolationIncrementKg =
            progression?.IsolationIncrementKg ?? 1.25m;
    }

    private static void AddDays(
        WorkoutPlan plan,
        List<WorkoutDayRequest> days)
    {
        foreach (var dayRequest in days.OrderBy(d => d.DayNumber))
        {
            var day = new WorkoutDay
            {
                WorkoutPlanId = plan.Id,
                DayNumber = dayRequest.DayNumber,
                DayName = dayRequest.DayName.Trim(),
                WorkoutName = dayRequest.WorkoutName.Trim(),
                DayType = dayRequest.DayType,
                MuscleGroupsJson =
                    JsonSerializer.Serialize(dayRequest.MuscleGroups),
                Exercises = []
            };

            for (var i = 0; i < dayRequest.Exercises.Count; i++)
            {
                var exercise = dayRequest.Exercises[i];

                day.Exercises.Add(new WorkoutExercise
                {
                    Name = exercise.Name.Trim(),
                    SortOrder = i,
                    Sets = exercise.Sets,
                    Reps = exercise.Reps,
                    RestSeconds = exercise.RestSeconds,
                    Notes = exercise.Notes,
                    WeightKg = exercise.WeightKg
                });
            }

            plan.Days.Add(day);
        }
    }

    private static WorkoutPlanResponse ToResponse(WorkoutPlan plan)
    {
        return new WorkoutPlanResponse
        {
            Id = plan.Id,
            PlanName = plan.PlanName,
            SplitName = plan.SplitName,
            CycleLength = plan.CycleLength,
            IsActive = plan.IsActive,
            ActivationDate = plan.ActivationDate,
            Progression = new ProgressionSettingsResponse
            {
                Enabled = plan.ProgressionEnabled,
                Method = plan.ProgressionMethod,
                UpperBodyIncrementKg = plan.UpperBodyIncrementKg,
                LowerBodyIncrementKg = plan.LowerBodyIncrementKg,
                IsolationIncrementKg = plan.IsolationIncrementKg
            },
            Days = plan.Days
                .OrderBy(d => d.DayNumber)
                .Select(d => new WorkoutDayResponse
                {
                    DayNumber = d.DayNumber,
                    DayName = d.DayName,
                    WorkoutName = d.WorkoutName,
                    DayType = d.DayType,
                    MuscleGroups = JsonSerializer.Deserialize<List<string>>(
                        d.MuscleGroupsJson) ?? [],
                    Exercises = d.Exercises
                        .OrderBy(e => e.SortOrder)
                        .Select(e => new WorkoutExerciseResponse
                        {
                            Name = e.Name,
                            Sets = e.Sets,
                            Reps = e.Reps,
                            RestSeconds = e.RestSeconds,
                            Notes = e.Notes,
                            WeightKg = e.WeightKg
                        })
                        .ToList()
                })
                .ToList()
        };
    }
}
