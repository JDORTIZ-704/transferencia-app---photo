const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const morgan = require('morgan');
const { v4: uuid } = require('uuid');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3333;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_key';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '4h';
const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PHOTOS_FILE = path.join(DATA_DIR, 'photos.json');

app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(morgan('dev'));

function ensureDataFile(filePath, defaultValue) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, JSON.stringify(defaultValue, null, 2), 'utf8');
  }
}

function readJson(filePath, defaultValue) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (error) {
    return defaultValue;
  }
}

function writeJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function sanitizeUser(user) {
  if (!user) {
    return null;
  }
  const { passwordHash, ...safeUser } = user;
  return safeUser;
}

function createToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const [, token] = authHeader.split(' ');
  if (!token) {
    return res.status(401).json({ message: 'Token requerido' });
  }
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Token invalido' });
  }
}

ensureDataFile(USERS_FILE, []);
ensureDataFile(PHOTOS_FILE, []);

app.get('/healthz', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.post('/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Datos incompletos' });
    }
    const users = readJson(USERS_FILE, []);
    const emailTaken = users.some((user) => user.email.toLowerCase() === email.toLowerCase());
    if (emailTaken) {
      return res.status(409).json({ message: 'El correo ya esta registrado' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const newUser = {
      id: uuid(),
      name,
      email: email.toLowerCase(),
      passwordHash,
      createdAt: new Date().toISOString()
    };
    users.push(newUser);
    writeJson(USERS_FILE, users);
    const token = createToken({ id: newUser.id, email: newUser.email, name: newUser.name });
    res.status(201).json({ token, user: sanitizeUser(newUser) });
  } catch (error) {
    res.status(500).json({ message: 'Error al registrar', error: error.message });
  }
});

app.post('/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const users = readJson(USERS_FILE, []);
    const user = users.find((candidate) => candidate.email.toLowerCase() === (email || '').toLowerCase());
    if (!user) {
      return res.status(401).json({ message: 'Credenciales invalidas' });
    }
    const passwordMatches = await bcrypt.compare(password || '', user.passwordHash);
    if (!passwordMatches) {
      return res.status(401).json({ message: 'Credenciales invalidas' });
    }
    const token = createToken({ id: user.id, email: user.email, name: user.name });
    res.json({ token, user: sanitizeUser(user) });
  } catch (error) {
    res.status(500).json({ message: 'Error al iniciar sesion', error: error.message });
  }
});

app.get('/auth/profile', authenticate, (req, res) => {
  const users = readJson(USERS_FILE, []);
  const user = users.find((candidate) => candidate.id === req.user.id);
  if (!user) {
    return res.status(404).json({ message: 'Usuario no encontrado' });
  }
  res.json({ user: sanitizeUser(user) });
});

app.get('/photos', authenticate, (req, res) => {
  const photos = readJson(PHOTOS_FILE, []);
  const ordered = photos.sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));
  res.json({ photos: ordered });
});

app.post('/photos', authenticate, (req, res) => {
  try {
    const { title, description, dataUrl } = req.body;
    if (!dataUrl || !title) {
      return res.status(400).json({ message: 'La foto debe incluir titulo y dataUrl' });
    }
    const photos = readJson(PHOTOS_FILE, []);
    const newPhoto = {
      id: uuid(),
      ownerId: req.user.id,
      title,
      description: description || '',
      dataUrl,
      createdAt: new Date().toISOString()
    };
    photos.push(newPhoto);
    writeJson(PHOTOS_FILE, photos);
    res.status(201).json({ photo: newPhoto });
  } catch (error) {
    res.status(500).json({ message: 'Error al guardar la foto', error: error.message });
  }
});

app.delete('/photos/:id', authenticate, (req, res) => {
  try {
    const photos = readJson(PHOTOS_FILE, []);
    const photo = photos.find((item) => item.id === req.params.id);
    if (!photo) {
      return res.status(404).json({ message: 'Foto no encontrada' });
    }
    if (photo.ownerId !== req.user.id) {
      return res.status(403).json({ message: 'No tiene permisos para eliminar esta foto' });
    }
    const filtered = photos.filter((item) => item.id !== req.params.id);
    writeJson(PHOTOS_FILE, filtered);
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ message: 'Error al eliminar la foto', error: error.message });
  }
});

app.use((req, res) => {
  res.status(404).json({ message: 'Ruta no encontrada' });
});

app.listen(PORT, () => {
  console.log(`API escuchando en http://localhost:${PORT}`);
});
