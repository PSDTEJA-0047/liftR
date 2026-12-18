
namespace Liftr.Api.Models;

public class Workout
{
    public int Id { get; set; }

    public string Name { get; set; } = string.Empty;

    public string Focus { get; set; } = string.Empty;

    public int DurationMinutes { get; set; }
}
