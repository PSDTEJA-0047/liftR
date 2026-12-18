
using System.Security.Claims;
using Liftr.Api.Data;
using Liftr.Api.DTOs.Progress;
using Liftr.Api.Entities.Progress;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Liftr.Api.Controllers;

[ApiController]
[Route("api/progress")]
[Authorize]
public class ProgressController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public ProgressController(ApplicationDbContext db)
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

    // GET: api/progress/personal-records
    [HttpGet("personal-records")]
    public async Task<ActionResult<List<PersonalRecordResponse>>>
        GetPersonalRecords()
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var records = await _db.PersonalRecords
            .AsNoTracking()
            .Where(r => r.UserId == userId)
            .OrderByDescending(r => r.AchievedDate)
            .ToListAsync();

        return Ok(records.Select(ToRecordResponse).ToList());
    }

    // POST: api/progress/personal-records
    [HttpPost("personal-records")]
    public async Task<ActionResult<PersonalRecordResponse>>
        CreatePersonalRecord(CreatePersonalRecordRequest request)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var record = new PersonalRecord
        {
            UserId = userId,
            ExerciseName = request.ExerciseName.Trim(),
            WeightKg = request.WeightKg,
            Reps = request.Reps,
            AchievedDate = request.AchievedDate ??
                DateOnly.FromDateTime(DateTime.UtcNow),
            Notes = request.Notes?.Trim()
        };

        _db.PersonalRecords.Add(record);
        await _db.SaveChangesAsync();

        return Ok(ToRecordResponse(record));
    }

    // DELETE: api/progress/personal-records/{id}
    [HttpDelete("personal-records/{id:guid}")]
    public async Task<IActionResult> DeletePersonalRecord(Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var record = await _db.PersonalRecords.FirstOrDefaultAsync(r =>
            r.Id == id && r.UserId == userId);

        if (record is null)
            return NotFound();

        _db.PersonalRecords.Remove(record);
        await _db.SaveChangesAsync();

        return NoContent();
    }

    // GET: api/progress/body-weight
    [HttpGet("body-weight")]
    public async Task<ActionResult<List<BodyWeightResponse>>>
        GetBodyWeightHistory()
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var entries = await _db.BodyWeightEntries
            .AsNoTracking()
            .Where(e => e.UserId == userId)
            .OrderByDescending(e => e.RecordedDate)
            .ToListAsync();

        return Ok(entries.Select(ToBodyWeightResponse).ToList());
    }

    // POST: api/progress/body-weight
    [HttpPost("body-weight")]
    public async Task<ActionResult<BodyWeightResponse>>
        AddBodyWeight(CreateBodyWeightRequest request)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var entry = new BodyWeightEntry
        {
            UserId = userId,
            WeightKg = request.WeightKg,
            RecordedDate = request.RecordedDate ??
                DateOnly.FromDateTime(DateTime.UtcNow),
            Notes = request.Notes?.Trim()
        };

        _db.BodyWeightEntries.Add(entry);
        await _db.SaveChangesAsync();

        return Ok(ToBodyWeightResponse(entry));
    }

    // DELETE: api/progress/body-weight/{id}
    [HttpDelete("body-weight/{id:guid}")]
    public async Task<IActionResult> DeleteBodyWeight(Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var entry = await _db.BodyWeightEntries.FirstOrDefaultAsync(e =>
            e.Id == id && e.UserId == userId);

        if (entry is null)
            return NotFound();

        _db.BodyWeightEntries.Remove(entry);
        await _db.SaveChangesAsync();

        return NoContent();
    }

    // GET: api/progress/summary
    [HttpGet("summary")]
    public async Task<ActionResult<ProgressSummaryResponse>> GetSummary()
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var logs = _db.WorkoutLogs
            .AsNoTracking()
            .Where(l => l.UserId == userId);

        var latestWeight = await _db.BodyWeightEntries
            .AsNoTracking()
            .Where(e => e.UserId == userId)
            .OrderByDescending(e => e.RecordedDate)
            .ThenByDescending(e => e.Id)
            .FirstOrDefaultAsync();

        var summary = new ProgressSummaryResponse
        {
            TotalWorkouts = await logs.CountAsync(),
            TotalExercises = await logs.SumAsync(l => l.TotalExercises),
            TotalSets = await logs.SumAsync(l => l.TotalSets),
            TotalVolumeKg = await logs.SumAsync(
                l => l.TotalVolumeKg ?? 0m),
            PersonalRecordCount = await _db.PersonalRecords
                .CountAsync(r => r.UserId == userId),
            LatestBodyWeightKg = latestWeight?.WeightKg,
            LatestBodyWeightDate = latestWeight?.RecordedDate
        };

        return Ok(summary);
    }

    private static PersonalRecordResponse ToRecordResponse(
        PersonalRecord record)
    {
        return new PersonalRecordResponse
        {
            Id = record.Id,
            ExerciseName = record.ExerciseName,
            WeightKg = record.WeightKg,
            Reps = record.Reps,
            AchievedDate = record.AchievedDate,
            Notes = record.Notes
        };
    }

    private static BodyWeightResponse ToBodyWeightResponse(
        BodyWeightEntry entry)
    {
        return new BodyWeightResponse
        {
            Id = entry.Id,
            WeightKg = entry.WeightKg,
            RecordedDate = entry.RecordedDate,
            Notes = entry.Notes
        };
    }
}
