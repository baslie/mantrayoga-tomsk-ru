# mantrayoga-tomsk.ru

- Статичный лендинг без сборки, подробности — в `README.md`.
- Адрес: https://roman-purtow.ru/mantrayoga-tomsk-ru/ — GitHub Pages (project page на домене user-site `baslie.github.io`). Пути в вёрстке только относительные, без ведущего `/`.
- Пуш в `main` → `.github/workflows/pages.yml` → `actions/deploy-pages`. Всё, что лежит в репозитории и не исключено в workflow, попадает на сайт.
- Репозиторий **публичный**: никаких секретов в коммитах (строгий режим). Секреты деплоя на Beget — только в GitHub Secrets.
- Цикл правки: изменить файлы → `npm run check` → коммит → `git push origin main` → `gh run watch` → проверить сайт. Ручной перезапуск: `gh workflow run pages.yml`.
- Beget (домен `mantrayoga-tomsk.ru` не оплачен) — запасной вариант, только вручную: `gh workflow run deploy.yml`. Аккаунт `rytrycf0`, сервер `salvage.beget.com`, сайт `~/mantrayoga-tomsk.ru/public_html`, SSH `ssh beget-mantrayoga` (ключ `~/.ssh/beget_mantrayoga`, тот же, что в секрете `BEGET_SSH_KEY`). Панель `cp.beget.com`: логин вводит сам Роман в Chrome.
- Исключения из выкладки одинаковые в `pages.yml` и `deploy.yml` — меняй оба.
