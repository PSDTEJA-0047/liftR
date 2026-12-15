
import { Injectable, signal } from '@angular/core';

export type Theme = 'dark' | 'light';

@Injectable({
  providedIn: 'root',
})
export class ThemeService {

  private readonly storageKey = 'liftr-theme';

  private readonly currentTheme = signal<Theme>(
    this.getSavedTheme()
  );

  readonly theme = this.currentTheme.asReadonly();

  constructor() {
    this.applyTheme(this.currentTheme());
  }

  setTheme(theme: Theme): void {
    this.currentTheme.set(theme);
    this.applyTheme(theme);

    localStorage.setItem(this.storageKey, theme);
  }

  toggleTheme(): void {
    const nextTheme: Theme =
      this.currentTheme() === 'dark' ? 'light' : 'dark';

    this.setTheme(nextTheme);
  }

  private getSavedTheme(): Theme {
    if (typeof localStorage === 'undefined') {
      return 'dark';
    }

    const savedTheme = localStorage.getItem(this.storageKey);

    return savedTheme === 'light' ? 'light' : 'dark';
  }

  private applyTheme(theme: Theme): void {
    document.documentElement.setAttribute('data-theme', theme);
  }
}
