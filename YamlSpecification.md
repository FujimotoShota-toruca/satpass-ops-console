# SatPass Ops Console YAML Specification

この文書は、SatPass Ops Console で読み込めるYAML設定の主要仕様をまとめたものです。

基本方針は、**運用時に必要な情報をYAMLに集約する**ことです。特に、追尾衛星が決まっている運用では `satellites[].tle` にTLE本文を直接入れておく構成を推奨します。

---

## 1. 推奨最小構成

```yaml
settings:
  timezone: Asia/Tokyo
  min_elevation_deg: 0.0
  # コマンドAOS/LOSに使う仰角 [deg]
  command_elevation_deg: 5.0

doppler:
  uplink_base_frequency_hz: 145000000
  downlink_base_frequency_hz: 430000000

ground_stations:
  - id: utsunomiya
    name: Utsunomiya GS
    latitude_deg: 36.604900972404
    longitude_deg: 139.88146470024
    altitude_m: 172.0032
    min_elevation_deg: 0.0

satellites:
  - id: iss
    name: ISS (ZARYA)
    color: "#22c55e"
    tle: |
      ISS (ZARYA)
      1 25544U 98067A   26001.50000000  .00010000  00000+0  18000-3 0  9990
      2 25544  51.6400 120.0000 0006000  20.0000 340.0000 15.50000000000000
```

この構成では、YAML読み込み後すぐに衛星が登録されます。TLE取得ボタンは不要です。

---

## 2. トップレベルキー一覧

| キー | 種別 | 役割 | 必須 |
|---|---:|---|---:|
| `settings` | object | タイムゾーン、最低仰角、観測日など | 推奨 |
| `doppler` | object / array | uplink/downlink 周波数 | 推奨 |
| `ground_stations` | array | 地上局リスト | 推奨 |
| `satellites` | array | 衛星リスト。TLE本文またはTLE URLを持てる | 推奨 |
| `tle_sources` | string/array/object | TLE URLリスト | 任意 |
| `map` | object | 地図背景、投影法、グリッド等 | 任意 |
| `radar` | object | レーダーチャート背景画像等 | 任意 |
| `orbit_track` | object | 軌道線の日照色分け等 | 任意 |
| `app` | object | 更新周期、予測範囲など | 任意 |
| `exports` | object | Doppler CSV / DEF 等の出力形式設定 | 任意 |

---

## 3. `settings`

```yaml
settings:
  timezone: Asia/Tokyo
  min_elevation_deg: 0.0
  command_elevation_deg: 5.0
  observation_date: 2026-04-25
  input_root: ./
  output_root: ../output
  folder_name: test_ops
```

| キー | 単位 | 説明 |
|---|---:|---|
| `timezone` | - | 表示・日付計算に使うタイムゾーン |
| `min_elevation_deg` | deg | AOS/LOS判定に使う最低仰角 |
| `command_elevation_deg` | deg | コマンドAOS/LOS判定に使う任意仰角 |
| `observation_date` | YYYY-MM-DD | 互換用。画面上ではカレンダー選択が優先 |
| `input_root` | path | 互換用 |
| `output_root` | path | 互換用 |
| `folder_name` | string | 互換用 |

---

## 4. `doppler`

```yaml
doppler:
  uplink_base_frequency_hz: 145000000
  downlink_base_frequency_hz: 430000000
```

| キー | 単位 | 説明 |
|---|---:|---|
| `uplink_base_frequency_hz` | Hz | アップリンク基準周波数 |
| `downlink_base_frequency_hz` | Hz | ダウンリンク基準周波数 |

複数の周波数を使う場合は、次のように送受信の組を配列で登録します。従来の単一設定も使用できます。

```yaml
freq_id: s_band
doppler:
  - id: s_band
    name: S帯
    uplink_base_frequency_hz: 2036250000
    downlink_base_frequency_hz: 2201000000
  - id: vhf_uhf
    name: VHF / UHF
    uplink_base_frequency_hz: 145000000
    downlink_base_frequency_hz: 430000000
```

- 各組には一意な `id` と正の基準周波数（Hz）を指定します。`name` は任意です。
- `freq_id` は初期選択する ID です。省略時は先頭の組を選びます。`global_setup` 内では `doppler` と同じ階層に置きます。
- Doppler 出力欄で CSV date の横の `freq_id` を選択します。衛星・地上局とは独立して切り替えられます。1回の出力には選択中の組を使い、CSV と有効な DEF に反映します。DEF の変換設定は各組で共通です。
- 選択中の ID と全組はブラウザおよび出力 YAML に保存されます。ID 付き設定では ZIP 名、格納フォルダ名、manifest.txt にも選択した ID が入ります。

