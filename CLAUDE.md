# ドパ絵 開発ルール

ドパシリーズの1つだが、育成スロットではなく小さな遊び道具なので、テンプレート（`necoak/dopa-template`）の体制や道具は使わない。中身は `README.md`、版ごとの変更は `docs/changelog.md`。

- 報告・文書・コミットメッセージは日本語。コードの識別子とファイル名は英語
- Node.js の標準機能だけで作る。`npm install`・CDN・Webフォント・外部画像を使わない。成果物に `http(s)://` を入れない（`tests/` で検査）
- 子どもだけで遊べること：画面の文字とお題は、ひらがな・カタカナ・数字だけ。押すところは大きく。確認のタップは増やさない
- 数値は `src/engine.js` の `CONFIG` に集める。保存から読むものは `validWork`・`validGame` を通す
- 保存（localStorage の `dopapaint.v1.*`）の形を変えるときは、前の絵が読めるままにする
- 変えたら `node tools/build.mjs` → `node --test tests/` を通し、`dist/index.html` も一緒にコミットする。見た目は幅320と390で確かめる
- 版は `CONFIG.version`。上げ方はシリーズの G-09（小さな直しは3つめ、新しい遊びは2つめ）。`main` に入れると、次の公開で外に出る。ハブ（`necoak/dopa-games` の `data/games.json`）の版も合わせる
- `main` に入れるのと PR を作るのは、ユーザーが頼んだときだけ
- `main` は GitHub で保護されている（削除・強制 push・プルリクエストなしの push を止める）。`main` には直接 push しない。`main` に入れるのは、作業ブランチからのプルリクエストで
