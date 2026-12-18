using Liftr.Api.Entities.Identity;

namespace Liftr.Api.Entities.Progress;

public class PersonalRecord
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }

    public string ExerciseName { get; set; } = string.Empty;
    public decimal WeightKg { get; set; }
    public int? Reps { get; set; }
    public DateOnly AchievedDate { get; set; }
    public string? Notes { get; set; }

    public AppUser User { get; set; } = null!;
}
