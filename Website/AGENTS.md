# リポジトリ共通ルール

> 作成日: 2026-11-28
> 更新日: 2026-12-07
> 作成者: Codex

このファイルは、本リポジトリで作業する人間と AI エージェントに適用します。利用者の明示的な指示、[Atelier Yuu Workspaceの個人補足](../AGENTS.md)、[Ateliers Workspaceの共通開発規約](https://github.com/Ateliers-Dev/ateliers-workspace/blob/main/AGENTS.md)、公開範囲と秘密情報の取り扱いを守ってください。

## 言語と文書

- 文書、Pull Request、コミットメッセージは、原則として日本語で記述します。コード識別子やAPI名は翻訳しません。
- 一般のMarkdown文書は、H1の直後に作成日・更新日・作成者を引用行で記載します。日付はJSTの `YYYY-MM-DD` 形式です。
- 既存文書を更新したときは更新日を更新し、作成者に `Codex` がない場合は末尾へ追加します。
- Activity Logの月次Markdownには日別の活動データのみを記載し、この一般メタデータ規約は適用しません。公開記録の方法論は [Workspace Activity Log記録Manual](../Docs/manuals/activity-log-operations.md)、Website固有の登録操作は `docs/procedures/activity-log-issue-registration.md` に従います。
- 内容、経歴、活動、日付を推測で補わず、個人として公開できる情報だけを扱います。

## 文書と公開コンテンツの保存先

このリポジトリは公開リポジトリです。`docs/` と `content/` のどちらにも機密情報、認証情報、個人として公開できない情報を置きません。

| フォルダー | 用途 | Docusaurus |
| --- | --- | --- |
| `docs/` | Website固有の実装契約・手順書 | 生成対象外 |
| `content/` | Website固有の公開Markdown/MDX | `routeBasePath: 'docs'` で公開 |
| `../Docs/` | 個人Workspaceの共有・実践方法の編集正本 | Docusaurus allowlistに選択された2文書を直接公開 |

Website contentの公開URLは front matter の `slug` で維持し、`/docs/...` で公開します。Workspace Docsの2文書は `/workspace-docs/...` をcanonical routeとし、従来の `/docs/activity-log/operations` と `/docs/methodology/practice-and-research` は転送ページで維持します。Activity Log の月次正本は `content/activity-log/YYYY/YYYY-MM.md`、Websiteの登録・Validator・Handler契約は `docs/` に置きます。AI・人間向けActivity Log登録手順書の入口は引き続き `docs/procedures/activity-log-issue-registration.md` です。公開する個人実践WorkflowとActivity Log記録Manualは `../Docs/` の正本をDocusaurusから直接読み、Website内へコピーしません。allowlistとrouteは [公開・CI設計](../Docs/design/website-publication-and-ci-design.md)を参照してください。

公開ページやActivity Logの文書を追加・移動・改名した場合は、配置だけでなく、Docusaurusのルート、サイドバー、編集リンク、ページ内リンク、Issue Form、Validator、Handler、自動化Actions、生成スクリプト、テスト、公開確認URLを確認します。物理パス `content/...` と公開URL `/docs/...` を区別し、移動後に `npm test` と `npm run build` を実行して生成ルートと旧URLリダイレクトを確認します。運用文書は生成対象へ追加しません。

### 保存先索引

| 内容 | 保存先 |
| --- | --- |
| プロフィール・概要・考え方・公開環境 | `content/about/index.md`、`content/about/overview.md`、`content/about/philosophy.md`、`content/about/environment.md` |
| 方法論・タスク管理 | `content/methodology/index.md`、`content/methodology/task-management.md` |
| 調査・技術検証 | `content/research/index.md`、`content/research/task-management-validation.md` |
| Activity Logの説明と月別正本 | `content/activity-log/index.md`、`content/activity-log/YYYY/YYYY-MM.md` |
| サイト案内・運営 | `content/website/index.md`、`content/website/site-guide.md`、`content/website/site-policy.md` |
| ブランドカラーとテーマ実装の内部記録 | `docs/design/brand-colors.md` |
| 法的情報・利用条件 | `content/legal/index.md`、`content/legal/privacy-policy.md`、`content/legal/cookie-policy.md`、`content/legal/terms-of-use.md`、`content/legal/copyright-license.md` |
| Activity Logの公開記録Manual | `../Docs/manuals/activity-log-operations.md` |
| 個人実践・調査公開Workflow | `../Docs/workflows/personal-practice-and-research-publication.md` |
| Activity LogのWebsite登録手順 | `docs/procedures/activity-log-issue-registration.md` |
| Activity LogのValidator・Handler仕様 | `docs/design/activity-log-issue-validator.md`、`docs/design/activity-log-task-handler.md` |
| 連絡先 | `content/contact.md` |
| Activity Log更新依頼のIssue Form | `.github/ISSUE_TEMPLATE/activity-log.yml` |
| AI向け文書索引 | `AI-INDEX.md` |
| Activity Log の GitHub Actions 自動実行 | `.github/workflows/activity-log-automation.yml`、`scripts/activity-log-task-automation.mjs` |
| Docusaurusの設定・画面部品・スタイル | `docusaurus.config.ts`、`sidebars.ts`、`src/` |
| 月別記録の検証・Recent Activity等の生成 | `scripts/` と `src/generated/` |

新しい文書は既存の内容に近い場所へ追加し、索引に新しい種類の保存先が生じた場合はこの表を更新します。活動の正本を別ファイルへ手入力で複製しません。

### 公開コンテンツのカテゴリ配置

- `content/` は公開ページをカテゴリ別に配置します。カテゴリの入口には原則として `index.md` を使い、既存文書を活用できる場合はその本文を入口へ移します。
- `content/` 直下には `contact.md` のように、どのカテゴリにも属さない独立ページだけを置きます。
- カテゴリ入口には、標準の `DocCardList` などを使ってカテゴリ内のページ一覧を表示します。サイドバーが個別の順序・グループを持つ場合は、現在のナビゲーションの意味を保つ範囲で手動定義を維持できます。
- 公開ページの front matter の `slug` は、物理パスや文書IDを変えても既存公開URLを保つために使います。ファイル移動時は公開URL、文書ID、カテゴリ一覧、サイドバー、相対リンク、画像、編集リンク、ナビ・フッター・トップ、生成処理、リダイレクトとテストを検索して確認します。
- 公開コンテンツに管理用READMEを置きません。開発・運用向けのREADMEと索引はDocusaurusの対象外である `docs/` に置きます。
- 方法論の実践事例は、公開記事の内容が完成した段階で `content/methodology/case-studies/index.md` と `content/methodology/case-studies/activity-log-automation.md` を配置します。未完成記事や空のカテゴリは先行して公開しません。

### docs/ 文書分類と参照

`docs/` はDocusaurusの公開対象外にある開発・運用文書のルートです。文書の分類基準と配置一覧は [`docs/README.md`](docs/README.md) と [`docs/INDEX.md`](docs/INDEX.md) を入口に確認します。

| 分類 | 判断基準 | Activity Logの例 |
| --- | --- | --- |
| `docs/policies/` | 何を守るか。方針・規約・判断基準 | 記録対象、公開判断、文章品質 |
| `docs/design/` | 仕組みがどう構成され、どんな契約で動くか。設計・アーキテクチャ・実装仕様 | ValidatorとTask Handlerの入出力・境界 |
| `docs/procedures/` | 人間またはAIが何をどの順序で実施するか。再現可能な実行手順 | 情報収集からActivity Log Issue登録後の確認まで |
| `docs/reports/` | 何を調査・検証し、何が分かったかを記録する報告 | 技術調査・検証・改善の結果。該当文書が必要になった段階で作成 |

複数分類にまたがる文書は、主目的で1つの保存先を選び、他の分類からはリンクします。手順書の入口は [`docs/procedures/activity-log-issue-registration.md`](docs/procedures/activity-log-issue-registration.md) です。現時点で `docs/reports/` に分類する文書はないため、空の分類フォルダーは作りません。

`docs/README.md` は保存先の目的と使い方、`docs/INDEX.md` は各文書を探す索引を担います。分類フォルダーの README にはそのフォルダーの目的、格納すべき文書・避ける文書、利用方法を記載します。索引を持つフォルダーで文書の追加・移動・改名・削除をしたときは、索引と本文の相対リンク、コード・スクリプト・テスト・設定・Issue Forms・Actions・公開コンテンツ中のGitHub URLを検索し、正本の物理パスに合わせて更新します。過去の報告・ログ・証跡は歴史記録として書き換えません。

## 変更と確認

- Docusaurusのページ構成は `docusaurus.config.ts` と `sidebars.ts` を確認して変更します。Docs pluginは `content/` と `../Docs/` の選択済みファイルだけを生成し、Workspace Docsは専用 `workspace-docs` routeへ公開して独立サイドバーを表示せず、`Website/docs/`の登録手順やValidator/Handler設計は取り込みません。
- Activity Logを変更する際は専用規約の検証手順に従います。既存活動を無断で書き換えたり、依頼対象期間外の活動を追加したりしません。
- Activity Log の自動実行を変更する際は、Validator・Task Handler・Issue登録仕様との整合、最小権限、App tokenによるイベント連鎖、PR差分許可リスト、Pages公開確認を検証します。Issue本文をshellへ展開せず、失敗時にIssueをcloseしません。
- 依存関係を更新する前に、`package.json` の `overrides` が依存グラフや脆弱性修正に与える影響を再評価します。必要な場合はロックファイルも更新し、ビルドと型チェックを確認します。
- Docs全体へ影響するCSSを避け、特定ページの表示調整はページ専用クラスなどで範囲を限定します。

