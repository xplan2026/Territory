---
title: "ACE-Step 1.5 生成中文歌曲最佳实践：从踩坑到稳定复现"
date: "2026-08-23"
summary: "基于 lemong-agent 知识库实测沉淀，详解 ACE-Step 1.5 双层提示词结构、v10 验证的歌词传递方式、歌词纯净度铁律、段标结构控制与三步生成工作流。"
tags: ["AI音乐", "ACE-Step1.5", "提示词工程", "中文歌曲", "Agent设计"]
Updated: 2026-08-23 21:20
生命周期: 永久保存
保存位置: data/blog-posts/05-ace-step1.5-chinese-song-best-practice.md
---

# ACE-Step 1.5 生成中文歌曲最佳实践：从踩坑到稳定复现

![封面：ACE-Step 1.5 中文歌曲生成](https://s3.bmp.ovh/2026/08/23/pbOz995e.jpg)

> 本文是 Mirage-Studio 在 AI 歌曲创作实战中的沉淀总结，全部要点均经过 v10 版本稳定复现验证。适合想用开源模型生成"带人声中文歌"的开发者与创作者。

## 背景：为什么写这篇

Mirage-Studio 的 Lemong Agent 负责 AI 歌曲创作。在挑选音乐生成模型时，我们把目标锁定在**带人声的中文歌曲**——这要求模型能"听懂"中文歌词并唱出来，而不只是生成纯音乐伴奏。

经过筛选，ACE-Step 1.5 成为我们的最终选择：**MIT 协议开源、免费可商用、支持指定歌词 + 中文人声**。但真正上手才发现，让一个开源模型稳定唱出中文歌，远比想象中复杂。本文把这些坑与解法完整记录，帮助后来者少走弯路。

## 一、认识 ACE-Step 1.5：能"唱"的开源模型

![模型架构：LM + DiT 混合架构](https://s3.bmp.ovh/2026/08/23/zurmV7nV.jpg)

### 1.1 模型速览

| 项目 | 说明 |
|------|------|
| 模型名称 | ACE-Step 1.5 |
| 参数规模 | 5B |
| 协议 | MIT（免费、可商用） |
| 出品方 | 阶跃星辰（StepFun）× ACE Studio |
| 能力 | 歌词 → 带人声的完整歌曲（支持 50+ 语言） |
| v1.5 发布 | 2026-01-28 |

### 1.2 架构：LM + DiT 混合

ACE-Step 1.5 的架构哲学是"**以人为中心的生成**"——AI 是创作合作者而非替代者：

- **LM（语言模型）**：扮演"总规划师"，将简单描述扩展为歌曲蓝图，自动规划歌词、元数据与音乐描述
- **DiT（扩散变换器）**：扮演"演奏者"，根据蓝图合成高保真音频

关键点：模型支持通过 API 传入**外部生成的歌词**（`lyrics` 参数），这意味着你可以让 DeepSeek 等任意 LLM 写词，再由 ACE-Step 1.5 谱曲演唱——这正是 Lemong Agent 的技术栈（DeepSeek 写词 + ACE 生成音乐）。

### 1.3 五种操作模式

| 模式 | 说明 |
|------|------|
| Simple | 自然语言描述，AI 自动生成歌词和元数据 |
| **Custom** | 手动精确控制 Caption、歌词及所有参数（**本项目主用**） |
| Cover | 上传音频，改变风格但保留结构 |
| Repaint | 重新生成特定时间段（局部重绘） |
| Extract / Lego / Complete | 音轨分离、重组等 |

## 二、双层提示词：核心心法

![双层提示词结构：标签层 + 歌词层](https://s3.bmp.ovh/2026/08/23/jd7xKwez.jpg)

ACE-Step 1.5 的提示词由**两层**组成，这是整个提示词工程的核心：

```
第 1 层：标签层（Tags）—— 风格标签，一行搞定
第 2 层：歌词层（Lyrics）—— 歌词文本 + 段标
```

### 2.1 标签层：8 维标签模板公式

放在歌词之前，用逗号分隔的英文标签描述歌曲风格：

```
[乐器], [曲风/流派], [情绪/氛围], [音色/人声], [速度/节奏], [音区/调式], [结构/段落], [附加要求]
```

**国风慢歌示例**：

```
pipa, guzheng, Chinese style, soft and melancholy, female vocal, slow tempo, low register, 60 bpm
```

### 2.2 三条铁律

1. **乐器比形容词好用** — 写 `pipa, guzheng` 比写 `Chinese traditional sound` 效果好得多
2. **标签上限 12 个** — 标签太多会稀释注意力
3. **BPM 双重设** — 标签层写 `60 bpm`，歌词层也保持同样的节奏感

> ⚠️ 注意：标签层中写 BPM 是**软引导**，但**不要**作为结构化参数硬编码（详见 §3.3）。

### 2.3 六种风格标签模板

| 风格 | 标签模板 |
|------|----------|
| 国风/古风 | `guzheng, pipa, erhu, Chinese style, ancient atmosphere, female vocal, medium slow tempo, 72 bpm` |
| 流行 | `piano, synth, pop, catchy melody, clear female vocal, medium tempo, 96 bpm` |
| 民谣 | `acoustic guitar, folk, warm and simple, male vocal, slow tempo, 66 bpm` |
| 爵士 | `saxophone, piano, jazz, swing, velvet male vocal, medium tempo, 100 bpm` |
| 电子 | `synth, electronic, dance, energetic, male vocal, fast tempo, 128 bpm` |
| 对唱/合唱 | `piano, duet, male and female vocal, pop, medium tempo, 88 bpm` |

## 三、中文歌词怎么"喂"给模型（v10 验证 ✅）

![歌词传递方式：content 文本 + 强约束指令](https://s3.bmp.ovh/2026/08/23/gy0bUrgb.jpg)

这是中文歌曲生成**最大的坑**，也是我们踩过最深的地方。

### 3.1 歌词混在 content 中 + 强约束指令

通过 OpenAI 兼容接口调用时，**不要把歌词作为顶层 `lyrics` 字段**——Chat Completions 接口不支持该字段（会返回 504/404）。正确姿势是混在 `content` 文本中并加强约束：

```javascript
const content = `${caption}

vocal_language: zh
instrumental: false

LYRICS (Chinese, MUST sing exactly these in Mandarin, do NOT translate):
${lyrics}`;
```

请求体：

```javascript
const body = {
  model: 'acemusic/acestep-v1.5-turbo',
  messages: [{ role: 'user', content }],
  max_tokens: 4000
};
```

### 3.2 中文强约束指令的三个要素

1. **`vocal_language: zh`** — 声明人声语言为中文
2. **`instrumental: false`** — 声明非纯音乐
3. **`LYRICS (Chinese, MUST sing exactly these in Mandarin, do NOT translate):`** — 强约束"必须按歌词唱、不要翻译"

缺少任何一条，都可能出现英文演唱或自由发挥的情况。

### 3.3 不要约束旋律参数

给 ACE API 的 music_prompt 中**不应该指定 BPM、调式、和弦走向**等旋律参数：

- ACE 会优先满足这些音乐参数约束，导致旋律被"框死"
- 固定 BPM 和和弦走向无法灵活适配**中文歌词的自然断句和呼吸节奏**

| 字段 | 建议 | 原因 |
|------|------|------|
| `bpm` | ❌ 不填 | 会限制旋律灵活性 |
| `key_scale` | ❌ 不填 | 模型会自动选择合适调式 |
| `chord_progression` | ❌ 不填 | 会固定和声走向，限制中文断句适配 |
| `caption_en` | ✅ 必填 | 风格氛围描述，最重要的字段 |
| `vocal_style` | ✅ 推荐 | 描述人声特征 |
| `instruments` | ✅ 推荐 | 描述乐器配置 |

## 四、歌词纯净度铁律：中文不混英文

![歌词纯净度：只保留结构标签 + 纯中文](https://s3.bmp.ovh/2026/08/23/fTMxEpKt.jpg)

🔴 **歌词区域绝对不得混入英文**——这是我们付出一整首歌的代价换来的教训。

### 4.1 为什么会整首英文演唱

- 括号内的英文描述会被 ACE 当作歌词解析，导致整首英文演唱
- 歌词中只保留：**结构标签 + 纯中文歌词**
- 所有英文描述/约束/说明 → 全部放在 **caption** 中
- 括号 `()` 在歌词中会被 ACE 解释为**背景和声或旁白**，不能用于写控制指令

### 4.2 歌词长度与审阅

- **歌词必须足够长**（>8 行中文，200-400 字）——短歌词会导致 LM 自由发挥补充内容，混入英文
- **老板审阅歌词**后再生成音乐，确保歌词质量可控

### 4.3 完整示例（国风慢歌）

```
[Intro]
pipa guzheng interlude

[Verse]
窗外细雨落
檐下燕归巢
一盏残灯照
故人千里遥

[Chorus]
月照孤城秋意浓
一夜霜寒满江枫
雁字回时人不归
独倚楼台听晚钟

[Bridge]
山水一程又一程
相思写入旧梦中

[Outro]
pipa guzheng fading out
```

## 五、用段标控制歌曲结构

![歌曲结构：段标时间线](https://s3.bmp.ovh/2026/08/23/AvbosWnL.jpg)

段标是控制歌曲结构的唯一手段，必须使用**方括号英文标签**（项目实测大写格式）：

| 结构 | 标签写法 | 说明 |
|------|----------|------|
| 前奏 | `[Intro - short, 15s]` | ⚠️ 时长软约束，不可精确控制 |
| 主歌 | `[Verse 1]` / `[Verse 2]` | ✅ |
| 导歌 | `[Pre-Chorus]` | ✅ |
| 副歌 | `[Chorus]` | ✅ |
| 桥段 | `[Bridge]` | ✅ |
| 间奏 | `[Interlude - erhu, 10s]` | ✅ 组合标签指定乐器+时长 |
| 尾声 | `[Outro]` | ✅ 人声收束 |
| 器乐尾奏 | `[Instrumental - erhu solo, fade out, 10-15s]` | ✅ 避免唱完突兀结束 |

### 5.1 组合标签

用 `-` 连接子描述：`[Interlude - erhu, 10s]` 表示"二胡 10 秒间奏"。

### 5.2 两个关键提醒

- ⚠️ 中文标注（如 `[A段]`、`[副歌]`）**无效**，必须使用英文标签
- 每行歌词 **4-8 个音节**（中文按字数），词速控制在**每秒 2-3 个词**（中文 2-3 字/秒）

### 5.3 多语言混唱（进阶）

在歌词层段首标记语言，可混唱：

```
[en] English lyrics line 1
[zh] 中文歌词第一句
[ja] 日本語の歌詞
```

## 六、三步生成工作流：从想法到成品

![三步工作流：写词 → 构建提示词 → 生成迭代](https://s3.bmp.ovh/2026/08/23/tLV4TLMf.jpg)

结合 Lemong Agent 的实践，我们将歌曲生成固化为**三步工作流**：

### Step 1：写歌词

- 用 DeepSeek 生成或老板创作歌词
- 加好 `[Verse]`/`[Chorus]` 等结构标注
- **保存为独立 `{歌名}.txt`**，并老板审阅确认

### Step 2：构建双层提示词

- 标签层：按 8 维模板生成 `caption_en`（乐器 > 形容词，≤12 标签）
- 歌词层：结构化歌词 + 段标
- 组装 content（含中文强约束指令）

### Step 3：生成与迭代

- 参数：`max_tokens: 4000`、超时 **360 秒**（中文长歌词需 3-4 分钟）
- 模型三阶：Turbo（草稿试听）→ XL Turbo（质量平衡）→ Base（最终成品，27 步采样）
- CFG 建议 **10-12**（紧跟随提示词），>15 易产生杂音
- 不满意时用"编辑四件套"：Retake（整体重来）/ Repaint（局部重绘）/ Extend（续写）/ Remix（改编）

## 七、快速检查清单

![检查清单：生成前的最后确认](https://s3.bmp.ovh/2026/08/23/ZNDoMHnL.jpg)

生成中文歌曲前，逐项确认：

- [ ] 歌词保存为独立 `{歌名}.txt`（含 `[Verse]`/`[Chorus]` 结构标注）
- [ ] 歌词已通过老板审阅确认
- [ ] music_prompt 中**没有** `bpm`、`key_scale`、`chord_progression` 字段
- [ ] 歌词**不要**作为顶层 `lyrics` 字段（Chat Completions 不支持，返回 504）
- [ ] `vocal_language: zh` 和 `instrumental: false` 写在 `content` 文本中
- [ ] 歌词前加 `LYRICS (Chinese, MUST sing exactly these in Mandarin, do NOT translate):`
- [ ] 歌词长度足够（>8 行中文，200-400 字）
- [ ] `caption_en` 只描述风格/乐器/情绪，不包含歌词内容
- [ ] API 调用使用 360 秒超时
- [ ] **歌词区域无任何英文描述**（括号、注释等全部移除，控制指令放在 caption 中）
- [ ] 段落间有 `[Interlude]` 标签（避免段落连唱无间隔）
- [ ] Outro 后有 `[Instrumental - fade out]` 标签（避免唱完突兀结束）

## 结语

ACE-Step 1.5 是目前少有的、能稳定生成带人声中文歌的开源模型。它的核心逻辑可以概括为三句话：

> **双层提示词定风格，content 直传定歌词，段标结构定骨架。**

只要守住"歌词纯净度"这条铁律，中文歌曲的生成质量就能稳定复现。以上经验已沉淀为 Lemong Agent 的标准流程，也希望能帮到正在尝试用 AI 做中文歌的你。

---

*本文基于 lemong-agent 知识库实测沉淀，更多技术细节见 [ACE-Step 1.5 专业指南](https://github.com/ace-step/ACE-Step-1.5)。*
