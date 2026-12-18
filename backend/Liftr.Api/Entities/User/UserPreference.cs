using Liftr.Api.Entities.Identity;

namespace Liftr.Api.Entities.User;

public class UserPreference
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }

    public string Theme { get; set; } = "dark";
    public string WeightUnit { get; set; } = "kg";
    public bool RemindersEnabled { get; set; } = true;
    public bool RestTimerEnabled { get; set; } = true;
    public int DefaultRestSeconds { get; set; } = 90;

    public AppUser User { get; set; } = null!;
}