注意：`145.000` は145 MHzではなく145 Hzです。145 MHzなら `145000000` と書きます。

---

## 5. `exports`

`.def` は地上局・受信機固有の派生出力として扱います。Git管理する標準YAMLでは無効にし、必要な運用PCだけ `config/local.yaml` などで有効化してください。

```yaml
local_setup:
  exports:
    doppler_csv:
      enabled: true
    doppler_def:
      enabled: true
      source: downlink
      transform: downlink_minus_base_plus_if
      if_frequency_hz: 70000000
      rounding: round
```

`.def` 第2列の標準式は以下です。

```text
integerize(downlink Doppler補正後周波数) - downlink基準周波数 + if_frequency_hz
```

`integerize()` は `rounding` で選択します。

| 値 | 意味 |
|---|---|
| `round` | 四捨五入 |
| `floor` | 切り捨て |

例として、downlink基準周波数 `2228000000 Hz`、IF `70000000 Hz`、Doppler補正後downlink周波数 `2228050636.682 Hz`、`rounding: round` の場合は次になります。

```text
round(2228050636.682) - 2228000000 + 70000000 = 70050637
```

公開デフォルトでは `doppler_def.enabled: false` です。詳細は `docs/DOPPLER_EXPORT.md` を参照してください。

---

## 6. `ground_stations`

```yaml
ground_stations:
  - id: utsunomiya
    name: Utsunomiya GS
    latitude_deg: 36.604900972404
    longitude_deg: 139.88146470024
    altitude_m: 172.0032
    min_elevation_deg: 0.0
```

| キー | 単位 | 説明 |
|---|---:|---|
| `id` | - | アプリ内部識別子。英数字・ハイフン・アンダースコア推奨 |
| `name` | - | 画面表示名 |
| `latitude_deg` | deg | 測地緯度 |
| `longitude_deg` | deg | 測地経度 |
| `altitude_m` | m | 楕円体高または運用上の地上局高度 |
| `min_elevation_deg` | deg | この地上局の最低仰角 |

緯度・経度は10進数degのほか、度/分/秒方式でも指定できます。以下はいずれも同じ意味です。

```yaml
ground_stations:
  - id: utsunomiya
    name: Utsunomiya GS
    latitude_deg: 36.604900972404
    longitude_deg: 139.88146470024
    altitude_m: 172.0032
    min_elevation_deg: 0.0
```

```yaml
ground_stations:
  - id: utsunomiya
    name: Utsunomiya GS
    latitude_dms: "36°36'17.6435\"N"
    longitude_dms: "139°52'53.273\"E"
    altitude_m: 172.0032
    min_elevation_deg: 0.0
```

オブジェクト形式も使えます。

```yaml
ground_stations:
  - id: utsunomiya
    name: Utsunomiya GS
    latitude:
      deg: 36
      min: 36
      sec: 17.6435
      hemisphere: N
    longitude:
      deg: 139
      min: 52
      sec: 53.273
      hemisphere: E
    altitude_m: 172.0032
    min_elevation_deg: 0.0
```

南緯・西経は `S` / `W` を使うか、度を負値にしてください。

---

## 6. `satellites`

### 6.1 TLE本文を直接書く方式

```yaml
satellites:
  - id: iss
    name: ISS (ZARYA)
    color: "#22c55e"
    tle: |
      ISS (ZARYA)
      1 25544U 98067A   26001.50000000  .00010000  00000+0  18000-3 0  9990
      2 25544  51.6400 120.0000 0006000  20.0000 340.0000 15.50000000000000
```

この方式では、YAML読み込み後すぐに衛星が登録されます。

### 6.2 `line1` / `line2` に分ける方式

```yaml
satellites:
  - id: iss
    name: ISS (ZARYA)
    line1: "1 25544U 98067A   26001.50000000  .00010000  00000+0  18000-3 0  9990"
    line2: "2 25544  51.6400 120.0000 0006000  20.0000 340.0000 15.50000000000000"
```

### 6.3 URLから取得する方式

```yaml
satellites:
  - id: iss
    name: ISS (ZARYA)
    tle_url: "https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE"
```

この方式では、YAML読み込み後に `Fetch YAML URLs` を押す必要があります。

---

## 7. `tle_sources`

複数衛星をURLからまとめて取得したい場合に使います。

```yaml
tle_sources: |
  ISS (ZARYA)@https://celestrak.org/NORAD/elements/gp.php?CATNR=25544&FORMAT=TLE
  NOAA 19@https://celestrak.org/NORAD/elements/gp.php?CATNR=33591&FORMAT=TLE
```

