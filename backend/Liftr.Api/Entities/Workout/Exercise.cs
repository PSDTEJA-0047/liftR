using Liftr.Api.Entities.Identity;

namespace Liftr.Api.Entities.Workout;

public class Exercise
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? PrimaryMuscleGroup { get; set; }
    public string? SecondaryMuscleGroups { get; set; }
    public string? Equipment { get; set; }
    public string? Instructions { get; set; }

    public bool IsCustom { get; set; }
    public Guid? CreatedByUserId { get; set; }

    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public AppUser? CreatedByUser { get; set; }
    public ICollection<WorkoutExercise> WorkoutExercises { get; set; } = new List<WorkoutExercise>();
}
