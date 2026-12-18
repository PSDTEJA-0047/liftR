namespace Liftr.Api.Entities.Workout;

public class WorkoutDay
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid WorkoutPlanId { get; set; }

    public int DayNumber { get; set; }
    public string DayName { get; set; } = string.Empty;
    public string WorkoutName { get; set; } = string.Empty;
    public string DayType { get; set; } = "training";

    // Stored as JSON so multiple muscle groups can be retained.
    public string MuscleGroupsJson { get; set; } = "[]";

    public WorkoutPlan WorkoutPlan { get; set; } = null!;
    public ICollection<WorkoutExercise> Exercises { get; set; } = new List<WorkoutExercise>();
}
