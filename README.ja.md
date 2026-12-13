# ovpn-to-mobileconfig

OpenVPNの自己完結型クライアント設定（`.ovpn`）を、iOS/iPadOSのOpenVPN Connect向け構成プロファイル（`.mobileconfig`）に変換するWeb UI・CLIです。VPN On DemandとWi-Fi SSIDによる自動接続の除外設定に対応します。

[English](README.md)

**開発状況:** 初期リリース候補（0.5.2）。変換処理は自動テスト済みですが、現在のiOS/iPadOSとOpenVPN Connectによる実機接続・ネットワーク切替は未検証です。

## Web UI（iPhone / iPadでの利用を推奨）

GitHub Pages公開後の `https://OWNER.github.io/ovpn-to-mobileconfig/` をSafariなどで開きます（OWNERは公開者名）。Node.js、Python、uvなどのインストールは不要です。

1. `.ovpn` ファイルを選択するか、設定テキストを貼り付けます（UTF-8、最大2 MiB）。
2. 自動接続モードと除外SSID（1行1件）、必要に応じて表示名などを設定します。
3. **Generate profile** で構成プロファイルを生成します。プロファイル名、接続ポリシー、除外SSID、接続先の件数、インライン秘密鍵の有無を確認し、**Download .mobileconfig** で保存します。対応ブラウザでは **Share / Save to Files** も利用できます。入力を変更すると生成済みの内容は無効になります。
4. iOS/iPadOSでダウンロードしたファイルを開き、認識された場合は設定アプリからプロファイルを確認してインストールします。[Apple公式手順](https://support.apple.com/ja-jp/102400)を参照してください。

設定・証明書・秘密鍵はブラウザ内で処理され、アプリによるアップロードや外部サービスへの通信、ブラウザストレージへの保存は行いません。信頼できる配信元を使用し、終了時にはClearでフォームを消去してください。通常のページ閲覧通信はホスティング側に記録される可能性があり、ダウンロードや共有先の管理は利用者の責任です。

**注意:** Blobで生成したファイルはiOSで直接インストール画面が開かず、通常ファイルとして保存される場合があります。実機でのインストールとVPN接続は未検証です。必要に応じ信頼できるPCから安全に転送してください。生成物は未署名で秘密鍵を含む可能性があります。公開サーバーへのアップロードは避けてください。

### GitHub Pagesでの公開

リポジトリの **Settings → Pages → Deploy from a branch** で `main`（または既定ブランチ）と `/docs` を選んで保存します。ビルドやバックエンドは不要です。他の静的ホストにも `docs/` の内容を配置できます（HTTPSと正しいJavaScript MIME型を使用）。

Node.js 22以上のPCでローカル確認する場合（静的配信用、任意）はリポジトリルートで次を実行し、同じPCで `http://127.0.0.1:8000/` を開きます。iPhoneからもLAN内で確認できます（下記参照）。`file://` で直接開くとモジュール読み込み制約により動かないことがあります。

```sh
node serve.mjs
# または npm run serve
```

デフォルトでは127.0.0.1のみで待ち受けます。LAN内の別端末からアクセスする場合は、明示的に待ち受けアドレスを指定してください。

```sh
npm run serve -- --host 0.0.0.0 --port 8080
# 特定のLAN側IPだけで待ち受ける場合
node serve.mjs --host 192.168.1.100 --port 8080
# 独自ドメインやリバースプロキシのHostヘッダーを許可する場合
npm run serve -- --host 0.0.0.0 --allowed-host vpn.example.test
```

別端末から起動時に表示されたLAN側URL（例: `http://192.168.1.100:8080/`）を開きます。必要に応じてファイアウォールで対象ネットワークからのTCPポートを許可してください。`--host` はIPv4/IPv6アドレスを受け付け、`::` はIPv6専用です。`--port` の既定値は8000（0は自動割り当て）です。`--allowed-host` は複数指定でき、ポート付きの値はその値のみに一致し、ポートなしはポート省略時と実際の待ち受けポートを許可します。全インターフェース指定時は起動時に取得した同一アドレスファミリーのローカルIPを自動許可します（IPv6リンクローカルを除く）。IP変更時は再起動してください。任意のHostは拒否します。詳細は `node serve.mjs --help` を参照してください。

公開用静的ファイル以外は配信せず、変換・アップロード用APIはありません。HTTPの開発・確認用サーバーであり、Host検証は認証ではありません。HTTPでは配信コードの改ざん防止ができず、共有APIなどにも制限があるため、公開・機密設定の利用には信頼できるHTTPS静的ホストまたはHTTPSリバースプロキシを推奨します。

## CLI（任意）

Node.js 22以上があれば、追加パッケージのインストールやビルドは不要です。リポジトリのルートで実行します。

```sh
node cli.mjs client.ovpn
node cli.mjs client.ovpn --on-demand all --exclude-ssid "Home WiFi"
```

POSIX環境では実行権限がありNode.jsがPATHにあれば `./cli.mjs client.ovpn` でも実行できます。Web UIとCLIは同じ `docs/converter.mjs` を使用します。Python版、uv/pip用パッケージは廃止しました。

コマンド名で実行したい場合だけ、npmで任意に登録できます。

```sh
npm install -g .
ovpn-to-mobileconfig client.ovpn
```

`npm pack` で作成した `ovpn-to-mobileconfig-0.5.2.tgz` からもインストールできます。削除は `npm uninstall -g ovpn-to-mobileconfig`。npmレジストリには公開していません。誤公開を防ぐため `private: true` を指定しています。管理者権限ではなくユーザーが書き込めるnpmのprefixを利用してください。

Linux/macOS/Windowsを対象とし、ローカルではLinux・Node.js 22で検証しました。リモートCIは未実行です。

## 使い方

リポジトリ内で実行します。npmで登録した場合は `node cli.mjs` の代わりに `ovpn-to-mobileconfig` を使用できます。

```sh
node cli.mjs client.ovpn \
  --name "My VPN" \
  --exclude-ssid "Home WiFi" \
  --exclude-ssid "Office, 5G" \
  -o client.mobileconfig
```

Windowsでは1行で実行するか、使用するシェルの行継続構文に置き換えてください。入力はUTF-8の通常ファイル（最大2 MiB）です。出力先を省略すると入力と同じディレクトリに `client-ovpn.mobileconfig` が生成されます。CLIは既存ファイルを上書きせず、POSIX環境では0600で生成します。ブラウザのダウンロードはOS・ブラウザの設定に従います。

| `--on-demand` | 除外Wi-Fi | その他Wi-Fi | モバイル通信など |
| --- | --- | --- | --- |
| `wifi`（既定） | 切断 | 接続 | 切断 |
| `all` | 切断 | 接続 | 接続 |
| `off` | 対象外 | 手動接続 | 手動接続 |

| オプション | 内容 |
| --- | --- |
| `-o`, `--output` | 出力ファイル |
| `--name` | プロファイルとVPNの表示名 |
| `--organization` | 組織名（任意） |
| `--identifier` | 任意の逆DNS形式識別子。省略時は自動生成 |
| `--on-demand` | `wifi` / `all` / `off` |
| `--exclude-ssid` | 切断するSSID。SSIDごとに指定 |
| `--legacy-vendor-marker` | 旧版のVendorConfig値を残す実験用オプション |
| `--help` / `--version` | ヘルプ / バージョン |

## iOSへの導入

1. OpenVPN Connectをインストールします。
2. 自分のVPN設定で構成プロファイルを生成します。
3. AirDropなど安全な方法でiPhone/iPadへ転送し、設定アプリの「一般」→「VPNとデバイス管理」などから内容を確認してインストールします。
4. 対象のVPN設定を選択し、手動接続・Wi-Fi・モバイル通信・除外SSIDで動作を検証します。

On Demandの無人接続には対話型認証を必要としない構成が必要です。パスワード、MFA、SAML、暗号化秘密鍵などを使用する場合は自動接続できないことがあります。必要に応じて `--on-demand off` を指定してください。

## 制約と安全性

外部ファイル参照、PKCS#12ペイロード、認証情報ファイル、TAP、`<connection>` ブロックなどは未対応です。未知のディレクティブは基本的に文字列として渡すため、変換成功はOpenVPN Connectでの動作を保証しません。証明書やサーバーの妥当性検証は行いません。

出力は署名・暗号化されていないXMLで、秘密鍵などが含まれることがあります。実際の設定ファイルや出力をGitHubにコミットしないでください。SSIDは信頼できるネットワークの証明ではなく、偽装可能です。このツールはキルスイッチや通信漏えい防止機能を提供しません。実装上の詳細・制約は[英語README](README.md)を参照してください。

## テスト

```sh
npm test
python3 tests/check_plist.py
```

Node.jsのテストは追加パッケージ不要です。2つ目は旧Python版の55ケース分の期待結果を利用し、標準ライブラリのplistlibで新CLIが生成したXMLを独立検証する開発用テストです。Pythonは変換処理には不要です。

`examples/example.ovpn` は構文の確認用であり、有効な証明書や秘密鍵を含みません。実際の接続には使用できません。

画面操作のテストは開発用の仮想環境で `python -m pip install playwright`、`python -m playwright install chromium`、`python tests/browser_smoke.py` の順に実行します。ローカルChromiumの画面テストは実行環境のナビゲーション制限で中断しました。実機SafariおよびリモートCIは未検証です。

## 責任ある利用

本ツールは正当なVPN設定・ネットワーク管理を目的としています。他者のプライバシーとセキュリティを尊重し、適用される法令に従い、インストール前に生成されたプロファイルを確認してください。この注意書きはMITライセンスに利用制限を追加するものではありません。

## ライセンス

[MIT License](LICENSE) に基づき提供します。本ソフトウェアは無保証です。AppleおよびOpenVPN Inc.とは無関係の独立したツールです。設計変更と残課題は [REVIEW.md](REVIEW.md) を参照してください。
