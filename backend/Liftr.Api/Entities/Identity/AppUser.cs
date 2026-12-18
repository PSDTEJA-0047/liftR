using Liftr.Api.Entities.User;
using Liftr.Api.Entities.Workout;

namespace Liftr.Api.Entities.Identity;

public class AppUser
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public bool EmailVerified { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? UpdatedAt { get; set; }

    public UserProfile? Profile { get; set; }
    public UserPreference? Preferences { get; set; }

    public ICollection<WorkoutPlan> WorkoutPlans { get; set; } = new List<WorkoutPlan>();
    public ICollection<Exercise> CustomExercises { get; set; } = new List<Exercise>();
}
