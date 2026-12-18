
using System.ComponentModel.DataAnnotations;

namespace Liftr.Api.DTOs.User;

public class UserProfileRequest
{
    [Range(13, 100)]
    public int? Age { get; set; }

    [Range(typeof(decimal), "50", "250")]
    public decimal? HeightCm { get; set; }

    [Range(typeof(decimal), "20", "500")]
    public decimal? CurrentWeightKg { get; set; }

    [StringLength(100)]
    public string? Goal { get; set; }

    [StringLength(50)]
    public string? ExperienceLevel { get; set; }
}

public class UserProfileResponse
{
    public int? Age { get; set; }
    public decimal? HeightCm { get; set; }
    public decimal? CurrentWeightKg { get; set; }
    public string? Goal { get; set; }
    public string? ExperienceLevel { get; set; }
    public DateTimeOffset? UpdatedAt { get; set; }
}

public class UserPreferenceRequest
{
    [Required, StringLength(50)]
    public string Theme { get; set; } = "dark";

    [Required]
    [RegularExpression("^(kg|lb)$",
        ErrorMessage = "Weight unit must be kg or lb.")]
    public string WeightUnit { get; set; } = "kg";

    public bool RemindersEnabled { get; set; } = true;

    public bool RestTimerEnabled { get; set; } = true;

    [Range(0, 3600)]
    public int DefaultRestSeconds { get; set; } = 90;
}

public class UserPreferenceResponse
{
    public string Theme { get; set; } = "dark";
    public string WeightUnit { get; set; } = "kg";
    public bool RemindersEnabled { get; set; }
    public bool RestTimerEnabled { get; set; }
    public int DefaultRestSeconds { get; set; }
}
