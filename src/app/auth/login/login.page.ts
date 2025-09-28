import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { LoadingController, ToastController } from '@ionic/angular';
import { Subject, filter, takeUntil } from 'rxjs';
import { AuthService } from '../auth.service';

@Component({
  selector: 'app-login',
  standalone: false,
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss']
})
export class LoginPage implements OnInit, OnDestroy {
  authForm!: FormGroup;
  isRegisterMode = false;
  isSubmitting = false;
  private readonly destroy$ = new Subject<void>();

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly authService: AuthService,
    private readonly router: Router,
    private readonly toastController: ToastController,
    private readonly loadingController: LoadingController
  ) {}

  ngOnInit(): void {
    this.authForm = this.formBuilder.group({
      name: [''],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]]
    });

    this.updateNameValidators();

    this.authService.isAuthenticated$
      .pipe(filter((isAuth) => isAuth), takeUntil(this.destroy$))
      .subscribe(async () => {
        await this.router.navigate(['/home']);
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  toggleMode(): void {
    this.isRegisterMode = !this.isRegisterMode;
    this.updateNameValidators();
  }

  async onSubmit(): Promise<void> {
    if (this.authForm.invalid) {
      this.authForm.markAllAsTouched();
      return;
    }

    const loader = await this.loadingController.create({ message: 'Procesando...' });
    await loader.present();
    this.isSubmitting = true;

    const { name, email, password } = this.authForm.value;

    const request$ = this.isRegisterMode
      ? this.authService.register({ name, email, password })
      : this.authService.login({ email, password });

    request$.subscribe({
      next: async () => {
        await loader.dismiss();
        this.isSubmitting = false;
        const toast = await this.toastController.create({
          message: this.isRegisterMode ? 'Registro exitoso' : 'Bienvenido',
          duration: 2000,
          color: 'success'
        });
        await toast.present();
      },
      error: async (err) => {
        await loader.dismiss();
        this.isSubmitting = false;
        const toast = await this.toastController.create({
          message: err?.error?.message || 'No fue posible completar la accion',
          duration: 2500,
          color: 'danger'
        });
        await toast.present();
      }
    });
  }

  get showNameField(): boolean {
    return this.isRegisterMode;
  }

  private updateNameValidators(): void {
    const nameControl = this.authForm.get('name');
    if (this.isRegisterMode) {
      nameControl?.setValidators([Validators.required, Validators.minLength(3)]);
    } else {
      nameControl?.clearValidators();
      nameControl?.setValue('');
    }
    nameControl?.updateValueAndValidity();
  }
}
