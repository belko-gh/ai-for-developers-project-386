# Automatic tests

After completing all the steps in the project, automatic tests will become available to you. Tests are run on each commit - once all tasks in the Hexlet interface are completed, make a commit, and the tests will run automatically.

The hexlet-check.yml file is responsible for running these tests - do not delete this file, edit it, or rename the repository.

## Выпуск версий

Release-please выпускает корневой приватный пакет `call-calendar` только в GitHub Releases.

Перед первым слиянием настройки в `main`:

1. В личных настройках GitHub откройте **Developer settings → Personal access
   tokens → Fine-grained tokens → Generate new token**. Выберите владельца
   репозитория `belko-gh` в **Resource owner** и только
   `ai-for-developers-project-386` в **Repository access → Only select repositories**.
   Задайте срок действия и права репозитория: **Contents: Read and write** для
   коммитов, тегов и релизов; **Pull requests: Read and write** для PR и
   [операций с его метками](https://docs.github.com/en/rest/issues/labels#add-labels-to-an-issue).
   **Metadata: Read** GitHub добавляет автоматически.
2. В настройках репозитория откройте **Secrets and variables → Actions →
   New repository secret** и сохраните токен как `RELEASE_PLEASE_TOKEN`.
   Push от этого токена запускает `check` и `hexlet-check` на ветке релизного PR.

При слиянии интеграционного PR сохраните Conventional Commits; при squash
включите создание типа встречи на `/owner` в итоговый `feat:`. На push в `main`
release-please откроет или обновит релизный PR.

Для [приёмки первого выпуска (#15)](https://github.com/belko-gh/ai-for-developers-project-386/issues/15)
проверьте `0.1.0` в `package.json` и в обоих полях версии `package-lock.json`
(`version` и `packages[""].version`), запись о создании типа встречи на `/owner` в
`CHANGELOG.md` и успешные `check` и `hexlet-check` на последнем коммите PR. После
этого слейте релизный PR вручную. Следующий запуск опубликует GitHub Release
`v0.1.0` с описанием из журнала изменений и тегом на коммите выпуска в `main`.
Дождитесь успешных `release-please`, `check` и `hexlet-check` на этом коммите и
приложите к #15 ссылки на PR, релиз и прогоны проверок для обоих коммитов.
