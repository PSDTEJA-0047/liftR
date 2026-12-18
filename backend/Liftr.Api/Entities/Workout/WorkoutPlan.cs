using Liftr.Api.Entities.Identity;

namespace Liftr.Api.Entities.Workout;

public class WorkoutPlan
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }

    public string PlanName { get; set; } = string.Empty;
    public string SplitName { get; set; } = string.Empty;
    public int CycleLength { get; set; } = 7;

    public bool IsActive { get; set; }
    public DateTimeOffset? ActivationDate { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset UpdatedAt { get; set; } = DateTimeOffset.UtcNow;

    public bool ProgressionEnabled { get; set; }
    public string ProgressionMethod { get; set; } = "performance-based";
    public decimal UpperBodyIncrementKg { get; set; } = 2.5m;
    public decimal LowerBodyIncrementKg { get; set; } = 2.5m;
    public decimal IsolationIncrementKg { get; set; } = 1.25m;

    public AppUser User { get; set; } = null!;
    public ICollection<WorkoutDay> Days { get; set; } = new List<WorkoutDay>();
}
