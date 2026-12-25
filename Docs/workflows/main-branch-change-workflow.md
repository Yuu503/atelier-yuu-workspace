# Main Branch Change Workflow

> 作成日: 2026-12-10 JST  
> 更新日: 2026-12-25 JST
> 作成者: Codex / ChatGPT

## Workflow図

```mermaid
flowchart TD
  A["mainへの変更案・公開適合性の確認"] --> B["専用branchからPRを作成"]
  B --> C{"限定された変更経路に該当するか"}
  C -->|点検報告1件の追加| L["軽量検査"]
  C -->|認証済みActivity Log自動化| I["既存の自動検証"]
  C -->|その他・判断不能| N["通常CIと独立レビュー"]
  L --> G{"共通ゲート・適用される品質条件を満たすか"}
  I --> G
  N --> G
  G -->|いいえ| F["修正または停止して引き継ぐ"]
  F --> B
  G -->|はい| M["PRをmerge"]
  M --> P["必要な公開確認・活動記録"]
```

## 適用範囲と目的

このWorkflowは `Yuu503/atelier-yuu-workspace` の `main` への変更に限って適用します。別Repository、サンプル、PoC、MVP、製品に一律適用する規約ではありません。品質保証水準は活動環境、成果物の種類・提供段階、公開範囲、影響・回復コスト、法令・契約上の要件と検証費用を踏まえて設計します。

PRは、main反映前の差分確認、必要な検証とレビュー、変更の受入判断を結び付ける手段です。PRの存在そのものを品質保証としません。個人運用では品質上の価値に見合わない検証や手動レビューを増やさず、影響の小さい定型の報告を軽量化します。

## mainへの変更経路

すべての変更を専用branchからPR経由で反映します。人間・AI・自動化を同じ基本条件で扱い、認証の共有を理由に条件を免除しません。GitHub上の認証主体とcommit authorは別です。

| 経路 | 適用条件 | マージ前の条件 |
| --- | --- | --- |
| 軽量 | `Docs/reports/ai-driven-development-gap-check/YYYY-MM-DD-<slug>.md` の新規追加1件のみ、通常の非実行Markdown（100644） | 報告の構造・メタデータ・ID・集計の検査と公開可否の自己確認、共通ゲート成功。独立レビューは不要 |
| Activity Log | 既存の専用GitHub Appの認証済みPR、対象月の月次ファイル1件（新年の初回追加では同年のカテゴリ設定の新規追加を含めて可）だけ | 既存のIssue検証・内容照合・CIと共通ゲート成功。独立レビューは不要 |
| 通常 | その他すべて。複数変更、既存報告の編集、判別不能、公開文書・コード・設定・規約を含む変更 | CIのtest・build・route smoke testと独立レビュー、共通ゲート成功。Blockを解消し、適用される受入条件を満たす |
| 通常（高リスク） | Workflow、CI、セキュリティ、認証・権限、AGENTS.mdやポリシー等の変更 | 通常条件に加え、影響・復旧手段・制御の正常系と異常系を必要な深さで検証。恒久的にマージ不能とはしない |

Activity Log例外は専用自動化が自身の検証・マージを行う場合だけ適用します。他の主体がPRを変更または手動マージする場合は通常条件を適用します。Activity Logはマージ後に既存のdeployと公開確認を行います。軽量条件に該当しないものは通常経路とし、構造検査に失敗した報告は修正するまでマージしません。軽量検査は機密情報の不存在、文章品質、点検結果の真偽を保証しません。公開Repositoryへのpush前に公開可能性を確認します。

独立レビューの対象版・結果はPR又は参照可能な記録で確認します。形式的なPR承認数だけでレビューの独立性を保証できないため、GitHubのrequired approving reviewsは0とし、通常経路の独立レビューは運用規約として扱います。適用される品質条件が満たされ、合意された権限内であれば人間・AIがマージできます。判断を要するリスクや未解決Blockがある場合は止めます。

## 技術的な保護と制御上の限界

- `Protect main`（ID 28857977）にPR必須、GitHub Actionsの `quality-gate` 必須、最新baseとの整合性（strict）、bypassなしを設定します。設定切替は新CIの正常な実行確認後に行い、設定の実測結果を活動記録に残します。
- `Main Branch Safety`（ID 29203665）の削除・force push禁止は維持します。
- 共通CIは `.github/workflows/deploy.yml` の `quality-gate`。通常・Activity Logは既存Website test/build/smoke、軽量は必要な最小限の検査を実行し、失敗・キャンセル・未判別のbuildを通過扱いにしません。
- 軽量経路の分類と検査は可能な限りbase版のスクリプトで行います。初回導入のbaseに分類スクリプトがない場合は通常経路とします。
- 共有認証では独立したレビュー担当の身元を技術的には保証できず、管理者による設定変更やPR内でのCI定義の改変にも限界があります。限定された個人運用の残余リスクとして扱い、必要が増した段階で認証の分離や強制機構を再検討します。Hooksはローカル補助に過ぎず、今回は必須化しません。
- Activity Log自動化の既存Workflowとbuild job名・公開条件は維持します。通常PRのCIが成功しても、独立レビューの代替にはなりません。

## 2026-12-24 JST 隔離PoCの設定・検証記録

本番mainではなく `work/64-gate-poc-base-20261221` のみに適用したRuleset 30428903（bypassなし、PR必須、strict、`phase3-poc-quality-gate` 必須）で確認しました。認証主体の直接pushはHTTP 409で拒否され、通常失敗PR #85と軽量失敗PR #87のマージはHTTP 405で拒否されました。通常成功PR #88はCI成功、軽量成功PR #104はCI成功後に隔離baseへのマージに成功しました。正常な通常PRの本番マージと既存Activity Logの運用確認は別の確認項目です。

