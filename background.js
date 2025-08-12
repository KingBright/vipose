// background.js - Service Worker for persistent processing

console.log("[Background] Service worker started");

let detectionWindow = null;
let targetTabId = null;

// 监听来自 popup 的消息
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log("[Background] Received message:", request);
    
    if (request.action === "startDetection") {
        startDetection(request.tabId).then(() => {
            sendResponse({ status: "started" });
        }).catch(error => {
            console.error("[Background] Error starting detection:", error);
            sendResponse({ status: "error", error: error.message });
        });
        return true; // 保持消息通道开放用于异步响应
    } else if (request.action === "stopDetection") {
        stopDetection();
        sendResponse({ status: "stopped" });
    } else if (request.action === "getStatus") {
        const status = {
            isRunning: detectionWindow !== null,
            targetTabId: targetTabId
        };
        console.log("[Background] Sending status:", status);
        sendResponse(status);
    }
    
    return true; // 保持消息通道开放
});

async function startDetection(tabId) {
    console.log("[Background] Starting detection for tab:", tabId);
    
    // 如果已有检测窗口，先关闭
    if (detectionWindow) {
        try {
            await chrome.windows.remove(detectionWindow.id);
        } catch (e) {
            console.log("[Background] Previous window already closed");
        }
    }
    
    targetTabId = tabId;
    
    try {
        // 获取当前窗口信息
        const currentWindow = await chrome.windows.getCurrent();
        
        // 创建独立的检测窗口
        detectionWindow = await chrome.windows.create({
            url: chrome.runtime.getURL('detector.html'),
            type: 'popup',
            width: 400,
            height: 600,
            left: currentWindow.left + currentWindow.width - 420,
            top: currentWindow.top + 50
        });
        
        console.log("[Background] Detection window created:", detectionWindow.id);
        
        // 监听窗口关闭事件
        chrome.windows.onRemoved.addListener(function windowRemovedListener(windowId) {
            if (windowId === detectionWindow?.id) {
                console.log("[Background] Detection window closed");
                detectionWindow = null;
                targetTabId = null;
                chrome.windows.onRemoved.removeListener(windowRemovedListener);
            }
        });
        
        return { success: true };
    } catch (error) {
        console.error("[Background] Error creating window:", error);
        detectionWindow = null;
        targetTabId = null;
        throw error;
    }
}

function stopDetection() {
    console.log("[Background] Stopping detection");
    
    if (detectionWindow) {
        chrome.windows.remove(detectionWindow.id).catch(() => {
            console.log("[Background] Window already closed");
        });
        detectionWindow = null;
        targetTabId = null;
    }
}

// 确保 service worker 保持活跃
chrome.runtime.onInstalled.addListener(() => {
    console.log("[Background] Extension installed/updated");
});

// 监听扩展启动
chrome.runtime.onStartup.addListener(() => {
    console.log("[Background] Extension started");
});