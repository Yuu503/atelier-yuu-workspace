# Website公開・CI設計

> 作成日: 2026-12-06 JST  
> 更新日: 2026-12-24 JST
> 作成者: Codex / ChatGPT

## 所有と公開範囲

個人の実践方法の編集正本はAtelier Yuu Workspace `Docs/`、Website固有の自己紹介・公開説明・研究索引・Activity Log月次記録・法務・サイト実装契約は `Website/` です。ブランドカラーとテーマの技術参照は `Website/docs/design/brand-colors.md` に置きます。Websiteが公開することと、Gitに存在することは別々に判断します。

2026-12-08にWorkspace Docsの直接掲載を撤回しました。現在はWebsite-owned `content/` のみをDocusaurus Docs pluginでroute化し、`../Docs/` は生成対象にしません。過去の検証ではDocusaurus 3.10.2のmulti-instance構成で外部Docs buildと専用routeを実現できましたが、正本にslugやWebsiteへの戻りリンクを持たせ、sidebarとredirectを複数に保つ構造が生じました。これは過去の実現可能性の記録であり現行構成ではありません。

| source path | 正本と責務 | 公開route |
| --- | --- | --- |
| `Website/content/about/**`、`practice/**`、`research/**`、`website/**`、`legal/**` | Website固有の紹介・公開説明・記事 | 既存 `/docs/...` routeをslugで維持 |
| `Website/content/activity-log/YYYY/YYYY-MM.md` | 月次の公開活動記録原本 | `/docs/activity-log/YYYY/YYYY-MM` |
| `Website/docs/design/brand-colors.md` | ブランドカラーとテーマCSSの内部参照 | Docusaurus生成対象外 |
| `Docs/workflows/personal-practice-and-research-publication.md` | 個人の調査・実践・共有方法 | Websiteでは直接掲載しない。Practice概要からGitHub上の正本へ案内 |
| `Docs/manuals/activity-log-operations.md` | 公開Activity Logの記録原則とWebsite/Hub境界 | Websiteでは直接掲載しない。Activity Log概要と事例からGitHub上の正本へ案内 |
| `Website/docs/**` とそれ以外の `Docs/**` | Website実装契約・非掲載Workspace文書 | Docusaurus生成対象外 |

Practice・Activity Logページは読者向けの案内と公開記録の役割を保ちます。必要なWorkflow・記録ManualはWebsite本文からGitHub上の正本へ外部リンクし、Workspace Docsの独立サイドバーや正本からWebsiteへ戻るリンクは設けません。Activity Logの最新月探索はWebsite実行ディレクトリから `content/activity-log/` を読み続け、月次原本、Recent Activity、過去blog URL redirect、日付anchorを維持します。Issue Form・登録Procedure・Validator/HandlerはWebsite固有の実装契約としてWebsite側に保持します。

Website contentには従来routeを保つslugを使用します。Workspace Docsの正本にはDocusaurus routeのためのslugを置きません。旧 `/docs/activity-log/operations` はActivity Log概要へ、旧 `/docs/methodology/practice-and-research` はMethodology概要へ転送します。旧 `/workspace-docs/...` canonical routeは意図的に廃止し、復帰用redirectを設けません。`Website/AGENTS.md` から登録Procedureへの既存入口は変えません。

## CI変更検出と実行条件

`.github/workflows/deploy.yml` はmainを対象とするPR、main push、workflow_dispatchで起動します。PRでは全件に共通の `quality-gate` を返し、[Main Branch Change Workflow](../workflows/main-branch-change-workflow.md) に定義された経路を適用します。

- 通常・Activity Log PRでは従来のnpm test、build、route smoke test、build artifactを実行します。Activity Logの自動化が参照するworkflowファイルと `build` jobを維持します。
- 軽量PRは新規の点検報告1件のみを対象として、base版の分類と報告構造検査を実行します。Docusaurus生成対象外であるためWebsite build・deployを行いません。
- PRではGitHubのmerge結果とbase SHAを比較します。main pushではbefore SHAとcheckout SHAを比較し、厳密な軽量条件を満たす場合だけ従来のWebsite buildを省略します。その他のmain pushは従来の `dorny/paths-filter` による対象判定を維持します。workflow_dispatchは全検証を実行します。
- 分類・検査が失敗すればbuild jobは失敗します。PRの `quality-gate` はbuild成功と経路・検証条件の一致を要求します。
- checkoutは履歴全体を取得し、認証情報を永続化しません。既存Actionsの完全SHA固定、最小権限、Pages environment、deploy concurrencyを維持します。Pages artifactはWebsite対象変更のmain pushかつ `PAGES_DEPLOY_ENABLED=true` のときのみ作成し、同じ条件でdeployします。PRはdeploy対象外です。

```mermaid
flowchart TD
  E[PR / main push / workflow_dispatch] --> C[checkout / route classification]
  C -->|light| L[report validation]
  C -->|PR normal or activity| N[npm test / build / smoke]
  C -->|push normal| F{Website paths changed?}
  C -->|workflow_dispatch| N
  F -->|yes| N
  F -->|no| S[build success]
  L --> S
  N --> A[build artifact]
  A --> S
  S -->|PR| G[quality-gate]
  A --> P{main push and Pages enabled?}
  P -->|yes| D[Pages artifact and deploy]
  P -->|no| X[deploy skip]
```


## 検証契約

`Website/scripts/verify-content-build.mjs` はWebsite固有の公開route、Activity Log月次route・anchor、Recent Activity順序、旧URL redirect、sidebar、Website内の実装契約非公開を検査します。Workspace Docsの二文書と廃止した直接掲載routeが生成されないことも確認します。公開deploy成功はCI build成功と分けて確認し、Activity Log automationの自然実行や人工的なIssue・月次更新はこのWorkflowの検証対象にしません。CIのproduction `docusaurus serve` smoke testでは既存routeとoverview redirectのHTTP本文を確認します。

### References

- [Docusaurus docs plugin](https://docusaurus.io/docs/api/plugins/@docusaurus/plugin-content-docs)
- [Docusaurus Markdown links](https://docusaurus.io/docs/markdown-features/links)
- [dorny/paths-filter README](https://github.com/dorny/paths-filter)
- [dorny/paths-filter v4.0.3 release](https://github.com/dorny/paths-filter/releases/tag/v4.0.3)

