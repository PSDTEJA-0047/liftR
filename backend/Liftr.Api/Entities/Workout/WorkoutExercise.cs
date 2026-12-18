namespace Liftr.Api.Entities.Workout;

public class WorkoutExercise
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid WorkoutDayId { get; set; }
    public Guid? ExerciseId { get; set; }

    public int SortOrder { get; set; }
    public string Name { get; set; } = string.Empty;
    public int? Sets { get; set; }
    public string? Reps { get; set; }
    public int? RestSeconds { get; set; }
    public string? Notes { get; set; }
    public decimal? WeightKg { get; set; }

    public WorkoutDay WorkoutDay { get; set; } = null!;
    public Exercise? Exercise { get; set; }
}
