
import { Component, inject, signal, TemplateRef, ViewChild } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';

import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';

import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { firstValueFrom } from 'rxjs';

import { ThemeService } from '../../../../core/services/theme';
import { AuthService } from '../../../../core/services/auth';
import { UserProfileService } from '../../../../core/services/user-profile';

// ==========================================
// PASSWORD MATCH VALIDATOR
// ==========================================

function passwordMatchValidator(
  control: AbstractControl
): ValidationErrors | null {
  const password = control.get('password')?.value;
  const confirmPassword = control.get('confirmPassword')?.value;

  if (!confirmPassword) return null;

  return password === confirmPassword
    ? null
    : { passwordMismatch: true };
}

// ==========================================
// REGISTER COMPONENT
// ==========================================

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [
    RouterLink,
    ReactiveFormsModule,
    MatDialogModule
  ],
  templateUrl: './register.html',
  styleUrl: './register.scss'
})
export class Register {

  private readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly authService = inject(AuthService);
  private readonly userProfileService = inject(UserProfileService);

  readonly theme = this.themeService.theme;

  // ==========================================
  // REGISTRATION STATE
  // ==========================================

  readonly passwordVisible = signal(false);
  readonly confirmPasswordVisible = signal(false);

  readonly registrationError = signal('');

  readonly isSubmitting = signal(false);
  readonly showSuccess = signal(false);

  readonly passwordStrength = signal('empty');
  readonly passwordStrengthLabel = signal('Enter a password');

  // ==========================================
  // REGISTRATION FORM
  // ==========================================

