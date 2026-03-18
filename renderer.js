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
const imageInput = document.getElementById('image-input')
const imagePreview = document.getElementById('image-preview')
const settingsBtn = document.getElementById('settings-btn')
const systemPromptModal = document.getElementById('system-prompt-modal')
const closeModalBtn = document.getElementById('close-modal')
const systemPromptInput = document.getElementById('system-prompt-input')
const saveSystemPromptBtn = document.getElementById('save-system-prompt')

// 当前设置
let currentModel = 'qwen3.5:0.8b'
let thinkEnabled = false
let systemPrompt = ''

// 当前会话
let currentChatId = null
let messages = []
let isLoading = false
let unsubscribeStream = null
let unsubscribeThinkingStream = null

// 待发送的图片
let pendingImages = []

// ============ System Prompt 管理 ============

function loadSystemPrompt() {
  systemPrompt = localStorage.getItem('ollama-system-prompt') || ''
  systemPromptInput.value = systemPrompt
  updateSettingsBtnStyle()
}

function saveSystemPromptToStorage() {
  systemPrompt = systemPromptInput.value.trim()
  localStorage.setItem('ollama-system-prompt', systemPrompt)
  updateSettingsBtnStyle()
}

function updateSettingsBtnStyle() {
  if (systemPrompt) {
    settingsBtn.classList.add('has-prompt')
  } else {
    settingsBtn.classList.remove('has-prompt')
  }
}

function openSystemPromptModal() {
  systemPromptModal.classList.add('active')
  systemPromptInput.focus()
}

function closeSystemPromptModal() {
  systemPromptModal.classList.remove('active')
}

settingsBtn.addEventListener('click', openSystemPromptModal)
closeModalBtn.addEventListener('click', closeSystemPromptModal)
saveSystemPromptBtn.addEventListener('click', () => {
  saveSystemPromptToStorage()
  closeSystemPromptModal()
})

// 点击模态框外部关闭
systemPromptModal.addEventListener('click', (e) => {
  if (e.target === systemPromptModal) {
    closeSystemPromptModal()
  }
})

// ESC 关闭模态框
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && systemPromptModal.classList.contains('active')) {
    closeSystemPromptModal()
  }
})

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
      addMessage('user', msg.content, msg.images)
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

// ============ 图片处理 ============

imageInput.addEventListener('change', (e) => {
  const files = Array.from(e.target.files)
  processImageFiles(files)
  imageInput.value = '' // 允许重复选择同一文件
})

function processImageFiles(files) {
  files.forEach(file => {
    if (!file.type.startsWith('image/')) return
    const reader = new FileReader()
    reader.onload = (event) => {
      const base64 = event.target.result.split(',')[1]
      const dataUrl = event.target.result
      pendingImages.push({ base64, dataUrl })
      renderImagePreview()
    }
    reader.readAsDataURL(file)
  })
}

function renderImagePreview() {
  imagePreview.innerHTML = ''
  pendingImages.forEach((img, index) => {
    const item = document.createElement('div')
    item.className = 'image-preview-item'

    const imgEl = document.createElement('img')
    imgEl.src = img.dataUrl

    const removeBtn = document.createElement('button')
    removeBtn.className = 'image-preview-remove'
    removeBtn.textContent = '×'
    removeBtn.onclick = () => {
      pendingImages.splice(index, 1)
      renderImagePreview()
    }

    item.appendChild(imgEl)
    item.appendChild(removeBtn)
    imagePreview.appendChild(item)
  })
}

function clearPendingImages() {
  pendingImages = []
  imagePreview.innerHTML = ''
}

// ============ 拖拽图片支持 ============

const dropOverlay = document.createElement('div')
dropOverlay.className = 'drop-overlay'
dropOverlay.innerHTML = '<div class="drop-content"><span>📷</span><p>释放图片到这里</p></div>'
document.body.appendChild(dropOverlay)

let dragCounter = 0

document.addEventListener('dragenter', (e) => {
  e.preventDefault()
  dragCounter++
  if (hasImageFiles(e.dataTransfer)) {
    dropOverlay.classList.add('active')
  }
})

document.addEventListener('dragleave', (e) => {
  e.preventDefault()
  dragCounter--
  if (dragCounter === 0) {
    dropOverlay.classList.remove('active')
  }
})

