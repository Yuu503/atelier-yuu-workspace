# 開発・運用ドキュメント

> 作成日: 2026-11-30
> 更新日: 2026-12-06
> 作成者: Codex

`docs/` は、公開サイトのソースである `content/` と分けて管理する開発・運用文書のルートです。Docusaurusのページ生成対象ではありません。このリポジトリは公開されているため、ここにも機密情報、認証情報、個人として公開できない情報を置きません。

分類に迷ったら、文書が答える問いで保存先を決めます。

- `policies/`: 何を守るか。方針・規約・判断基準。
- `design/`: 仕組みがどう構成されるか。設計・アーキテクチャ・実装仕様。
- `procedures/`: 人間またはAIが何をどの順序で行うか。再現可能な実行手順。
- `reports/`: 何を調査・検証し、何が分かったか。必要な報告文書が生じた段階でフォルダーを作成します。

各文書は主目的に合う1分類へ配置し、他の分類からはリンクしてください。手順を実行するときは、該当する `procedures/` の文書から開始します。Activity Log登録手順の固定パスは [`procedures/activity-log-issue-registration.md`](procedures/activity-log-issue-registration.md)、公開記録方法論の正本は [`../../Docs/manuals/activity-log-operations.md`](../../Docs/manuals/activity-log-operations.md) です。

分類フォルダーの目的、格納すべき文書・避ける文書、利用方法は各フォルダーのREADMEに記載します。索引は [INDEX.md](INDEX.md) を参照してください。個別文書の追加・移動・改名・削除時は、索引と相対リンク、コード・設定・テスト・Issue Forms・Actions・公開コンテンツ内のGitHubリンクを確認して更新します。過去の報告・ログ・証跡は歴史記録として書き換えません。
