
using System.ComponentModel.DataAnnotations;

namespace Liftr.Api.DTOs.Progress;

public class StartWorkoutRequest
{
    [Required, StringLength(150)]
    public string WorkoutName { get; set; } = string.Empty;

    public Guid? WorkoutPlanId { get; set; }

    public DateOnly? WorkoutDate { get; set; }
}

public class SaveCompletedSetsRequest
{
    [Required]
    [MinLength(1)]
    public List<CompletedSetRequest> Sets { get; set; } = [];
}

public class CompletedSetRequest
{
    [Required, StringLength(150)]
    public string ExerciseName { get; set; } = string.Empty;

    [Range(1, 100)]
    public int SetNumber { get; set; }

    [Range(0, 1000)]
    public decimal? WeightKg { get; set; }

    [Range(0, 1000)]
    public int? RepsCompleted { get; set; }

    public bool IsCompleted { get; set; }
}

public class WorkoutSessionResponse
{
    public Guid Id { get; set; }
    public Guid? WorkoutPlanId { get; set; }
    public string WorkoutName { get; set; } = string.Empty;
    public DateOnly WorkoutDate { get; set; }
    public DateTimeOffset StartedAt { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }
    public string Status { get; set; } = string.Empty;
    public int TotalSets { get; set; }
    public int CompletedSets { get; set; }
    public decimal TotalVolumeKg { get; set; }
    public List<CompletedSetResponse> Sets { get; set; } = [];
}

public class CompletedSetResponse
{
    public Guid Id { get; set; }
    public string ExerciseName { get; set; } = string.Empty;
    public int SetNumber { get; set; }
    public decimal? WeightKg { get; set; }
    public int? RepsCompleted { get; set; }
    public bool IsCompleted { get; set; }
    public DateTimeOffset? CompletedAt { get; set; }
}
