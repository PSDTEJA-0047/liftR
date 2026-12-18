using System.ComponentModel.DataAnnotations;

namespace Liftr.Api.DTOs.Progress;

public class SaveExerciseReminderRequest
{
    [Required]
    [StringLength(150)]
    public string ExerciseName { get; set; } = string.Empty;

    [Range(typeof(decimal), "0.01", "1000")]
    public decimal LastWeightKg { get; set; }

    public DateOnly? LastPerformedDate { get; set; }
}

public class ExerciseReminderResponse
{
    public Guid Id { get; set; }
    public string ExerciseName { get; set; } = string.Empty;
    public decimal? LastWeightKg { get; set; }
    public DateOnly? LastPerformedDate { get; set; }
    public bool IsHandled { get; set; }
    public DateTimeOffset? RemindAt { get; set; }
}