const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const http = require('http')

const OLLAMA_HOST = 'http://localhost:11434'

function createWindow() {
  const win = new BrowserWindow({
    width: 900,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  win.loadFile('index.html')
}

// 处理 ollama 聊天请求（流式）
ipcMain.handle('ollama-chat', async (event, { messages, model, think }) => {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify({
      model: model || 'qwen3.5:0.8b',
      messages: messages,
      think: think || false,
      stream: true
    })

    const req = http.request(
      `${OLLAMA_HOST}/api/chat`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        }
      },
      (res) => {
        let fullContent = ''
        let fullThinking = ''

        res.on('data', (chunk) => {
          const lines = chunk.toString().split('\n').filter(line => line.trim())
          for (const line of lines) {
            try {
              const data = JSON.parse(line)
              if (data.message) {
                // 处理 thinking 内容
                if (data.message.thinking) {
                  fullThinking += data.message.thinking
                  event.sender.send('ollama-stream-thinking', data.message.thinking)
                }
                // 处理 content 内容
                if (data.message.content) {
                  fullContent += data.message.content
                  event.sender.send('ollama-stream', data.message.content)
                }
              }
            } catch (e) {
              // 忽略解析错误
            }
          }
        })

        res.on('end', () => {
          resolve({ content: fullContent, thinking: fullThinking })
        })
      }
    )

    req.on('error', (e) => {
      reject(e)
    })

    req.write(postData)
    req.end()
  })
})

// 检查 ollama 是否可用
ipcMain.handle('ollama-check', async () => {
  return new Promise((resolve) => {
    const req = http.get(`${OLLAMA_HOST}/api/tags`, (res) => {
      resolve(res.statusCode === 200)
    })
    req.on('error', () => resolve(false))
    req.setTimeout(3000, () => {
      req.destroy()
      resolve(false)
    })
  })
})

// 获取可用模型列表
ipcMain.handle('ollama-models', async () => {
  return new Promise((resolve, reject) => {
    http.get(`${OLLAMA_HOST}/api/tags`, (res) => {
      let data = ''
      res.on('data', (chunk) => { data += chunk })
      res.on('end', () => {
        try {
          const json = JSON.parse(data)
          const models = json.models?.map(m => m.name) || []
          resolve(models)
        } catch (e) {
          reject(e)
        }
      })
    }).on('error', reject)
  })
})

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})