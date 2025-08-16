// detector.js - 修复版本，结合调试信息和完整功能

console.log("[Detector] 修复版本已加载");

const startButton = document.getElementById('startButton');
const stopButton = document.getElementById('stopButton');
const recordStartButton = document.getElementById('recordStartButton');
const recordStopButton = document.getElementById('recordStopButton');
const exportButton = document.getElementById('exportButton');
const statusElement = document.getElementById('status');
const outputCanvas = document.getElementById('outputCanvas');
const outputCtx = outputCanvas.getContext('2d', { willReadFrequently: true });
const sandbox = document.getElementById('sandbox');
const loadingElement = document.getElementById('loading');
const statsElement = document.getElementById('stats');
const fpsElement = document.getElementById('fps');
const frameCountElement = document.getElementById('frameCount');
const detectionStatusElement = document.getElementById('detectionStatus');
const latencyElement = document.getElementById('latency');
const debugLog = document.getElementById('debugLog');

// 新增元素
const detectionFpsElement = document.getElementById('detectionFps');
const queueLengthElement = document.getElementById('queueLength');
const poseCountElement = document.getElementById('poseCount');
const memoryUsageElement = document.getElementById('memoryUsage');

let isProcessing = false;
let targetTabId = null;
let fullStreamVideo = null;
let videoRect = null;
let animationFrameId = null;

let latestPoseResults = null;

// --- 录制功能状态 ---
let isRecording = false;
let recordedPoseData = [];

// --- 动态配置 ---
let dynamicConfig = {
    skipFrames: 2,
    maxQueueSize: 2,
    imageScale: 0.75,
    confidenceThreshold: 0.3,
    maxPoses: 5,
    adaptivePerformance: true
};

// --- 检测队列管理 ---
let isDetecting = false;
let detectionQueue = [];
let frameSkipCounter = 0;

// --- 性能统计 ---
let frameCountForFPS = 0;
let lastFrameTime = performance.now();
let totalFrameCount = 0;
let lastAnalysisStartTime = 0;
let lastLatency = 0;

let detectionFrameCount = 0;
let lastDetectionTime = performance.now();
let totalDetectionCount = 0;

// --- 自适应性能调节 ---
let performanceHistory = [];
let lastPerformanceCheck = performance.now();

let hasLoggedResultsObject = false;
let hasLoggedPointDetails = false;

function addDebugLog(message, type = 'info') {
    console.log(`[Detector] ${message}`);
    if(!debugLog) return;
    const timestamp = new Date().toLocaleTimeString();
    const color = type === 'error' ? '#ff6b6b' : type === 'success' ? '#51cf66' : '#74c0fc';
    const logEntry = document.createElement('div');
    logEntry.style.color = color;
    logEntry.textContent = `[${timestamp}] ${message}`;
    debugLog.insertBefore(logEntry, debugLog.firstChild);
    while (debugLog.children.length > 15) {
        debugLog.removeChild(debugLog.lastChild);
    }
}

// 自适应性能调节
function adaptivePerformanceAdjustment() {
    if (!dynamicConfig.adaptivePerformance) return;
    
    const currentTime = performance.now();
    if (currentTime - lastPerformanceCheck < 3000) return;
    
    lastPerformanceCheck = currentTime;
    
    if (performanceHistory.length > 5) {
        const avgLatency = performanceHistory.reduce((a, b) => a + b, 0) / performanceHistory.length;
        
        if (avgLatency > 80) {
            if (dynamicConfig.skipFrames < 5) {
                dynamicConfig.skipFrames++;
                addDebugLog(`性能调节：增加跳帧到 ${dynamicConfig.skipFrames}`, 'warning');
            } else if (dynamicConfig.imageScale > 0.5) {
                dynamicConfig.imageScale -= 0.1;
                updateSandboxConfig();
                addDebugLog(`性能调节：降低图像缩放到 ${dynamicConfig.imageScale.toFixed(1)}`, 'warning');
            }
        } else if (avgLatency < 30 && dynamicConfig.skipFrames > 1) {
            dynamicConfig.skipFrames--;
            addDebugLog(`性能调节：减少跳帧到 ${dynamicConfig.skipFrames}`, 'success');
        }
        
        performanceHistory = [];
    }
}

