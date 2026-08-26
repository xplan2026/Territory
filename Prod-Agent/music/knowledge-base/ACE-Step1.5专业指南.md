---
Updated: 2026-08-23 20:00
生命周期: 永久保存
保存位置: Prod-Agent/music/knowledge-base/ACE-Step1.5专业指南.md
---

# ACE-Step 1.5 专业指南

> **状态**: 已验证 ✅（合并版）
> **最后更新**: 2026-08-23
> **来源**: 合并自历史文档 `ACE-Step1.5指南.md`（API 指南）、`ACE-Step1.5参考资料.md`（模型参考）、`ACE-Step1.5使用技巧.md`（公众号技巧）——均已并入本指南并删除；`中文歌曲ACE生成最佳实践.md`（中文歌曲实战，独立文档，本指南引用，保留）
> **官方仓库**: https://github.com/ace-step/ACE-Step-1.5
> **API 地址**: https://api.acemusic.ai

---

## 目录

- [一、模型概述](#一模型概述)
- [二、操作模式与编辑能力](#二操作模式与编辑能力)
- [三、核心参数](#三核心参数)
- [四、提示词工程（重点）](#四提示词工程重点)
- [五、中文歌曲最佳实践（项目实测）](#五中文歌曲最佳实践项目实测)
- [六、API 使用](#六api-使用)
- [七、部署与第三方平台](#七部署与第三方平台)
- [八、参数配置建议](#八参数配置建议)
- [九、常见问题排查](#九常见问题排查)
- [十、与 Prod-Agent/music 的结合](#十与-Prod-Agent/music-的结合)

---

## 一、模型概述

### 1.1 模型速览

| 项目 | 说明 |
|------|------|
| 模型名称 | ACE-Step 1.5 |
| 参数规模 | 5B |
| 协议 | MIT（免费、可商用） |
| 出品方 | 阶跃星辰（StepFun）× ACE Studio（北京时域科技有限公司） |
| 首次开源 | 2025-05-07（v1-3.5B） |
| v1.5 发布 | 2026-01-28 |
| 能力 | 歌词 → 带人声的完整歌曲（支持 50+ 语言） |
| 核心作者 | Junmin Gong（一作）、Yulin Song、Wenxiao Zhao、Sen Wang 等 |

### 1.2 设计哲学

核心理念是 **"以人为中心的生成"**——AI 是创作合作者而非替代者，通过快速迭代（生成-聆听-调整）将零碎想法打磨成完整音乐。

### 1.3 架构：LM + DiT 混合

| 组件 | 角色 |
|------|------|
| **LM（语言模型）** | "总规划师"——将简单描述扩展为歌曲蓝图，自动规划歌词、元数据、音乐描述 |
| **DiT（扩散变换器）** | "演奏者"——根据 LM 生成的蓝图合成高保真音频 |

支持通过 API 传入外部模型生成的歌词（`lyrics` 参数），可与任意 LLM（如 DeepSeek）协作。

---

## 二、操作模式与编辑能力

### 2.1 操作模式

| 模式 | 说明 |
|------|------|
| **Simple** | 自然语言描述（如"适合安静夜晚的柔和情歌"），AI 自动生成歌词和元数据 |
| **Custom** | 手动精确控制 Caption、歌词及所有参数 |
| **Cover** | 上传音频，改变风格但保留结构 |
| **Repaint** | 重新生成音频的特定时间段（局部重绘） |
| **Extract/Lego/Complete** | 基础模型独有，用于音轨分离、重组等 |

### 2.2 编辑模式四件套（交互式创作）

| 模式 | 用途 |
|------|------|
| **Retake** | 重试/重生成（不满意当前结果） |
| **Repaint** | 局部重绘（保持歌词，只改音色/风格） |
| **Extend** | 续写/延长（在现有基础上延长段落） |
| **Remix** | 混合改编（换编曲/换风格再创作） |

### 2.3 多语言混唱

在**歌词层**的段首标记语言，实现多语言混唱：

```
[en] English lyrics line 1
[zh] 中文歌词第一句
[ja] 日本語の歌詞
```

---

## 三、核心参数

### 3.1 音乐内容描述

| 参数 | 说明 | 技巧 |
|------|------|------|
| `caption` / `caption_en` | 描述风格、乐器、情绪等 | **建议用英文**，效果更稳定；避免风格冲突，可按时序描述 |
| `lyrics` | 歌词文本，纯音乐填 `[Instrumental]` | 使用 `[Verse]`、`[Chorus]` 等结构标签 |

### 3.2 音乐结构与元数据

| 参数 | 说明 | 注意 |
|------|------|------|
| `duration` / `audio_duration` | 生成音频长度（10秒 ~ 10分钟） | 兼容 snake_case / camelCase |
| `bpm` | 音乐速度 | ⚠️ Chat Completions 中文歌曲场景**不推荐**（见 §5.2） |
| `key_scale` | 调式 | ⚠️ 同上，不推荐 |
| `time_signature` | 拍号 | 如 `4/4` |
| `vocal_language` | 人声语言（`zh` / `en` / `ja`） | ⚠️ Chat Completions 接口**不支持顶层字段**（见 §5.1） |

### 3.3 模型与性能控制

| 参数 | 说明 |
|------|------|
| `thinking` | 启用 5Hz LM 生成高质量音频代码，**强烈建议开启** |
| `model` | DiT 模型选择（如 `acestep-v15-turbo`） |
| `audio_format` | 输出格式：`mp3` / `wav` / `flac` |
| `seed` | 固定后可重复生成相同结果 |
| `temperature` / `top_p` | 采样参数 |

> 参数同时支持 `snake_case` 和 `camelCase`（如 `audio_duration` / `duration` / `audioDuration`）。

---

## 四、提示词工程（重点）

### 4.1 双层结构（核心心法）

ACE-Step 1.5 的提示词由**两层**组成：

```
第 1 层：标签层（Tags）—— 风格标签，一行搞定
第 2 层：歌词层（Lyrics）—— 歌词文本 + 段标
```

### 4.2 标签层（Tags）

放在歌词之前，用逗号分隔的英文标签描述歌曲风格。

**8 维标签模板公式**：

```
[乐器], [曲风/流派], [情绪/氛围], [音色/人声], [速度/节奏], [音区/调式], [结构/段落], [附加要求]
```

**示例**（国风慢歌）：

```
pipa, guzheng, Chinese style, soft and melancholy, female vocal, slow tempo, low register, 60 bpm
```

### 4.3 三条铁律

1. **乐器比形容词好用** — 写 `pipa, guzheng` 比写 `Chinese traditional sound` 效果好得多
2. **标签上限 12 个** — 标签太多会稀释注意力，控制在 12 个以内
3. **BPM 双重设** — 标签层写 `60 bpm`，歌词层也保持同样的节奏感（两处一致最稳）

> ⚠️ 注意与 §5.2 的关系：标签层中写 BPM 是**软引导**（帮助模型把握节奏），而作为结构化参数硬编码 BPM 会限制旋律灵活性（中文断句适配）。中文歌曲建议：**caption 中可写 BPM 软提示，但不作为强制字段**。

### 4.4 歌词层（Lyrics）

歌词文本 + 方括号段标，控制歌曲结构。

**歌词结构规则**：

- 段标使用方括号英文标签：`[Verse 1]` `[Chorus]` `[Bridge]` `[Interlude]` `[Intro]` `[Outro]` `[Pre-Chorus]`（**项目实测大写格式**；公众号推荐小写 `[verse]`/`[chorus]` 亦可被接受，项目内统一大写）
- 每行歌词 **4-8 个音节**（中文按字数）
- 词速控制：**每秒 2-3 个词**（中文按 2-3 字/秒）

**完整示例**（国风慢歌）：

```
[intro]
pipa guzheng interlude

[verse]
窗外细雨落
檐下燕归巢
一盏残灯照
故人千里遥

[chorus]
月照孤城秋意浓
一夜霜寒满江枫
雁字回时人不归
独倚楼台听晚钟

[bridge]
山水一程又一程
相思写入旧梦中

[outro]
pipa guzheng fading out
```

### 4.5 风格标签模板（6 种）

| 风格 | 标签模板 |
|------|----------|
| 国风/古风 | `guzheng, pipa, erhu, Chinese style, ancient atmosphere, female vocal, medium slow tempo, 72 bpm` |
| 流行 | `piano, synth, pop, catchy melody, clear female vocal, medium tempo, 96 bpm` |
| 民谣 | `acoustic guitar, folk, warm and simple, male vocal, slow tempo, 66 bpm` |
| 爵士 | `saxophone, piano, jazz, swing, velvet male vocal, medium tempo, 100 bpm` |
| 电子 | `synth, electronic, dance, energetic, male vocal, fast tempo, 128 bpm` |
| 对唱/合唱 | `piano, duet, male and female vocal, pop, medium tempo, 88 bpm` |

---

## 五、中文歌曲最佳实践（项目实测）

> 完整实战文档（含失败方案回顾、v10 稳定复现记录）见 **[中文歌曲ACE生成最佳实践.md](./中文歌曲ACE生成最佳实践.md)**。以下为核心要点。

### 5.1 歌词传递方式（v10 验证 ✅）

**歌词混在 `content` 文本中 + 强约束指令**，不使用顶层 `lyrics`/`vocal_language` 字段：

```javascript
const content = `${prompt}

vocal_language: zh
instrumental: false

LYRICS (Chinese, MUST sing exactly these in Mandarin, do NOT translate):
${lyrics}`;
```

> ⚠️ **重要**：Chat Completions 接口**不支持顶层 `lyrics`/`vocal_language` 字段**（返回 504/404）——这些是 ACE 原生 API 的参数，在 OpenAI 兼容接口中被忽略。

### 5.2 不要约束旋律参数

给 ACE API 的 music_prompt 中**不应该指定 BPM、调式、和弦走向**等旋律参数：

- ACE 会优先满足这些音乐参数约束，导致旋律被"框死"
- 固定 BPM 和和弦走向无法灵活适配中文歌词的自然断句和呼吸节奏

### 5.3 歌曲结构控制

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

- **组合标签**：用 `-` 连接子描述，如 `[Interlude - erhu, 10s]`
- ⚠️ 中文标注（如 `[A段]`、`[副歌]`）无效，必须使用英文标签

### 5.4 歌词纯净度铁律

🔴 **歌词区域绝对不得混入英文**：

- 括号内的英文描述会被 ACE 当作歌词解析，导致整首英文演唱（DS-渔利 v2 教训）
- 歌词中只保留：**结构标签 + 纯中文歌词**
- 所有英文描述/约束/说明 → 全部放在 **caption** 中
- 括号 `()` 在歌词中会被 ACE 解释为背景和声或旁白，不能用于写控制指令

### 5.5 歌词长度与审阅

- **歌词必须足够长**（>8 行中文，200-400 字）——短歌词会导致 LM 自由发挥补充内容，混入英文
- **老板审阅歌词**后再生成音乐，确保歌词质量可控（两步流程关键节点）

---

## 六、API 使用

### 6.1 端点

| 端点 | 方法 | 状态 | 说明 |
|------|------|------|------|
| `/v1/chat/completions` | POST | ✅ 可用 | 音乐生成（OpenAI 兼容） |
| `/v1/models` | GET | ✅ 可用 | 列出可用模型 |
| `/health` | GET | ✅ 可用 | 健康检查 |

> ⚠️ 旧的 `/release_task` + `/query_result` 异步流程端点已下线（返回 404）。

### 6.2 认证

```
Authorization: Bearer {ACE_API_KEY}
```

API Key 存储在 `.env` 文件中，通过 `ACE_API_KEY` 环境变量读取。

### 6.3 模型信息

```
ID: acemusic/acestep-v1.5-turbo
上下文长度: 4096 tokens
输入模态: text, audio
输出模态: audio, text
采样参数: temperature, top_p
```

### 6.4 请求格式（中文歌曲推荐写法）

```javascript
const body = {
  model: 'acemusic/acestep-v1.5-turbo',
  messages: [{
    role: 'user',
    content: `${caption}

vocal_language: zh
instrumental: false

LYRICS (Chinese, MUST sing exactly these in Mandarin, do NOT translate):
${lyrics}`
  }],
  max_tokens: 4000
};
```

- **中文歌词**：必须使用强约束指令 + `vocal_language: zh`（见 §5.1）
- **英文歌词**：无需额外提示

### 6.5 响应格式

```json
{
  "id": "chatcmpl-xxx",
  "model": "acemusic/acestep-v1.5-turbo",
  "choices": [{
    "message": {
      "role": "assistant",
      "content": "## Metadata\n**BPM:** 120\n**Duration:** 18s\n**Key:** A♭ major",
      "audio": [{
        "type": "audio_url",
        "audio_url": { "url": "data:audio/mpeg;base64,SUQzBAAAAAAAI1RTU0U..." }
      }]
    }
  }],
  "usage": { "total_tokens": 100 }
}
```

### 6.6 关键字段

| 路径 | 说明 |
|------|------|
| `choices[0].message.audio[0].audio_url.url` | base64 编码的 MP3 音频 |
| `choices[0].message.content` | 音乐元数据（有歌词时简化为 "Music generated successfully."） |

### 6.7 音频处理流程

```
响应 JSON → 提取 data:audio/mpeg;base64, 后的 base64 字符串
→ Buffer.from(base64, 'base64') → fs.writeFileSync(path/to/output.mp3)
```

### 6.8 错误码

| HTTP 状态码 | 说明 | 处理方式 |
|-------------|------|----------|
| 200 | 成功 | - |
| 400 | 请求无效 | 检查参数格式 |
| 401/403 | API Key 无效或已过期 | 检查 `.env` 中的 `ACE_API_KEY` |
| 404 | 端点不存在 | 检查 Base URL |
| 429 | 请求过于频繁 | 等待 30 秒后重试 |
| 500 | 服务器内部错误 | 稍后重试 |
| 504 | 超时（多为顶层 lyrics 字段导致） | 改用 content 传递歌词，延长超时至 360s |

---

## 七、部署与第三方平台

### 7.1 在线 API（推荐）

- **Base URL**: `https://api.acemusic.ai/v1`
- **认证**: `Authorization: Bearer <API_KEY>`
- **申请地址**: [acemusic.ai/api-key](https://acemusic.ai/api-key)

### 7.2 本地部署

```bash
# 方式一：官方仓库
git clone https://github.com/ace-step/ACE-Step-1.5.git
cd ACE-Step-1.5
uv run acestep-openrouter --host 0.0.0.0 --port 8002

# 方式二：pip 安装（生成命令）
pip install ace-step
ace-step generate -l lyrics.txt -t pop,piano,female vocal -o song.mp3
```

- **Gradio 界面**: `http://localhost:7860`
- **API 端点**: `http://localhost:8001`
- **优势**: 免费、无限制、数据私有

### 7.3 第三方平台

| 平台 | 说明 |
|------|------|
| deAPI.ai | 免费试用额度 |
| DeepInfra | `https://api.deepinfra.com/v1/inference/ACE-Step/acestep-v15-xl-sft` |
| fal.ai | 环境变量 `FAL_KEY` |
| WaveSpeedAI | 专用 API 服务 |

### 7.4 关键链接

| 资源 | URL |
|------|-----|
| 官方主仓库 | <https://github.com/ace-step/ACE-Step> |
| v1.5 代码库 | <https://github.com/ace-step/ACE-Step-1.5> |
| 在线 Demo | <https://huggingface.co/spaces/ACE-Step/ACE-Step> |
| 中文教程 | <https://github.com/ace-step/ACE-Step-1.5/blob/main/docs/zh/Tutorial.md> |
| API 文档 | <https://github.com/ace-step/ACE-Step-1.5/blob/main/docs/en/API.md> |
| Discord 社区 | <https://discord.gg/PeWDxrkdj7> |

---

## 八、参数配置建议

### 8.1 三阶工作流

| 场景 | 模式 | 说明 |
|------|------|------|
| 快速试听（草稿） | **Turbo 模式** | 8 步采样，速度优先 |
| 质量平衡（推荐） | **XL Turbo** | 质量/速度均衡 |
| 最终成品 | **Base 模式** | 27 步采样，质量优先 |

### 8.2 CFG（提示词跟随度）

| CFG 值 | 效果 |
|--------|------|
| 5-7 | 松（让模型自由发挥） |
| 10-12 | 紧（严格跟随提示词） |
| >15 | 容易产生杂音 |

### 8.3 Steps

- 超过 60 步后收益递减，不建议无脑拉高
- Turbo 模式默认 8 步即可

### 8.4 超时设置

- ACE API 处理中文长歌词需至少 **360 秒**（6 分钟），实际约 3-4 分钟
- 前端/脚本超时请设为 **360 秒**

---

## 九、常见问题排查

| 现象 | 排查方向 |
|------|----------|
| 歌词不唱出来 | 检查是否用了 `[Verse]`/`[Chorus]` 等段标，歌词是否放入了标签后的正文 |
| 人声糊/听不清 | 检查词速是否过快（>3 字/秒），BPM 是否双重设 |
| 风格不对味 | 检查标签是否超过 12 个、是否用乐器名代替抽象形容词 |
| 伴奏比人声大 | 检查 CFG 是否过高（>15），降低到 10-12 |
| 杂音/爆音 | CFG 超 15 或 steps 过高，降低 CFG |
| 中文发音不标准 | 检查是否使用 `vocal_language: zh` 强约束，或歌词是否过长 |
| 整首英文演唱 | 歌词区域混入了英文描述 → 全部移到 caption（见 §5.4） |
| 返回 504 | 可能误用了顶层 `lyrics` 字段 → 改用 content 传递（见 §5.1） |

---

## 十、与 Prod-Agent/music 的结合

### 10.1 技术栈定位

Prod-Agent/music 使用 **DeepSeek（歌词 + Prompt 生成）+ ACE Step1.5（音乐生成）**：

- ACE-Step 1.5 是项目的最佳选择——支持指定歌词 + 中文人声 + 双层提示词
- 不引入 HeartMuLa / Stable Audio 3（侧重纯音乐，与"带人声歌曲"定位不符）

### 10.2 生成要点

1. **标签层模板**：generate-prompt.js 生成的 `caption_en` 应遵循"8 维标签模板公式"（乐器 > 形容词，≤12 标签）
2. **BPM 软引导**：`caption_en` 中可写 BPM 作软提示，但不要作为结构化硬参数
3. **段标统一大写**：歌词层段标统一使用大写 `[Verse 1]`/`[Chorus]`（项目实测）
4. **词速控制**：中文歌词按 2-3 字/秒估算长度，避免超过 4096 tokens 上下文
5. **歌词纯净度**：歌词区域只有结构标签 + 纯中文，英文控制指令全部放 caption
6. **编辑四件套**：用户对结果不满意时，可引导选择 Retake（整体重来）/ Repaint（换风格）/ Extend（续写）/ Remix（改编）

### 10.3 music_prompt 字段使用指南

| 字段 | 建议 | 原因 |
|------|------|------|
| `bpm` | ❌ 不填 | 会限制旋律灵活性 |
| `key_scale` | ❌ 不填 | 模型会自动选择合适调式 |
| `chord_progression` | ❌ 不填 | 会固定和声走向，限制中文断句适配 |
| `caption_en` | ✅ 必填 | 风格氛围描述，最重要的字段 |
| `vocal_language` | ✅ 写在 content 文本中（非顶层字段） | Chat Completions 不支持顶层字段 |
| `vocal_style` | ✅ 推荐 | 描述人声特征 |
| `instruments` | ✅ 推荐 | 描述乐器配置 |
| `mood` | ✅ 推荐 | 情绪氛围词 |
| `special_notes` | ✅ 推荐 | 特殊要求 |
| `audio_format` | ✅ `"mp3"` | 固定值 |

### 10.4 快速检查清单

生成中文歌曲前，确认：

- [ ] 歌词保存为独立 `{歌名}.txt`（含 `[Verse]`/`[Chorus]` 结构标注）
- [ ] 歌词已通过老板审阅确认
- [ ] music_prompt 中**没有** `bpm`、`key_scale`、`chord_progression` 字段
- [ ] 歌词**不要**作为顶层 `lyrics` 字段（Chat Completions 不支持，返回 504）
- [ ] `vocal_language: zh` 和 `instrumental: false` 写在 `content` 文本中
- [ ] 歌词前加 `LYRICS (Chinese, MUST sing exactly these in Mandarin, do NOT translate):`
- [ ] 歌词长度足够（>8行中文，200-400字）
- [ ] `caption_en` 只描述风格/乐器/情绪，不包含歌词内容
- [ ] API 调用使用 360 秒超时
- [ ] **歌词区域无任何英文描述**（括号、注释等全部移除，控制指令放在 caption 中）
- [ ] 段落间有 `[Interlude]` 标签（避免段落连唱无间隔）
- [ ] Outro 后有 `[Instrumental - fade out]` 标签（避免唱完突兀结束）

---

## 变更记录

| 日期 | 变更 |
|------|------|
| 2026-08-23 | 合并 `ACE-Step1.5指南.md`、`ACE-Step1.5参考资料.md`、`ACE-Step1.5使用技巧.md` 为本专业指南；统一冲突点（段标大小写、BPM 策略、歌词传递方式）；后删除上述 3 个源文件及 `三个音乐生成模型对比.md`（内容已并入，本指南为唯一权威源） |
