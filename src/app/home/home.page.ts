import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController, LoadingController, ToastController } from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { finalize } from 'rxjs/operators';
import { AuthService } from '../auth/auth.service';
import { PhotoApiService } from '../photos/photo-api.service';
import { PhotoService } from '../photos/photo.service';
import { RemotePhoto, UserPhoto } from '../photos/photo.model';

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  standalone: false
})
export class HomePage implements OnInit {
  localPhotos: UserPhoto[] = [];
  remotePhotos: RemotePhoto[] = [];
  readonly user$ = this.authService.currentUser$;
  isSyncing = false;
  isLoadingRemote = false;

  constructor(
    private readonly photoService: PhotoService,
    private readonly photoApi: PhotoApiService,
    private readonly authService: AuthService,
    private readonly toastController: ToastController,
    private readonly alertController: AlertController,
    private readonly loadingController: LoadingController,
    private readonly router: Router
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadLocalPhotos();
    await this.loadRemotePhotos();
  }

  async addPhotoToGallery(): Promise<void> {
    const photo = await this.photoService.addNewToGallery();
    if (!photo) {
      return;
    }
    this.localPhotos = this.photoService.userPhotos;
    await this.presentToast('Foto guardada en el dispositivo', 'success');
  }

  async deleteLocalPhoto(photo: UserPhoto): Promise<void> {
    await this.photoService.deletePhoto(photo);
    this.localPhotos = this.photoService.userPhotos;
    await this.presentToast('Foto eliminada', 'medium');
  }

  async syncPhoto(photo: UserPhoto): Promise<void> {
    if (!photo.dataUrl) {
      await this.presentToast('No fue posible acceder a la foto', 'danger');
      return;
    }

    const alert = await this.alertController.create({
      header: 'Sincronizar foto',
      inputs: [
        {
          name: 'title',
          type: 'text',
          value: 'Foto ' + new Date(photo.createdAt).toLocaleString(),
          attributes: { maxlength: 60 }
        },
        {
          name: 'description',
          type: 'textarea',
          placeholder: 'Descripcion (opcional)'
        }
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Sincronizar',
          role: 'confirm'
        }
      ]
    });

    await alert.present();
    const result = await alert.onDidDismiss();
    if (result.role !== 'confirm') {
      return;
    }

    const { title, description } = result.data.values;
    if (!title) {
      await this.presentToast('El titulo es obligatorio', 'warning');
      return;
    }

    this.isSyncing = true;
    const loader = await this.loadingController.create({ message: 'Sincronizando...' });
    await loader.present();

    this.photoApi
      .uploadPhoto({ title, description, dataUrl: photo.dataUrl })
      .pipe(finalize(async () => {
        this.isSyncing = false;
        await loader.dismiss();
      }))
      .subscribe({
        next: async (remotePhoto) => {
          await this.photoService.markAsSynced(photo.filepath, remotePhoto.id);
          this.localPhotos = this.photoService.userPhotos;
          await this.loadRemotePhotos();
          await this.presentToast('Foto sincronizada con el servidor', 'success');
        },
        error: async (error) => {
          await this.presentToast(error?.error?.message ?? 'No fue posible sincronizar', 'danger');
        }
      });
  }

  async removeRemotePhoto(photo: RemotePhoto): Promise<void> {
    const alert = await this.alertController.create({
      header: 'Eliminar foto del servidor',
      message: 'Esta accion eliminara la foto almacenada en el servidor.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Eliminar', role: 'destructive' }
      ]
    });

    await alert.present();
    const result = await alert.onDidDismiss();
    if (result.role !== 'destructive') {
      return;
    }

    this.photoApi.deleteRemotePhoto(photo.id).subscribe({
      next: async () => {
        await this.presentToast('Foto eliminada del servidor', 'medium');
        await this.loadRemotePhotos();
      },
      error: async (error) => {
        await this.presentToast(error?.error?.message ?? 'No fue posible eliminar la foto', 'danger');
      }
    });
  }

  async loadRemotePhotos(event?: CustomEvent): Promise<void> {
    this.isLoadingRemote = true;
    try {
      const photos = await firstValueFrom(this.photoApi.listRemotePhotos());
      this.remotePhotos = photos;
    } catch (error) {
      await this.presentToast('No fue posible obtener las fotos del servidor', 'danger');
    } finally {
      this.isLoadingRemote = false;
      if (event) {
        event.detail.complete();
      }
    }
  }

  async logout(): Promise<void> {
    await this.authService.logout();
    await this.router.navigate(['/login']);
    await this.presentToast('Sesion finalizada', 'medium');
  }

  trackByLocalPhoto(_: number, photo: UserPhoto): string {
    return photo.filepath;
  }

  trackByRemotePhoto(_: number, photo: RemotePhoto): string {
    return photo.id;
  }

  private async loadLocalPhotos(): Promise<void> {
    this.localPhotos = await this.photoService.loadSaved();
  }

  private async presentToast(message: string, color: 'success' | 'danger' | 'warning' | 'medium'): Promise<void> {
    const toast = await this.toastController.create({ message, duration: 2000, color });
    await toast.present();
  }
}
