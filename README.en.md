<a href="https://lyrapower.github.io/Lyrapower/earth-online-guide/?lang=en"><img src="docs/hero-en.webp" width="100%" alt="The world shipped without a tutorial. Illustrated plates from the Tao Te Ching, The Art of War, the Classic of Mountains and Seas and the Zhuangzi appear in turn"></a>

<p align="right"><a href="README.md">简体中文</a> · English</p>

# Earth Online: A Player's Guide

**This world shipped without a tutorial. Players from two thousand years ago left seven guides.**

[**Open the guide**](https://lyrapower.github.io/Lyrapower/earth-online-guide/?lang=en) · phone or laptop · no account · opens offline after the first visit

You have probably quoted one of these books. Here is the page it came from:

| You may know | Read it in place |
| --- | --- |
| The highest good is like water | [Tao Te Ching, chapter 8](https://lyrapower.github.io/Lyrapower/earth-online-guide/?lang=en#/b/ddj/8) |
| Know the enemy and know yourself | [The Art of War, chapter 3](https://lyrapower.github.io/Lyrapower/earth-online-guide/?lang=en#/b/sunzi/3) |
| The man who dreamed he was a butterfly | [Zhuangzi, book 2](https://lyrapower.github.io/Lyrapower/earth-online-guide/?lang=en#/b/zz/2) |

If you would come back to it, a ⭐ helps the next reader find it.

**Reproducible citation check (repository version).** “上善若水” with chapter 8 links to the passage; the same quote attributed to chapter 1, or a fabricated trailing character, is marked unverified. [Browser regression](test/citations.cjs). This checks the quote and chapter, not the interpretation.

## What is inside

| Book | Text | English |
| --- | --- | --- |
| Tao Te Ching | All 81 chapters | James Legge, 1891 |
| The Art of War | All 13 chapters | Lionel Giles, 1910 |
| Zhuangzi | All 33 books | James Legge, 1891 |
| I Ching | 64 hexagrams with the Ten Wings | Chinese only |
| Classic of Mountains and Seas | All 18 scrolls | Chinese only |
| Huangdi Neijing | All 162 chapters | Chinese only |
| Shiji | Seven chapters, each complete | Chinese only |

- **Read** in English, Chinese, or both side by side. Tap **Aa** to change the text, size or paper.
- **Listen** to the whole Tao Te Ching (75 minutes) and The Art of War (77 minutes) in English, over rain, a stream or wind, with a sleep timer.
- **Ask a book** about a situation. It returns passages. Quotations are checked against the supplied text and cited chapter; only verified quotations link to the original. Unverified quotations are dashed.
- **Offline.** The page opens without a network after the first visit, and every chapter you have listened to plays again.
- **Private.** Your place in each book stays on your device.

<p align="center">
<img src="docs/en-home.jpg" width="220" alt="The home page in English, with the Tao Te Ching at the top">
<img src="docs/en-ddj.jpg" width="220" alt="Tao Te Ching: Laozi rides the ox west through the pass">
<img src="docs/en-read.jpg" width="220" alt="Tao Te Ching chapter 8 in James Legge's English">
</p>

## Use the text

All seven books are in [`data/`](data/) as JSON under CC0: 383 sections, about 400,000 characters of Chinese including punctuation, with the Legge and Giles translations. Chapter order and the original paragraphs are kept.

```bash
git clone https://github.com/Lyrapower/earth-online-guide && cd earth-online-guide
python3 -c "import json; c = json.load(open('data/ddj.json', encoding='utf-8')); print(len(c['sections']), 'chapters')"
```

[Load it with Python](data/README.md#quickstart) · [Preview the Tao Te Ching as JSON](data/ddj.json)

## Run it yourself

The app is one HTML file and an `audio/` folder.

```bash
python3 -m http.server 8000      # then open http://localhost:8000/?lang=en
```

Tests: `npm i playwright`, then `node test/smoke.cjs` and `node test/offline.cjs`.

## Sources and licenses

The Chinese texts and the Legge and Giles translations are in the public domain. The Chinese was collated against scholarly electronic editions; the scripts are in `data-pipeline/`. Narration was synthesized with the open-source Kokoro-82M voice model. App code: [MIT](LICENSE). Details: [NOTICE.md](NOTICE.md).

The Huangdi Neijing is here as a historical text. It is not medical advice.
