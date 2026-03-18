const chatContainer = document.getElementById('chat-container')
const userInput = document.getElementById('user-input')
const sendBtn = document.getElementById('send-btn')
const statusEl = document.getElementById('status')
const modelSelect = document.getElementById('model-select')
const thinkCheckbox = document.getElementById('think-checkbox')
const chatList = document.getElementById('chat-list')
const newChatBtn = document.getElementById('new-chat-btn')
const toggleSidebarBtn = document.getElementById('toggle-sidebar')
const sidebar = document.querySelector('.sidebar')

// 当前设置
let currentModel = 'qwen3.5:0.8b'
let thinkEnabled = false

// 当前会话
let currentChatId = null
let messages = []
let isLoading = false
let unsubscribeStream = null
let unsubscribeThinkingStream = null

// ============ 会话历史管理 ============

function getConversations() {
  const data = localStorage.getItem('ollama-conversations')
  return data ? JSON.parse(data) : []
}

function saveConversations(conversations) {
  localStorage.setItem('ollama-conversations', JSON.stringify(conversations))
}

function getCurrentConversation() {
  const conversations = getConversations()
  return conversations.find(c => c.id === currentChatId)
}

function saveCurrentConversation() {
  if (!currentChatId || messages.length === 0) return

  const conversations = getConversations()
  const index = conversations.findIndex(c => c.id === currentChatId)

  const conversation = {
    id: currentChatId,
    title: generateTitle(messages),
    model: currentModel,
    thinkEnabled,
    messages: messages,
    updatedAt: Date.now()
  }

  if (index >= 0) {
    conversations[index] = conversation
  } else {
    conversations.unshift(conversation)
  }

  saveConversations(conversations)
  renderChatList()
}

function generateTitle(messages) {
  const firstUserMsg = messages.find(m => m.role === 'user')
  if (firstUserMsg) {
    return firstUserMsg.content.slice(0, 30) + (firstUserMsg.content.length > 30 ? '...' : '')
  }
  return '新对话'
}

function createNewChat() {
  currentChatId = Date.now().toString()
  messages = []
  renderChatList()
  renderMessages()
  chatContainer.innerHTML = '<div class="welcome"><p>选择模型开始对话</p></div>'
}

function loadChat(chatId) {
  currentChatId = chatId
  const conversations = getConversations()
  const conversation = conversations.find(c => c.id === chatId)

  if (conversation) {
    messages = conversation.messages || []
    currentModel = conversation.model || currentModel
    thinkEnabled = conversation.thinkEnabled || false
    modelSelect.value = currentModel
    thinkCheckbox.checked = thinkEnabled
  } else {
    messages = []
  }

  renderChatList()
  renderMessages()
}

function deleteChat(chatId) {
  let conversations = getConversations()
  conversations = conversations.filter(c => c.id !== chatId)
  saveConversations(conversations)

  if (currentChatId === chatId) {
    const remaining = conversations[0]
    if (remaining) {
      loadChat(remaining.id)
    } else {
      createNewChat()
    }
  } else {
    renderChatList()
  }
}

function renderChatList() {
  const conversations = getConversations()
  chatList.innerHTML = ''

  conversations.forEach(conv => {
    const item = document.createElement('div')
    item.className = `chat-item ${conv.id === currentChatId ? 'active' : ''}`

    const title = document.createElement('span')
    title.className = 'chat-item-title'
    title.textContent = conv.title

    const deleteBtn = document.createElement('button')
    deleteBtn.className = 'chat-item-delete'
    deleteBtn.textContent = '×'
    deleteBtn.onclick = (e) => {
      e.stopPropagation()
      deleteChat(conv.id)
    }

    item.appendChild(title)
    item.appendChild(deleteBtn)
    item.onclick = () => loadChat(conv.id)

    chatList.appendChild(item)
  })
}

function renderMessages() {
  chatContainer.innerHTML = ''

  if (messages.length === 0) {
    chatContainer.innerHTML = '<div class="welcome"><p>选择模型开始对话</p></div>'
    return
  }

  messages.forEach(msg => {
    if (msg.role === 'user') {
      addMessage('user', msg.content)
    } else if (msg.role === 'assistant') {
      const msgEl = createMessageElement('assistant')
      if (msg.thinking) {
        updateMessageContent(msgEl, msg.thinking, true)
      }
      if (msg.content) {
        updateMessageContent(msgEl, msg.content, false)
      }
    }
  })
}

