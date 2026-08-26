# CodeBuddy Credits 耗尽时的本地/第三方模型备份方案

## 背景

CodeBuddy IDE 插件的 AI 能力依赖内置 Credits（如每月 500 额度）。一旦 Credits 耗尽，代码开发工作就会中断。

CodeBuddy 支持通过 `models.json` 配置文件接入任意 **OpenAI 兼容 API** 的自定义模型，可在 Credits 耗尽时无缝切换到备用模型继续工作。

## 方案选型

| 备选方案 | 编码能力 | 工具调用 | 成本 | 安装成本 |
|---------|---------|---------|------|---------|
| **DeepSeek API** | 强（接近 GPT-4） | ✅ 完整支持 | ~¥1/百万token | 零安装 |
| 本地 Ollama + Qwen2.5-Coder-7B | 中等 | ⚠️ 取决于模型 | 免费 | 需下载 4.5GB 模型 |
| 本地 Shimmy + GGUF | 中等 | ❌ 不确认支持 | 免费 | 需下载模型 |

**推荐首选 DeepSeek API**：零安装、编码能力强、工具调用完整、价格极低。

## 配置步骤（通用）

### 第 1 步：获取 API Key

以 DeepSeek 为例，前往 [platform.deepseek.com](https://platform.deepseek.com) 注册并获取 API Key。

### 第 2 步：找到 CodeBuddy 配置文件路径

| 级别 | 路径 | 建议 |
|------|------|------|
| 项目级 | `<项目根>/.codebuddy/models.json` | ✅ 推荐，仅当前项目生效 |
| 用户级 | `~/.codebuddy/models.json` | 全局生效，所有项目可用 |

### 第 3 步：创建 `models.json`

```json
{
  "models": [
    {
      "id": "deepseek-chat",
      "name": "DeepSeek V4-Pro (备份)",
      "vendor": "DeepSeek",
      "apiKey": "<YOUR_DEEPSEEK_API_KEY>",
      "maxInputTokens": 128000,
      "maxOutputTokens": 4096,
      "url": "https://api.deepseek.com/v1/chat/completions",
      "supportsToolCall": true,
      "supportsImages": false
    }
  ]
}
```

**字段说明**：

| 字段 | 必填 | 说明 |
|------|------|------|
| `id` | ✅ | 模型唯一标识，不可重复 |
| `name` | 否 | 模型选择器中的显示名称 |
| `vendor` | 否 | 供应商名称，如 `DeepSeek`、`OpenAI` |
| `apiKey` | 否 | **实际 API Key 值（明文）**，非环境变量名 |
| `maxInputTokens` | 否 | 最大输入 token 数，DeepSeek 为 128000 |
| `maxOutputTokens` | 否 | 最大输出 token 数，DeepSeek V4-Pro 为 4096 |
| `url` | 否 | **必须以 `/chat/completions` 结尾的完整路径** |
| `supportsToolCall` | 否 | 是否支持 tool_calls/function_calling。CodeBuddy 依赖此能力，务必设为 `true` |
| `supportsImages` | 否 | 是否支持多模态图片输入 |

### 第 4 步：排除 API Key 入仓（重要！）

`apiKey` 字段必须填写明文值，因此配置文件必须在 `.gitignore` 中排除：

```gitignore
# CodeBuddy 模型配置（含 API Key，不可提交）
.codebuddy/models.json
```

### 第 5 步：验证

1. CodeBuddy 配置文件保存后会自动热重载（约 1 秒延迟）
2. 打开 CodeBuddy 面板，在模型选择下拉列表中应出现带 **custom** 标签的模型
3. 切换到该模型，发送一条简单消息测试

## 使用方式

日常使用 CodeBuddy 默认模型（消耗 Credits）。当 Credits 不足时：

1. 点击 CodeBuddy 面板顶部的模型选择器
2. 切换到 **"DeepSeek V4-Pro (备份)"**
3. 继续正常工作，功能无损

> **成本提示**：DeepSeek API 约 ¥1/百万 token。一次完整的 CodeBuddy 代码重构会话通常消耗 10K-50K token，成本不到 ¥0.05。

## 扩展到其他 API Provider

`models.json` 支持任何 OpenAI 兼容的 API 端点，常见 Provider 的 `url` 配置：

| Provider | url |
|----------|-----|
| DeepSeek | `https://api.deepseek.com/v1/chat/completions` |
| OpenAI | `https://api.openai.com/v1/chat/completions` |
| 智谱 GLM | `https://open.bigmodel.cn/api/paas/v4/chat/completions` |
| 通义千问 | `https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions` |
| Moonshot Kimi | `https://api.moonshot.cn/v1/chat/completions` |
| 本地 Ollama | `http://localhost:11434/v1/chat/completions` |

本地 Ollama 接入示例：

```json
{
  "id": "qwen-coder-local",
  "name": "Qwen2.5-Coder (本机)",
  "vendor": "Ollama",
  "url": "http://localhost:11434/v1/chat/completions",
  "apiKey": "ollama",
  "maxInputTokens": 32768,
  "maxOutputTokens": 4096,
  "supportsToolCall": true
}
```

> ⚠️ 本地模型使用 `"apiKey": "ollama"`（任意非空字符串即可，Ollama 不校验 Key）。

## 本项目实际配置

- **配置文件**：`/workspace/.codebuddy/models.json`
- **Git 排除**：已在 `/workspace/.gitignore` 中排除
- **备用模型**：DeepSeek V4-Pro (`deepseek-chat`)，128K 上下文
- **验证状态**：配置文件保存后自动热生效

---

> **相关文档**：[CodeBuddy 官方 - 模型配置](https://cloud.tencent.com.cn/document/product/1749/116119)
