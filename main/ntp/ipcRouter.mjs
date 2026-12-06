import { ipcMain, BrowserWindow } from 'electron';
import { syncNTP, getNtpOffset, now } from './ntp.mjs';

export function registerTimeIPC() {

  ipcMain.handle('time:sync', syncTimeAndBroadcast);

  ipcMain.handle('time:getOffset', () => {
    return getNtpOffset();
  });

  ipcMain.handle('time:now', () => {
    return now();
  });
  console.log("[NTP][IPC] registered")
}

function broadcastOffset(offset) {
  BrowserWindow.getAllWindows().forEach(win => {
    win.webContents.send('time:offsetChanged', offset);
  });
}

export async function syncTimeAndBroadcast() {
  const offset = await syncNTP();
  broadcastOffset(offset);
  return offset;
}
