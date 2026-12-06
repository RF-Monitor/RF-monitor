const { app, BrowserWindow ,ipcMain,Tray,Menu, Notification} = require('electron')
const { dialog, shell } = require("electron");
const { autoUpdater } = require("electron-updater");
const path = require('path');
const storage = require('electron-localstorage');
const fs = require('fs');
const { start } = require('repl');
const isDevelopment = process.env.NODE_ENV !== "production";
const config = require('./config/index');

let broadcastEvent = null;
let broadcastState = null;

let services = {};
const version = "3.2.0";

async function checkUpdate(currentVer) {
  try {
    const response = await fetch(`https://${config.get("server_url")}/monitorVersion`, {
      timeout: 5000
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const text = await response.text();

    if (currentVer !== text) {
      return { status: "New update available", ver: text };
    } else {
      return { status: "Already latest version", ver: text };
    }

  } catch (err) {
    console.error("[checkUpdate] fetch failed:", err.message);
    return { status: "Update check failed", error: err.message };
  }
}


function showUpdatePrompt(mainWindow, latestVersion) {
  //if (!appJustLaunched) return;
  //if (updatePromptShown) return;
  dialog.showMessageBox(mainWindow, {
    type: "info",
    title: "有新版本可用",
    message: `偵測到新版本 ${latestVersion}`,
    detail: "是否前往下載頁面進行更新？",
    buttons: ["前往下載", "稍後再說"],
    defaultId: 0,
    cancelId: 1,
    noLink: true
  }).then(result => {
    if (result.response === 0) {
      shell.openExternal("https://rptes.com/RFEQservice");
    }
  });
}
async function bootIPCRouter() {
  const ipcRouter = await import('./main/ipcRouter.mjs');

  broadcastEvent = ipcRouter.broadcastEvent;
  broadcastState = ipcRouter.broadcastState;

  const { registerTimeIPC } = await import('./main/ntp/ipcRouter.mjs');
  registerTimeIPC();
}

async function bootServices() {
  const {
    startWebSocket,
    setVerifyKey,
    wsVerify
  } = await import('./main/wsClient.mjs');

  // 啟動 NTP 同步
  const { syncTimeAndBroadcast } = await import('./main/ntp/ipcRouter.mjs');
  await syncTimeAndBroadcast(); // App 啟動時先同步一次
  const ntpTimer = setInterval(async () => {
    try{
      await syncTimeAndBroadcast();
    }catch(err){
      console.error('[NTP] 本輪同步失敗:', err.message);
    }
  }, 10 * 60 * 1000);
  app.once('before-quit', () => clearInterval(ntpTimer));
  
  // 等待使用者同意政策
  if(!config.get("agreePolicy")){
    broadcastState("system:agreePolicy", false)
  }
  await new Promise((resolve) => {
    const interval = setInterval(() => {
      if (config.get("agreePolicy")) {
        clearInterval(interval);
        resolve();
      }
    }, 1000);
  });

  const { login } = await import('./main/auth.mjs');

  //如果有verifyKey， 則輸入websocket
  let verifyKey = config.get("verifyKey");
  if(verifyKey){
    console.log("[main]setting verifyKey")
    setVerifyKey(verifyKey);
  }
  
  // 啟動 WebSocket
  startWebSocket(
    (ch, data) => broadcastEvent(ch, data),
    (ch, data) => broadcastState(ch, data),
    {
      url: `wss://${config.get("server_url")}:443/ws/`,
      onLogin: (status, user) => {
        console.log("[main]On login")
        if(status == "success"){
          config.set("login_user", user);
        }else{
          config.set("login_user", "");
        }
      }
    }
  );

  ipcMain.handle('auth:login', async (event, username, password) => {
      const{ login_user, verifyKey } = await login(username, password, await config.get("server_url"))
      if(verifyKey){
        config.set("verifyKey", verifyKey);
        setVerifyKey(verifyKey);
        wsVerify();
        return true;
      }else{
        return false;
      }
  })

  ipcMain.handle('auth:logout', async (event) => {
      config.set("verifyKey", "");
      app.relaunch();
      app.exit();
  })

  const report = await import("./main/report.mjs");
  ipcMain.handle('eq:reportDistribution', async (event, id) => {
    return await report.getInfoDistribution(id);
  })

  /*----------檢查是否有更新----------*/
  console.log(app.isPackaged, config.get("enable_autoupdate"))
  if(app.isPackaged && !process.windowsStore && config.get("enable_autoupdate")){
    console.log("[autoUpdater]開始檢查更新")
    autoUpdater.checkForUpdates();
  }
  /*
  setInterval(
    async () => { 
      broadcastState("update:status", await checkUpdate(version)) 
    },
    30000
  )
  */
  /*----------webhook----------*/
  const { send_webhook } = await import("./main/webhook.mjs")
  ipcMain.handle('webhook:send', async (event, url, sendContent) => {
    send_webhook(url, sendContent)
  })
  return { setVerifyKey };  
}


/*----------處理設定檔----------*/
config.applyDefaults();
//console.log(storage.getAll());
config.repairIfBroken();
config.backupConfig();

/*----------建立視窗----------*/
let setting_win = null;
let win =  null;

const createWindow = async () => {
    win = new BrowserWindow({
      width: 1250,
      height: 800,
      minHeight: 750,
      minWidth: 1000,
      webPreferences:{
        preload: path.join(__dirname, 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        enableRemoteModule: false,
        backgroundThrottling: false,
        nativeWindowOpen: true,
      }
    })
  
    win.loadFile('index.html')

    // 顯示更新視窗(如果有)
    /*
    let update = await checkUpdate(version);
    if(update.status == "New update available"){
      showUpdatePrompt(win, update.ver);
    }
    */
    setting_win = new BrowserWindow({
      height:600,
      width:800,
      minHeight: 600,
      minWidth: 800,
      webPreferences:{
        preload: path.join(__dirname, 'preload.js'),
        nodeIntegration: false,
        contextIsolation: true,
        enableRemoteModule: true,
        backgroundThrottling: false,
        nativeWindowOpen: true,
      }
    })
    setting_win.loadFile('setting.html');

    announcement_win = new BrowserWindow({
      height:600,
      width:800,
      minHeight: 600,
      minWidth: 800,
      webPreferences:{
        devTools: false,
        nodeIntegration: true,
        contextIsolation: false,
        enableRemoteModule: true,
        backgroundThrottling: false,
        nativeWindowOpen: true,
      }
    })
    announcement_win.loadFile('announcement.html');

    setting_win.hide();
    setting_win.on('close', (event) => {
      if (app.quitting) {
        setting_win = null;
      } else {
        event.preventDefault()
        setting_win.hide();
      }
    })

    announcement_win.hide();
    announcement_win.on('close', (event) => {
      if (app.quitting) {
        announcement_win = null;
      } else {
        event.preventDefault()
        announcement_win.hide();
      }
    })
    win.on('close', ((event) => {
      if (process.platform !== 'darwin' && storage.getItem('minimize_to_tray') == 'false') {
        app.quit()
      }else{
        if (app.quitting) {
          win = null;
        } else {
          event.preventDefault();
          win.hide();
        }
      }
    })
  )
}

app.whenReady().then(async () => {
    //開啟IPC
    await bootIPCRouter();
    // 建立視窗
    await createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })

    //開機自啟動
    let autolaunch = config.config().system.autoLaunch;
    app.setLoginItemSettings({
      openAtLogin: autolaunch,      // 是否開機自啟動
      openAsHidden: false      // 啟動時不顯示視窗（Windows/macOS）
    });

    //tray
    if(storage.getItem('minimize_to_tray') != 'false'){
      const tray = new Tray(path.join(__dirname, 'icon.png'))
      console.log(path.join(__dirname, 'icon.png'))
      // 設定選單樣板
      const contextMenu = Menu.buildFromTemplate([
        { label: '設定' ,click:()=>setting_win.show()},
        { label: '重新啟動' , click:() => {
          app.relaunch();
          app.exit();
          }
        },
        { label: '關閉RF-monitor' ,click:()=>{
          if (process.platform !== 'darwin') app.quit()
          } 
        },
      ])
      // 右下角 icon 被 hover 時的文字
      tray.setToolTip('RF-monitor')
      // 設定定應用程式右下角選單
      tray.setContextMenu(contextMenu)
      tray.on('click', () => {
        win.show();
      })
      tray.on('right-click', () => {
        tray.popUpContextMenu(menu);
      })
    }
})


if (app.isPackaged) {
  const electron = require('electron')

  const menu = electron.Menu

  menu.setApplicationMenu(null)

}

app.on('before-quit', () => app.quitting = true)

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
})

