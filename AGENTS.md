# Ollama Chat - Project Context

## 项目概述
Electron 桌面聊天应用，使用 Ollama API 与本地 LLM 模型交互。

## 技术栈
- **前端**: 纯 HTML/CSS/JavaScript（无框架）
- **桌面框架**: Electron v33
- **后端 API**: Ollama (http://localhost:11434)
- **默认模型**: qwen3.5:0.8b（支持 vision、thinking、tools）

## 项目结构
```
ollama_fun/
├── package.json        # 项目配置，依赖 electron
├── main.js             # Electron 主进程
│   ├── createWindow()  # 创建窗口
│   ├── ollama-chat     # IPC: 聊天请求（流式），支持 model/think 参数
│   ├── ollama-check    # IPC: 检查 Ollama 连接状态
│   └── ollama-models   # IPC: 获取可用模型列表
├── preload.js          # 预加载脚本，暴露 ollamaAPI 给渲染进程
│   ├── chat()          # 发送聊天消息
│   ├── onStream()      # 监听流式内容响应
│   ├── onStreamThinking() # 监听 thinking 内容响应
│   ├── check()         # 检查连接
│   └── getModels()     # 获取模型列表
├── index.html          # UI 布局
├── renderer.js         # 渲染进程逻辑
└── styles.css          # 样式（深色主题）
```

## 已实现功能

### 1. 聊天核心
- 流式响应（打字机效果）
- 支持 thinking 模式（显示模型思考过程，浅色显示）
- 响应时显示 spinner 动画
- 智能滚动：自动滚动到底部，但用户滚动后停止强制滚动

### 2. 模型控制
- 模型选择下拉框（从 Ollama 动态获取）
- Think 开关（控制是否启用思考模式）
- System Prompt 配置（通过模态框设置，持久化到 localStorage）

### 3. 图片支持
- 点击按钮上传图片
- 拖拽图片到窗口
- 图片预览（可删除）
- Base64 编码发送给 API
- 支持的图片格式：常见格式（JPEG、PNG、GIF、WebP、BMP）通过 Go 标准库 image.Decode

### 4. 会话历史
- 左侧边栏显示对话列表
- localStorage 持久化
- 自动生成对话标题（取首条消息前 30 字符）
- 切换模型时清空当前对话历史
- 删除对话

### 5. UI 设计
- 现代深色主题
- CSS 变量定义颜色系统
- 渐变色用户消息气泡
- 平滑动画过渡
- 响应式布局

## Ollama API 使用

### 聊天请求格式
```javascript
POST http://localhost:11434/api/chat
{
  "model": "qwen3.5:0.8b",
  "messages": [
    { "role": "system", "content": "..." },  // 可选
    { "role": "user", "content": "...", "images": ["base64..."] },  // images 可选
    { "role": "assistant", "content": "..." }
  ],
  "think": false,  // 是否启用思考模式
  "stream": true   // 流式响应
}
```

### 流式响应格式
每行一个 JSON 对象：
```json
{"message": {"role": "assistant", "content": "Hello", "thinking": "..."}}  // thinking 可选
```

### 获取模型列表
```
GET http://localhost:11434/api/tags
```

## 关键实现细节

### 智能滚动逻辑 (renderer.js)
- `autoScrollEnabled` 标志控制是否自动滚动
- 监听 `wheel` 事件：向上滚动时禁用自动滚动
- 用户滚动到底部时恢复自动滚动
- 发送新消息时强制滚动到底部

### 图片处理流程
1. 用户选择/拖拽图片
2. FileReader 读取为 dataURL
3. 提取 base64 部分存储到 `pendingImages`
4. 发送消息时添加到 `images` 字段
5. 显示时用 dataURL 渲染

### System Prompt
- 存储在 localStorage (`ollama-system-prompt`)
- 发送消息时作为第一条 system 消息插入
- 设置按钮高亮显示是否有配置

## Git 提交历史
```
9666996 Add image upload with drag-drop and smart auto-scroll
e045bb4 Add chat history with sidebar
2522365 Add thinking display and spinner
9fafe83 Fix: correctly pass model and think params to ollama API
83d79c8 Add model selector and think toggle
68ff2e4 Add .gitignore, remove node_modules from tracking
7033773 Initial commit: basic electron chat app with ollama integration
```

## 远程仓库
https://github.com/rUrU516/ollama-chat

## 运行方式
```bash
cd /Users/zhuoru/fiture/ollama_fun
npm install  # 首次运行
npm start    # 启动应用
```

## 依赖
- Node.js v25.8.0
- npm 11.11.0
- Ollama 0.17.7（需本地运行）

## 用户偏好
- 用户名: rUrU
- 语言: 中文回复
- 风格: 诚实露骨，不拍马屁
- 工作方式: 先讨论后动手，逐步解释