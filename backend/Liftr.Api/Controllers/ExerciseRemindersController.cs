using System.Security.Claims;
using Liftr.Api.Data;
using Liftr.Api.DTOs.Progress;
using Liftr.Api.Entities.Progress;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Liftr.Api.Controllers;

[ApiController]
[Route("api/exercise-reminders")]
[Authorize]
public class ExerciseRemindersController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public ExerciseRemindersController(ApplicationDbContext db)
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

    [HttpGet]
    public async Task<ActionResult<List<ExerciseReminderResponse>>> GetReminders()
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var reminders = await _db.ExerciseReminders
            .AsNoTracking()
            .Where(x => x.UserId == userId)
            .OrderByDescending(x => x.LastPerformedDate)
            .ToListAsync();

        return Ok(reminders.Select(ToResponse).ToList());
    }

    [HttpPost]
    public async Task<ActionResult<ExerciseReminderResponse>> SaveReminder(
        SaveExerciseReminderRequest request)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var name = request.ExerciseName.Trim();

        if (string.IsNullOrWhiteSpace(name))
            return BadRequest(new { message = "Exercise name is required." });

        var reminder = await _db.ExerciseReminders.FirstOrDefaultAsync(x =>
            x.UserId == userId &&
            x.ExerciseName.ToLower() == name.ToLower());

        if (reminder is null)
        {
            reminder = new ExerciseReminder
            {
                UserId = userId,
                ExerciseName = name
            };

            _db.ExerciseReminders.Add(reminder);
        }

        reminder.LastWeightKg = request.LastWeightKg;
        reminder.LastPerformedDate = request.LastPerformedDate ??
            DateOnly.FromDateTime(DateTime.UtcNow);
        reminder.IsHandled = false;
        reminder.RemindAt = DateTimeOffset.UtcNow;

        await _db.SaveChangesAsync();

        return Ok(ToResponse(reminder));
    }

    [HttpPut("{id:guid}/handle")]
    public async Task<IActionResult> HandleReminder(Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var reminder = await _db.ExerciseReminders.FirstOrDefaultAsync(x =>
            x.Id == id && x.UserId == userId);

        if (reminder is null)
            return NotFound();

        reminder.IsHandled = true;

        await _db.SaveChangesAsync();

        return NoContent();
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteReminder(Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var reminder = await _db.ExerciseReminders.FirstOrDefaultAsync(x =>
            x.Id == id && x.UserId == userId);

        if (reminder is null)
            return NotFound();

        _db.ExerciseReminders.Remove(reminder);
        await _db.SaveChangesAsync();

        return NoContent();
    }

    private static ExerciseReminderResponse ToResponse(
        ExerciseReminder reminder)
    {
        return new ExerciseReminderResponse
        {
            Id = reminder.Id,
            ExerciseName = reminder.ExerciseName,
            LastWeightKg = reminder.LastWeightKg,
            LastPerformedDate = reminder.LastPerformedDate,
            IsHandled = reminder.IsHandled,
            RemindAt = reminder.RemindAt
        };
    }
}