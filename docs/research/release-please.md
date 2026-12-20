# Что требуется release-please в текущем GitHub Actions?

Исследование на 20 декабря 2026 года для задачи [«Что требуется release-please в текущем GitHub Actions?»][research] и последующего решения [«Как выпускать версии после первой функции?»][decision]. Срез проекта: [`2e8bd90`][project]. Проверены action `v5.0.4` и входящий в него [release-please `17.13.1`][action-lock]; это версии источников, а не выбор для проекта.

## Один пакет и два файла версий

- В корне один npm-пакет [`call-calendar`][package] с `private: true` и `version: "0.0.0"`. В [`package-lock.json`][lockfile] (`lockfileVersion: 3`) та же версия записана в верхнеуровневом `version` и в `packages[""].version`.
- Стратегия [`node`][node] для корня (`.`) добавляет в release PR существующие `package.json` и `package-lock.json` и по умолчанию создаёт или обновляет `CHANGELOG.md`. [Updater пакета][package-updater] меняет `version`, а [updater lockfile][lock-updater] меняет оба поля версии в lockfile формата 3. Для этого одного пакета установка или обновление зависимостей не нужны: оба updater правят JSON, а [карта версий других пакетов][versions-map] пуста.
- При следующем запуске после слияния release PR release-please [ставит тег на коммит и создаёт GitHub Release][release-pr]. Публикация в npm — [отдельный шаг][npm-publish] и для `private: true` [запрещена самим npm][npm-private]. Для GitHub Release убирать `private: true` не требуется.

## Первый релиз при `0.0.0`

- В проверенном срезе нет release-конфигурации; у `origin` нет тегов, а `GET /repos/belko-gh/ai-for-developers-project-386/releases` вернул `[]`. При явном `release-type: node` action [строит конфигурацию из входных параметров][action-config], а [библиотека ищет выпущенную версию][previous-version]; `version` из `package.json` не становится предыдущим релизом.
- Когда прошлого релиза нет и версия не задана явно, стратегия `node` предлагает **`1.0.0`**, если есть коммиты для changelog. [Руководство по manifest][manifest-doc] в описании первого запуска говорит `0.1.0`, но проверенные [реализация][initial-version] и [тест стратегии `node`][node-test] дают `1.0.0`. Пустой manifest ведёт себя как первый релиз, а запись `{".": "0.0.0"}` [специально исключена из подстановки предыдущего релиза][zero-manifest]. Поэтому `feat:` при файловом `0.0.0` сам по себе не означает первый релиз `0.1.0`. В [схеме manifest][manifest-schema] параметр `initial-version` задаёт именно начальную версию; `Release-As:` в теле коммита [явно задаёт версию очередного релиза][release-as].
- В целевой ветке уже есть [`feat: add public home and booking pages`][feat] и [`fix: provision Playwright on developer machines`][project]. Без предыдущего релиза учитывается доступная история целевой ветки в пределах глубины поиска. Параметр `bootstrap-sha` в manifest [исключает себя и более ранние коммиты из первого changelog][bootstrap]. Следовательно, включение action само по себе не отделяет будущую первую функцию бронирования от уже сделанного каркаса. Когда предыдущий релиз существует, [стратегия по умолчанию][semver-bump] повышает minor за `feat:`, patch за `fix:` и major за breaking change (`!` или `BREAKING CHANGE`); при нескольких коммитах выбирается наибольшее повышение. [Без пользовательских изменений release PR обычно пропускается][releasable].

## Разрешения и запуск проверок

- Action по умолчанию использует [`GITHUB_TOKEN`][action-token]. В [документации action][action-permissions] для штатного сценария перечислены `contents: write` (ветка, тег и GitHub Release), `pull-requests: write` (release PR) и `issues: write` (метки). Ключ [`permissions`][workflow-permissions] управляет только встроенным `GITHUB_TOKEN`; отдельные fine-grained PAT и токен установки GitHub App должны иметь права на операции API в этом репозитории. GitHub отдельно документирует права для [создания PR][create-pr], [создания GitHub Release][create-release] и [меток][labels].
- [REST API настроек Actions][settings-api] у этого репозитория вернул `default_workflow_permissions: read` и `can_approve_pull_request_reviews: false`. Для создания PR встроенным токеном помимо прав workflow требуется настройка [Allow GitHub Actions to create and approve pull requests][settings-doc]. Это разрешение токену создавать PR; ручное подтверждение запуска проверок — отдельный механизм GitHub.
- В [`check.yml`][check] указан только `on: push` без фильтра веток; он устанавливает зависимости и Chromium через `mise run setup:browser`, затем запускает `mise run check`. [`hexlet-check.yml`][hexlet] также слушает `push` (все ветки и теги), его [требуется сохранить без изменений][agents].

При создании или обновлении release PR с изменениями release-please [отправляет коммит в его ветку][release-branch]. То, запустится ли проверка от события, зависит от токена.

| Токен, которым обновляется ветка release PR в этом репозитории | `push`: текущие `check` и `hexlet-check` | `pull_request`: если есть workflow на это событие |
| --- | --- | --- |
| Встроенный `GITHUB_TOKEN` | Push от токена не запускает workflows. | `opened`, `synchronize` и `reopened` создают запуск, который должен разрешить человек с правом записи (**Approve workflows to run**). Изменение метки или текста PR такого запуска не создаёт. |
| PAT или токен установки отдельного GitHub App с нужными правами | При `push` в ветку release PR запускаются оба существующих workflow. | Запуск автоматический при подходящем событии и фильтрах, без подтверждения, предусмотренного для `GITHUB_TOKEN`. Само открытие PR без `push` не запустит текущий `check`. |