function updateSandboxConfig() {
    try {
        sandbox.contentWindow.postMessage({
            type: 'update_config',
            config: {
                imageScale: dynamicConfig.imageScale,
                minPoseDetectionConfidence: dynamicConfig.confidenceThreshold,
                numPoses: dynamicConfig.maxPoses
            }
        }, '*');
    } catch (e) {
        console.warn("[Detector] 无法更新沙盒配置:", e);
    }
}

async function initialize() {
    addDebugLog('初始化中...');
    
    try {
        const response = await chrome.runtime.sendMessage({ action: "getStatus" });
        if (response && response.targetTabId) {
            targetTabId = response.targetTabId;
            addDebugLog(`目标标签页 ID: ${targetTabId}`);
        } else {
            throw new Error("未指定目标标签页");
        }
        
        // 创建配置面板
        createConfigPanel();
        
        window.addEventListener('message', (event) => {
            if (event.data.type === 'sandbox_ready') {
                console.log("[Detector] 沙盒就绪!");
                addDebugLog('MediaPipe 沙盒已准备就绪', 'success');
                
                // 确保元素存在再操作
                if (statusElement) {
                    statusElement.textContent = "准备开始捕获";
                }
                if (startButton) {
                    startButton.disabled = false;
                }
                if (loadingElement) {
                    loadingElement.style.display = 'none';
                }
                
                updateSandboxConfig();
            } else if (event.data.type === 'pose_results') {
                handleDetectionResult(event.data.results);
            } else if (event.data.type === 'pose_error') {
                addDebugLog(`姿态检测错误: ${event.data.error}`, 'error');
                isDetecting = false;
            } else if (event.data.type === 'performance_stats') {
                updatePerformanceStats(event.data.stats);
            } else if (event.data.type === 'debug_info') {
                addDebugLog(`沙盒: ${event.data.message}`, 'info');
            } else if (event.data.type === 'sandbox_error') {
                addDebugLog(`沙盒错误: ${event.data.error}`, 'error');
                if (statusElement) {
                    statusElement.textContent = `错误: ${event.data.error}`;
                }
            }
        });
        
        addDebugLog('消息监听器设置完成');
        
    } catch (error) {
        addDebugLog(`初始化错误: ${error.message}`, 'error');
        if (statusElement) {
            statusElement.textContent = `初始化错误: ${error.message}`;
        }
    }
}

function createConfigPanel() {
    const panel = document.createElement('div');
    panel.className = 'config-panel';
    panel.style.display = 'none';
    
    panel.innerHTML = `
        <div class="config-header">
            <span class="config-title">⚙️ 动态配置</span>
            <button class="minimize-btn" id="configMinimizeBtn">−</button>
        </div>
        <div class="config-content" id="configContent">
            <div class="config-row">
                <span class="config-label">跳帧:</span>
                <div class="config-control">
                    <input type="range" class="config-slider" id="skipFramesSlider" min="1" max="8" value="${dynamicConfig.skipFrames}">
                    <span class="config-value" id="skipFramesValue">${dynamicConfig.skipFrames}</span>
                </div>
            </div>
            <div class="config-row">
                <span class="config-label">置信度:</span>
                <div class="config-control">
                    <input type="range" class="config-slider" id="confidenceSlider" min="0.1" max="0.8" step="0.1" value="${dynamicConfig.confidenceThreshold}">
                    <span class="config-value" id="confidenceValue">${dynamicConfig.confidenceThreshold}</span>
                </div>
            </div>
            <div class="config-row">
                <span class="config-label">最大人数:</span>
                <div class="config-control">
                    <input type="range" class="config-slider" id="maxPosesSlider" min="1" max="8" value="${dynamicConfig.maxPoses}">
                    <span class="config-value" id="maxPosesValue">${dynamicConfig.maxPoses}</span>
                </div>
            </div>
            <div class="config-row">
                <span class="config-label">自适应:</span>
                <div class="config-control">
                    <input type="checkbox" class="config-checkbox" id="adaptiveCheckbox" ${dynamicConfig.adaptivePerformance ? 'checked' : ''}>
                </div>
            </div>
        </div>
    `;
    
    document.body.appendChild(panel);
    
    // 为配置面板标题绑定点击事件
    const configHeader = panel.querySelector('.config-header');
    if (configHeader) {
        configHeader.addEventListener('click', function() {
            if (window.toggleConfig) {
                window.toggleConfig();
            }
        });
    }
    
    // 为配置面板最小化按钮绑定点击事件
    const configMinimizeBtn = panel.querySelector('#configMinimizeBtn');
    if (configMinimizeBtn) {
        configMinimizeBtn.addEventListener('click', function(e) {
            e.stopPropagation(); // 防止事件冒泡
            if (window.toggleConfig) {
                window.toggleConfig();
            }
        });
    }
    
    // 绑定配置控件事件
    document.getElementById('skipFramesSlider').addEventListener('input', (e) => {
        dynamicConfig.skipFrames = parseInt(e.target.value);
        document.getElementById('skipFramesValue').textContent = dynamicConfig.skipFrames;
    });
    
    document.getElementById('confidenceSlider').addEventListener('input', (e) => {
        dynamicConfig.confidenceThreshold = parseFloat(e.target.value);
        document.getElementById('confidenceValue').textContent = dynamicConfig.confidenceThreshold;
        updateSandboxConfig();
    });
    
    document.getElementById('maxPosesSlider').addEventListener('input', (e) => {
        dynamicConfig.maxPoses = parseInt(e.target.value);
        document.getElementById('maxPosesValue').textContent = dynamicConfig.maxPoses;
        updateSandboxConfig();
    });
    
    document.getElementById('adaptiveCheckbox').addEventListener('change', (e) => {
        dynamicConfig.adaptivePerformance = e.target.checked;
    });
}

