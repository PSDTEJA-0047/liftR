
using System.Security.Claims;
using Liftr.Api.Data;
using Liftr.Api.DTOs.Exercise;
using Liftr.Api.Entities.Workout;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Liftr.Api.Controllers;

[ApiController]
[Route("api/exercises")]
[Authorize]
public class ExercisesController : ControllerBase
{
    private readonly ApplicationDbContext _db;

    public ExercisesController(ApplicationDbContext db)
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

    // GET: api/exercises?search=bench&muscleGroup=chest
    [HttpGet]
    public async Task<ActionResult<List<ExerciseResponse>>> GetExercises(
        [FromQuery] string? search,
        [FromQuery] string? muscleGroup,
        [FromQuery] string? equipment)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var query = _db.Exercises
            .AsNoTracking()
            .Where(e => !e.IsCustom || e.CreatedByUserId == userId);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            query = query.Where(e =>
                e.Name.ToLower().Contains(term.ToLower()));
        }

        if (!string.IsNullOrWhiteSpace(muscleGroup))
        {
            var term = muscleGroup.Trim().ToLower();
            query = query.Where(e =>
                e.PrimaryMuscleGroup != null &&
                e.PrimaryMuscleGroup.ToLower().Contains(term));
        }

        if (!string.IsNullOrWhiteSpace(equipment))
        {
            var term = equipment.Trim().ToLower();
            query = query.Where(e =>
                e.Equipment != null &&
                e.Equipment.ToLower().Contains(term));
        }

        var exercises = await query
            .OrderBy(e => e.Name)
            .Take(200)
            .ToListAsync();

        return Ok(exercises.Select(ToResponse).ToList());
    }

    // GET: api/exercises/{id}
    [HttpGet("{id:guid}")]
    public async Task<ActionResult<ExerciseResponse>> GetExercise(Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var exercise = await _db.Exercises
            .AsNoTracking()
            .FirstOrDefaultAsync(e =>
                e.Id == id &&
                (!e.IsCustom || e.CreatedByUserId == userId));

        if (exercise is null)
            return NotFound();

        return Ok(ToResponse(exercise));
    }

    // POST: api/exercises
    [HttpPost]
    public async Task<ActionResult<ExerciseResponse>> CreateCustomExercise(
        CreateExerciseRequest request)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var exercise = new Exercise
        {
            Name = request.Name.Trim(),
            Description = request.Description?.Trim(),
            PrimaryMuscleGroup = request.PrimaryMuscleGroup?.Trim(),
            SecondaryMuscleGroups = request.SecondaryMuscleGroups?.Trim(),
            Equipment = request.Equipment?.Trim(),
            Instructions = request.Instructions?.Trim(),
            IsCustom = true,
            CreatedByUserId = userId,
            CreatedAt = DateTimeOffset.UtcNow
        };

        _db.Exercises.Add(exercise);
        await _db.SaveChangesAsync();

        return CreatedAtAction(
            nameof(GetExercise),
            new { id = exercise.Id },
            ToResponse(exercise));
    }

    // PUT: api/exercises/{id}
    [HttpPut("{id:guid}")]
    public async Task<ActionResult<ExerciseResponse>> UpdateCustomExercise(
        Guid id,
        CreateExerciseRequest request)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var exercise = await _db.Exercises.FirstOrDefaultAsync(e =>
            e.Id == id &&
            e.IsCustom &&
            e.CreatedByUserId == userId);

        if (exercise is null)
            return NotFound();

        exercise.Name = request.Name.Trim();
        exercise.Description = request.Description?.Trim();
        exercise.PrimaryMuscleGroup = request.PrimaryMuscleGroup?.Trim();
        exercise.SecondaryMuscleGroups =
            request.SecondaryMuscleGroups?.Trim();
        exercise.Equipment = request.Equipment?.Trim();
        exercise.Instructions = request.Instructions?.Trim();

        await _db.SaveChangesAsync();

        return Ok(ToResponse(exercise));
    }

    // DELETE: api/exercises/{id}
    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> DeleteCustomExercise(Guid id)
    {
        if (CurrentUserId is not Guid userId)
            return Unauthorized();

        var exercise = await _db.Exercises.FirstOrDefaultAsync(e =>
            e.Id == id &&
            e.IsCustom &&
            e.CreatedByUserId == userId);

        if (exercise is null)
            return NotFound();

        _db.Exercises.Remove(exercise);
        await _db.SaveChangesAsync();

        return NoContent();
    }

    private static ExerciseResponse ToResponse(Exercise exercise)
    {
        return new ExerciseResponse
        {
            Id = exercise.Id,
            Name = exercise.Name,
            Description = exercise.Description,
            PrimaryMuscleGroup = exercise.PrimaryMuscleGroup,
            SecondaryMuscleGroups = exercise.SecondaryMuscleGroups,
            Equipment = exercise.Equipment,
            Instructions = exercise.Instructions,
            IsCustom = exercise.IsCustom
        };
    }
}
