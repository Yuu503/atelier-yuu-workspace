# AI向けコンテンツ索引

> 作成日: 2026-11-29
> 更新日: 2026-12-07
> 作成者: Codex

この索引は、サイト文書の配置と役割を把握するための入口です。個別ページの内容・事実・公開範囲は各正本を確認してください。

開発・運用文書はDocusaurusの公開対象外である `docs/` にあります。分類基準は [`docs/README.md`](docs/README.md)、文書索引は [`docs/INDEX.md`](docs/INDEX.md) から確認できます。

| 役割 | 正本 | 注意点 |
| --- | --- | --- |
| プロフィール・概要・考え方・公開環境 | `content/about/index.md`, `content/about/overview.md`, `content/about/philosophy.md`, `content/about/environment.md` | `index.md` がカテゴリ入口。経歴・活動を推測で補わない |
| 実践・タスク管理 | `content/practice/index.md`, `content/practice/task-management.md` | 前者は進め方、後者はタスク管理の考え方 |
| AI駆動開発の取り組み | `content/ai-driven-development/index.md`, `content/ai-driven-development/01-what-is-ai-driven-development.md` 〜 `09-future-outlook.md` | 独立した入口、基本文書9章、参考文献（`content/ai-driven-development/references/`）。構成・進捗は [`docs/design/ai-driven-development-document-structure.md`](docs/design/ai-driven-development-document-structure.md) を参照 |
| 検討記録 | `content/practice/discussions/index.md`, `content/practice/discussions/ds-930-review.md` | 人間と AI の検討の経緯。最初の見立て、指摘、取り下げた判断、合意、未着手を記録 |
| 実践事例 | `content/practice/case-studies/index.md`, `content/practice/case-studies/activity-log-automation.md` | Activity Log 自動運用を設計思想・確認済みの証跡・未検証範囲とともに紹介 |
| 調査・技術検証 | `content/research/index.md`, `content/research/task-management-validation.md` | 結果、報告、未検証の条件を区別 |
| サイト案内・運営 | `content/website/index.md`, `content/website/site-guide.md`, `content/website/site-policy.md` | 公開設定と承認済み方針に基づいて更新 |
| ブランドカラー・テーマ実装 | `docs/design/brand-colors.md`, `src/css/custom.css`, `src/pages/index.module.css` | 内部の実装参照。配色変更やWCAG適合宣言の根拠にはせず、実際の検証を別途行う |
| 法的情報・利用条件 | `content/legal/index.md`, `content/legal/privacy-policy.md`, `content/legal/cookie-policy.md`, `content/legal/terms-of-use.md`, `content/legal/copyright-license.md` | 実際の設定に基づき、未承認の連絡先や利用許諾を作らない |
| 個人の技術的な活動記録 | `content/activity-log/index.md`, `content/activity-log/YYYY/YYYY-MM.md` | カテゴリ入口と月次正本。月次Markdownが記録の唯一の正本。記録対象・文章品質・選別と集約の正本は `../Docs/manuals/activity-log-operations.md`。Website固有のAI調査・選別・登録手順は `docs/procedures/activity-log-issue-registration.md`、Issue Formと入力契約の正本は `.github/ISSUE_TEMPLATE/activity-log.yml`。フォームの既定 Type `Operation` はAPI/CLIでの必須条件ではなく、指定不能なら省略して登録します。Validatorの入出力と境界は `docs/design/activity-log-issue-validator.md`、検証済みタスクを月次Markdownへ反映する契約は `docs/design/activity-log-task-handler.md` を参照 |
| Activity Log 自動処理 | `.github/workflows/activity-log-automation.yml`, `scripts/activity-log-task-automation.mjs` | 信頼済み main から Issue を再取得し、Validator・Handler・App認証・PR・必須CI・Pages公開確認を行う。失敗時はIssueをcloseしない |
| 問い合わせ | `content/contact.md` | 独立したページ。公開Issueへ非公開情報を投稿しない |

## 変更時の注意

- Markdown文書には、H1の直後に作成日・更新日・作成者をJSTで記載します。
- `content/activity-log/`、`scripts/`、`src/generated/activity-log.ts`はActivity Logの正本・処理に関わります。専用の依頼なしにパス、形式、自動生成処理を変えません。
- `docs/` は開発・運用文書専用で、Docusaurusの生成対象外です。Web掲載用Markdown/MDXは `content/` に置きます。
- 公開コンテンツはカテゴリ別フォルダーへ配置し、カテゴリ入口には原則 `index.md` と標準のページ一覧を使います。`content/` 直下には独立ページだけを置きます。
- `docs/` 内の文書分類・参照更新のルールは [`AGENTS.md`](AGENTS.md) と [`docs/README.md`](docs/README.md)、個別文書への案内は [`docs/INDEX.md`](docs/INDEX.md) に従います。Activity Log登録手順書の固定パスは `docs/procedures/activity-log-issue-registration.md` です。
- Activity Log Task Handler は Validator 成功後に呼び、最新状態を再検証してから実行します。訂正根拠と変更判定基準が決まるまでは既存活動を変更しません。
- Activity Log の自動実行は専用 GitHub App installation token を使い、`GITHUB_TOKEN` のイベント連鎖制限を回避します。秘密鍵をログ・Issue・文書に含めません。設定手順と確認状況は yuu-hub のローカル報告を参照し、組織向け規約として扱いません。
- 既存URLを変える場合は、リンクを直し、必要なリダイレクトを設定します。
- サイトは個人運用です。個人環境をAteliers-Devの組織方針として記述しません。

