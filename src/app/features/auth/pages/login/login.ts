
import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { ThemeService } from '../../../../core/services/theme';

type MascotState = 'workout' | 'watching' | 'angry' | 'celebrating';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [RouterLink, ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly themeService = inject(ThemeService);

  readonly theme = this.themeService.theme;
  readonly passwordVisible = signal(false);

  readonly mascotState = signal<MascotState>('workout');

  private hasSubmitted = false;

  readonly loginForm = new FormGroup({
    email: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email],
    }),

    password: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(8)],
    }),
  });

  readonly emailControl = this.loginForm.controls.email;
  readonly passwordControl = this.loginForm.controls.password;

  constructor() {
    this.loginForm.valueChanges.subscribe(() => {
      this.handleFormChanges();
    });
  }
private readonly router = inject(Router);

readonly loginError = signal('');
readonly isSubmitting = signal(false);
  toggleTheme(): void {
    this.themeService.toggleTheme();
  }

  togglePasswordVisibility(): void {
    this.passwordVisible.update(value => !value);
  }

  onInputFocus(): void {
    this.mascotState.set('watching');
  }

  onInputBlur(): void {
    this.updateMascotState();
  }

  handleFormChanges(): void {
    if (this.loginForm.valid) {
      this.mascotState.set('workout');
      return;
    }

    if (this.hasSubmitted) {
      this.mascotState.set('angry');
    }
  }

  updateMascotState(): void {
    if (this.loginForm.invalid && this.hasSubmitted) {
      this.mascotState.set('angry');
      return;
    }

    this.mascotState.set('workout');
  }

  // onSubmit(): void {
  //   this.hasSubmitted = true;

  //   if (this.loginForm.invalid) {
  //     this.loginForm.markAllAsTouched();
  //     this.mascotState.set('angry');
  //     return;
  //   }

  //   // Connect Supabase authentication here.
  //   // On a real authentication failure, set mascotState to 'angry'.
  //   // On successful authentication, set it to 'celebrating'.
  // }

async onSubmit(): Promise<void> {
  this.loginError.set('');

  if (this.loginForm.invalid) {
    this.loginForm.markAllAsTouched();
    return;
  }

  if (this.isSubmitting()) return;

  const email = this.emailControl.value.trim().toLowerCase();
  const password = this.passwordControl.value;

  let users: any[] = [];

  try {
    users = JSON.parse(
      sessionStorage.getItem('liftr-demo-users') || '[]'
    );
  } catch {
    users = [];
  }

  const user = users.find(
    item =>
      item.email?.toLowerCase() === email &&
      item.password === password
  );

  if (!user) {
    this.loginError.set(
      'Invalid email or password. Please check your details.'
    );
    return;
  }

  this.isSubmitting.set(true);

  sessionStorage.setItem(
    'liftr-demo-user',
    JSON.stringify({
      fullName: user.fullName,
      email: user.email
    })
  );

  await new Promise(resolve => setTimeout(resolve, 1000));

  await this.router.navigate(['/dashboard']);
}

}
