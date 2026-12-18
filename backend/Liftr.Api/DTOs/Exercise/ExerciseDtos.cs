
using System.ComponentModel.DataAnnotations;

namespace Liftr.Api.DTOs.Exercise;

public class CreateExerciseRequest
{
    [Required, StringLength(150, MinimumLength = 2)]
    public string Name { get; set; } = string.Empty;

    [StringLength(1000)]
    public string? Description { get; set; }

    [StringLength(100)]
    public string? PrimaryMuscleGroup { get; set; }

    [StringLength(500)]
    public string? SecondaryMuscleGroups { get; set; }

    [StringLength(100)]
    public string? Equipment { get; set; }

    [StringLength(3000)]
    public string? Instructions { get; set; }
}

public class ExerciseResponse
{
    public Guid Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string? Description { get; set; }
    public string? PrimaryMuscleGroup { get; set; }
    public string? SecondaryMuscleGroups { get; set; }
    public string? Equipment { get; set; }
    public string? Instructions { get; set; }
    public bool IsCustom { get; set; }
}
