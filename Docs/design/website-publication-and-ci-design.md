# Website公開・CI設計

> 作成日: 2026-12-06 JST  
> 更新日: 2026-12-08 JST
> 作成者: Codex

## 所有と公開範囲

個人の実践方法の編集正本はAtelier Yuu Workspace `Docs/`、Website固有の自己紹介・公開説明・研究索引・Activity Log月次記録・法務・サイト実装契約は `Website/` です。ブランドカラーとテーマの技術参照は `Website/docs/design/brand-colors.md` に置きます。Websiteが公開することと、Gitに存在することは別々に判断します。

2026-12-08にWorkspace Docsの直接掲載を撤回しました。現在はWebsite-owned `content/` のみをDocusaurus Docs pluginでroute化し、`../Docs/` は生成対象にしません。過去の検証ではDocusaurus 3.10.2のmulti-instance構成で外部Docs buildと専用routeを実現できましたが、正本にslugやWebsiteへの戻りリンクを持たせ、sidebarとredirectを複数に保つ構造が生じました。これは過去の実現可能性の記録であり現行構成ではありません。

| source path | 正本と責務 | 公開route |
| --- | --- | --- |
| `Website/content/about/**`、`methodology/**`、`research/**`、`website/**`、`legal/**` | Website固有の紹介・公開説明・記事 | 既存 `/docs/...` routeをslugで維持 |
| `Website/content/activity-log/YYYY/YYYY-MM.md` | 月次の公開活動記録原本 | `/docs/activity-log/YYYY/YYYY-MM` |
| `Website/docs/design/brand-colors.md` | ブランドカラーとテーマCSSの内部参照 | Docusaurus生成対象外 |
| `Docs/workflows/personal-practice-and-research-publication.md` | 個人の調査・実践・共有方法 | Websiteでは直接掲載しない。Methodology概要からGitHub上の正本へ案内 |
| `Docs/manuals/activity-log-operations.md` | 公開Activity Logの記録原則とWebsite/Hub境界 | Websiteでは直接掲載しない。Activity Log概要と事例からGitHub上の正本へ案内 |
| `Website/docs/**` とそれ以外の `Docs/**` | Website実装契約・非掲載Workspace文書 | Docusaurus生成対象外 |

Methodology・Activity Logページは読者向けの案内と公開記録の役割を保ちます。必要なWorkflow・記録ManualはWebsite本文からGitHub上の正本へ外部リンクし、Workspace Docsの独立サイドバーや正本からWebsiteへ戻るリンクは設けません。Activity Logの最新月探索はWebsite実行ディレクトリから `content/activity-log/` を読み続け、月次原本、Recent Activity、過去blog URL redirect、日付anchorを維持します。Issue Form・登録Procedure・Validator/HandlerはWebsite固有の実装契約としてWebsite側に保持します。

Website contentには従来routeを保つslugを使用します。Workspace Docsの正本にはDocusaurus routeのためのslugを置きません。旧 `/docs/activity-log/operations` はActivity Log概要へ、旧 `/docs/methodology/practice-and-research` はMethodology概要へ転送します。旧 `/workspace-docs/...` canonical routeは意図的に廃止し、復帰用redirectを設けません。`Website/AGENTS.md` から登録Procedureへの既存入口は変えません。

## CI変更検出と実行条件

`dorny/paths-filter` v4.0.3 (`ceb8a2b8f2d89434be7ff52d3de7ec3738c5cc9d`)を完全SHAで固定します。公式Releaseは署名検証済みcommitです。workflow-level path filterでは対象外PRのWorkflow/required check自体が起動しないため、常に起動する `build` jobのstepで検出し、対象外の変更ではjobを成功させたままnpm、test、build、smoke、artifactをskipします。独自diff解析より既存ActionのPR API比較とGit比較を使う構成が単純です。

対象は `Website/**`、`Docs/**`、`.github/workflows/deploy.yml`、`.github/workflows/activity-log-automation.yml` です。`Website/AGENTS.md` と `Website/README.md` の単独変更を除外します。非掲載Docsの変更もbuild/testする粗粒度の初期設定です。Activity Log自動化Workflowの変更はValidator/testに影響し得るため検出対象です。

PRでは `pull-requests: read` を使ってGitHub APIでPR base/headを比較します。main pushではpush eventの `before` SHAとheadの差を取り、複数commit・rename・deletionを含むpushに備えてcheckout履歴全体を取得します。workflow_dispatchでは全検証を強制します。検出失敗は `build` jobをfailureにし、検証不要・成功へ読み替えません。checkoutには `contents: read`、PR差分取得には `pull-requests: read` を与え、Workflow中の既存Actionも確認済みの完全SHAへ固定しています。

```mermaid
flowchart TD
  E[PR / main push / workflow_dispatch] --> C[checkout + path filter]
  C -->|検出失敗| F[build failure]
  C -->|Website変更なし| S[build success\nsetup-node/npm/test/build/smoke/artifact skip]
  C -->|Website変更あり| N[setup-node + npm ci]
  M[workflow_dispatch] --> N
  N --> T[npm test: Activity Log validator]
  T --> B[Docusaurus build\nroute/content-separation検査]
  B --> H[production build serve route test]
  H --> A[build artifact]
  A --> P{main push and\nPAGES_DEPLOY_ENABLED=true?}
  P -->|no / PR| X[Pages artifact and deploy skip]
  P -->|yes| U[Pages artifact upload]
  U --> D[deploy-pages job]
  N -->|failure| Q[build failure; no deploy]
  T -->|failure| Q
  B -->|failure| Q
  H -->|failure| Q
```

`build` jobは毎回起動し、required check名を維持します。変更不要の場合はjob successとして完了します。必要なnpm test/build/smokeが失敗した場合、artifact uploadとdeployは実行されません。Pages artifactはWebsite対象変更のmain pushで `PAGES_DEPLOY_ENABLED=true` の場合だけ作成し、deploy jobにも同じ変更検出結果を要求するためartifactなしではdeployされません。PRはdeploy対象外です。既存Pages environment、repository内deploy concurrency、最小deploy権限を維持します。

## 検証契約

`Website/scripts/verify-content-build.mjs` はWebsite固有の公開route、Activity Log月次route・anchor、Recent Activity順序、旧URL redirect、sidebar、Website内の実装契約非公開を検査します。Workspace Docsの二文書と廃止した直接掲載routeが生成されないことも確認します。公開deploy成功はCI build成功と分けて確認し、Activity Log automationの自然実行や人工的なIssue・月次更新はこのWorkflowの検証対象にしません。CIのproduction `docusaurus serve` smoke testでは既存routeとoverview redirectのHTTP本文を確認します。

### References

- [Docusaurus docs plugin](https://docusaurus.io/docs/api/plugins/@docusaurus/plugin-content-docs)
- [Docusaurus Markdown links](https://docusaurus.io/docs/markdown-features/links)
- [dorny/paths-filter README](https://github.com/dorny/paths-filter)
- [dorny/paths-filter v4.0.3 release](https://github.com/dorny/paths-filter/releases/tag/v4.0.3)
