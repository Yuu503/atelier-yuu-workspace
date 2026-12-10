# Main Branch Change Workflow

> 作成日: 2026-12-10 JST  
> 更新日: 2026-12-11 JST
> 作成者: Codex

## Workflow図

### main変更経路の選択

```mermaid
flowchart TD
  A["mainへの変更案を受け取る"] --> B["GitHubの認証主体と変更ファイルを確認"]
  B --> C{"変更は一般文書だけか"}
  C -->|はい| D{"認証主体はYuu503か"}
  D -->|はい| E["一般文書はmainへ直接push可能"]
  D -->|いいえ| F["PRを作成"]
  C -->|いいえ| F
  F --> G["Website test・build・route smoke testを実行"]
  G --> H{"PR確認が成功したか"}
  H -->|いいえ| I["失敗を解消し再確認、または判断点を引き渡す"]
  I --> G
  H -->|はい| J["PR経由でmerge"]
  E --> K["main push後の既存deploy条件を確認"]
  J --> K
  K --> L["実施・検証結果を記録"]
```

## 適用する変更経路

このWorkflowは `main` の変更経路を定めます。例外主体はGitHubの認証主体 `Yuu503`（`yuu503`）だけです。Git commitのauthor/committer名やメールアドレスは認証主体の代わりになりません。

| 変更 | Yuu503 | その他の認証主体 |
| --- | --- | --- |
| 一般文書だけ（root `AGENTS.md`、root `README.md`、`Docs/**`） | 直接commit・push可 | PR必須 |
| Docusaurus関連（`Website/**`） | PR必須 | PR必須 |
| 実行コード、設定、依存関係、GitHub Actions（`.github/**` を含む） | PR必須 | PR必須 |
| 上記のいずれかを含む混在変更 | PR必須 | PR必須 |

変更ファイルを確認して分類します。一般文書以外を1つでも含む変更はPRにします。PRでは既存のWebsite test、build、route smoke testを通します。文書だけの変更にWebsite buildの再実行を手動要求しません（既存WorkflowがDocs変更を検出して実行する場合はその結果を確認します）。

`Website/**` はこのリポジトリのDocusaurusサイト本体と公開文書を含むため、文書ファイルであってもPR対象です。root `Docs/**` は個人Workspaceの編集文書です。

## mainの保護

- 直接pushを認めるのは認証主体 `Yuu503` の一般文書だけです。
- 変更の作成者をGitのcommit metadataから判定しません。
- 強制pushと `main` の削除は、認証主体を問わず禁止します。
- それ以外はPRを通します。Docusaurus、実行コード、Workflow、混在変更を直接pushしません。
- 例外設定を変更する必要がある場合は、個別のUser `Yuu503` だけを指定します。Repository adminなど広いroleを例外にしません。

## 2026-12-10 JST の設定監査記録

変更前にGitHub APIで確認した状態:

- Repository: `Yuu503/atelier-yuu-workspace`、公開、default branch `main`
- Ruleset `Protect main`（ID `28857977`）がActiveでdefault branchを対象
- 同Rulesetにdeletion禁止、non-fast-forward禁止、PR必須、required status checks設定あり（一覧は空、strict）
- required approving reviewsは0、bypass actorは空、現在の認証主体のbypassは`never`
- `Yuu503` のRepository permissionは`admin`
- Branch protection APIは接続アプリの権限不足で読み取れず、別途重複するbranch protectionの有無は未確認

変更前の画面記録時点では最終設定は未反映でした。以下に2026-12-11 JSTの確定状態を記録します。

## 既存自動運用

`.github/workflows/deploy.yml` はPRとmain pushで動作し、`Website/**` または `Docs/**` の変更を対象にnpm test、Docusaurus build、route smoke testを実行します。main push後は設定に応じてPagesへdeployします。`.github/workflows/activity-log-automation.yml` はActivity Log Issueを検証し、対象記録を専用branchへcommitしてPRを作成し、PR build後にauto-merge、deploy、公表ページを確認します。mainへの直接commitには依存しません。これらのWorkflowは変更せず維持します。

## 制御上の限界

両Repositoryは公開Repositoryです。GitHubの公開Repository向けbranch rulesetでは個別Userのbypassを指定できますが、branch rulesetはファイルpath別のPR必須を適用できません。Push rulesetのファイルpath制限はTeam planのprivate/internal repository向け機能であり、公開Repositoryには適用できません。そのためDocusaurus・コード・Workflow・混在変更のPR必須は、この規約に従って運用します。パス単位の直接push検知は、PR経由を誤認しない軽量な方法を確認できなかったため追加しません。既存のDocusaurus build/testは品質検証として維持します。


## 2026-12-11 JST の最終設定・検証記録

- GitHub Settings画面で従来型Branch protection rulesを確認し、既存ルールがないことを確認しました。Rulesetsとの重複・競合はありません。
- `Protect main`（Ruleset ID `28857977`）はActiveでdefault branch `main` を対象とします。PR必須とstatus checks必須設定は維持されています。bypassは個別のUser `Yuu503` のみで、モードは `Always allow` です。role、team、appなど他のbypass actorはありません。
- status checksはRuleset上で必須設定が有効です。既存設定のとおりrequired check名の一覧は空（strict）です。PR品質ゲートのWorkflowは変更しておらず、変更を含むPRはマージ前build/testを通過し、既存のmain後deployも成功しました。
- `Main Branch Safety`（Ruleset ID `29203665`）はActiveでdefault branch `main` を対象とします。bypass actorは空で、branch deletion禁止とnon-fast-forward（force push）禁止だけを適用します。したがって `Yuu503` を含む全主体に例外はありません。
- `Yuu503` の個別User bypassにより、認証主体 `Yuu503` は一般文書をmainへ直接pushできます。設定で可能なことを確認し、不要なテストcommitは行っていません。
- bypassはPR-policy全体に対するもので、GitHub設定ではファイル種別を区別しません。従ってYuu503のDocusaurus・実行コード・Workflowの直接pushを技術的に拒否する仕組みではありません。これらと混在変更は本WorkflowおよびAGENTS.mdに従って必ずPR経由で扱います。path単位の強制と検知Workflowは追加しません（合意済み）。
- 既存Workflowは変更していません。Activity Log自動更新は専用branchからPRを作成してbuild・auto-merge・deployを行うため、mainへの直接commitに依存しません。既存自動運用への変更はありません。 この監査記録をmainへ反映した際に起動した既存Workflow（run #65）も、build、検査、route smoke test、Pages deployまで成功しました。Activity Log validatorも成功しました。
