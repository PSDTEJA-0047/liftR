
using System.ComponentModel.DataAnnotations;

namespace Liftr.Api.DTOs.Progress;

public class CreatePersonalRecordRequest
{
    [Required, StringLength(150, MinimumLength = 2)]
    public string ExerciseName { get; set; } = string.Empty;

    [Range(typeof(decimal), "0.01", "1000")]
    public decimal WeightKg { get; set; }

    [Range(1, 1000)]
    public int? Reps { get; set; }

    public DateOnly? AchievedDate { get; set; }

    [StringLength(1000)]
    public string? Notes { get; set; }
}

public class PersonalRecordResponse
{
    public Guid Id { get; set; }
    public string ExerciseName { get; set; } = string.Empty;
    public decimal WeightKg { get; set; }
    public int? Reps { get; set; }
    public DateOnly AchievedDate { get; set; }
    public string? Notes { get; set; }
}

public class CreateBodyWeightRequest
{
    [Range(typeof(decimal), "20", "500")]
    public decimal WeightKg { get; set; }

    public DateOnly? RecordedDate { get; set; }

    [StringLength(1000)]
    public string? Notes { get; set; }
}

public class BodyWeightResponse
{
    public Guid Id { get; set; }
    public decimal WeightKg { get; set; }
    public DateOnly RecordedDate { get; set; }
    public string? Notes { get; set; }
}

public class ProgressSummaryResponse
{
    public int TotalWorkouts { get; set; }
    public int TotalExercises { get; set; }
    public int TotalSets { get; set; }
    public decimal TotalVolumeKg { get; set; }
    public int PersonalRecordCount { get; set; }
    public decimal? LatestBodyWeightKg { get; set; }
    public DateOnly? LatestBodyWeightDate { get; set; }
}