ipcMain.once('renderer:ready', async () => {
  services = await bootServices();
});

ipcMain.handle('auth:setVerifyKey', (_, key) => {
  services.setVerifyKey?.(key);
});

ipcMain.handle('config:getAll', () => {
  return config.config()
});
ipcMain.handle('config:get', (_, key) => {
  // console.log("[main] getting config",key);
  return config.get(key);
})
ipcMain.handle('config:set', (_, key, value) => {
  console.log("[main] setting config",key ,value)
  config.set(key, value);
  // 僅轉換明確的字串布林值
  if (value === 'true') value = true;
  else if (value === 'false') value = false;
  broadcastEvent?.('event:config:update', {
    key,
    value
  });
})

ipcMain.handle('notify:send', (_, title, content, iconpath) => {
  if(config.config().system.enableNotification){
    console.log("[main] Sending notification",title ,content)
    new Notification({
      title: title,
      body: content,
      icon: path.join(__dirname, iconpath)
    }).show();
  }
})
ipcMain.on('system:policyAgree', () => {
  console.log("[main] Policy agree")
    config.set('agreePolicy', true);
})

ipcMain.on('system:openExternal', (_, url) => {
  shell.openExternal(url);
});

ipcMain.on('showMain',() => {//顯示主視窗
    win.show()
})

