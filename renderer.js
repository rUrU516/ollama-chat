const chatContainer = document.getElementById('chat-container')
const userInput = document.getElementById('user-input')
const sendBtn = document.getElementById('send-btn')
const statusEl = document.getElementById('status')

// 消息历史
let messages = []
let isLoading = false
let unsubscribeStream = null

// 检查 ollama 状态
async function checkOllama() {
  const available = await window.ollamaAPI.check()
  if (available) {
    statusEl.textContent = '已连接'
    statusEl.className = 'status connected'
    sendBtn.disabled = false
  } else {
    statusEl.textContent = '未连接'
    statusEl.className = 'status disconnected'
    sendBtn.disabled = true
  }
}

// 添加消息到聊天界面
function addMessage(role, content, isStreaming = false) {
  // 如果是流式更新的助手消息，找到最后一条助手消息
  if (isStreaming && role === 'assistant') {
    const lastMsg = chatContainer.lastElementChild
    if (lastMsg && lastMsg.classList.contains('assistant')) {
      lastMsg.textContent += content
      scrollToBottom()
      return
    }
  }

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
  if (!content || isLoading) return

  // 清空输入
  userInput.value = ''
  userInput.style.height = 'auto'

  // 添加用户消息
  messages.push({ role: 'user', content })
  addMessage('user', content)

  // 设置加载状态
  isLoading = true
  sendBtn.disabled = true
  sendBtn.textContent = '发送中...'

  // 创建助手消息占位
  addMessage('assistant', '')

  try {
    // 订阅流式响应
    unsubscribeStream = window.ollamaAPI.onStream((chunk) => {
      addMessage('assistant', chunk, true)
    })

    // 发送请求
    const response = await window.ollamaAPI.chat(messages)

    // 添加到历史
    messages.push({ role: 'assistant', content: response })
  } catch (error) {
    // 移除最后的空助手消息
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
    isLoading = false
    sendBtn.disabled = false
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

// 初始化
checkOllama()

// 定期检查连接状态
setInterval(checkOllama, 30000)