## 2026-12-24 JST 本番切替の設定監査記録

- [PR #105](https://github.com/Yuu503/atelier-yuu-workspace/pull/105) は独立レビュー最終Blockなし、[PR CI](https://github.com/Yuu503/atelier-yuu-workspace/actions/runs/51604110124) が build・quality-gate 成功。main `499e11d967f32c50812a829c8dcd6c2a005eade5` に反映し、[push CI](https://github.com/Yuu503/atelier-yuu-workspace/actions/runs/51604496639) のbuild・Pages deploy成功と公開第4章の追記を確認しました。非PRイベントのスキップされたチェック名はPR必須チェック名とは異なります。
- その後、Settingsで `Protect main`（28857977）を変更・保存し、再度開いてActive・default/main対象・bypass空・PR必須・承認数0・strict・GitHub Actionsの `quality-gate` 必須を確認しました。
- `Main Branch Safety`（29203665）は変更していません。Active、bypass空、削除とforce push禁止が維持されました。
- 隔離試験専用Ruleset（30428903）は試験終了後にDisabledへ切り替え、試験資産・証跡は保持しました。
- 実運用のActivity Logと点検報告の受入確認は未実施です。自然な次回活動で確認し、Issue #64で結果を追跡します。試験目的で架空の活動記録をmainに追加しません。

### 2026-12-25 JST 自動運用の受入確認

- [Activity Log PR #108](https://github.com/Yuu503/atelier-yuu-workspace/pull/108) が専用GitHub Appの認証主体で作成され、本番Ruleset切替後にマージされました。[PR CI](https://github.com/Yuu503/atelier-yuu-workspace/actions/runs/51625788244) のbuildとquality-gate、[push CI](https://github.com/Yuu503/atelier-yuu-workspace/actions/runs/51626010529) のbuildとdeployは成功しました。[12月24日の公開記録](https://atelier-yuu.dev/docs/activity-log/2026/2026-12#2026-12-24) はHTTP 200で、対象日の記録が生成HTMLに含まれることを確認しました。
- 実際の週1点検報告による軽量経路の受入確認は引き続き未実施です。点検実行環境の書き込み権限と実行指示の更新は別々に確認します。

### 切替障害時の回復

本番の全PRが誤って停止するなどの障害が確認された場合、利用者または承認された正当な設定変更権限を持つ主体が原因を確認します。必要に応じて `Protect main` の今回の変更（必須チェック一覧への `quality-gate` 追加と個別User Yuu503のAlways allow削除）を切替前の状態に戻します。PR必須・strictおよび `Main Branch Safety` を維持し、通常の運用規約の迂回を許容しません。復元・再設定の経緯と影響を記録し、停止したActivity Log等の再処理・公開結果を確認します。障害回復は恒久的なbypass許可とは区別します。

## 過去の設定監査記録（旧運用）

以下の2026-12-10/11の記録は当時の設定を示します。現在の方針・実行条件としては使用しません。


## 2026-12-10 JST の設定監査記録

変更前にGitHub APIで確認した状態:

- Repository: `Yuu503/atelier-yuu-workspace`、公開、default branch `main`
- Ruleset `Protect main`（ID `28857977`）がActiveでdefault branchを対象
- 同Rulesetにdeletion禁止、non-fast-forward禁止、PR必須、required status checks設定あり（一覧は空、strict）
- required approving reviewsは0、bypass actorは空、現在の認証主体のbypassは`never`
- `Yuu503` のRepository permissionは`admin`
- Branch protection APIは接続アプリの権限不足で読み取れず、別途重複するbranch protectionの有無は未確認

変更前の画面記録時点では最終設定は未反映でした。以下に2026-12-11 JSTの確定状態を記録します。

## 2026-12-11 JST の最終設定・検証記録

- GitHub Settings画面で従来型Branch protection rulesを確認し、既存ルールがないことを確認しました。Rulesetsとの重複・競合はありません。
- `Protect main`（Ruleset ID `28857977`）はActiveでdefault branch `main` を対象とします。PR必須とstatus checks必須設定は維持されています。bypassは個別のUser `Yuu503` のみで、モードは `Always allow` です。role、team、appなど他のbypass actorはありません。
- status checksはRuleset上で必須設定が有効です。既存設定のとおりrequired check名の一覧は空（strict）です。PR品質ゲートのWorkflowは変更しておらず、変更を含むPRはマージ前build/testを通過し、既存のmain後deployも成功しました。
- `Main Branch Safety`（Ruleset ID `29203665`）はActiveでdefault branch `main` を対象とします。bypass actorは空で、branch deletion禁止とnon-fast-forward（force push）禁止だけを適用します。したがって `Yuu503` を含む全主体に例外はありません。
- `Yuu503` の個別User bypassにより、認証主体 `Yuu503` は一般文書をmainへ直接pushできます。設定で可能なことを確認し、不要なテストcommitは行っていません。
- bypassはPR-policy全体に対するもので、GitHub設定ではファイル種別を区別しません。従ってYuu503のDocusaurus・実行コード・Workflowの直接pushを技術的に拒否する仕組みではありません。これらと混在変更は本WorkflowおよびAGENTS.mdに従って必ずPR経由で扱います。path単位の強制と検知Workflowは追加しません（合意済み）。
- 既存Workflowは変更していません。Activity Log自動更新は専用branchからPRを作成してbuild・auto-merge・deployを行うため、mainへの直接commitに依存しません。既存自動運用への変更はありません。 この監査記録をmainへ反映した際に起動した既存Workflow（run #65）も、build、検査、route smoke test、Pages deployまで成功しました。Activity Log validatorも成功しました。

