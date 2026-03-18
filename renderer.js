const chatContainer = document.getElementById('chat-container')
const userInput = document.getElementById('user-input')
const sendBtn = document.getElementById('send-btn')
const statusEl = document.getElementById('status')
const modelSelect = document.getElementById('model-select')
const thinkCheckbox = document.getElementById('think-checkbox')

// 当前设置
let currentModel = 'qwen3.5:0.8b'
let thinkEnabled = false

// 消息历史
let messages = []
let isLoading = false
let unsubscribeStream = null
let unsubscribeThinkingStream = null

// 加载模型列表
async function loadModels() {
  try {
    const models = await window.ollamaAPI.getModels()
    modelSelect.innerHTML = ''
    models.forEach(model => {
      const option = document.createElement('option')
      option.value = model
      option.textContent = model
      if (model === currentModel) option.selected = true
      modelSelect.appendChild(option)
    })
    if (models.length > 0 && !models.includes(currentModel)) {
      currentModel = models[0]
      modelSelect.value = currentModel
    }
  } catch (error) {
    modelSelect.innerHTML = '<option value="">加载失败</option>'
  }
}

// 检查 ollama 状态
async function checkOllama() {
  const available = await window.ollamaAPI.check()
  if (available) {
    statusEl.textContent = '已连接'
    statusEl.className = 'status connected'
    updateSendButton()
  } else {
    statusEl.textContent = '未连接'
    statusEl.className = 'status disconnected'
    sendBtn.disabled = true
  }
}

// 更新发送按钮状态
function updateSendButton() {
  sendBtn.disabled = isLoading || !currentModel
}

// 创建消息元素（带 thinking 区域）
function createMessageElement(role) {
  const msgEl = document.createElement('div')
  msgEl.className = `message ${role}`

  if (role === 'assistant') {
    // 添加 spinner（初始隐藏）
    const spinner = document.createElement('div')
    spinner.className = 'spinner hidden'
    spinner.innerHTML = '<div class="spinner-dot"></div><div class="spinner-dot"></div><div class="spinner-dot"></div>'
    msgEl.appendChild(spinner)

    // 添加 thinking 区域
    const thinkingEl = document.createElement('div')
    thinkingEl.className = 'thinking-content hidden'
    msgEl.appendChild(thinkingEl)

    // 添加内容区域
    const contentEl = document.createElement('div')
    contentEl.className = 'message-content'
    msgEl.appendChild(contentEl)
  }

  chatContainer.appendChild(msgEl)
  return msgEl
}

// 更新消息内容
function updateMessageContent(msgEl, content, isThinking = false) {
  if (msgEl.classList.contains('assistant')) {
    const spinner = msgEl.querySelector('.spinner')
    const thinkingEl = msgEl.querySelector('.thinking-content')
    const contentEl = msgEl.querySelector('.message-content')

    if (isThinking) {
      // 隐藏 spinner，显示 thinking
      spinner.classList.add('hidden')
      thinkingEl.classList.remove('hidden')
      thinkingEl.textContent += content
    } else {
      // 隐藏 spinner，显示内容
      spinner.classList.add('hidden')
      contentEl.textContent += content
    }
  } else {
    msgEl.textContent += content
  }
  scrollToBottom()
}

// 显示 spinner
function showMessageSpinner(msgEl) {
  const spinner = msgEl.querySelector('.spinner')
  if (spinner) {
    spinner.classList.remove('hidden')
  }
  scrollToBottom()
}

// 添加消息到聊天界面
function addMessage(role, content) {
  const msgEl = document.createElement('div')
  msgEl.className = `message ${role}`
  msgEl.textContent = content
  chatContainer.appendChild(msgEl)
  scrollToBottom()
}

// 滚动到底部
function scrollToBottom() {
  chatContainer.scrollTop = chatContainer.scrollHeight
}

// 发送消息
async function sendMessage() {
  const content = userInput.value.trim()
  if (!content || isLoading || !currentModel) return

  // 清空输入
  userInput.value = ''
  userInput.style.height = 'auto'

  // 添加用户消息
  messages.push({ role: 'user', content })
  addMessage('user', content)

  // 设置加载状态
  isLoading = true
  updateSendButton()
  sendBtn.textContent = '发送中...'

  // 创建助手消息元素（带 spinner）
  const msgEl = createMessageElement('assistant')
  showMessageSpinner(msgEl)

  try {
    // 订阅 thinking 流式响应
    unsubscribeThinkingStream = window.ollamaAPI.onStreamThinking((chunk) => {
      updateMessageContent(msgEl, chunk, true)
    })

    // 订阅内容流式响应
    unsubscribeStream = window.ollamaAPI.onStream((chunk) => {
      updateMessageContent(msgEl, chunk, false)
    })

    // 发送请求
    const response = await window.ollamaAPI.chat(messages, currentModel, thinkEnabled)

    // 添加到历史
    messages.push({
      role: 'assistant',
      content: response.content,
      thinking: response.thinking || undefined
    })
  } catch (error) {
    // 移除最后的助手消息
    const lastMsg = chatContainer.lastElementChild
    if (lastMsg && lastMsg.classList.contains('assistant')) {
      lastMsg.remove()
    }
    addMessage('error', `错误: ${error.message}`)
  } finally {
    // 清理
    if (unsubscribeStream) {
      unsubscribeStream()
      unsubscribeStream = null
    }
    if (unsubscribeThinkingStream) {
      unsubscribeThinkingStream()
      unsubscribeThinkingStream = null
    }
    isLoading = false
    updateSendButton()
    sendBtn.textContent = '发送'
  }
}

// 事件监听
sendBtn.addEventListener('click', sendMessage)

userInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    sendMessage()
  }
})

// 自动调整输入框高度
userInput.addEventListener('input', () => {
  userInput.style.height = 'auto'
  userInput.style.height = Math.min(userInput.scrollHeight, 120) + 'px'
})

// 模型选择
modelSelect.addEventListener('change', (e) => {
  currentModel = e.target.value
  // 切换模型时清空对话历史
  messages = []
  chatContainer.innerHTML = '<div class="welcome"><p>模型已切换，开始新对话</p></div>'
})

// Think 开关
thinkCheckbox.addEventListener('change', (e) => {
  thinkEnabled = e.target.checked
})

// 初始化
loadModels()
checkOllama()

// 定期检查连接状态
setInterval(checkOllama, 30000)