function handleDetectionResult(results) {
    latestPoseResults = results;
    isDetecting = false;

    if (isRecording && results && results.landmarks && results.landmarks.length > 0) {
        const frameData = {
            timestamp: performance.now(),
            landmarks: JSON.parse(JSON.stringify(results.landmarks)) // Deep copy
        };
        recordedPoseData.push(frameData);
    }
    
    if (lastAnalysisStartTime > 0) {
        lastLatency = performance.now() - lastAnalysisStartTime;
        performanceHistory.push(lastLatency);
        if (performanceHistory.length > 10) {
            performanceHistory = performanceHistory.slice(-10);
        }
        lastAnalysisStartTime = 0;
    }
    
    updateDetectionFPS();
    adaptivePerformanceAdjustment();
    processDetectionQueue();
    
    if (results && isProcessing) {
        const poseCount = results.landmarks ? results.landmarks.length : 0;
        addDebugLog(`检测到 ${poseCount} 个姿态，延迟: ${Math.round(lastLatency)}ms`);
    }
}

function processDetectionQueue() {
    if (isDetecting || detectionQueue.length === 0) {
        return;
    }
    
    const latestFrame = detectionQueue.pop();
    detectionQueue.length = 0;
    
    isDetecting = true;
    lastAnalysisStartTime = performance.now();
    
    try {
        sandbox.contentWindow.postMessage({ 
            type: 'detect_pose', 
            imageData: latestFrame 
        }, '*');
    } catch (error) {
        addDebugLog(`发送检测请求失败: ${error.message}`, 'error');
        isDetecting = false;
    }
}

function queueFrameForDetection(imageData) {
    frameSkipCounter++;
    if (frameSkipCounter <= dynamicConfig.skipFrames) {
        return;
    }
    frameSkipCounter = 0;
    
    if (detectionQueue.length >= dynamicConfig.maxQueueSize) {
        return;
    }
    
    detectionQueue.push(imageData);
    processDetectionQueue();
}

function updatePerformanceStats(stats) {
    if (memoryUsageElement && stats.memoryUsage) {
        memoryUsageElement.textContent = `${stats.memoryUsage.used}MB`;
    }
}

initialize();

startButton.addEventListener('click', startCapture);
stopButton.addEventListener('click', stopCapture);
recordStartButton.addEventListener('click', startRecording);
recordStopButton.addEventListener('click', stopRecording);
exportButton.addEventListener('click', exportData);

function startRecording() {
    isRecording = true;
    recordedPoseData = [];

    recordStartButton.style.display = 'none';
    recordStopButton.style.display = 'block';
    exportButton.disabled = true;

    addDebugLog('开始录制姿态数据...', 'success');
}

function stopRecording() {
    isRecording = false;

    recordStartButton.style.display = 'block';
    recordStopButton.style.display = 'none';

    if (recordedPoseData.length > 0) {
        exportButton.disabled = false;
        addDebugLog(`录制结束。共记录 ${recordedPoseData.length} 帧。`, 'success');
    } else {
        addDebugLog('录制结束。未记录任何数据。', 'warning');
    }
}

