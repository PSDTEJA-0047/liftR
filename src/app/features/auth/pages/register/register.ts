
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AbstractControl,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators
} from '@angular/forms';

import { ThemeService } from '../../../../core/services/theme';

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

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './register.html',
  styleUrl: './register.scss'
})
export class Register {
  private readonly themeService = inject(ThemeService);
  private readonly router = inject(Router);

  readonly theme = this.themeService.theme;

  readonly passwordVisible = signal(false);
  readonly confirmPasswordVisible = signal(false);
  readonly registrationError = signal('');

  readonly registerForm = new FormGroup({
    fullName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(2)]
    }),

    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email]
    }),

    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(8)]
    }),

    confirmPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required]
    }),

    acceptTerms: new FormControl(false, {
      nonNullable: true,
      validators: [Validators.requiredTrue]
    })
  }, {
    validators: passwordMatchValidator
  });

  readonly fullNameControl = this.registerForm.controls.fullName;
  readonly emailControl = this.registerForm.controls.email;
  readonly passwordControl = this.registerForm.controls.password;
  readonly confirmPasswordControl =
    this.registerForm.controls.confirmPassword;
  readonly termsControl = this.registerForm.controls.acceptTerms;

  readonly passwordStrength = signal('empty');
  readonly passwordStrengthLabel = signal('Enter a password');

  constructor() {
    this.passwordControl.valueChanges.subscribe(password => {
      this.updatePasswordStrength(password);
    });
  }

  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  togglePasswordVisibility(): void {
    this.passwordVisible.update(value => !value);
  }
readonly isSubmitting = signal(false);
readonly showSuccess = signal(false);
  toggleConfirmPasswordVisibility(): void {
    this.confirmPasswordVisible.update(value => !value);
  }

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

  await this.router.navigate(['/dashboard']);
}
private getRegisteredUsers(): any[] {
  return JSON.parse(
    sessionStorage.getItem('liftr-demo-users') || '[]'
  );
}
}