document.addEventListener('dragover', (e) => {
  e.preventDefault()
})

document.addEventListener('drop', (e) => {
  e.preventDefault()
  dragCounter = 0
  dropOverlay.classList.remove('active')

  const files = Array.from(e.dataTransfer.files)
  const imageFiles = files.filter(f => f.type.startsWith('image/'))
  if (imageFiles.length > 0) {
    processImageFiles(imageFiles)
  }
})

function hasImageFiles(dataTransfer) {
  if (!dataTransfer.types.includes('Files')) return false
  // 我们无法在 dragenter 时检查文件类型，所以假设可能有图片
  return true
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
  smartScrollToBottom()
}

function showMessageSpinner(msgEl) {
  const spinner = msgEl.querySelector('.spinner')
  if (spinner) {
    spinner.classList.remove('hidden')
  }
  smartScrollToBottom()
}

function addMessage(role, content, images = null) {
  const msgEl = document.createElement('div')
  msgEl.className = `message ${role}`

  // 如果有图片，先显示图片
  if (images && images.length > 0) {
    const imagesContainer = document.createElement('div')
    imagesContainer.className = 'message-images'
    images.forEach(img => {
      const imgEl = document.createElement('img')
      imgEl.src = img.dataUrl || `data:image/jpeg;base64,${img.base64 || img}`
      imagesContainer.appendChild(imgEl)
    })
    msgEl.appendChild(imagesContainer)
  }

  // 添加文本内容
  if (content) {
    const textEl = document.createElement('div')
    textEl.className = 'message-text'
    textEl.textContent = content
    msgEl.appendChild(textEl)
  }

  chatContainer.appendChild(msgEl)
  smartScrollToBottom()
}

// 智能滚动：只在用户未手动滚动时自动滚动
let autoScrollEnabled = true

function isAtBottom() {
  const threshold = 100
  return chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight < threshold
}

function smartScrollToBottom() {
  if (autoScrollEnabled) {
    chatContainer.scrollTop = chatContainer.scrollHeight
  }
}

function forceScrollToBottom() {
  autoScrollEnabled = true
  chatContainer.scrollTop = chatContainer.scrollHeight
}

// 用户用鼠标滚轮滚动时，禁用自动滚动
chatContainer.addEventListener('wheel', (e) => {
  // 向上滚动
  if (e.deltaY < 0) {
    autoScrollEnabled = false
  }
  // 向下滚动到底部时，恢复自动滚动
  if (e.deltaY > 0 && isAtBottom()) {
    autoScrollEnabled = true
  }
})

// 触摸设备支持
chatContainer.addEventListener('touchstart', () => {
  autoScrollEnabled = false
}, { passive: true })

chatContainer.addEventListener('touchend', () => {
  if (isAtBottom()) {
    autoScrollEnabled = true
  }
}, { passive: true })

function scrollToBottom() {
  chatContainer.scrollTop = chatContainer.scrollHeight
}

// ============ 发送消息 ============

async function sendMessage() {
  const content = userInput.value.trim()
  const hasImages = pendingImages.length > 0

  if ((!content && !hasImages) || isLoading || !currentModel) return

  userInput.value = ''
  userInput.style.height = 'auto'

  // 构建用户消息
  const userMessage = { role: 'user', content }
  if (hasImages) {
    userMessage.images = pendingImages.map(img => ({ base64: img.base64, dataUrl: img.dataUrl }))
    userMessage.imageBase64List = pendingImages.map(img => img.base64) // 用于发送给 API
  }

  messages.push(userMessage)
  addMessage('user', content, userMessage.images)

  // 清空待发送图片
  clearPendingImages()

  // 发送消息时强制滚动到底部
  forceScrollToBottom()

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

    // 准备发送给 API 的消息（用 base64 字符串数组）
    let apiMessages = messages.map(msg => ({
      role: msg.role,
      content: msg.content,
      ...(msg.imageBase64List ? { images: msg.imageBase64List } : {})
    }))

    // 如果有 system prompt，添加到消息开头
    if (systemPrompt) {
      apiMessages = [
        { role: 'system', content: systemPrompt },
        ...apiMessages
      ]
    }

    const response = await window.ollamaAPI.chat(apiMessages, currentModel, thinkEnabled)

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
  loadSystemPrompt()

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