function exportData() {
    if (recordedPoseData.length === 0) {
        addDebugLog('没有可导出的数据。', 'warning');
        return;
    }

    const dataStr = JSON.stringify({
        source: 'Vision Pose Cropper',
        recordedAt: new Date().toISOString(),
        frameCount: recordedPoseData.length,
        poses: recordedPoseData
    }, null, 2);

    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = 'pose_data.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    addDebugLog(`数据已导出为 pose_data.json`, 'success');
}

async function ensureContentScriptInjected(tabId) {
    try {
        await chrome.tabs.sendMessage(tabId, { action: "ping" });
        return true;
    } catch (e) {
        try {
            await chrome.scripting.executeScript({
                target: { tabId: tabId },
                files: ['content_script.js']
            });
            await new Promise(resolve => setTimeout(resolve, 100));
            await chrome.tabs.sendMessage(tabId, { action: "ping" });
            addDebugLog('内容脚本注入并确认成功', 'success');
            return true;
        } catch (injectError) {
            addDebugLog(`内容脚本注入失败: ${injectError.message}`, 'error');
            return false;
        }
    }
}

async function startCapture() {
    hasLoggedResultsObject = false;
    hasLoggedPointDetails = false;
    detectionQueue.length = 0;
    isDetecting = false;
    frameSkipCounter = 0;
    totalDetectionCount = 0;
    detectionFrameCount = 0;
    lastDetectionTime = performance.now();
    performanceHistory = [];

    startButton.disabled = true;
    statusElement.textContent = "启动中...";
    addDebugLog('开始启动序列');

    try {
        const isContentScriptReady = await ensureContentScriptInjected(targetTabId);
        if (!isContentScriptReady) {
            throw new Error("无法连接到页面。请刷新目标标签页并重试。");
        }

        addDebugLog('请求视频尺寸...');
        videoRect = await chrome.tabs.sendMessage(targetTabId, { action: "getVideoDimensions" });
        if (!videoRect || !videoRect.found) {
            throw new Error("在页面上未找到合适的视频。");
        }
        addDebugLog(`已接收视频尺寸: ${Math.round(videoRect.width)}x${Math.round(videoRect.height)}`, 'success');

        addDebugLog('请求屏幕捕获...');
        await chrome.tabs.update(targetTabId, { active: true });
        const stream = await navigator.mediaDevices.getDisplayMedia({
            video: { preferCurrentTab: true, frameRate: 30 },
            audio: false
        });
        addDebugLog('已获取屏幕流', 'success');

        fullStreamVideo = document.createElement('video');
        fullStreamVideo.srcObject = stream;
        fullStreamVideo.muted = true;
        await fullStreamVideo.play();

        const waitForStreamReady = () => {
            if (fullStreamVideo.videoWidth > 0 && fullStreamVideo.videoHeight > 0) {
                statusElement.textContent = "处理帧中...";
                addDebugLog('流已就绪。开始处理循环', 'success');
                
                const canvasWidth = Math.round(videoRect.width);
                const canvasHeight = Math.round(videoRect.height);

                outputCanvas.width = canvasWidth;
                outputCanvas.height = canvasHeight;
                outputCanvas.style.display = 'block';
                statsElement.style.display = 'block';
                
                // 显示配置面板
                document.querySelector('.config-panel').style.display = 'block';
                
                outputCtx.fillStyle = '#000000';
                outputCtx.fillRect(0, 0, canvasWidth, canvasHeight);
                
                addDebugLog(`画布设置为 ${canvasWidth}x${canvasHeight}，多人检测模式`, 'success');
                
                startButton.style.display = 'none';
                stopButton.style.display = 'block';

                isProcessing = true;

                // 显示录制和导出按钮
                recordStartButton.style.display = 'block';
                exportButton.style.display = 'block';
                exportButton.disabled = true;

                processFrame();
            } else {
                requestAnimationFrame(waitForStreamReady);
            }
        };

        waitForStreamReady();

    } catch (e) {
        console.error("startCapture 中的错误:", e);
        statusElement.textContent = `错误: ${e.message}`;
        addDebugLog(`错误: ${e.message}`, 'error');
        stopCapture();
    }
}

