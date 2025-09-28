import { Injectable } from '@angular/core';
import { Camera, CameraResultType, CameraSource, Photo } from '@capacitor/camera';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Capacitor } from '@capacitor/core';
import { Storage } from '@ionic/storage-angular';
import { UserPhoto } from './photo.model';

const PHOTO_STORAGE_KEY = 'photo-gallery';

@Injectable({ providedIn: 'root' })
export class PhotoService {
  private photos: UserPhoto[] = [];
  private storageReady: Promise<void>;

  constructor(private readonly storage: Storage) {
    this.storageReady = this.storage.create().then(() => undefined);
  }

  get userPhotos(): UserPhoto[] {
    return this.photos;
  }

  async loadSaved(): Promise<UserPhoto[]> {
    await this.storageReady;
    const saved = (await this.storage.get(PHOTO_STORAGE_KEY)) as UserPhoto[] | null;
    this.photos = saved ?? [];

    this.photos = this.photos.map((photo) => ({
      ...photo,
      webviewPath: photo.dataUrl ?? photo.webviewPath
    }));

    return this.photos;
  }

  async addNewToGallery(): Promise<UserPhoto | null> {
    try {
      const capturedPhoto = await Camera.getPhoto({
        resultType: CameraResultType.Uri,
        source: CameraSource.Prompt,
        quality: 85
      });

      const savedPhoto = await this.savePicture(capturedPhoto);
      this.photos = [savedPhoto, ...this.photos];
      await this.persistPhotos();
      return savedPhoto;
    } catch (error) {
      console.error('Camera error', error);
      return null;
    }
  }

  async deletePhoto(photo: UserPhoto): Promise<void> {
    this.photos = this.photos.filter((item) => item.filepath !== photo.filepath);
    await this.persistPhotos();

    if (photo.filepath) {
      try {
        await Filesystem.deleteFile({
          path: photo.filepath,
          directory: Directory.Data
        });
      } catch (error) {
        console.warn('Delete file failed', error);
      }
    }
  }

  async markAsSynced(localFilepath: string, remoteId: string): Promise<void> {
    this.photos = this.photos.map((photo) =>
      photo.filepath === localFilepath ? { ...photo, synced: true, remoteId } : photo
    );
    await this.persistPhotos();
  }

  async markAsUnsynced(localFilepath: string): Promise<void> {
    this.photos = this.photos.map((photo) =>
      photo.filepath === localFilepath ? { ...photo, synced: false, remoteId: undefined } : photo
    );
    await this.persistPhotos();
  }

  private async savePicture(photo: Photo): Promise<UserPhoto> {
    const base64Data = await this.readAsBase64(photo);
    const fileName = `${Date.now()}.jpeg`;
    await Filesystem.writeFile({
      path: fileName,
      data: base64Data,
      directory: Directory.Data,    });

    const dataUrl = `data:image/jpeg;base64,${base64Data}`;

    return {
      filepath: fileName,
      webviewPath: dataUrl,
      dataUrl,
      synced: false,
      createdAt: new Date().toISOString()
    };
  }

  private async persistPhotos(): Promise<void> {
    await this.storageReady;
    await this.storage.set(PHOTO_STORAGE_KEY, this.photos);
  }

  private async readAsBase64(photo: Photo): Promise<string> {
    if (this.isHybrid() && photo.path) {
      const file = await Filesystem.readFile({ path: photo.path });
      if (typeof file.data === 'string') {
        return file.data;
      }
      return this.convertBlobToBase64(file.data);
    }

    const response = await fetch(photo.webPath!);
    const blob = await response.blob();
    return this.convertBlobToBase64(blob);
  }

  private convertBlobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = reject;
      reader.onload = () => {
        const result = reader.result as string;
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.readAsDataURL(blob);
    });
  }

  private isHybrid(): boolean {
    return Capacitor.getPlatform() !== 'web';
  }
}


