# ECC（Everything Claude Code）導入・運用ルール

このリポジトリで作業するすべてのエージェント（Claude Code、Codex など）は、以下を常に守ること。
Claude Code は `CLAUDE.md` 経由でこのファイルを読み込む。

## 1. 正規配布元（これ以外は一切使用しない）

| 項目 | 正規の値 |
|---|---|
| 正規配布元 | https://github.com/affaan-m/ECC （Git URL: `https://github.com/affaan-m/ECC.git`） |
| 開発者ID | `affaan-m`（Affaan Mustafa） |
| 正規プラグインID | `ecc@ecc`（marketplace 名 `ecc`、plugin 名 `ecc`） |

- npm パッケージ（`ecc-universal` 等）、GitHub App、ミラー、ZIP 配布など、上記 GitHub リポジトリ以外の経路では導入・更新しない。

## 2. 絶対条件

- 正規配布元は https://github.com/affaan-m/ECC のみに限定する。
- 開発者IDは affaan-m とする。
- 正規プラグインIDは ecc@ecc とする。
- 類似品、模倣品、非公式版、第三者による再配布版、フォーク版は使用しない。
- 正規配布元を確認できない場合は、インストールを中止する。
- 既存のECC関連ファイルについても、配布元と重複の有無を確認する。
- 不審なファイルが見つかった場合は、実行せずに報告する。
- 既存のスキル、プラグイン、設定を事前にバックアップする。
- 既存機能を無断で削除、上書きしない。
- 自動実行されるスクリプトやフックの安全性を確認する。
- APIの追加課金、有料サービスへの登録は禁止する。
- 既存の契約プランの範囲内で利用する。
- Claude CodeとCodexそれぞれに対応する正規のインストール方法を採用する。
- 同一環境への二重インストールは禁止する。
- インストール後は動作確認を実施する。
- 今後のアップデートも正規配布元のみに限定する。

## 3. 正規のインストール方法（各ハーネスにつき1つだけ）

インストールの前に、必ず既存の登録を確認する。`ecc@ecc` が登録済みなら再インストールしない。

```bash
claude plugin list            # Claude Code
codex plugin list --json      # Codex
```

**Claude Code**（このリポジトリではプロジェクトスコープを使う）:

```bash
claude plugin marketplace add https://github.com/affaan-m/ECC --scope project
claude plugin install ecc@ecc --scope project
```

**Codex**（Codex 0.146.0 以降のネイティブプラグイン）:

```bash
codex plugin marketplace add affaan-m/ECC
codex plugin add ecc@ecc
codex plugin list --json
```

Codex のフックは自動では信頼されない。新しいセッションで `/hooks` を開き、内容を確認してから信頼する。

**二重インストールの禁止:** 同じハーネスで次の経路を組み合わせない。

- `./install.sh`
- `npx ecc-universal ...`
- `scripts/sync-ecc-to-codex.sh`
- ルールの手動フルコピー

## 4. このリポジトリでの導入状態と安全設定

- Claude Code: `ecc@ecc` v2.2.3（`affaan-m/ECC` のコミット `4adeee6`）。スコープは project。設定は `.claude/settings.json`。
- `ECC_HOOK_PROFILE=standard`: ECC の公式既定のフックプロファイル。
  - GateGuard が、各ファイルへの初回の Edit/Write を拒否し、先に調査を求める。
  - 作業の妨げになる場合は `minimal` に変更する。フックを止める場合は `ECC_HOOKS_ENABLED=false` にする。
- `ECC_SKIP_LLM_SUMMARY=1`: フックが `claude -p` で行う自動要約を無効化している。
  - 利用枠が裏で消費されること、また API キー環境で従量課金が発生することを防ぐため。
  - 無効化を解除しない。
- continuous-learning-v2 の observer（バックグラウンドで `claude --print` を実行する）は無効のまま（`observer.enabled: false`）。有効化しない。
- Codex: クラウド実行環境には未インストール。ローカルで使う場合は、上記 3 の手順で 1 回だけ導入する。

## 5. 課金・外部サービスに関する禁止事項

- API の追加課金や有料サービスへの登録をしない。`ANTHROPIC_API_KEY` や `OPENAI_API_KEY` などの課金キーを新たに設定しない。
- 有料の外部 API やアカウント登録を前提とするスキルは、ユーザーの明示的な許可なしに使わない。
  - 例: `fal-ai-media`、`exa-search`、`x-api`、`videodb`、`ito-*`、`nasiko-control-plane`
  - 決済を伴う例: `agent-payment-x402`、`roundhouse-x402`
- ECC のオプトイン MCP サーバ（`mcp-configs/mcp-servers.json`）を無断で追加しない。

## 6. アップデート手順（正規配布元のみ）

1. マーケットプレイスの取得元が正規であることを確認する。表示が `https://github.com/affaan-m/ECC.git` 以外なら中止する。

   ```bash
   claude plugin marketplace list
   ```

2. 更新を取得し、適用する。

   ```bash
   claude plugin marketplace update ecc
   claude plugin update ecc@ecc --scope project
   ```

   Codex の場合:

   ```bash
   codex plugin marketplace upgrade ecc
   codex plugin add ecc@ecc
   ```

3. 適用前に、新しいバージョンの次の差分を確認する。新たなネットワーク通信、外部送信、`claude -p` などのモデル呼び出しが無いことを確かめる。
   - `hooks/hooks.json`
   - `scripts/hooks/`
   - `.mcp.json`
4. 適用後、`claude plugin list` で `ecc@ecc` が 1 件だけ enabled であることを確認する。

## 7. 不審なファイルを見つけた場合

ECC に関係するファイルで、配布元が `affaan-m/ECC` と確認できないもの、または内容が不審なものは、実行・読み込み・削除をしない。パスと理由をユーザーに報告する。
