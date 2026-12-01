[English](../en/quartz.md) | **日本語**

# Quartz

Obsidian から [Quartz](https://quartz.jzhao.xyz/) サイトを公開します。1 つのコマンドで、ローカルの Quartz リポジトリで `pnpm exec quartz sync` を実行し、サイトを開きます。

[← ドキュメント索引に戻る](README.md)

## 要件

- `pnpm exec quartz sync` でデプロイできるよう設定済みの、Quartz のローカルクローン。
- ログインシェルで `pnpm` が使えるよう、Node.js と pnpm。
- `https://<user>.github.io` の GitHub Pages **ユーザーサイト**。表示用のコマンドは、GitHub のユーザー名からこの URL を組み立てます。

## クイックセットアップ

1. Quartz の[ドキュメント](https://quartz.jzhao.xyz/)に従って Quartz をセットアップし、ターミナルで `pnpm exec quartz sync` が動くことを確認します。
2. **Settings → Crystal → Quartz** で次の項目を設定します。
   - **Quartz repository path**（絶対パス）
   - **Site name**
   - **GitHub user name**
3. コマンド名にサイト名が表示されるよう、Obsidian を再起動します。
4. **Quartz: Sync and open Quartz site (…)** を実行します。

## コマンド

| コマンド | 動作 |
|---|---|
| `Quartz: Sync Quartz` | `cd "<Quartz path>" && pnpm exec quartz sync` を実行します。 |
| `Quartz: Open Quartz site (<site name>)` | ブラウザーで `https://<user>.github.io` を開きます。 |
| `Quartz: Sync and open Quartz site (<site name>)` | 同期したあと、サイトとリポジトリの GitHub Actions のページを開きます。 |

## 設定

**Settings → Crystal → Quartz**

| 設定 | デフォルト | 説明 |
|---|---|---|
| **Quartz repository path** | （空） | Quartz リポジトリの絶対パス。 |
| **Site name** | （空） | コマンド名に表示されます。変更したら Obsidian を再起動してください。 |
| **GitHub user name** | （空） | `https://<user>.github.io` と Actions の URL を組み立てるのに使われます。 |

## 使用例

```mermaid
flowchart LR
  A["Quartz: Sync and open Quartz site"] --> B["pnpm exec quartz sync (in your Quartz repo)"]
  B --> C[GitHub]
  C --> D[GitHub Actions build]
  D --> E["https://&lt;user&gt;.github.io"]
```

## 注意とトラブルシューティング

- **設定が空だとコマンドは中止されます。**
  - **Quartz repository path** が空だと、同期系のコマンドは "Quartz path is not set"（Quartz のパスが設定されていません）と表示して何もしません。
  - **GitHub user name** が空だと、開く系のコマンドは "GitHub user name is not set"（GitHub ユーザー名が設定されていません）と表示して何もしません。**Quartz: Sync and open Quartz site** は同期の前に両方を確認します。
- **同期に失敗したとき**:
  - `pnpm exec quartz sync` がエラーで終了すると、"Quartz sync failed (exit code …)"（Quartz の同期に失敗しました）と表示され、ページは開きません。
  - 出力は開発者コンソールに書き出されます。ターミナルで同期を実行してエラーを確認することもできます。
  - 同期の成功はプッシュが成功したことだけを意味します。サイトのビルドが通ったかは GitHub Actions のページで確認してください。
- **プロジェクトページと独自ドメイン**（`<user>.github.io` 以外）には、表示用のコマンドは対応していません。
- **コマンド名に `()` と表示される**: **Site name** を設定し、Obsidian を再起動してください。
