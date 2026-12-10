# Activity Log Issue Validator

> 作成日: 2026-11-29
> 更新日: 2026-12-10
> 作成者: Codex

この文書は、Activity Log 更新依頼を実行側へ渡す前に検証する、AIを使わない決定的な処理の契約を定めます。入力契約の正本は[Activity Log 更新依頼 Issue の登録仕様](../procedures/activity-log-issue-registration.md)、月次記録の正本は `content/activity-log/YYYY/YYYY-MM.md` です。

## 責務と境界

Validator は GitHub Issue の未信頼データを受け取り、対象外・拒否・外部状態の取得不能・検証成功を区別します。検証成功時だけ、日付、記録情報源、依頼種別、箇条書きの活動記録と根拠情報源、Issue 番号、GitHub 投稿者ログインを構造化タスクとして返します。失敗時は安定した機械判定用コードと説明を返します。

処理は次の段階に分けています。

1. **分類**: タイトル接頭辞が `Activity Log 更新依頼 - ` でなければ `out_of_scope`。
2. **認可**: GitHub API 等が返す信頼済み `issue.user.login` と、呼び出し元が信頼済み設定から渡す `allowedAuthorLogins` を照合。
3. **メタデータ検証**: Issue Form YAML が正本とする Type の既定値 `Operation` と必須ラベルを、Issue の `type.name` と `labels[].name` から確認。Type は分類用の任意・推奨情報で、信頼できる `type: null` は許可し、明示的な別 Type は拒否。
4. **構文検証**: Issue Form YAML の `label` から生成される見出し、登録仕様の値、日付、公開可否申告、箇条書きを検証。
5. **状態検証**: open・closed を含む完全な Issue 一覧と対象日・情報源を含む月次正本を照合。

入力欄・見出し・タイトル接頭辞・Issue Type の既定値・必須ラベルの正本は [Issue Form YAML](../../../.github/ISSUE_TEMPLATE/activity-log.yml) です。フォームでは Type `Operation` を既定設定しますが、フォームを使わない登録クライアントでの必須実行条件ではありません。自動テストで YAML の型・フォームスキーマと Validator の契約を照合します。フォーム回答の各入力欄はラベルを `###` 見出しとして Issue 本文に出力します。本文中の投稿者申告は認可に使いません。Issue の値をコマンド、プロンプト、ファイルパスとして実行・解釈しません。成功時の活動記録と情報源も未信頼テキストのままです。公開可否チェックは投稿者の申告書式を確認するだけで、内容の機密性や事実性を保証しません。

本文の `情報源` 欄には月次記録に使うAI・エージェント名を指定します。情報源名は40文字以内の文字・数字・空白・ピリオド・ハイフン・アンダースコアに限定し、月次Markdownの見出しへ安全に出力します。旧Issueで欄がない場合はChatGPTとして解釈します。本文の日付欄は見出し `対象日（JST）` の下に、標準形式 `YYYY-MM-DD` で記載します。後方互換のため完全一致する旧形式 `YYYY-MM-DD（JST）` も受け入れ、どちらも内部では同じ `YYYY-MM-DD` に正規化します。実在日付、タイトルとの一致、厳密な書式は両形式で引き続き検証し、スラッシュ区切りや存在しない日付などは拒否します。

`type` プロパティが存在し、値が信頼できる `null` の場合は Type 未設定として許可します。プロパティ欠落、応答の取得不能、形式不正は未設定と同一視せず `unavailable` にします。設定済みの Type は `Operation` のみ許可し、`Bug`、`Feature` など別の値は `rejected` にします。Type を省略しても認可、必須ラベル、タイトル・本文、Issue 一覧、月次記録の状態検証はすべて必要です。

## 入出力

Node.js 20 以降で `scripts/activity-log-issue-validator.mjs` を直接 import し、次の関数を利用できます。

```js
validateActivityLogIssue(issue, {
  allowedAuthorLogins: ['Yuu503'], // 信頼済み設定から渡す
  state: {
    issuesComplete: true, // open・closed の全ページを取得できた場合のみ true
    issues: [],           // 番号・タイトル・本文・状態を含む Issue データ
    monthRecord: {status: 'present', dateExists: true, sourceExists: false}, // 対象日はあるがこの情報源は未記録
  },
});
```

結果の `status` は `valid`、`out_of_scope`、`rejected`、`unavailable` のいずれかです。`reason.code` はプログラムが分岐できる安定コードです。`valid` の場合だけ `task` を利用します。認可設定、Type 情報、必須ラベル、Issue 一覧の完全性、月次正本の状態を取得できない場合、成功にしません。

