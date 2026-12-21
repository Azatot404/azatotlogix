# AzatotLogix — Система учёта путевых листов и ГСМ

Полнофункциональное fullstack веб-приложение для логистических компаний: автоматизация выпуска и закрытия путевых листов (форма № 4-С), контроль пробега и расхода топлива (норма / факт), ведение справочников автопарка и сотрудников, формирование печатных форм (PDF / Excel), ежемесячных реестров ГСМ и медосмотров.

> Демонстрационная публичная версия монорепозитория (обезличенная, без коммерческих данных и секретов).

---

## Основные возможности

- **Путевые листы (полный жизненный цикл):** создание, редактирование, закрытие, расчёт пробега и расхода топлива по нормам и факту, поддержка многобаковых ТС и прицепов.
- **Справочники:** автопарк (автомобили, прицепы, нормы расхода, топливные баки), водители и сотрудники, клиенты и адреса доставки, реквизиты организации.
- **Отчёты и печатные формы:**
  - Генерация путевых листов в **Excel** (`exceljs`) и **PDF** (`pdf-lib` + Gotenberg / LibreOffice).
  - Пакетная выгрузка в ZIP (`jszip`).
  - Ежемесячный реестр расхода ГСМ и реестр предрейсовых / послерейсовых медосмотров.
- **Real-time и совместная работа:** live-обновления данных через **SSE (Server-Sent Events)** и индикация одновременного редактирования документов.
- **Безопасность и аудит:**
  - JWT-авторизация (Access + Refresh токены в `HttpOnly` cookie), ролевая модель доступа (RBAC).
  - Журнал аудита изменений путевых листов с просмотром диффа и откатом версий, а также журнал входов пользователей.
- **UI/UX:** адаптивный интерфейс на Material UI (MUI) с поддержкой светлой и тёмной тем.

---

## Технологический стек

| Слой | Технологии |
|---|---|
| **Frontend (`web/`)** | Next.js 16 (App Router), React 19, TypeScript 5, Material UI (MUI 9), Tailwind CSS 4 |
| **Backend (`api/`)** | Node.js 22, Express 5, MySQL 8 (`mysql2`), `db-migrate` |
| **Документы** | `exceljs`, `pdf-lib`, `pdfkit`, `jszip`, Gotenberg 8 |
| **Безопасность** | `jsonwebtoken`, `bcryptjs`, `cookie-parser`, `cors` |
| **Качество и CI** | `node --test` (unit-тесты API и Web), `eslint`, `fallow` (dead-code & dupes), GitHub Actions |
| **Инфраструктура** | Docker, Docker Compose |

---

## Структура репозитория

```text
azatotlogix/
├── api/                 # Backend REST API (Express 5 + MySQL + db-migrate + SSE)
│   ├── migrations/      # SQL-миграции схемы БД
│   ├── scripts/         # Утилиты (генерация JWT-секретов и т.д.)
│   ├── src/             # Роуты, модели, сервисы PDF/Excel/SSE, middleware
│   └── tests/           # Unit-тесты бизнес-логики, моделей и отчётов
├── web/                 # Frontend (Next.js 16 + React 19 + TypeScript + MUI)
│   ├── app/             # Страницы App Router
│   ├── components/      # UI-компоненты и формы
│   ├── context/         # Контексты авторизации, темы и SSE
│   ├── services/        # Клиенты API
│   └── tests/           # Unit-тесты фронтенд-логики
├── docker-compose.yml   # Единый запуск MySQL + Gotenberg + API + Web
└── .github/workflows/   # CI (тесты API, тесты и сборка Web)
```

---

## Быстрый старт (Docker Compose)

1. Скопируйте файл переменных окружения:
   ```bash
   cp .env.example .env
   ```
2. Запустите все сервисы одной командой (миграции БД и сидинг администратора применяются автоматически при старте `api`):
   ```bash
   docker compose up --build
   ```
3. Откройте в браузере:
   - **Web UI:** http://localhost:3000
   - **API Healthcheck:** http://localhost:5001/api/health

> При необходимости миграции можно запустить вручную командой `docker compose exec api npm run migrate`.

---

## Локальная разработка и тестирование

### Backend (`api/`)
```bash
cd api
cp .env.example .env
npm ci
npm test          # запуск unit-тестов (node --test)
npm run migrate   # применение миграций MySQL
npm run dev       # запуск в режиме разработки
```

### Frontend (`web/`)
```bash
cd web
cp .env.example .env
npm ci
npm test          # запуск unit-тестов (TypeScript + node --test)
npm run build     # production-сборка Next.js
npm run dev       # запуск в режиме разработки
```

---

## Лицензия

Проект распространяется под лицензией **PolyForm Noncommercial License 1.0.0** ([LICENSE](./LICENSE)) — разрешено некоммерческое использование, изучение и запуск в ознакомительных целях. Любое коммерческое использование запрещено без письменного разрешения автора.
