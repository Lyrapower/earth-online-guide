# 七部古籍 · 校勘文本数据（JSON）

《道德经》《孙子兵法》《山海经》《黄帝内经》《庄子》《周易》和《史记》七篇，约 40 万字符（含标点），就是「地球Online · 玩家指南」里用的那一份文本。拿去做阅读器、检索、语料、朗读、出题都可以，直接用。

| 文件 | 书 | 篇数 | 中文字符数（含标点） | 英译 |
| --- | --- | ---: | ---: | --- |
| `ddj.json` | 道德经 | 81 | 6,446 | James Legge (1891) |
| `sunzi.json` | 孙子兵法 | 13 | 7,382 | Lionel Giles (1910) |
| `shj.json` | 山海经 | 18 | 37,802 | — |
| `nj.json` | 黄帝内经（素问、灵枢） | 162 | 187,167 | — |
| `zz.json` | 庄子（内外杂篇） | 33 | 80,180 | James Legge (1891) |
| `yi.json` | 周易（经文与十翼） | 69 | 29,799 | — |
| `sj.json` | 史记（选七篇，每篇全文） | 7 | 50,153 | — |

`index.json` 是这张表的机器可读版。`chinese_characters` 是每个 `zh` 字符串的 Unicode 字符数之和（含标点，不计段间新增换行），不是纯汉字数。

## Quickstart

**Import all seven works without losing sections.** From a clone of this repository, in its root directory, run the block below with Python 3. No dependencies or API key are needed.

**从仓库根目录运行以下代码**，读取全部七部古籍，检查目录与实际文本数量是否一致，并保留每篇的完整 JSON。无需安装依赖或调用模型。

```sh
python3 - <<'PYTHON'
from pathlib import Path
import json

data = Path("data")
index = json.loads((data / "index.json").read_text(encoding="utf-8"))
sections = {}
for entry in index:
    filename = entry["file"]
    book = json.loads((data / filename).read_text(encoding="utf-8"))
    rows = book["sections"]
    if len(rows) != entry["sections"]:
        raise ValueError(f"Section count mismatch: {filename}")
    count = sum(len(paragraph) for row in rows for paragraph in row["zh"])
    if count != entry["chinese_characters"]:
        raise ValueError(f"Text count mismatch: {filename}")
    for row in rows:
        key = (filename, row.get("group") or "", row["n"])
        if key in sections:
            raise ValueError(f"Duplicate section: {key}")
        sections[key] = row

print(f"{len(index)} books / {len(sections)} sections")
for group in ("素问", "灵枢"):
    print(group, sections[("nj.json", group, 1)]["title"])
PYTHON
```

Current snapshot output / 当前数据示例：

```text
7 books / 383 sections
素问 上古天真论篇第一
灵枢 九针十二原第一
```

- **Use a composite key:** `(file, group or "", n)`. Numbering restarts in some groups. A dictionary keyed by only `(file, n)` silently reduces this snapshot from 383 to 302 sections. 不要只用文件名和篇序作键；同一书的分组篇序可能重复。
- **Keep paragraph arrays separate:** `zh` and `en` are not guaranteed to align paragraph by paragraph. Do not zip them or discard unmatched paragraphs. 中英段落不一定一一对应，请分别保留，勿用 `zip` 截断。
- Keep complete section objects, including optional fields such as `lost_chapter`. 不要丢掉遗篇标记等可选字段。See [sources and licenses](#来源和许可) and [NOTICE.md](../NOTICE.md).

## 字段

每个文件是 `{book, book_en, english_translation, sections: [...]}`，`sections` 里每一项：

- `n` 篇序；`title` 篇名；`zh` 原文，按段落分成字符串数组
- `en` 英译段落（只有道德经、孙子、庄子有）；`title_en` 英文篇名
- `subtitle` 道德经的章名（如「体道」）；`group` 分组（如 素问 / 灵枢、内篇 / 外篇、上经 / 下经）
- `lost_chapter` 黄帝内经的遗篇标记；`juan` 史记卷次；`note` 选篇说明
- 周易：`name` 卦名，`lines` 六爻（自下而上，1 为阳、0 为阴），`lower` / `upper` 下卦、上卦

## 来源和许可

- 底本：汉籍リポジトリ（Kanripo）对四部丛刊、四库全书的逐字录入。
- 标点：取通行标点本，和底本逐字对齐；两者不一致的地方以底本为准。
- 英译：Legge、Giles 的公版译本（Standard Ebooks 本）。
- 原著和这些英译都已进入公有领域。这里的整理与对齐工作以 [CC0](https://creativecommons.org/publicdomain/zero/1.0/) 放弃权利，不用署名；愿意的话，注明出处和链接就好。

校勘用的脚本在 `../data-pipeline/`。
