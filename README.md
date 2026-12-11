# mantrayoga-tomsk.ru

Лендинг мантра-концерта **DHIRA в Томске** — 23 октября 2026, 18:00–20:00, РЦ «Факел», зал «Этюд».
Организатор — [Mantra Yoga Tomsk](https://vk.ru/mantra_yoga_tsk).

Статический сайт без сборки: HTML + CSS + JS. Библиотеки и шрифты лежат в репозитории, CDN не используется. Адрес: **https://roman-purtow.ru/mantrayoga-tomsk-ru/** (GitHub Pages, деплой из GitHub Actions при пуше в `main`, см. «Деплой»).

## Структура

```
index.html         — вся страница: секции, тексты, JSON-LD, OG-теги
assets/css/        — main.css: @font-face, базовые стили Lenis и стили страницы (один файл — один блокирующий запрос)
assets/js/main.js  — плавный скролл, анимации, карусели, видео, меню, липкая панель
assets/vendor/     — GSAP 3.15 + ScrollTrigger, Lenis 1.3.26, Embla Carousel 8.6
assets/fonts/      — подмножества Unbounded, Onest, JetBrains Mono, Jost, Noto Sans Devanagari (woff2, OFL)
assets/img/        — сжатые картинки (webp), og.jpg
tests/             — проверка вёрстки и поведения на Playwright
```

**Вёрстка.** От 1024 px размеры заданы в «пикселях макета» 1440 через `--u`, поэтому композиция масштабируется целиком. Ниже 1024 px — отдельная поточная раскладка в конце `main.css`.

## Где что менять

- **Цены.** У каждой цены две версии: `data-early` и `data-late`. С `2026-10-11T00:00:00+07:00` скрипт в `<head>` ставит на `<html>` класс `is-late`. Проверить заранее: `?now=2026-10-11T00:00:00%2B07:00` в конце адреса.
- **Контакты** (MAX, Telegram, WhatsApp, телефон) повторяются в билете, в кнопках `.fab`, в меню и подвале — меняйте везде. Телефон ищите по `79832318717`.
- **Видео** — атрибут `data-video` у кнопок `.player`, это ID ролика на Rutube.
- **Тексты** набраны с `&nbsp;` после предлогов, перед тире и между числом и единицей.
- **Шрифты** подрезаны до нужных символов (`pyftsubset`). Новый символ или слово на деванагари нужно добавить в подмножество.
- **Яндекс.Метрика** — место для счётчика отмечено комментарием в `<head>`.

## Разработка

```bash
npm install
npx playwright install chromium   # один раз, для тестов
npm run dev                       # http://localhost:3000 с лайв-релоадом
```

Перед правками снимите эталон, после — сравните:

```bash
npm run snapshot   # эталон стилей и скриншотов в tests/baseline/ (в git не попадает)
npm run check      # сравнение с эталоном + проверка поведения
```

## Деплой

**Хостинг:** GitHub Pages репозитория `baslie/mantrayoga-tomsk-ru` (публичный). Сайт открывается как project page на кастомном домене user-site `baslie.github.io`: **https://roman-purtow.ru/mantrayoga-tomsk-ru/**. Поэтому все пути в вёрстке относительные (без ведущего `/`), а абсолютные адреса (canonical, `og:*`, JSON-LD) указывают на этот URL.

**Деплой:** `.github/workflows/pages.yml` — при пуше в `main` (или вручную: `gh workflow run pages.yml`) собирает `_site/` из репозитория и выкладывает через `actions/deploy-pages`. Не публикуются `.github/`, `tests/`, `package*.json`, `README.md`, `CLAUDE.md`, служебные `.git*` — список исключений тот же, что в `deploy.yml`, при изменении правьте оба файла.

### Beget (запасной вариант, вручную)

Домен `mantrayoga-tomsk.ru` не оплачен, поэтому автодеплой на Beget отключён: `.github/workflows/deploy.yml` запускается только вручную — `gh workflow run deploy.yml` (rsync в `public_html` с `--delete`; `cgi-bin/` на сервере не трогается). При возврате на домен верните в workflow триггер `push` и поменяйте адреса в `index.html`.

Аккаунт `rytrycf0`, сервер `salvage.beget.com`, сайт в `~/mantrayoga-tomsk.ru/public_html`. Секреты (Settings → Secrets and variables → Actions):

| Секрет | Значение |
| --- | --- |
| `BEGET_SSH_KEY` | приватный deploy-ключ (публичный — в `~/.ssh/authorized_keys` на Beget) |
| `BEGET_HOST` / `BEGET_USER` | `salvage.beget.com` / `rytrycf0` |
| `BEGET_PATH` | `/home/r/rytrycf0/mantrayoga-tomsk.ru/public_html` |

SSL и редирект HTTP → HTTPS на Beget — в панели (Сайты → шестерёнка у домена); `.htaccess` нужен только там, GitHub Pages его игнорирует.