// ============ 模型和连接管理 ============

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

function updateSendButton() {
  sendBtn.disabled = isLoading || !currentModel
}

// ============ 消息渲染 ============

function createMessageElement(role) {
  const msgEl = document.createElement('div')
  msgEl.className = `message ${role}`

  if (role === 'assistant') {
    const spinner = document.createElement('div')
    spinner.className = 'spinner hidden'
    spinner.innerHTML = '<div class="spinner-dot"></div><div class="spinner-dot"></div><div class="spinner-dot"></div>'
    msgEl.appendChild(spinner)

    const thinkingEl = document.createElement('div')
    thinkingEl.className = 'thinking-content hidden'
    msgEl.appendChild(thinkingEl)

    const contentEl = document.createElement('div')
    contentEl.className = 'message-content'
    msgEl.appendChild(contentEl)
  }

  chatContainer.appendChild(msgEl)
  return msgEl
}

function updateMessageContent(msgEl, content, isThinking = false) {
  if (msgEl.classList.contains('assistant')) {
    const spinner = msgEl.querySelector('.spinner')
    const thinkingEl = msgEl.querySelector('.thinking-content')
    const contentEl = msgEl.querySelector('.message-content')

    if (isThinking) {
      spinner.classList.add('hidden')
      thinkingEl.classList.remove('hidden')
      thinkingEl.textContent += content
    } else {
      spinner.classList.add('hidden')
      contentEl.textContent += content
    }
  } else {
    msgEl.textContent += content
  }
  scrollToBottom()
}

function showMessageSpinner(msgEl) {
  const spinner = msgEl.querySelector('.spinner')
  if (spinner) {
    spinner.classList.remove('hidden')
  }
  scrollToBottom()
}

function addMessage(role, content) {
  const msgEl = document.createElement('div')
  msgEl.className = `message ${role}`
  msgEl.textContent = content
  chatContainer.appendChild(msgEl)
  scrollToBottom()
}

function scrollToBottom() {
  chatContainer.scrollTop = chatContainer.scrollHeight
}

// ============ 发送消息 ============

async function sendMessage() {
  const content = userInput.value.trim()
  if (!content || isLoading || !currentModel) return

  userInput.value = ''
  userInput.style.height = 'auto'

  messages.push({ role: 'user', content })
  addMessage('user', content)

  isLoading = true
  updateSendButton()
  sendBtn.textContent = '发送中...'

  const msgEl = createMessageElement('assistant')
  showMessageSpinner(msgEl)

  try {
    unsubscribeThinkingStream = window.ollamaAPI.onStreamThinking((chunk) => {
      updateMessageContent(msgEl, chunk, true)
    })

    unsubscribeStream = window.ollamaAPI.onStream((chunk) => {
      updateMessageContent(msgEl, chunk, false)
    })

    const response = await window.ollamaAPI.chat(messages, currentModel, thinkEnabled)

    messages.push({
      role: 'assistant',
      content: response.content,
      thinking: response.thinking || undefined
    })

    // 保存会话
    saveCurrentConversation()
  } catch (error) {
    const lastMsg = chatContainer.lastElementChild
    if (lastMsg && lastMsg.classList.contains('assistant')) {
      lastMsg.remove()
    }
    addMessage('error', `错误: ${error.message}`)
    // 移除失败的用户消息
    messages.pop()
  } finally {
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

// ============ 事件监听 ============

sendBtn.addEventListener('click', sendMessage)

userInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    sendMessage()
  }
})

userInput.addEventListener('input', () => {
  userInput.style.height = 'auto'
  userInput.style.height = Math.min(userInput.scrollHeight, 120) + 'px'
})

modelSelect.addEventListener('change', (e) => {
  currentModel = e.target.value
})

thinkCheckbox.addEventListener('change', (e) => {
  thinkEnabled = e.target.checked
})

newChatBtn.addEventListener('click', createNewChat)

toggleSidebarBtn.addEventListener('click', () => {
  sidebar.classList.toggle('hidden')
})

// ============ 初始化 ============

function init() {
  loadModels()
  checkOllama()

  const conversations = getConversations()
  if (conversations.length > 0) {
    loadChat(conversations[0].id)
  } else {
    createNewChat()
  }

  renderChatList()
}

init()

setInterval(checkOllama, 30000)