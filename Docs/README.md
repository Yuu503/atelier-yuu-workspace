# Atelier Yuu 個人Docs

> 作成日: 2026-12-06 JST  
> 更新日: 2026-12-24 JST  
> 作成者: Codex  
> 更新者: Claude Code（2026-12-18、基本方針ギャップ点検の記録を追加）、Claude（2026-12-19、検討記録の方針・Workflow・テンプレートを追加）、ChatGPT（2026-12-24、品質ゲートの案内を更新）

Atelier Yuu個人の実践方法、契約依存の運用、調査知見を管理します。Websiteは公開・紹介層、個人Workspace Docsは再利用する実践方法の編集正本です。共有原則はAteliers Workspace、Hub自体の構成・実装・運用契約はHubのroot Docs、活動値・接続・絶対path・稼働状態・スケジュール値はLocalに置きます。

- [研究記録方針](policies/research-documentation-policy.md): 研究の記録（サマリと詳細）、失敗・断念の扱い、成果物の公開との分離、研究ごとのWorkflow
- [検討記録方針](policies/discussion-record-policy.md): 人と AI の議論を「実践 > 検討記録」として公開するときの引用・載せないもの・必須記載
- [検討記録テンプレート](templates/discussion-record-template.md): 検討記録の公開ページを書き始めるひな形
- [Slack通知Manual](manuals/slack-notification-operations.md): Slackを使う通知の判断、送信、失敗時の扱い
- [自律活動・振り返り分析Workflow](workflows/autonomous-activity-and-review-analysis.md): dot（サジタリウス）の既知の実践を一般化した活動方法。現在の稼働を示すものではありません。
- [個人実践・調査公開Workflow](workflows/personal-practice-and-research-publication.md): 個人環境の調査・活動から公開可能な知見を選び、根拠と限界を保って共有する方法
- [main branch change workflow](workflows/main-branch-change-workflow.md): mainへのPR経路と品質ゲート、監査記録
- [Website掲載判断Workflow](workflows/website-publication-workflow.md): 個人Workspace文書のWebsite読者価値と公開条件を判断
- [検討記録Workflow](workflows/discussion-record-workflow.md): 議論を記録にするかの判断から、確認、公開、後からの更新まで
- [AI駆動開発 基本方針ギャップ点検Workflow](workflows/ai-driven-development-gap-check-workflow.md): 基本方針の記述を守る・目指す・調べる・展望に分け、リスクに応じた深さで規約・実装・運用を確かめる点検の手順
- [Websiteカテゴリー選定Workflow](workflows/website-category-selection-workflow.md): 読者が探す目的とWebsiteの既存構成に沿って配置
- [公開Activity Log記録Manual](manuals/activity-log-operations.md): 月次Markdownを正本とする個人Websiteの公開記録
- [Activity Log更新Procedure](procedures/website-activity-log-update-procedure.md): 依頼の検証、月次正本の更新、公開確認の安全な流れ
- [AI駆動開発 基本方針ギャップ点検の記録](reports/ai-driven-development-gap-check/README.md): 基本方針に沿った取り組み・定義・公開文書の有無を確かめた実行記録（1回1ファイル）

Websiteは公開・紹介層で、Workspace Docsの正本を直接表示しません。読者に必要な補足はWebsite固有コンテンツからGitHub上の正本へ案内します。Website固有のIssue Form・登録Procedure・Validator・Handler契約は `Website/` に残し、同じ責務へ統合しません。Website固有の公開範囲、route、CI、過去の直接掲載撤回は[公開・CI設計](design/website-publication-and-ci-design.md)を参照してください。

実際のchannel ID、接続値、活動の現在状態、Scheduler値、実行pathはLocalの該当記録に限ります。ここにある方法論の文書化は、サービス接続の確認や活動の再開許可を意味しません。

