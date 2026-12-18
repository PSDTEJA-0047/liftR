using System.Security.Claims;
using Liftr.Api.Data;
using Liftr.Api.DTOs.Progress;
using Liftr.Api.Entities.Progress;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Liftr.Api.Controllers;

[ApiController]
[Route("api/workout-sessions")]
[Authorize]
public class WorkoutSessionsController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public WorkoutSessionsController(ApplicationDbContext db)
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

    // POST: api/workout-sessions/start
    [HttpPost("start")]
    public async Task<ActionResult<WorkoutSessionResponse>> StartWorkout(
        StartWorkoutRequest request)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var workoutDate = request.WorkoutDate ??
            DateOnly.FromDateTime(DateTime.UtcNow);

        if (request.WorkoutPlanId.HasValue)
        {
            var ownsPlan = await _db.WorkoutPlans.AnyAsync(
                p => p.Id == request.WorkoutPlanId.Value &&
                     p.UserId == userId);

            if (!ownsPlan)
                return NotFound(new { message = "Workout plan not found." });
        }

        var workoutName = request.WorkoutName.Trim();

        // Reuse an unfinished session for this user/workout/date instead of
        // creating another session when Start is called again.
        var existingSession = await _db.WorkoutSessions
            .AsNoTracking()
            .Include(s => s.CompletedSets)
            .Where(s =>
                s.UserId == userId &&
                s.WorkoutDate == workoutDate &&
                s.Status == "in-progress" &&
                s.WorkoutName == workoutName &&
                s.WorkoutPlanId == request.WorkoutPlanId)
            .OrderByDescending(s => s.StartedAt)
            .FirstOrDefaultAsync();

        if (existingSession is not null)
            return Ok(ToResponse(existingSession));

        var session = new WorkoutSession
        {
            UserId = userId,
            WorkoutPlanId = request.WorkoutPlanId,
            WorkoutName = workoutName,
            WorkoutDate = workoutDate,
            StartedAt = DateTimeOffset.UtcNow,
            Status = "in-progress"
        };

        _db.WorkoutSessions.Add(session);
        await _db.SaveChangesAsync();

        return Ok(ToResponse(session));
    }

    // GET: api/workout-sessions/{id}
    [HttpGet("{id:guid}")]
    public async Task<ActionResult<WorkoutSessionResponse>> GetSession(Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var session = await _db.WorkoutSessions
            .AsNoTracking()
            .Include(s => s.CompletedSets)
            .FirstOrDefaultAsync(s =>
                s.Id == id && s.UserId == userId);

        if (session is null)
            return NotFound();

        return Ok(ToResponse(session));
    }

    // POST: api/workout-sessions/{id}/sets
    [HttpPost("{id:guid}/sets")]
    public async Task<ActionResult<WorkoutSessionResponse>> SaveSets(
        Guid id,
        SaveCompletedSetsRequest request)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        if (request.Sets is null || request.Sets.Count == 0)
            return BadRequest(new { message = "At least one set is required." });

        var session = await _db.WorkoutSessions
            .FirstOrDefaultAsync(s =>
                s.Id == id && s.UserId == userId);

        if (session is null)
            return NotFound();

        if (session.Status != "in-progress")
        {
            return BadRequest(new
            {
                message = "This workout is already finished."
            });
        }

        var existingSets = await _db.CompletedSets
            .Where(s => s.WorkoutSessionId == session.Id)
            .ToListAsync();

        foreach (var setRequest in request.Sets)
        {
            var exerciseName = setRequest.ExerciseName?.Trim();

            if (string.IsNullOrWhiteSpace(exerciseName))
                return BadRequest(new { message = "Exercise name is required." });

            var existingSet = existingSets.FirstOrDefault(s =>
                string.Equals(s.ExerciseName, exerciseName, StringComparison.OrdinalIgnoreCase) &&
                s.SetNumber == setRequest.SetNumber);

            if (existingSet is null)
            {
                var newSet = new CompletedSet
                {
                    WorkoutSessionId = session.Id,
                    ExerciseName = exerciseName,
                    SetNumber = setRequest.SetNumber,
                    WeightKg = setRequest.WeightKg,
                    RepsCompleted = setRequest.RepsCompleted,
                    IsCompleted = setRequest.IsCompleted,
                    CompletedAt = setRequest.IsCompleted
                        ? DateTimeOffset.UtcNow
                        : null
                };

                _db.CompletedSets.Add(newSet);
                existingSets.Add(newSet);
            }
            else
            {
                existingSet.WeightKg = setRequest.WeightKg;
                existingSet.RepsCompleted = setRequest.RepsCompleted;
                existingSet.IsCompleted = setRequest.IsCompleted;
                existingSet.CompletedAt = setRequest.IsCompleted
                    ? DateTimeOffset.UtcNow
                    : null;
            }
        }

        await _db.SaveChangesAsync();

        var updatedSession = await _db.WorkoutSessions
            .AsNoTracking()
            .Include(s => s.CompletedSets)
            .FirstAsync(s => s.Id == session.Id);

        return Ok(ToResponse(updatedSession));
    }

    // POST: api/workout-sessions/{id}/finish
    [HttpPost("{id:guid}/finish")]
    public async Task<ActionResult<WorkoutSessionResponse>> FinishWorkout(
        Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var session = await _db.WorkoutSessions
            .Include(s => s.CompletedSets)
            .FirstOrDefaultAsync(s =>
                s.Id == id && s.UserId == userId);

        if (session is null)
            return NotFound();

        if (session.Status == "completed")
            return Ok(ToResponse(session));

        session.Status = "completed";
        session.CompletedAt = DateTimeOffset.UtcNow;

        var completedSets = session.CompletedSets
            .Where(s => s.IsCompleted)
            .ToList();

        var exerciseCount = completedSets
            .Select(s => s.ExerciseName)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .Count();

        var totalVolume = completedSets.Sum(s =>
            (s.WeightKg ?? 0m) * (s.RepsCompleted ?? 0));

        var log = new WorkoutLog
        {
            UserId = userId,
            WorkoutSessionId = session.Id,
            WorkoutName = session.WorkoutName,
            WorkoutDate = session.WorkoutDate,
            TotalExercises = exerciseCount,
            TotalSets = completedSets.Count,
            TotalVolumeKg = totalVolume,
            DurationSeconds = Math.Max(
                0,
                (int)(session.CompletedAt.Value -
                      session.StartedAt).TotalSeconds)
        };

        _db.WorkoutLogs.Add(log);

        await _db.SaveChangesAsync();

        return Ok(ToResponse(session));
    }

    // POST: api/workout-sessions/{id}/skip
    [HttpPost("{id:guid}/skip")]
    public async Task<ActionResult<WorkoutSessionResponse>> SkipWorkout(Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var session = await _db.WorkoutSessions
            .Include(s => s.CompletedSets)
            .FirstOrDefaultAsync(s =>
                s.Id == id && s.UserId == userId);

        if (session is null)
            return NotFound();

        if (session.Status == "completed")
        {
            return BadRequest(new
            {
                message = "A completed workout cannot be skipped."
            });
        }

        if (session.Status != "skipped")
        {
            session.Status = "skipped";
            session.CompletedAt = null;
            await _db.SaveChangesAsync();
        }

        return Ok(ToResponse(session));
    }

    // GET: api/workout-sessions/history
    [HttpGet("history")]
    public async Task<ActionResult<List<WorkoutSessionResponse>>> GetHistory()
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var sessions = await _db.WorkoutSessions
            .AsNoTracking()
            .Where(s => s.UserId == userId)
            .Include(s => s.CompletedSets)
            .OrderByDescending(s => s.WorkoutDate)
            .ThenByDescending(s => s.StartedAt)
            .ToListAsync();

        return Ok(sessions.Select(ToResponse).ToList());
    }

    private static WorkoutSessionResponse ToResponse(
        WorkoutSession session)
    {
        var sets = session.CompletedSets
            .OrderBy(s => s.ExerciseName)
            .ThenBy(s => s.SetNumber)
            .ToList();

        var completedSets = sets
            .Where(s => s.IsCompleted)
            .ToList();

        return new WorkoutSessionResponse
        {
            Id = session.Id,
            WorkoutPlanId = session.WorkoutPlanId,
            WorkoutName = session.WorkoutName,
            WorkoutDate = session.WorkoutDate,
            StartedAt = session.StartedAt,
            CompletedAt = session.CompletedAt,
            Status = session.Status,
            TotalSets = sets.Count,
            CompletedSets = completedSets.Count,
            TotalVolumeKg = completedSets.Sum(s =>
                (s.WeightKg ?? 0m) * (s.RepsCompleted ?? 0)),
            Sets = sets.Select(s => new CompletedSetResponse
            {
                Id = s.Id,
                ExerciseName = s.ExerciseName,
                SetNumber = s.SetNumber,
                WeightKg = s.WeightKg,
                RepsCompleted = s.RepsCompleted,
                IsCompleted = s.IsCompleted,
                CompletedAt = s.CompletedAt
            }).ToList()
        };
    }
}



