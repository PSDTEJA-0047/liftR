using Liftr.Api.Entities.Identity;
using Liftr.Api.Entities.User;
using Liftr.Api.Entities.Workout;
using Liftr.Api.Entities.Progress;
using Microsoft.EntityFrameworkCore;

namespace Liftr.Api.Data;

public class ApplicationDbContext : DbContext
{
    public ApplicationDbContext(
        DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    public DbSet<AppUser> Users => Set<AppUser>();
    public DbSet<UserProfile> UserProfiles => Set<UserProfile>();
    public DbSet<UserPreference> UserPreferences => Set<UserPreference>();

    public DbSet<Exercise> Exercises => Set<Exercise>();
    public DbSet<WorkoutPlan> WorkoutPlans => Set<WorkoutPlan>();
    public DbSet<WorkoutDay> WorkoutDays => Set<WorkoutDay>();
    public DbSet<WorkoutExercise> WorkoutExercises => Set<WorkoutExercise>();

    public DbSet<WorkoutSession> WorkoutSessions => Set<WorkoutSession>();
    public DbSet<CompletedSet> CompletedSets => Set<CompletedSet>();
    public DbSet<WorkoutLog> WorkoutLogs => Set<WorkoutLog>();
    public DbSet<ExerciseReminder> ExerciseReminders => Set<ExerciseReminder>();
    public DbSet<PersonalRecord> PersonalRecords => Set<PersonalRecord>();
    public DbSet<BodyWeightEntry> BodyWeightEntries => Set<BodyWeightEntry>();
    public DbSet<AiCoachConversation> AiCoachConversations => Set<AiCoachConversation>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // USER
        modelBuilder.Entity<AppUser>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.FullName)
                .HasMaxLength(100)
                .IsRequired();

            entity.Property(x => x.Email)
                .HasMaxLength(255)
                .IsRequired();

            entity.HasIndex(x => x.Email)
                .IsUnique();

            entity.Property(x => x.PasswordHash)
                .IsRequired();
        });

        // USER PROFILE
        modelBuilder.Entity<UserProfile>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.HasOne(x => x.User)
                .WithOne(x => x.Profile)
                .HasForeignKey<UserProfile>(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => x.UserId)
                .IsUnique();

            entity.Property(x => x.HeightCm).HasPrecision(6, 2);
            entity.Property(x => x.CurrentWeightKg).HasPrecision(6, 2);
        });

        // USER PREFERENCES
        modelBuilder.Entity<UserPreference>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.HasOne(x => x.User)
                .WithOne(x => x.Preferences)
                .HasForeignKey<UserPreference>(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => x.UserId)
                .IsUnique();
        });

        // EXERCISES
        modelBuilder.Entity<Exercise>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Name)
                .HasMaxLength(150)
                .IsRequired();

            entity.HasOne(x => x.CreatedByUser)
                .WithMany(x => x.CustomExercises)
                .HasForeignKey(x => x.CreatedByUserId)
                .OnDelete(DeleteBehavior.SetNull);
        });

        // WORKOUT PLANS
        modelBuilder.Entity<WorkoutPlan>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.PlanName).HasMaxLength(150).IsRequired();
            entity.Property(x => x.SplitName).HasMaxLength(100).IsRequired();

            entity.Property(x => x.UpperBodyIncrementKg).HasPrecision(6, 2);
            entity.Property(x => x.LowerBodyIncrementKg).HasPrecision(6, 2);
            entity.Property(x => x.IsolationIncrementKg).HasPrecision(6, 2);

            entity.HasOne(x => x.User)
                .WithMany(x => x.WorkoutPlans)
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.UserId, x.IsActive });
        });

        // WORKOUT DAYS
        modelBuilder.Entity<WorkoutDay>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.DayName).HasMaxLength(50).IsRequired();
            entity.Property(x => x.WorkoutName).HasMaxLength(150).IsRequired();
            entity.Property(x => x.DayType).HasMaxLength(20).IsRequired();

            entity.HasOne(x => x.WorkoutPlan)
                .WithMany(x => x.Days)
                .HasForeignKey(x => x.WorkoutPlanId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.WorkoutPlanId, x.DayNumber })
                .IsUnique();
        });

        // WORKOUT EXERCISES
        modelBuilder.Entity<WorkoutExercise>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Name).HasMaxLength(150).IsRequired();
            entity.Property(x => x.WeightKg).HasPrecision(7, 2);

            entity.HasOne(x => x.WorkoutDay)
                .WithMany(x => x.Exercises)
                .HasForeignKey(x => x.WorkoutDayId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(x => x.Exercise)
                .WithMany(x => x.WorkoutExercises)
                .HasForeignKey(x => x.ExerciseId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasIndex(x => new { x.WorkoutDayId, x.SortOrder });
        });

        // WORKOUT SESSIONS
        modelBuilder.Entity<WorkoutSession>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.WorkoutName).HasMaxLength(150).IsRequired();
            entity.Property(x => x.Status).HasMaxLength(30).IsRequired();

            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.UserId, x.WorkoutDate });
        });

        // COMPLETED SETS
        modelBuilder.Entity<CompletedSet>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.ExerciseName).HasMaxLength(150).IsRequired();
            entity.Property(x => x.WeightKg).HasPrecision(7, 2);

            entity.HasOne(x => x.WorkoutSession)
                .WithMany(x => x.CompletedSets)
                .HasForeignKey(x => x.WorkoutSessionId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // WORKOUT LOGS
        modelBuilder.Entity<WorkoutLog>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.WorkoutName).HasMaxLength(150).IsRequired();
            entity.Property(x => x.TotalVolumeKg).HasPrecision(12, 2);

            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.UserId, x.WorkoutDate });
        });

        // EXERCISE REMINDERS
        modelBuilder.Entity<ExerciseReminder>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.ExerciseName).HasMaxLength(150).IsRequired();
            entity.Property(x => x.LastWeightKg).HasPrecision(7, 2);

            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        // PERSONAL RECORDS
        modelBuilder.Entity<PersonalRecord>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.ExerciseName).HasMaxLength(150).IsRequired();
            entity.Property(x => x.WeightKg).HasPrecision(7, 2);

            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.UserId, x.ExerciseName });
        });

        // BODYWEIGHT ENTRIES
        modelBuilder.Entity<BodyWeightEntry>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.WeightKg).HasPrecision(6, 2);

            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.UserId, x.RecordedDate });
        });

        // AI COACH CONVERSATIONS
        modelBuilder.Entity<AiCoachConversation>(entity =>
        {
            entity.HasKey(x => x.Id);

            entity.Property(x => x.Role).HasMaxLength(30).IsRequired();
            entity.Property(x => x.Message).IsRequired();

            entity.HasOne(x => x.User)
                .WithMany()
                .HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(x => new { x.UserId, x.CreatedAt });
        });
    }
}