function stopCapture() {
    if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
    }

    // 停止录制（如果正在进行）
    if (isRecording) {
        stopRecording();
    }

    isProcessing = false;
    isDetecting = false;
    detectionQueue.length = 0;
    
    if (fullStreamVideo && fullStreamVideo.srcObject) {
        fullStreamVideo.srcObject.getTracks().forEach(track => track.stop());
        fullStreamVideo = null;
    }
    videoRect = null;
    latestPoseResults = null;
    totalFrameCount = 0;
    frameCountForFPS = 0;
    totalDetectionCount = 0;
    detectionFrameCount = 0;

    statusElement.textContent = "已停止。准备再次启动。";
    startButton.style.display = 'block';
    stopButton.style.display = 'none';
    startButton.disabled = false;
    outputCanvas.style.display = 'none';
    statsElement.style.display = 'none';
    
    // 隐藏配置面板
    const panel = document.querySelector('.config-panel');
    if (panel) panel.style.display = 'none';
    
    // 隐藏录制按钮并重置状态
    recordStartButton.style.display = 'none';
    recordStopButton.style.display = 'none';
    exportButton.style.display = 'none';
    exportButton.disabled = true;
    recordedPoseData = [];
    isRecording = false;

    addDebugLog('捕获已停止');
}

function processFrame() {
    if (!isProcessing || !fullStreamVideo || !videoRect) {
        animationFrameId = requestAnimationFrame(processFrame);
        return;
    }

    animationFrameId = requestAnimationFrame(processFrame);

    const streamWidth = fullStreamVideo.videoWidth;
    const viewportWidth = videoRect.viewportWidth;

    if (streamWidth <= 0 || viewportWidth <= 0) return;

    const scaleFactor = streamWidth / viewportWidth;

    const cropRect = {
        x: Math.round(videoRect.x * scaleFactor),
        y: Math.round(videoRect.y * scaleFactor),
        width: Math.round(videoRect.width * scaleFactor),
        height: Math.round(videoRect.height * scaleFactor)
    };

    if (cropRect.width > 0 && cropRect.height > 0) {
        outputCtx.drawImage(
            fullStreamVideo,
            cropRect.x, cropRect.y, cropRect.width, cropRect.height,
            0, 0, outputCanvas.width, outputCanvas.height
        );
        
        const frameImageData = outputCtx.getImageData(0, 0, outputCanvas.width, outputCanvas.height);
        queueFrameForDetection(frameImageData);

        if (latestPoseResults) {
            drawResults(latestPoseResults);
        }
        
        updateFPS();
    }
}

const POSE_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 7], [0, 4], [4, 5],
    [5, 6], [6, 8], [9, 10], [11, 12], [11, 13],
    [13, 15], [15, 17], [15, 19], [15, 21], [17, 19],
    [12, 14], [14, 16], [16, 18], [16, 20], [16, 22],
    [18, 20], [11, 23], [12, 24], [23, 24], [23, 25],
    [24, 26], [25, 27], [26, 28], [27, 29], [28, 30],
    [29, 31], [30, 32], [27, 31], [28, 32]
];

const PERSON_COLORS = [
    { line: 'rgba(0, 255, 255, 0.8)', point: 'rgba(255, 0, 0, 0.9)' },
    { line: 'rgba(255, 0, 255, 0.8)', point: 'rgba(0, 255, 0, 0.9)' },
    { line: 'rgba(255, 255, 0, 0.8)', point: 'rgba(0, 0, 255, 0.9)' },
    { line: 'rgba(255, 128, 0, 0.8)', point: 'rgba(128, 0, 255, 0.9)' },
    { line: 'rgba(128, 255, 0, 0.8)', point: 'rgba(255, 0, 128, 0.9)' }
];

