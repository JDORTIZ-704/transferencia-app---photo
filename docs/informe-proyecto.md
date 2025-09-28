## Arquitectura general
La solucion se organiza en dos componentes principales:
- **Frontend Ionic/Angular**: aplica un guardia de rutas, interceptor JWT, servicio de autenticacion y un modulo de UI para la galeria. Se persisten fotos en el dispositivo usando Capacitor Filesystem y Preferences.
- **API REST Node.js**: expone endpoints `/auth` y `/photos` protegidos con JWT. Los datos se almacenan en archivos JSON locales que simulan una base de datos basada en archivos.

La comunicacion entre capas usa el esquema descrito en la Figura 1.

```
Ionic Angular App --> AuthInterceptor --> API REST Express --> Archivos JSON
        ^                                                  |
        |------------------ Tokens JWT ---------------------
```

## Desarrollo del proyecto

### 1. Configuracion inicial
1. Instalacion del CLI de Ionic y creacion del proyecto base:
   ```bash
   npm install -g @ionic/cli
   ionic start photo-gallery blank --type=angular --capacitor --no-interactive
   ```
2. Instalacion de dependencias para camara, almacenamiento y autentificacion:
   ```bash
   npm install @capacitor/camera @capacitor/filesystem @capacitor/preferences @ionic/storage-angular jwt-decode
   npm install -D @types/jwt-decode
   ```

### 2. Backend con JWT
- Se construyo la carpeta `api/` con Express, CORS, bcrypt y jsonwebtoken.
- Endpoints principales:
  - `POST /auth/register`: registro y emision de token.
  - `POST /auth/login`: autenticacion de usuarios.
  - `GET /auth/profile`: validacion de sesion.
  - `GET /photos`, `POST /photos`, `DELETE /photos/:id`: gestion de fotos remotas.
- Persistencia: archivos JSON en `api/data/` para usuarios y fotos.

Para ejecutar el servidor:
```bash
cd api
node index.js
```

### 3. Frontend: autenticacion y proteccion
- `AuthService` gestiona almacenamiento seguro en Ionic Storage, verifica la validez de tokens y sincroniza el perfil con el backend.
- `authInterceptor` agrega el encabezado `Authorization` a las peticiones dirigidas al API.
- `authGuard` bloquea el acceso a rutas protegidas hasta confirmar el estado de sesion.
- `LoginPage` integra formularios reactivos para registro/inicio de sesion con retroalimentacion visual.

### 4. Servicio de galeria y sincronizacion
- `PhotoService` encapsula la captura con `@capacitor/camera`, persistencia en `@capacitor/filesystem` y serializacion con `@capacitor/preferences`.
- `PhotoApiService` publica funciones para listar, cargar y eliminar fotos remotas.
- `HomePage` expone UI para gestionar fotos locales y remotas, permite sincronizar registros con el API y cerrar sesion.

### 5. Migracion a Android o iOS
1. Sincronizar Capacitor:
   ```bash
   ionic build
   ionic capacitor sync
   ```
2. Agregar plataforma deseada:
   ```bash
   ionic capacitor add android
   # o
   ionic capacitor add ios
   ```
3. Abrir el proyecto nativo:
   ```bash
   ionic capacitor open android
   # o
   ionic capacitor open ios
   ```

### 6. Pruebas en navegador y emulador
- **Servidor API**: `node api/index.js`.
- **Aplicacion web**: `ionic serve` y pruebas manuales del flujo completo.
- **Android/iOS**: ejecutar `ionic capacitor run android -l --external` o equivalente para emulador.