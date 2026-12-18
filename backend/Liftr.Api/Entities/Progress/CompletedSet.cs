namespace Liftr.Api.Entities.Progress;

public class CompletedSet
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid WorkoutSessionId { get; set; }
    public Guid? ExerciseId { get; set; }

    public string ExerciseName { get; set; } = string.Empty;
    public int SetNumber { get; set; }
    public decimal? WeightKg { get; set; }
    public int? RepsCompleted { get; set; }
    public bool IsCompleted { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }

    public WorkoutSession WorkoutSession { get; set; } = null!;
}