1行あたり1衛星です。

```text
表示名@TLE取得URL
```

CelesTrak `gp.php` の形式を省略すると `FORMAT=JSON` を使います。6桁以上の CATNR では明示した TLE 指定も JSON に切り替えます。URL の応答が複数物体の OMM なら NORAD 番号ごとに読み込みます。

`tle_sources` と `omm_sources` には URL 単体や `名前@URL` を指定できます。衛星ごとの取得元には `satellites[].omm_url` または `satellites[].tle_url` を使えます。

`satellites[].omm` には1物体分のオブジェクト、または `|` に続けて字下げした OMM 本文を指定します。Quick Add、URL 取得、ファイル読み込みでは JSON、JSON Lines、XML、KVN、CSV、TSV の本文を自動判別します。CSV のヘッダー省略時は CelesTrak GP の標準17列順を使います。同じ本文に同一 NORAD 番号の要素が複数ある場合は最新の Epoch を採用します。

---

## 8. `map`

```yaml
map:
  projection: equirectangular
  background_image_url: "https://commons.wikimedia.org/wiki/Special:Redirect/file/Equirectangular-projection.jpg?width=2048"
  background_opacity: 0.78
  attribution: Wikimedia Commons Equirectangular projection / NASA imagery derivative
  show_synthetic_land: false
  show_grid: true
```

| キー | 説明 |
|---|---|
| `projection` | `equirectangular` または `mercator` |
| `background_image_url` | 地図背景画像URL |
| `background_opacity` | 背景画像の不透明度 |
| `attribution` | 地図クレジット |
| `show_synthetic_land` | 簡易陸地を重ねるか |
| `show_grid` | 緯度経度グリッドを表示するか |

---

## 9. `radar`

```yaml
radar:
  background_image_url: ""
  background_opacity: 0.45
  attribution: ""
```

地上局から見たスカイライン画像をレーダーチャートの背景に使う場合に設定します。正方形画像を推奨します。

---

## 10. `orbit_track`

```yaml
orbit_track:
  color_mode: sunlight
  sunlit_color: "#22c55e"
  penumbra_color: "#f59e0b"
  umbra_color: "#7c3aed"
  default_color: satellite
  show_eclipse_label: true
```

| キー | 説明 |
|---|---|
| `color_mode` | `sunlight` なら日照状態、`satellite` なら衛星色で軌道線を描画 |
| `sunlit_color` | 日照区間の色 |
| `penumbra_color` | 半影区間の色 |
| `umbra_color` | 本影区間の色 |
| `default_color` | デフォルト色 |
| `show_eclipse_label` | 日照/蝕ラベルを表示するか |

---

## 11. KAKUSHIN RISING URL設定例

```yaml
tle_sources: |
  OBJECT A@https://celestrak.org/NORAD/elements/gp.php?CATNR=68792&FORMAT=TLE
  OBJECT B@https://celestrak.org/NORAD/elements/gp.php?CATNR=68793&FORMAT=TLE
  OBJECT C@https://celestrak.org/NORAD/elements/gp.php?CATNR=68794&FORMAT=TLE
  OBJECT D@https://celestrak.org/NORAD/elements/gp.php?CATNR=68795&FORMAT=TLE
  OBJECT E@https://celestrak.org/NORAD/elements/gp.php?CATNR=68796&FORMAT=TLE
  OBJECT F@https://celestrak.org/NORAD/elements/gp.php?CATNR=68797&FORMAT=TLE
  OBJECT G@https://celestrak.org/NORAD/elements/gp.php?CATNR=68798&FORMAT=TLE
  OBJECT H@https://celestrak.org/NORAD/elements/gp.php?CATNR=68799&FORMAT=TLE
  ELECTRON R/B@https://celestrak.org/NORAD/elements/gp.php?CATNR=68800&FORMAT=TLE
  ELECTRON KICK STAGE R/B@https://celestrak.org/NORAD/elements/gp.php?CATNR=68801&FORMAT=TLE
  RAISE-4@https://celestrak.org/NORAD/elements/gp.php?CATNR=67073&FORMAT=TLE
```

この方式では、YAML読み込み後に `Fetch YAML URLs` が必要です。


## Command AOS/LOS elevation

任意の仰角をコマンド運用開始/終了の基準として使う場合は、`command_elevation_deg` を指定します。通常の可視判定は地上局ごとの `min_elevation_deg`、コマンドタイマーは `command_elevation_deg` を使います。

```yaml
settings:
  min_elevation_deg: 0.0
  command_elevation_deg: 5.0
```
