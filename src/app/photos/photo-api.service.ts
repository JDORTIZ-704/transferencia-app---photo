import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { map, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { RemotePhoto } from './photo.model';

@Injectable({ providedIn: 'root' })
export class PhotoApiService {
  private readonly baseUrl = environment.apiBaseUrl;

  constructor(private readonly http: HttpClient) {}

  listRemotePhotos(): Observable<RemotePhoto[]> {
    return this.http
      .get<{ photos: RemotePhoto[] }>(`${this.baseUrl}/photos`)
      .pipe(map((response) => response.photos ?? []));
  }

  uploadPhoto(payload: { title: string; description?: string; dataUrl: string }): Observable<RemotePhoto> {
    return this.http
      .post<{ photo: RemotePhoto }>(`${this.baseUrl}/photos`, payload)
      .pipe(map((response) => response.photo));
  }

  deleteRemotePhoto(photoId: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/photos/${photoId}`);
  }
}
