AZATOTLOGIX API — ИНСТРУКЦИЯ ПО СЕТАПУ И ЗАПУСКУ

=================================================

Backend API на Node.js, Express и MySQL для управления путевыми листами,

справочниками и авторизацией пользователей.

1. ТРЕБОВАНИЯ

---

- Node.js версии 18+ (рекомендуется актуальная LTS-версия)

- MySQL (или совместимая СУБД)

- npm

2. УСТАНОВКА ЗАВИСИМОСТЕЙ

---

Установите основные зависимости проекта:

npm install

Установите пакеты, используемые для авторизации и работы с cookie:

npm install jsonwebtoken cookie-parser bcryptjs

3. НАСТРОЙКА ПЕРЕМЕННЫХ ОКРУЖЕНИЯ (.env)

---

Создайте файл .env в корне проекта и заполните параметры:

PORT=5000

# Подключение к MySQL (проверьте имена переменных в config/db.js)

DB_HOST=localhost

DB_PORT=3306

DB_USER=root

DB_PASSWORD=your_db_password

DB_NAME=azatotlogix

# Учётная запись администратора (создаётся/синхронизируется при старте сервера)

ADMIN_EMAIL=admin@example.com

ADMIN_PASSWORD=ChangeMeStrongPassword123!

ADMIN_NAME=Администратор

# JWT-секреты и время жизни токенов

JWT_ACCESS_SECRET=your_super_secret_access_key_change_me

JWT_REFRESH_SECRET=your_super_secret_refresh_key_change_me

JWT_ACCESS_EXPIRES_IN=15m

JWT_REFRESH_EXPIRES_IN=7d

# Настройки cookie и CORS (для кросс-доменной работы укажите домен вида .example.com)

COOKIE_DOMAIN=

COOKIE_SECURE=false

CORS_ORIGIN=http://localhost:3000

ВАЖНО:

- Никогда не коммитьте .env в Git. В репозитории должен быть только шаблон .env.example.

- JWT_ACCESS_SECRET и JWT_REFRESH_SECRET должны быть разными.

- При смене секретов все ранее выданные токены станут недействительными.

4. ГЕНЕРАЦИЯ JWT-СЕКРЕТОВ

---

Вывести ключи в консоль:

node scripts/generate-jwt-secrets.js

Записать ключи в .env (если ключей ещё нет или в них заданы значения-заглушки):

node scripts/generate-jwt-secrets.js --write

Принудительно перезаписать оба секрета в .env:

node scripts/generate-jwt-secrets.js --write --force

5. ЗАПУСК МИГРАЦИЙ БАЗЫ ДАННЫХ

---

Проект использует db-migrate.

Применить миграции:

npx db-migrate up

Откатить последнюю миграцию:

npx db-migrate down

Перед применением миграции добавления ожидаемого и фактического времени

в waybills убедитесь, что в SQL-запросе переноса данных указаны актуальные

имена старых колонок начала и окончания.

6. ЗАПУСК ПРИЛОЖЕНИЯ

---

Режим разработки (с nodemon):

npm run dev

Обычный запуск:

npm start

Проверьте путь к точке входа в package.json (например, src/index.js или index.js)

и убедитесь, что он соответствует реальному расположению главного файла.

При успешном подключении к БД сервер выполнит сид администратора из .env

и запустится на указанном порту (по умолчанию 5000).

7. ОСНОВНЫЕ ЭНДПОИНТЫ

---

- GET / — проверка статуса API

- POST /api/auth/register — регистрация пользователя (роль user, токены в HttpOnly cookie)

- POST /api/auth/login — вход по email и password

- POST /api/auth/refresh — обновление accessToken и refreshToken по cookie

- POST /api/auth/logout — выход и очистка cookie

- GET /api/auth/me — данные текущего авторизованного пользователя

- /api/waybills — путевые листы и экспорт в .xlsx

- /api/dictionary — справочники
