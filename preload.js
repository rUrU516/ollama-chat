const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('ollamaAPI', {
  // 发送聊天消息，返回完整响应
  chat: (messages, model, think) => ipcRenderer.invoke('ollama-chat', { messages, model, think }),

  // 监听流式响应
  onStream: (callback) => {
    const handler = (event, content) => callback(content)
    ipcRenderer.on('ollama-stream', handler)
    return () => ipcRenderer.removeListener('ollama-stream', handler)
  },

  // 监听 thinking 流式响应
  onStreamThinking: (callback) => {
    const handler = (event, content) => callback(content)
    ipcRenderer.on('ollama-stream-thinking', handler)
    return () => ipcRenderer.removeListener('ollama-stream-thinking', handler)
  },

  // 检查 ollama 是否可用
  check: () => ipcRenderer.invoke('ollama-check'),

  // 获取可用模型列表
  getModels: () => ipcRenderer.invoke('ollama-models')
})