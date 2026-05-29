# LoveLoom 💕

LoveLoom - це сучасний додаток для знайомств з функціоналом свайпів, чатів у реальному часі та адмін-панеллю для управління користувачами.

## 📋 Зміст

- [Опис](#опис)
- [Функціонал](#функціонал)
- [Технології](#технології)
- [Встановлення](#встановлення)
- [Налаштування](#налаштування)
- [Запуск проєкту](#запуск-проєкту)
- [Структура проєкту](#структура-проєкту)
- [API Endpoints](#api-endpoints)

## 📝 Опис

LoveLoom - це full-stack додаток для знайомств, який дозволяє користувачам:
- Переглядати профілі інших користувачів
- Робити свайпи (лайки/дизлайки)
- Спілкуватися в реальному часі після метчу
- Керувати своїм профілем
- Повідомляти про неправомірну поведінку та заблокувати користувача

Адміністратори можуть:
- Переглядати та керувати користувачами
- Перевіряти нових користувачів
- Обробляти скарги
- Блокувати користувачів в системі

## ✨ Функціонал

### Для користувачів:
- 🔐 Реєстрація та авторизація
- 👤 Створення та редагування профілю
- 💫 Свайп-функціонал (Tinder-стиль)
- 💬 Чат у реальному часі з матчами
- 🚫 Блокування користувачів
- 📢 Подача скарг на користувачів
- 📸 Завантаження фото профілю

### Для адміністраторів:
- ✅ Верифікація нових користувачів
- ⚠️ Обробка скарг
- 🚫 Управління заблокованими користувачами

## 🛠 Технології

### Backend:
- **Node.js** - серверне середовище
- **Express.js** - веб-фреймворк
- **MongoDB** - база даних
- **Socket.io** - реальний час для чатів
- **JWT** - аутентифікація
- **bcryptjs** - хешування паролів
- **Cloudinary** - зберігання зображень

### Frontend:
- **React 18** - UI бібліотека
- **Vite** - збірщик та dev-сервер
- **Zustand** - управління станом
- **Socket.io Client** - клієнт для реального часу
- **TailwindCSS** - стилізація
- **DaisyUI** - UI компоненти
- **Axios** - HTTP клієнт

## 📦 Встановлення

### Передумови:
- Node.js (v16 або вище)
- MongoDB (локально або MongoDB Atlas)
- Cloudinary акаунт (для зберігання зображень)

### Кроки:

1. **Клонуйте репозиторій:**
```bash
git clone <repository-url>
cd LoveLoom
```

2. **Встановіть залежності для root проєкту:**
```bash
npm install
```

3. **Встановіть залежності для клієнта:**
```bash
cd client
npm install
cd ..
```

## ⚙️ Налаштування

Створіть файл `.env` в кореневій директорії проєкту з наступними змінними:

```env
# Server
PORT=5500
NODE_ENV=development

# Database
MONGO_URI=your_mongodb_connection_string

# JWT
JWT_SECRET=your_jwt_secret_key

# Client URL
CLIENT_URL=http://localhost:5173

# Cloudinary
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

# Topic generation (Gemini primary; Groq fallback on quota/errors)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=llama-3.3-70b-versatile
# TOPIC_LLM_PRIMARY=groq   # optional: Groq first (uses compact prompt for TPM)
# TOPIC_LLM_GROQ_ONLY=1    # optional: no Gemini fallback while testing Groq
```

### Налаштування MongoDB:
- Для локальної MongoDB: `mongodb://localhost:27017/loveloom`
- Для MongoDB Atlas: використайте connection string з вашого кластера

### Налаштування Cloudinary:
1. Створіть акаунт на [Cloudinary](https://cloudinary.com/)
2. Отримайте `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, та `CLOUDINARY_API_SECRET` з dashboard

## 🚀 Запуск проєкту

### Режим розробки:

1. **Запустіть backend сервер:**
```bash
npm run dev
```
Сервер запуститься на `http://localhost:5500`

2. **У новому терміналі запустіть frontend:**
```bash
cd client
npm run dev
```
Клієнт запуститься на `http://localhost:5173`

### Production build:

```bash
npm run build
npm start
```

## 📁 Структура проєкту

```
LoveLoom/
├── api/                    # Backend код
│   ├── config/            # Конфігурація (DB, Cloudinary)
│   ├── controllers/       # Контролери для обробки запитів
│   ├── middleware/        # Middleware (auth, validation)
│   ├── models/            # Mongoose моделі
│   ├── routes/            # API маршрути
│   ├── seeds/             # Seed дані для тестування
│   ├── socket/            # Socket.io конфігурація
│   └── server.js         # Точка входу сервера
│
├── client/                # Frontend код
│   ├── public/           # Статичні файли
│   └── src/
│       ├── components/   # React компоненти
│       ├── pages/        # Сторінки додатку
│       ├── store/        # Zustand stores
│       ├── lib/          # Утиліти (axios config)
│       ├── socket/       # Socket.io клієнт
│       └── App.jsx       # Головний компонент
│
├── package.json          # Root package.json
└── README.md            # Документація
```

## 🔌 API Endpoints

### Authentication (`/api/auth`)
- `POST /signup` - Реєстрація нового користувача
- `POST /login` - Вхід в систему
- `POST /logout` - Вихід з системи
- `GET /me` - Отримати поточного користувача (потрібна авторизація)

### Users (`/api/users`)
- `PUT /update` - Оновити профіль поточного користувача
- `POST /block` - Заблокувати користувача (передається в body)

### Matches (`/api/matches`)
- `POST /swipe-right/:likedUserId` - Лайк (свайп вправо)
- `POST /swipe-left/:dislikedUserId` - Дизлайк (свайп вліво)
- `GET /` - Отримати всі матчі поточного користувача
- `GET /user-profiles` - Отримати профілі для свайпу

### Messages (`/api/messages`)
- `POST /send` - Надіслати повідомлення
- `GET /conversation/:userId` - Отримати діалог з користувачем

### Topics (`/api/topics`) (потрібна авторизація)
- `POST /generate` - Згенерувати теми для чату
- `GET /history/:otherUserId` - Історія тем для діалогу
- `PATCH /generations/:generationId/items/:topicItemId/feedback` - Зворотний зв’язок по темі (like/dislike/score)

### Admin (`/api/admin/dashboard`) (потрібна роль admin)
- `GET /blockedlist` - Список заблокованих користувачів
- `GET /newlist` - Список нових користувачів для верифікації
- `GET /complaints` - Список скарг
- `GET /blocked/:id` - Деталі заблокованого користувача
- `GET /newuser/:id` - Деталі нового користувача
- `GET /complaint/:id` - Деталі скарги
- `PATCH /verify/:id` - Верифікувати користувача
- `PATCH /block/:id` - Заблокувати користувача
- `PATCH /unblock/:id` - Розблокувати користувача
- `PATCH /complaintblock/:id` - Заблокувати користувача зі скарги
- `PATCH /complaintclose/:id` - Закрити скаргу

## 📝 Примітки

- Для production використовуйте безпечні значення для `JWT_SECRET`
- Налаштуйте CORS для production домену
- Рекомендується використовувати MongoDB Atlas для production
- Налаштуйте Cloudinary для оптимізації зображень

## 📄 Ліцензія

ISC

## 👥 Автори

Шепель Наталія

---

Зроблено з ❤️ для знайомств

