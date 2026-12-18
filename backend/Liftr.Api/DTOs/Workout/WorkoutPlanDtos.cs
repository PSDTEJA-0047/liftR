
using System.ComponentModel.DataAnnotations;

namespace Liftr.Api.DTOs.Workout;

// Incoming workout plan data
public class WorkoutPlanRequest
{
    [Required, StringLength(150, MinimumLength = 2)]
    public string PlanName { get; set; } = string.Empty;

    [Required, StringLength(100, MinimumLength = 2)]
    public string SplitName { get; set; } = string.Empty;

    [Range(1, 31)]
    public int CycleLength { get; set; } = 7;

    [Required, MinLength(1)]
    public List<WorkoutDayRequest> Days { get; set; } = [];

    public ProgressionSettingsRequest? Progression { get; set; }
}

public class ProgressionSettingsRequest
{
    public bool Enabled { get; set; }

    [Required]
    [RegularExpression("^(performance-based|weekly)$")]
    public string Method { get; set; } = "performance-based";

    [Range(0, 100)]
    public decimal UpperBodyIncrementKg { get; set; } = 2.5m;

    [Range(0, 100)]
    public decimal LowerBodyIncrementKg { get; set; } = 2.5m;

    [Range(0, 100)]
    public decimal IsolationIncrementKg { get; set; } = 1.25m;
}

public class WorkoutDayRequest
{
    [Range(1, 31)]
    public int DayNumber { get; set; }

    [Required, StringLength(50)]
    public string DayName { get; set; } = string.Empty;

    [Required, StringLength(150)]
    public string WorkoutName { get; set; } = string.Empty;

    [Required]
    [RegularExpression("^(training|rest)$")]
    public string DayType { get; set; } = "training";

    public List<string> MuscleGroups { get; set; } = [];

    public List<WorkoutExerciseRequest> Exercises { get; set; } = [];
}

public class WorkoutExerciseRequest
{
    [Required, StringLength(150)]
    public string Name { get; set; } = string.Empty;

    [Range(1, 100)]
    public int? Sets { get; set; }

    [StringLength(50)]
    public string? Reps { get; set; }

    [Range(0, 3600)]
    public int? RestSeconds { get; set; }

    [StringLength(1000)]
    public string? Notes { get; set; }

    [Range(0, 1000)]
    public decimal? WeightKg { get; set; }
}

// API response data
public class WorkoutPlanResponse
{
    public Guid Id { get; set; }
    public string PlanName { get; set; } = string.Empty;
    public string SplitName { get; set; } = string.Empty;
    public int CycleLength { get; set; }
    public bool IsActive { get; set; }
    public DateTimeOffset? ActivationDate { get; set; }

    public ProgressionSettingsResponse Progression { get; set; } = new();

    public List<WorkoutDayResponse> Days { get; set; } = [];
}

public class ProgressionSettingsResponse
{
    public bool Enabled { get; set; }
    public string Method { get; set; } = "performance-based";
    public decimal UpperBodyIncrementKg { get; set; }
    public decimal LowerBodyIncrementKg { get; set; }
    public decimal IsolationIncrementKg { get; set; }
}

public class WorkoutDayResponse
{
    public int DayNumber { get; set; }
    public string DayName { get; set; } = string.Empty;
    public string WorkoutName { get; set; } = string.Empty;
    public string DayType { get; set; } = "training";

    public List<string> MuscleGroups { get; set; } = [];
    public List<WorkoutExerciseResponse> Exercises { get; set; } = [];
}

public class WorkoutExerciseResponse
{
    public string Name { get; set; } = string.Empty;
    public int? Sets { get; set; }
    public string? Reps { get; set; }
    public int? RestSeconds { get; set; }
    public string? Notes { get; set; }
    public decimal? WeightKg { get; set; }
}
