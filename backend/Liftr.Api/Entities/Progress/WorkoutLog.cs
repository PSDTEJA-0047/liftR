using Liftr.Api.Entities.Identity;

namespace Liftr.Api.Entities.Progress;

public class WorkoutLog
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid? WorkoutSessionId { get; set; }

    public string WorkoutName { get; set; } = string.Empty;
    public DateOnly WorkoutDate { get; set; }
    public int TotalExercises { get; set; }
    public int TotalSets { get; set; }
    public decimal? TotalVolumeKg { get; set; }
    public int? DurationSeconds { get; set; }

    public AppUser User { get; set; } = null!;
}
