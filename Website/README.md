# Atelier Yuu のウェブサイト

> 作成日: 2026-11-28
> 更新日: 2026-12-07
> 作成者: Codex

`https://atelier-yuu.dev/` で公開する個人サイトです。個人の考え方、方法、調査・実践、公開可能な活動を日本語中心で紹介し、自己紹介や学びの振り返りに活用します。サイトの概要は [`content/about/overview.md`](content/about/overview.md)、訪問者向けの案内は [`content/website/site-guide.md`](content/website/site-guide.md) を参照してください。

Webサイト固有の公開Markdown/MDXは `content/` のカテゴリ別フォルダーに置き、各カテゴリの入口は `index.md` にします。`contact.md` は独立ページです。個人実践の共有正本はRepository root `../Docs/` に置き、選択済みのWorkflowとActivity Log ManualだけをDocusaurusから直接公開します。`docs/` はWebsite固有の設計書・実装仕様・Issue登録Procedureの保存先で、Docusaurusのページ生成対象外です。分類の判断基準と保存先は [`docs/README.md`](docs/README.md) と[Workspace Docs README](../Docs/README.md)、allowlistとrouteは[公開・CI設計](../Docs/design/website-publication-and-ci-design.md)を参照してください。allowlistは秘密情報の境界ではありません。

## 必要な環境

- Node.js 20 以降
- npm

## セットアップ

```bash
npm ci
```

## 開発サーバー

```bash
npm run start
```

ブラウザーで `http://localhost:3000` を開くと、開発中のサイトを確認できます。ファイルを変更すると、通常はブラウザーに自動反映されます。

## ビルド

```bash
npm run build
```

生成された静的ファイルは `build/` に出力されます。`main` への変更は GitHub Actions でビルドされ、GitHub Pages に公開されます。

## コンテンツとActivity Logの更新

- `content/about/`, `content/methodology/`, `content/research/`: プロフィール、方法論、調査・技術検証
- `content/website/`, `content/legal/`: サイト案内・運営と法的情報
- `content/contact.md`: 独立した問い合わせ案内
- `AI-INDEX.md`: AI向けコンテンツ索引
- `content/methodology/task-management.md`, `content/research/task-management-validation.md`: タスク管理の考え方と技術検証
- `content/methodology/case-studies/`: 方法論の実践事例。Activity Log 自動運用の紹介と、カテゴリ内のページ一覧を掲載します。
- `../Docs/workflows/personal-practice-and-research-publication.md`, `../Docs/manuals/activity-log-operations.md`: それぞれ `/workspace-docs/methodology/practice-and-research`、`/workspace-docs/activity-log/operations` で直接表示する個人Workspace Docs正本です。`/docs/...` の旧URLも転送ページで維持します。
- `content/activity-log/YYYY/YYYY-MM.md`: Activity Logの月次正本。個人の技術的な活動を選別し、記録規約に従って記載します。
- `scripts/activity-log-data.mjs`, `scripts/prepare-activity-log.mjs`: 月次Markdownの読み込み・検証とトップページ用データの生成。
- `.github/ISSUE_TEMPLATE/activity-log.yml`: Activity Log更新依頼のフォームと入力契約の正本。フォームの既定 Type `Operation` とAIの必須登録条件は異なります。API/CLIでTypeを設定できない場合も省略して実際に登録し、登録後にタイトル・本文・必須ラベルを再取得確認します。AIの登録条件・手順は [`docs/procedures/activity-log-issue-registration.md`](docs/procedures/activity-log-issue-registration.md) を参照してください。
- `scripts/activity-log-issue-validator.mjs`: Issueの認可・入力・状態を決定的に検証する処理。仕様は [`docs/design/activity-log-issue-validator.md`](docs/design/activity-log-issue-validator.md)、単体テストは `npm test`。
- `scripts/activity-log-task-handler.mjs`: Validatorの構造化タスクを月次Markdownへ反映する処理。最新Issue状態の再検証関数を必須とし、詳細な入力・競合・訂正の境界は [`docs/design/activity-log-task-handler.md`](docs/design/activity-log-task-handler.md) を参照してください。

プロフィールや活動の事実を推測で追加せず、個人として公開可能な内容だけを掲載します。業務情報、顧客情報、機密情報、守秘義務の対象は掲載しません。

Activity Logの公開ページは [`content/activity-log/index.md`](content/activity-log/index.md)、記録方法の正本は [`../Docs/manuals/activity-log-operations.md`](../Docs/manuals/activity-log-operations.md)、Website固有のAI登録手順は [`docs/procedures/activity-log-issue-registration.md`](docs/procedures/activity-log-issue-registration.md) です。手順書からIssueを登録した後は、GitHub Actionsの自動処理がValidatorとHandlerを通して月次正本を更新します。活動のない日には見出しを追加せず、情報を取得できない場合は記録を作らず実行側へ報告します。

このリポジトリは MIT License で提供します。