  readonly registerForm = new FormGroup({
    fullName: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.minLength(2)
      ]
    }),

    email: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.email
      ]
    }),

    password: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.minLength(8)
      ]
    }),

    confirmPassword: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required
      ]
    }),

    acceptTerms: new FormControl(false, {
      nonNullable: true,
      validators: [
        Validators.requiredTrue
      ]
    })
  }, {
    validators: passwordMatchValidator
  });

  // ==========================================
  // FORM CONTROLS
  // ==========================================

  readonly fullNameControl = this.registerForm.controls.fullName;
  readonly emailControl = this.registerForm.controls.email;
  readonly passwordControl = this.registerForm.controls.password;

  readonly confirmPasswordControl =
    this.registerForm.controls.confirmPassword;

  readonly termsControl = this.registerForm.controls.acceptTerms;

  // ==========================================
  // ONBOARDING DIALOG
  // ==========================================

  @ViewChild('onboardingDialog')
  onboardingDialog!: TemplateRef<unknown>;

  readonly onboardingStep = signal(1);

  readonly onboardingAge = signal('');
  readonly onboardingHeight = signal('');
  readonly onboardingWeight = signal('');

  readonly onboardingGoal = signal('');
  readonly onboardingExperience = signal('');

  readonly onboardingComplete = signal(false);

  // ==========================================
  // FITNESS GOALS
  // ==========================================

  readonly onboardingGoals = [
    {
      value: 'muscle-gain',
      title: 'Build muscle',
      description: 'Build strength and muscle mass.'
    },
    {
      value: 'fat-loss',
      title: 'Lose fat',
      description: 'Work towards reducing body fat.'
    },
    {
      value: 'recomposition',
      title: 'Body recomposition',
      description: 'Build muscle while reducing body fat.'
    },
    {
      value: 'fitness',
      title: 'Get fitter',
      description: 'Improve overall fitness and stamina.'
    },
    {
      value: 'maintain',
      title: 'Maintain',
      description: 'Maintain your current direction.'
    }
  ];

  // ==========================================
  // TRAINING EXPERIENCE
  // ==========================================

  readonly onboardingExperiences = [
    {
      value: 'beginner',
      title: 'Beginner',
      description: 'New to structured training.'
    },
    {
      value: 'intermediate',
      title: 'Intermediate',
      description: 'I train regularly.'
    },
    {
      value: 'advanced',
      title: 'Advanced',
      description: 'I have years of experience.'
    }
  ];

  // ==========================================
  // CONSTRUCTOR
  // ==========================================

  constructor() {
    this.passwordControl.valueChanges.subscribe(password => {
      this.updatePasswordStrength(password);
    });
  }

  // ==========================================
  // THEME
  // ==========================================

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  // ==========================================
  // PASSWORD VISIBILITY
  // ==========================================

  togglePasswordVisibility(): void {
    this.passwordVisible.update(value => !value);
  }

  toggleConfirmPasswordVisibility(): void {
    this.confirmPasswordVisible.update(value => !value);
  }

  // ==========================================
  // PASSWORD STRENGTH
  // ==========================================

  private updatePasswordStrength(password: string): void {

    if (!password) {
      this.passwordStrength.set('empty');
      this.passwordStrengthLabel.set('Enter a password');
      return;
    }

    let score = 0;

    if (password.length >= 8) score++;
    if (/[A-Z]/.test(password)) score++;
    if (/[0-9]/.test(password)) score++;
    if (/[^A-Za-z0-9]/.test(password)) score++;

    if (score <= 1) {
      this.passwordStrength.set('weak');
      this.passwordStrengthLabel.set('Weak password');
    } else if (score <= 2) {
      this.passwordStrength.set('medium');
      this.passwordStrengthLabel.set('Medium password');
    } else {
      this.passwordStrength.set('strong');
      this.passwordStrengthLabel.set('Strong password');
    }
  }

  // ==========================================
  // REGISTRATION SUBMISSION
  // ==========================================

  async onSubmit(): Promise<void> {

    this.registrationError.set('');

    if (this.registerForm.invalid) {
      this.registerForm.markAllAsTouched();
      return;
    }

    if (this.isSubmitting()) return;

    this.isSubmitting.set(true);

    try {

      await firstValueFrom(
        this.authService.register({
          fullName: this.fullNameControl.value.trim(),
          email: this.emailControl.value.trim().toLowerCase(),
          password: this.passwordControl.value
        })
      );

      // Account created and JWT session established.
      this.showSuccess.set(true);

      await new Promise(resolve => setTimeout(resolve, 1400));

      this.showSuccess.set(false);

      // Open existing onboarding dialog.
      this.openOnboarding();

    } catch (error) {

      const httpError = error as HttpErrorResponse;

      if (httpError.status === 409) {
        this.registrationError.set(
          'This email is already registered. Please sign in.'
        );
      } else if (httpError.status === 0) {
        this.registrationError.set(
          'Unable to connect to LIFTR server. Please try again.'
        );
      } else {
        this.registrationError.set(
          httpError.error?.message ||
          'Something went wrong. Please try again.'
        );
      }

    } finally {
      this.isSubmitting.set(false);
    }
  }

  // ==========================================
  // ONBOARDING NAVIGATION
  // ==========================================

  nextOnboardingStep(): void {
    if (this.onboardingStep() < 4) {
      this.onboardingStep.update(step => step + 1);
    }
  }

  previousOnboardingStep(): void {
    if (this.onboardingStep() > 1) {
      this.onboardingStep.update(step => step - 1);
    }
  }

  // ==========================================
  // ONBOARDING SELECTIONS
  // ==========================================

  selectOnboardingGoal(goal: string): void {
    this.onboardingGoal.set(goal);
  }

  selectOnboardingExperience(experience: string): void {
    this.onboardingExperience.set(experience);
  }

  updateOnboardingAge(value: string): void {
    this.onboardingAge.set(value);
  }

  updateOnboardingHeight(value: string): void {
    this.onboardingHeight.set(value);
  }

  updateOnboardingWeight(value: string): void {
    this.onboardingWeight.set(value);
  }

  // ==========================================
  // RECOMMENDATION
  // ==========================================

  get recommendationTitle(): string {

    const recommendations: Record<string, string> = {
      'muscle-gain': 'Build strength. Build muscle.',
      'fat-loss': 'A sustainable fat-loss journey.',
      'recomposition': 'Build muscle. Improve body composition.',
      'fitness': 'A stronger, fitter you.',
      'maintain': "You're already rocking. Keep progressing."
    };

    return recommendations[this.onboardingGoal()] ??
      'Your fitness journey starts here.';
  }

  // ==========================================
  // OPEN ONBOARDING DIALOG
  // ==========================================

  openOnboarding(): void {

    this.onboardingStep.set(1);

    this.dialog.open(this.onboardingDialog, {
      width: '560px',
      maxWidth: '95vw',
      maxHeight: '92vh',
      panelClass: 'liftr-onboarding-panel',
      disableClose: true,
      autoFocus: false,
      restoreFocus: false
    });
  }

  // ==========================================
  // SKIP ONBOARDING
  // ==========================================

  async skipOnboarding(): Promise<void> {

    const saved = await this.saveOnboardingProfile();

    if (!saved) return;

    this.dialog.closeAll();

    await this.router.navigate(['/onboarding/plan-setup']);
  }

  // ==========================================
  // COMPLETE ONBOARDING
  // ==========================================

  async finishOnboarding(): Promise<void> {

    const saved = await this.saveOnboardingProfile();

    if (!saved) return;

    this.onboardingComplete.set(true);

    this.dialog.closeAll();

    await this.router.navigate(['/onboarding/plan-setup']);
  }

  // ==========================================
  // SAVE ONBOARDING PROFILE TO POSTGRESQL
  // ==========================================

  private async saveOnboardingProfile(): Promise<boolean> {

    const goalLabels: Record<string, string> = {
      'muscle-gain': 'Build muscle',
      'fat-loss': 'Lose fat',
      'recomposition': 'Body recomposition',
      'fitness': 'Get fitter',
      'maintain': 'Maintain'
    };

    const experienceLabels: Record<string, string> = {
      'beginner': 'Beginner',
      'intermediate': 'Intermediate',
      'advanced': 'Advanced'
    };

    const age = Number(this.onboardingAge()) || null;
    const heightCm = Number(this.onboardingHeight()) || null;
    const currentWeightKg = Number(this.onboardingWeight()) || null;

    const goal = goalLabels[this.onboardingGoal()] ?? null;

    const experienceLevel =
      experienceLabels[this.onboardingExperience()] ?? null;

    const profileRequest = {
      age,
      heightCm,
      currentWeightKg,
      goal,
      experienceLevel
    };

    try {

      const savedProfile = await firstValueFrom(
        this.userProfileService.updateProfile(profileRequest)
      );

      // Keep the existing session cache for frontend compatibility.
      const profile = {
        age: savedProfile.age,
        height: savedProfile.heightCm,
        weight: savedProfile.currentWeightKg,
        goal: savedProfile.goal,
        experience: savedProfile.experienceLevel,
        completed: !!(
          savedProfile.age &&
          savedProfile.heightCm &&
          savedProfile.currentWeightKg &&
          savedProfile.goal &&
          savedProfile.experienceLevel
        )
      };

      sessionStorage.setItem(
        'liftr-onboarding-profile',
        JSON.stringify(profile)
      );

      return true;

    } catch (error) {

      console.error('Failed to save onboarding profile:', error);

      this.dialog.closeAll();

      this.registrationError.set(
        'Your account was created, but we could not save your profile. Please sign in and try again.'
      );

      return false;
    }
  }
}
