export interface UserPhoto {
  filepath: string;
  webviewPath?: string;
  dataUrl?: string;
  synced?: boolean;
  remoteId?: string;
  createdAt: string;
}

export interface RemotePhoto {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  dataUrl?: string;
  imageUrl?: string;
  createdAt: string;
}
