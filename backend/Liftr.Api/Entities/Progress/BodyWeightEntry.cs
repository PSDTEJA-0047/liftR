using Liftr.Api.Entities.Identity;

namespace Liftr.Api.Entities.Progress;

public class BodyWeightEntry
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }

    public decimal WeightKg { get; set; }
    public DateOnly RecordedDate { get; set; }
    public string? Notes { get; set; }

    public AppUser User { get; set; } = null!;
}
