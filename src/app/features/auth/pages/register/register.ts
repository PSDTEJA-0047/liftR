
import { Component, inject, signal, TemplateRef, ViewChild } from '@angular/core';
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

import { ThemeService } from '../../../../core/services/theme';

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

    const email = this.emailControl.value.trim().toLowerCase();

    const users = this.getRegisteredUsers();

    const existingUser = users.find(
      user => user.email === email
    );

    if (existingUser) {
      this.registrationError.set(
        'This email is already registered. Please sign in.'
      );
      return;
    }

    this.isSubmitting.set(true);

    try {

      // Demo registration delay
      await new Promise(resolve => setTimeout(resolve, 1200));

      users.push({
        fullName: this.fullNameControl.value,
        email,
        password: this.passwordControl.value
      });

      sessionStorage.setItem(
        'liftr-demo-users',
        JSON.stringify(users)
      );

      this.showSuccess.set(true);

      await new Promise(resolve => setTimeout(resolve, 1400));

      this.showSuccess.set(false);

      this.isSubmitting.set(false);

      // Open onboarding after registration
      // Navigate to the new onboarding flow
      void this.router.navigate(['/onboarding/plan-setup']);

    } catch {
      this.registrationError.set(
        'Something went wrong. Please try again.'
      );

      this.isSubmitting.set(false);
    }
  }

  // ==========================================
  // GET REGISTERED USERS
  // ==========================================

  private getRegisteredUsers(): any[] {
    return JSON.parse(
      sessionStorage.getItem('liftr-demo-users') || '[]'
    );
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

  skipOnboarding(): void {

    this.saveOnboardingProfile();

    this.dialog.closeAll();

    void this.router.navigate(['/dashboard']);
  }

  // ==========================================
  // COMPLETE ONBOARDING
  // ==========================================

  finishOnboarding(): void {

    this.saveOnboardingProfile();

    this.onboardingComplete.set(true);

    this.dialog.closeAll();

    void this.router.navigate(['/dashboard']);
  }

  // ==========================================
  // SAVE ONBOARDING PROFILE
  // ==========================================

  private saveOnboardingProfile(): void {

    const profile = {
      age: Number(this.onboardingAge()) || null,
      height: Number(this.onboardingHeight()) || null,
      weight: Number(this.onboardingWeight()) || null,

      goal: this.onboardingGoal() || null,

      experience: this.onboardingExperience() || null,

      completed: !!(
        this.onboardingAge() &&
        this.onboardingHeight() &&
        this.onboardingWeight() &&
        this.onboardingGoal() &&
        this.onboardingExperience()
      )
    };

    sessionStorage.setItem(
      'liftr-onboarding-profile',
      JSON.stringify(profile)
    );
  }
}
