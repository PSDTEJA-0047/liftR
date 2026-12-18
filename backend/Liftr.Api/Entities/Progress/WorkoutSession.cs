using Liftr.Api.Entities.Identity;

namespace Liftr.Api.Entities.Progress;

public class WorkoutSession
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public Guid? WorkoutPlanId { get; set; }

    public string WorkoutName { get; set; } = string.Empty;
    public DateOnly WorkoutDate { get; set; } = DateOnly.FromDateTime(DateTime.UtcNow);
    public DateTimeOffset StartedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? CompletedAt { get; set; }

    public string Status { get; set; } = "in-progress";
    public string? Notes { get; set; }

    public AppUser User { get; set; } = null!;
    public ICollection<CompletedSet> CompletedSets { get; set; } = new List<CompletedSet>();
}
