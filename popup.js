// popup.js - Control panel logic

console.log("[Popup] Script loaded");

const startButton = document.getElementById('startButton');
const stopButton = document.getElementById('stopButton');
const statusDiv = document.getElementById('status');

let isRunning = false;

// 检查当前状态
async function checkStatus() {
    console.log("[Popup] Checking status...");
    try {
        const response = await chrome.runtime.sendMessage({ action: "getStatus" });
        console.log("[Popup] Status response:", response);
        
        if (response && response.isRunning) {
            isRunning = true;
            statusDiv.textContent = "Detection is running";
            statusDiv.classList.add('active');
            startButton.style.display = 'none';
            stopButton.style.display = 'block';
        } else {
            isRunning = false;
            statusDiv.textContent = "Ready to start";
            statusDiv.classList.remove('active');
            startButton.style.display = 'block';
            stopButton.style.display = 'none';
        }
    } catch (error) {
        console.error("[Popup] Error checking status:", error);
        statusDiv.textContent = "Error: Could not connect to background";
        statusDiv.classList.remove('active');
        
        // 尝试重新加载 service worker
        try {
            await chrome.runtime.getBackgroundPage();
        } catch (e) {
            console.log("[Popup] Background page not accessible (this is normal for MV3)");
        }
        
        // 再次尝试
        setTimeout(checkStatus, 1000);
    }
}

// 页面加载时检查状态
document.addEventListener('DOMContentLoaded', () => {
    console.log("[Popup] DOM loaded");
    checkStatus();
});

startButton.addEventListener('click', async () => {
    console.log("[Popup] Start button clicked");
    try {
        statusDiv.innerHTML = 'Starting...<span class="loading"></span>';
        startButton.disabled = true;
        
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        console.log("[Popup] Current tab:", tab);
        
        if (tab.url.startsWith('chrome://') || 
            tab.url.startsWith('chrome-extension://') || 
            tab.url.startsWith('edge://') ||
            tab.url.startsWith('about:')) {
            alert("Cannot detect poses on browser internal pages. Please navigate to a website with video content.");
            startButton.disabled = false;
            statusDiv.textContent = "Ready to start";
            return;
        }
        
        const response = await chrome.runtime.sendMessage({ 
            action: "startDetection",
            tabId: tab.id
        });
        
        console.log("[Popup] Start response:", response);
        
        if (response && response.status === "started") {
            // 延迟一下再关闭，让用户看到状态
            statusDiv.textContent = "Detection started!";
            setTimeout(() => {
                window.close();
            }, 500);
        } else if (response && response.status === "error") {
            throw new Error(response.error || "Unknown error");
        }
        
    } catch (e) {
        console.error("[Popup] Error starting detection:", e);
        statusDiv.innerHTML = `<div class="error">Error: ${e.message}</div>`;
        startButton.disabled = false;
        statusDiv.textContent = "Error occurred";
    }
});

stopButton.addEventListener('click', async () => {
    console.log("[Popup] Stop button clicked");
    statusDiv.innerHTML = 'Stopping...<span class="loading"></span>';
    stopButton.disabled = true;
    
    try {
        const response = await chrome.runtime.sendMessage({ action: "stopDetection" });
        console.log("[Popup] Stop response:", response);
        
        setTimeout(() => {
            checkStatus();
            stopButton.disabled = false;
        }, 500);
    } catch (error) {
        console.error("[Popup] Error stopping detection:", error);
        stopButton.disabled = false;
        checkStatus();
    }
});