ipcMain.on('showSetting',() => {//顯示設定視窗
    setting_win.show();
})

ipcMain.on('showAnnouncement',() => {//顯示加入測站視窗
    announcement_win.show();
    announcement_win.webContents.send('refresh', 'refresh');
})

ipcMain.on('hideSetting',() => {//隱藏設定視窗
  setting_win.hide();
})

ipcMain.on('restart',() => {//重新啟動
    app.relaunch();
    app.exit();
})

ipcMain.on('EEWsim_submit', (event, data) => {
  console.log(data)
  win.webContents.send('EEWsim', data);
});
ipcMain.on('needNTP', () => {
  win.webContents.send('needNtp');
});
if (process.platform === 'win32')
{
    app.setAppUserModelId(app.name);
}

// autoupdate events
autoUpdater.on("update-available", () => {
    console.log("[autoUpdater]有新版本可用");
});

autoUpdater.on("update-not-available", () => {
    console.log("[autoUpdater]目前已是最新版");
});

autoUpdater.on("download-progress", (progress) => {
    console.log(`[autoUpdater]下載進度：${progress.percent}%`);
});

autoUpdater.on("update-downloaded", async () => {
    const result = await dialog.showMessageBox({
        type: "info",
        buttons: ["立即重啟", "稍後"],
        defaultId: 0,
        cancelId: 1,
        message: "更新已下載完成",
        detail: "是否立即重啟並套用更新？"
    });

    if(result.response === 0){
        autoUpdater.quitAndInstall();
    }
});

autoUpdater.on("error", (error) => {
    console.error("[autoUpdater]更新失敗：", error);
});
