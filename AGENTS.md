# Atelier Yuu Workspace 個人活動補足

> 作成日: 2026-12-06 JST  
> 更新日: 2026-12-24 JST  
> 作成者: Codex / ChatGPT

Atelier Yuuの個人活動に限る補足です。Ateliers Workspaceが定める[共通開発規約](https://github.com/Ateliers-Dev/ateliers-workspace/blob/main/AGENTS.md)と[共通Docs](https://github.com/Ateliers-Dev/ateliers-workspace/tree/main/Docs)に従い、対象Repository固有の規約も適用します。この文書は組織共通基準を上書きしません。共有基準の編集正本はAteliers WorkspaceのDocsです。

## 個人所有の範囲

- 個人が選んだ実行環境、サービス契約、接続、活動状態に依存する実践方法は個人WorkspaceまたはLocalで管理します。
- 共有可能に整理した原則は、サービス名が例として現れるだけでなく、特定の環境・契約を必須とするかを確認した上で帰属を判断します。
- Ateliers共通のレビュー基準、レビュー改善方針、Non-Block評価Workflow/モデル、Review Analysis原則はAteliersが所有します。Hubで発生したことを理由に個人用adapterへ移しません。
- OpenAI Dotsの自律活動主体 dot（サジタリウス）など、特定サービスを選んだレビュー分析・自律活動方法やSlack通知の運用方法は個人所有になり得ます。主体名とサービス名・通知経路は区別します。活動定義、接続値、channel ID、実行状態はLocalに置きます。方法を文書化しただけで、接続や活動が稼働中とは扱いません。
- AIコンプライアンス教育の調査根拠は共有Docs、実施計画はLocal/Docs/Plans、開始経緯はLocal/Reports、公開紹介はAteliers Websiteの責務です。Websiteの編集・公開やIssue Form、workflow、Activity Log automationの変更は、対象Repositoryの規約と活動の権限・確認条件に従います。

## 個人活動の入口

- 個人実践・調査・公開の流れは[個人実践・調査公開Workflow](Docs/workflows/personal-practice-and-research-publication.md)、自律活動と振り返り分析は[自律活動・振り返り分析Workflow](Docs/workflows/autonomous-activity-and-review-analysis.md)を参照します。
- Slackを使う通知方法は[Slack通知Manual](Docs/manuals/slack-notification-operations.md)を参照します。実際の接続先・通知設定・活動状態はLocalの記録から確認します。
- Website Activity Logの更新は[更新Procedure](Docs/procedures/website-activity-log-update-procedure.md)を入口に、[公開記録Manual](Docs/manuals/activity-log-operations.md)、[Website固有の登録Procedure](Website/docs/procedures/activity-log-issue-registration.md)、リンク先のIssue Formを確認します。Websiteの実装・公開条件は[Website AGENTS.md](Website/AGENTS.md)にも従います。

個人固有の契約・接続・秘密値を共有Docsや組織規約に記載しません。

## mainへの変更経路

本Repositoryのmain変更は[Main Branch Change Workflow](Docs/workflows/main-branch-change-workflow.md)に従い、認証主体を問わずPRで行います。原則はCI・独立レビューと共通品質ゲートの成功です。限定した点検報告の新規追加および既存の専用Activity Log自動化は、同Workflowの軽量・自動経路を使えます。条件を満たすPRは合意された権限内でマージできます。mainへの直接push、強制push、main削除は禁止します。この規約は他Repositoryへ自動適用しません。

