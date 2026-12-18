using Liftr.Api.Entities.Identity;

namespace Liftr.Api.Entities.Progress;

public class ExerciseReminder
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }

    public string ExerciseName { get; set; } = string.Empty;
    public decimal? LastWeightKg { get; set; }
    public DateOnly? LastPerformedDate { get; set; }
    public bool IsHandled { get; set; }
    public DateTimeOffset? RemindAt { get; set; }

    public AppUser User { get; set; } = null!;
}