function drawResults(results) {
    if (!hasLoggedResultsObject) {
        console.log("--- 多人检测结果对象检查 (第一帧) ---");
        console.log(JSON.parse(JSON.stringify(results)));
        addDebugLog(`多人检测结果 - 检测到 ${results?.landmarks?.length || 0} 个人`, 'info');
        hasLoggedResultsObject = true;
    }

    if (!results || !results.landmarks || results.landmarks.length === 0) {
        if (detectionStatusElement) detectionStatusElement.textContent = '否';
        if (detectionStatusElement) detectionStatusElement.style.color = '#ff6b6b';
        if (poseCountElement) poseCountElement.textContent = '0';
        return;
    }
    
    const poseCount = results.landmarks.length;
    if (detectionStatusElement) {
        detectionStatusElement.textContent = '是';
        detectionStatusElement.style.color = '#51cf66';
    }
    if (poseCountElement) {
        poseCountElement.textContent = poseCount.toString();
    }

    const sourceWidth = results.image.width;
    const sourceHeight = results.image.height;

    if (sourceWidth === 0 || sourceHeight === 0) return;

    const scaleX = outputCanvas.width / sourceWidth;
    const scaleY = outputCanvas.height / sourceHeight;
    
    outputCtx.save();
    outputCtx.lineWidth = 3;
    outputCtx.lineCap = 'round';
    outputCtx.lineJoin = 'round';

    let totalDrawnConnections = 0;
    let totalDrawnPoints = 0;

    results.landmarks.forEach((landmarks, personIndex) => {
        const colors = PERSON_COLORS[personIndex % PERSON_COLORS.length];
        
        // 绘制骨架连接线
        outputCtx.strokeStyle = colors.line;
        outputCtx.beginPath();
        let personConnections = 0;
        
        for (const connection of POSE_CONNECTIONS) {
            const start = landmarks[connection[0]];
            const end = landmarks[connection[1]];
            if (start && end && start.visibility > dynamicConfig.confidenceThreshold && end.visibility > dynamicConfig.confidenceThreshold) {
                const startX = start.x * scaleX;
                const startY = start.y * scaleY;
                const endX = end.x * scaleX;
                const endY = end.y * scaleY;
                
                if (startX >= 0 && startX <= outputCanvas.width && startY >= 0 && startY <= outputCanvas.height &&
                    endX >= 0 && endX <= outputCanvas.width && endY >= 0 && endY <= outputCanvas.height) {
                    outputCtx.moveTo(startX, startY);
                    outputCtx.lineTo(endX, endY);
                    personConnections++;
                }
            }
        }
        outputCtx.stroke();
        totalDrawnConnections += personConnections;

        // 绘制关键点
        outputCtx.fillStyle = colors.point;
        let personPoints = 0;
        
        for (let i = 0; i < landmarks.length; i++) {
            const point = landmarks[i];
            if (point && point.visibility > dynamicConfig.confidenceThreshold) {
                const pointX = point.x * scaleX;
                const pointY = point.y * scaleY;
                
                if (pointX >= 0 && pointX <= outputCanvas.width && pointY >= 0 && pointY <= outputCanvas.height) {
                    outputCtx.beginPath();
                    outputCtx.arc(pointX, pointY, 4, 0, 2 * Math.PI);
                    outputCtx.fill();
                    personPoints++;
                }
            }
        }
        totalDrawnPoints += personPoints;
        
        // 为每个人添加标签
        if (landmarks.length > 0) {
            const headPoint = landmarks[0];
            if (headPoint && headPoint.visibility > 0.5) {
                const labelX = headPoint.x * scaleX;
                const labelY = headPoint.y * scaleY - 20;
                
                if (labelX >= 0 && labelX <= outputCanvas.width && labelY >= 0 && labelY <= outputCanvas.height) {
                    outputCtx.fillStyle = colors.point;
                    outputCtx.font = '12px Arial';
                    outputCtx.fillText(`P${personIndex + 1}`, labelX - 10, labelY);
                }
            }
        }
    });
    
    outputCtx.restore();
}

function updateFPS() {
    totalFrameCount++;
    frameCountForFPS++;
    if (frameCountElement) frameCountElement.textContent = totalFrameCount;
    if (latencyElement) latencyElement.textContent = Math.round(lastLatency);
    if (queueLengthElement) queueLengthElement.textContent = detectionQueue.length;

    const currentTime = performance.now();
    const elapsed = currentTime - lastFrameTime;

    if (elapsed >= 1000) {
        const fps = Math.round((frameCountForFPS * 1000) / elapsed);
        if (fpsElement) fpsElement.textContent = fps;
        frameCountForFPS = 0;
        lastFrameTime = currentTime;
    }
}

function updateDetectionFPS() {
    totalDetectionCount++;
    detectionFrameCount++;

    const currentTime = performance.now();
    const elapsed = currentTime - lastDetectionTime;

    if (elapsed >= 1000) {
        const detectionFps = Math.round((detectionFrameCount * 1000) / elapsed);
        if (detectionFpsElement) detectionFpsElement.textContent = detectionFps;
        detectionFrameCount = 0;
        lastDetectionTime = currentTime;
    }
}

window.addEventListener('beforeunload', stopCapture);