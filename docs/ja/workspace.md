[English](../en/workspace.md) | **日本語**

# ワークスペース

Obsidian のウィンドウそのものに関するツールです。切り替え可能な半透明ウィンドウ、ペイン間やサイドバーへ移動できるフォーカスコマンド、ウィンドウが狭いときに隠れるサイドバー、並べ替えや非表示ができるステータスバーを提供します。

[← ドキュメント索引に戻る](README.md)

## 要件

- デスクトップ版 Obsidian。ウィンドウの不透明度はデスクトップのウィンドウ API を使い、サイドバーの自動非表示もデスクトップでだけ動きます。

## クイックセットアップ

1. **Settings → Crystal → General** で **Window opacity** を設定します（例: 0.9）。
2. **Workspace: Toggle window opacity**、**Workspace: Focus left pane**、**Workspace: Focus right pane** にホットキーを割り当てます。
3. 任意: **Settings → Crystal → General → Hide sidebars when narrow** で **Hide left sidebar** や **Hide right sidebar** をオンにします。[Hide Sidebars on Window Resize](https://github.com/NomarCub/obsidian-hide-sidebars-when-narrow) プラグインを使っている場合は、動作がぶつからないよう先にそれを無効にしてください。
4. 任意: **Settings → Crystal → Status bar** でステータスバーを整えます。

## コマンド

| コマンド | 動作 |
|---|---|
| `Workspace: Toggle window opacity` | 完全な不透明（1.0）と、最後に使った半透明の値（初回は 0.9）を切り替えます。 |
| `Workspace: Focus left pane` | 左のペインにフォーカスを移します。メインエリアの端では、そのまま左サイドバーに移ります。右サイドバーからはメインエリアに戻ります。 |
| `Workspace: Focus right pane` | 同じ動作を右方向に行います。 |
| `Workspace: Open home page` | **Home page** に設定したノートを現在のタブで開きます（Vim リーダーでは `Space h`）。 |

## 設定

**Settings → Crystal → General**

| 設定 | デフォルト | 説明 |
|---|---|---|
| **Home page** | （空） | **Workspace: Open home page** で開くノート。`Home` のようなノート名（リンクと同じ方法で解決）か、`Notes/Home.md` のようなパスで指定します。 |
| **Window opacity** | 1.0 | Obsidian ウィンドウの不透明度。0.5〜1.0 の範囲です。プラグインを無効にすると 1.0 に戻ります。 |

**Settings → Crystal → General**: **Hide sidebars when narrow**

| 設定 | デフォルト | 説明 |
|---|---|---|
| **Hide left sidebar** | オフ | ウィンドウ幅が **Left sidebar threshold** より狭くなると左サイドバーを閉じます。 |
| **Left sidebar threshold** | 1000 | ウィンドウ幅（ピクセル）。 |
| **Hide right sidebar** | オフ | ウィンドウ幅が **Right sidebar threshold** より狭くなると右サイドバーを閉じます。 |
| **Right sidebar threshold** | 1300 | ウィンドウ幅（ピクセル）。 |
| **Show sidebars again** | オン | ウィンドウ幅がしきい値より広くなると、この機能で閉じたサイドバーを再び開きます。 |
| **Also reopen sidebars closed by hand** | オフ | ウィンドウ幅が広くなったとき、狭くなる前に自分で閉じたサイドバーも開きます。 |

**Settings → Crystal → Status bar**

| 設定 | デフォルト | 説明 |
|---|---|---|
| 項目リスト | （変更なし） | 検出されたすべてのステータスバー項目。他のプラグインやコア機能の項目も含みます。**↑**/**↓** で並べ替え、目のボタンで表示・非表示を切り替えます。 |
| **Rescan** | — | ステータスバーの項目を再検出します。他のプラグインが読み込まれたあとなどに使います。 |
| **Reset to default** | — | 並び順と非表示の設定をクリアします。 |

## 使用例

**Hide sidebars when narrow** で左右ともオン（左 1000、右 1300）、**Show sidebars again** もオンの場合:

| ウィンドウ幅 | 左サイドバー | 右サイドバー |
|---|---|---|
| 1300px 以上 | 開く | 開く |
| 1000〜1299px | 開く | 閉じる |
| 1000px 未満 | 閉じる | 閉じる |

フォーカスの移り方:

```mermaid
flowchart LR
  L[Left sidebar] <-- "Focus left / right pane" --> M1[Main pane 1]
  M1 <--> M2[Main pane 2]
  M2 <-- "Focus right / left pane" --> R[Right sidebar]
```

## 注意とトラブルシューティング

- **ステータスバーの項目がリストにない**:
  - 項目が表示されるのは、それを持つプラグインが読み込まれてからです。Vault が完全に開いてから **Rescan** を選択してください。
  - すでに別の方法（そのプラグイン自身、コアの設定、CSS スニペット）で非表示になっている項目は検出できません。
- **項目に "not loaded" と表示される**（読み込まれていません）: 並び順には保存されていますが、そのプラグインが現在読み込まれていません。
- ウィンドウの不透明度はモバイルでは効果がありません。
- **Hide sidebars when narrow** は、ウィンドウ幅がしきい値をまたいだときだけ動きます（起動時にも 1 回確認しますが、そのときは閉じるだけです）。手動で開閉したサイドバーは、ウィンドウ幅が再びしきい値をまたぐまでそのままです。
- **ウィンドウが狭いときに Focus left/right pane でサイドバーを開いた場合**、メインエリアにフォーカスを戻すと再び閉じます。
- 幅はメインウィンドウのものです。ポップアウトウィンドウはサイドバーに影響しません。