必須ラベルのプロパティ自体がなければメタデータ取得不能として `unavailable`、必須ラベルが欠落していれば `rejected` です。Type プロパティがない場合、Type を含む応答を取得できなかった場合、または形式が想定外の場合も `unavailable` とします。`type: null` は信頼できる情報で未設定と判明した状態として許可し、`Operation` 以外の値は `rejected` です。ラベルは処理対象の分類にのみ使用し、認可には使いません。認可は引き続き `issue.user.login` と信頼済み許可リストで別に判定します。

低レベルの `authorizeActivityLogIssue`、`validateActivityLogIssueInput`、`validateActivityLogIssueState` も個別テスト用に公開しています。これらの個別関数を実運用でつなぐ場合は、最終段階まで全て成功したことを確認してください。

月次状態は月次ファイルの取得状態、対象日見出し、対象情報源の記録有無を区別して渡します。

| `monthRecord` | 意味 |
| --- | --- |
| `{status: 'present', dateExists, sourceExists}` | 月次ファイル本文を取得し、対象日と情報源の記録を確認した |
| `{status: 'absent', dateExists: false, sourceExists: false}` | 404後に同一revisionの親一覧を完全に確認し、対象ファイルがないと確定した |
| `{status: 'unavailable'}`、欠落、不正形式 | ファイルまたは不存在を確認できない。`unavailable` とする |

状態取得層は `absent` を設定する前に親ディレクトリの完全性を確認します。年ディレクトリが404の場合は `content/activity-log/` の完全な一覧で対象年がないことを確かめます。認証・権限・通信障害、一覧のページング・上限・切り詰め、一覧に存在するファイルの本文取得不能、基底ディレクトリの欠落は `absent` ではありません。

## 状態条件と重複

- 同じ日付・同じ情報源の別Issueは、状態（open/closed）を問わず重複として拒否します。情報源欄のない旧IssueはChatGPTとして比較します。異なる情報源間の内容重複は許容します。
- `新規追加` は `sourceExists: false` の場合だけ通します。同じ日付に別情報源の記録がある場合は通します。
- `既存日の訂正` は `sourceExists: true` の場合だけ通します。情報源見出しのない旧月次記録はChatGPTとして扱います。
- Issue一覧の全ページ取得に失敗した場合、または月次正本の読み取り結果が欠けた場合は `unavailable` とします。

状態検証の呼び出し元は、Issue の検索結果だけでなく登録仕様が求める本文の日付照合もできるだけ漏れなく行う必要があります。検索 API の結果が全件であると証明できない場合は `issuesComplete: false` を渡します。

## 未確定の判断と提案

登録仕様は許可投稿者の範囲を決めていません。Issue #18 の信頼済み GitHub メタデータで確認できる作成者は `Yuu503` ですが、それだけで将来の全投稿者を認可する規則とはみなしません。この Validator は許可ログインのリストを明示必須にし、空の設定を `unavailable` とします。将来の実行基盤は保護された設定値等の信頼できる供給元を定めてください。本文・Issue ラベル・タイトルから許可者一覧を推定しません。

訂正時の「根拠のある訂正内容」の意味、必須の訂正根拠フィールド、月次記録との変更差分は登録仕様に機械判定可能な形で定義されていません。現実装は対象日の既存記録と通常の必須項目がそろうことだけを確認します。これは訂正内容の正当性を保証しません。訂正専用フィールドや根拠基準を追加する場合は、登録仕様・フォームと合わせて先に決定してください。

Issue #10・#11 の技術検証と旧形式の #12・#13 は登録仕様の Activity Log 更新依頼ではないため、タイトル接頭辞によって `out_of_scope` になります。Issue #18 は旧 Markdown 見出しと Type なし・ラベルなしの履歴であり、Issue Form から作成する現行契約には適合しません。テストは Issue Form が生成する見出しに合わせた独立 fixture で新契約を検証します。Issue #18 と旧 Issue #10〜#13 は今回変更しません。必要であれば Handler 検証前に別途移行してください。

## Handler との境界

Validator 成功は実行権限や更新完了を意味しません。呼び出し元は [`Activity Log Task Handler`](./activity-log-task-handler.md) を使う場合、書込直前に投稿者・Issue 内容・外部状態を再取得し、Validator の `valid` 結果を渡します。ローカル排他、再検証、競合検出、冪等性の実装詳細は Handler 文書を参照してください。GitHub Actions workflow の concurrency group は同じ workflow 内の実行を直列化しますが、別の workflow や外部プロセスとの競合を制御するものではありません。Issue・月次記録・許可設定の状態を長期間キャッシュして実行してはいけません。

## 開発時の確認

```bash
npm test
```

テストは Node.js 標準の `node:test` を使い、外部サービスへアクセスしません。GitHub Actions では既存の pull request 向けビルドにテストを加えます。Issue を起点とする workflow や公開・更新処理は起動しません。