Источник таблицы: [правила GitHub о событиях от workflow][triggers] и справочник [`push`][event-push] и [`pull_request`][event-pr]. README action [описал подавление событий шире][action-events], чем актуальные GitHub Docs: исключение на `pull_request` требует соответствующего триггера, которого у текущих проверок нет. Обычный push в `main` после слияния человеком вызовет текущие проверки уже после слияния.

[research]: https://github.com/belko-gh/ai-for-developers-project-386/issues/11
[decision]: https://github.com/belko-gh/ai-for-developers-project-386/issues/12
[project]: https://github.com/belko-gh/ai-for-developers-project-386/commit/2e8bd90522d48c839d2451b9c8f73a690986e188
[feat]: https://github.com/belko-gh/ai-for-developers-project-386/commit/d419dedb687c793e3183bcb5b077103264f2d315
[package]: https://github.com/belko-gh/ai-for-developers-project-386/blob/2e8bd90522d48c839d2451b9c8f73a690986e188/package.json#L1-L5
[lockfile]: https://github.com/belko-gh/ai-for-developers-project-386/blob/2e8bd90522d48c839d2451b9c8f73a690986e188/package-lock.json#L1-L10
[check]: https://github.com/belko-gh/ai-for-developers-project-386/blob/2e8bd90522d48c839d2451b9c8f73a690986e188/.github/workflows/check.yml
[hexlet]: https://github.com/belko-gh/ai-for-developers-project-386/blob/2e8bd90522d48c839d2451b9c8f73a690986e188/.github/workflows/hexlet-check.yml
[agents]: https://github.com/belko-gh/ai-for-developers-project-386/blob/2e8bd90522d48c839d2451b9c8f73a690986e188/AGENTS.md#L23-L28
[action-lock]: https://github.com/googleapis/release-please-action/blob/v5.0.4/package-lock.json#L5195-L5200
[action-config]: https://github.com/googleapis/release-please-action/blob/v5.0.4/src/index.ts#L88-L124
[action-token]: https://github.com/googleapis/release-please-action/blob/v5.0.4/action.yml#L4-L12
[action-permissions]: https://github.com/googleapis/release-please-action/tree/v5.0.4#workflow-permissions
[action-events]: https://github.com/googleapis/release-please-action/tree/v5.0.4#other-actions-on-release-please-prs
[node]: https://github.com/googleapis/release-please/blob/v17.13.1/src/strategies/node.ts#L29-L75
[package-updater]: https://github.com/googleapis/release-please/blob/v17.13.1/src/updaters/node/package-json.ts#L51-L73
[lock-updater]: https://github.com/googleapis/release-please/blob/v17.13.1/src/updaters/node/package-lock-json.ts#L39-L96
[versions-map]: https://github.com/googleapis/release-please/blob/v17.13.1/src/strategies/base.ts#L576-L580
[release-pr]: https://github.com/googleapis/release-please/blob/v17.13.1/README.md#whats-a-release-pr
[npm-publish]: https://github.com/googleapis/release-please-action/tree/v5.0.4#automating-publication-to-npm
[npm-private]: https://docs.npmjs.com/cli/v11/configuring-npm/package-json/#private
[previous-version]: https://github.com/googleapis/release-please/blob/v17.13.1/src/manifest.ts#L509-L544
[manifest-doc]: https://github.com/googleapis/release-please/blob/v17.13.1/docs/manifest-releaser.md#bootstrap-manually
[initial-version]: https://github.com/googleapis/release-please/blob/v17.13.1/src/strategies/base.ts#L753-L762
[node-test]: https://github.com/googleapis/release-please/blob/v17.13.1/test/strategies/node.ts#L64-L79
[zero-manifest]: https://github.com/googleapis/release-please/blob/v17.13.1/src/manifest.ts#L732-L757
[manifest-schema]: https://github.com/googleapis/release-please/blob/v17.13.1/schemas/config.json#L261-L264
[release-as]: https://github.com/googleapis/release-please/blob/v17.13.1/README.md#how-do-i-change-the-version-number
[bootstrap]: https://github.com/googleapis/release-please/blob/v17.13.1/src/manifest.ts#L651-L705
[semver-bump]: https://github.com/googleapis/release-please/blob/v17.13.1/src/versioning-strategies/default.ts#L70-L108
[releasable]: https://github.com/googleapis/release-please/blob/v17.13.1/README.md#step-1-ensure-releasable-units-are-merged
[workflow-permissions]: https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#permissions
[create-pr]: https://docs.github.com/en/rest/pulls/pulls#create-a-pull-request
[create-release]: https://docs.github.com/en/rest/releases/releases#create-a-release
[labels]: https://docs.github.com/en/rest/issues/labels#add-labels-to-an-issue
[settings-api]: https://docs.github.com/en/rest/actions/permissions#get-default-workflow-permissions-for-a-repository
[settings-doc]: https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/enabling-features-for-your-repository/managing-github-actions-settings-for-a-repository#preventing-github-actions-from-creating-or-approving-pull-requests
[release-branch]: https://github.com/googleapis/release-please/blob/v17.13.1/src/util/code-suggester/index.ts#L129-L151
[triggers]: https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow#triggering-a-workflow-from-a-workflow
[event-push]: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#push
[event-pr]: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request
