# 開発・運用文書索引

> 作成日: 2026-11-30
> 更新日: 2026-11-30
> 作成者: Codex

この索引は、`docs/` にある開発・運用文書を分類別に探すための一覧です。配置基準と利用方法は [`README.md`](README.md) を参照してください。

## Policies（方針・規約）

- [policies/README.md](policies/README.md): 方針・規約・判断基準の保存先。
- [Activity Log の記録・更新規約](policies/activity-log-guidelines.md): 所属・リポジトリ公開範囲に応じた記録可否、除外条件、文章品質、データ形式と更新ルール。

## Design（設計・実装仕様）

- [design/README.md](design/README.md): 設計・アーキテクチャ・実装契約の保存先。
- [Activity Log Issue Validator](design/activity-log-issue-validator.md): Issue入力、認可、状態判定、検証結果の契約。
- [Activity Log Task Handler](design/activity-log-task-handler.md): 検証済みタスクの月次記録への反映、競合・再実行の契約。

## Procedures（実行手順）

- [procedures/README.md](procedures/README.md): 人間・AI向けの再現可能な実行手順と入口。
- [Activity Log 更新依頼 Issue の登録手順](procedures/activity-log-issue-registration.md): 情報源・公開範囲の判定、調査・選別・生成・品質確認、Issue登録と再取得確認。将来の定期タスクもこのファイルを参照します。
