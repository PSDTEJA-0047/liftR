
import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';

import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';

import { firstValueFrom } from 'rxjs';

import { ThemeService } from '../../../../core/services/theme';
import { AuthService } from '../../../../core/services/auth';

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
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly theme = this.themeService.theme;
  readonly passwordVisible = signal(false);
  readonly mascotState = signal<MascotState>('workout');

  readonly loginError = signal('');
  readonly isSubmitting = signal(false);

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

  async onSubmit(): Promise<void> {
    this.loginError.set('');
    this.hasSubmitted = true;

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      this.mascotState.set('angry');
      return;
    }

    if (this.isSubmitting()) return;

    this.isSubmitting.set(true);

    try {
      await firstValueFrom(
        this.authService.login({
          email: this.emailControl.value.trim().toLowerCase(),
          password: this.passwordControl.value
        })
      );

      this.mascotState.set('celebrating');

      const returnUrl =
        this.route.snapshot.queryParamMap.get('returnUrl');

      const safeReturnUrl =
        returnUrl?.startsWith('/') && !returnUrl.startsWith('//')
          ? returnUrl
          : '/dashboard';

      await this.router.navigateByUrl(safeReturnUrl);

    } catch (error) {
      const httpError = error as HttpErrorResponse;

      if (httpError.status === 401) {
        this.loginError.set(
          'Invalid email or password. Please check your details.'
        );
      } else if (httpError.status === 0) {
        this.loginError.set(
          'Unable to connect to LIFTR server. Please try again.'
        );
      } else {
        this.loginError.set(
          httpError.error?.message ||
          'Something went wrong. Please try again.'
        );
      }

      this.mascotState.set('angry');

    } finally {
      this.isSubmitting.set(false);
    }
  }
}
