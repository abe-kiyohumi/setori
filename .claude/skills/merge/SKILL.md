---
name: merge
description: 「マージ」「マージして」「PR 7 をマージ」「7 マージ」などと言われたときに、setori のプルリクエストをマージする。番号の指定があればその番号の PR だけ、指定がなければ開いている PR をすべてマージする。
---

# プルリクエストをマージする

対象は https://github.com/abe-kiyohumi/setori 。ユーザーが「マージ」と言ったら、それがこのリポジトリの PR をマージしてよいという了承。聞き返さずに進める。返答は日本語で書く。

## 1. どの PR をマージするか決める

- 番号の指定がある（「7」「#7」「PR 7 と 8」など）：指定された番号の PR だけ。ほかの PR には触らない
- 番号の指定がない：開いている PR をすべて。番号の小さい順に1つずつ
- 開いている PR の一覧：`gh api "repos/abe-kiyohumi/setori/pulls?state=open&per_page=100"`
- 指定された番号が、開いていない（マージ済み・閉じている・存在しない）ときは、その旨を伝えて、その番号は飛ばす

## 2. 1件ずつマージできるか確かめる

`gh api repos/abe-kiyohumi/setori/pulls/{番号}` で次を見る（`mergeable` が null のときは数秒待って読み直す）。

- `draft` が true：マージしない。下書きのままだと伝える
- `mergeable_state` が `dirty`（main と衝突）：
  - この会話で作業したブランチ（`claude/` で始まり、自分で作った PR）なら、`git fetch origin main` → `git merge origin/main` で衝突を直す。更新履歴（VERSIONS と アプデver〇.md）は、新しい版を上に、両方を残す。直したらテストをやり直し、コミットしてプッシュしてからマージする
  - それ以外の PR は、衝突を直さずに飛ばし、衝突していると伝える
- CI（チェック）が失敗している：マージしない。失敗していると伝える（チェックがない・成功しているなら進める）

## 3. マージする

このリポジトリの作法どおり、マージコミットにする。

```
gh api -X PUT repos/abe-kiyohumi/setori/pulls/{番号}/merge -f merge_method=merge -f commit_title="Merge pull request #{番号}: {PR の題名}" -f sha={head の sha}
```

- 複数あるときは、1件マージするごとに次の PR の `mergeable` を読み直す（前のマージで衝突することがある）
- ブランチは消さない

## 4. 報告する

PR ごとに、マージした・飛ばした（理由）を1行ずつ。PR は `https://github.com/abe-kiyohumi/setori/pull/{番号}` の形のリンクで書く。マージ後の main のコミットも書く。

## 守ること

- 「マージ」と言われたとき以外は、マージしない
- 番号の指定があるときは、ほかの PR をマージしない
- force push・main への直接のプッシュはしない
