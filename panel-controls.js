// panel-controls.js - 性能优化版本

console.log("[Panel Controls] 性能优化版本已加载");

// 面板最小化状态
let statsMinimized = false;
let configMinimized = false;

// 缓存上次的状态，避免重复更新
let lastStatsState = {
    fps: -1,
    detectionFps: -1,
    latency: -1,
    queueLength: -1,
    poseCount: -1
};

// 全局面板切换函数
window.toggleStats = function() {
    const statsPanel = document.getElementById('stats');
    const minimizeBtn = document.getElementById('statsMinimizeBtn');
    
    if (!statsPanel || !minimizeBtn) return;
    
    statsMinimized = !statsMinimized;
    
    if (statsMinimized) {
        statsPanel.classList.add('minimized');
        minimizeBtn.textContent = '+';
    } else {
        statsPanel.classList.remove('minimized');
        minimizeBtn.textContent = '−';
    }
};

window.toggleConfig = function() {
    const configPanel = document.querySelector('.config-panel');
    const minimizeBtn = document.getElementById('configMinimizeBtn');
    
    if (!configPanel || !minimizeBtn) return;
    
    configMinimized = !configMinimized;
    
    if (configMinimized) {
        configPanel.classList.add('minimized');
        minimizeBtn.textContent = '+';
    } else {
        configPanel.classList.remove('minimized');
        minimizeBtn.textContent = '−';
    }
};

// 高效的状态更新函数 - 只在值变化时更新
function updateElementIfChanged(element, newClass, currentValue, lastValue) {
    if (!element || currentValue === lastValue) return;
    
    // 只设置className，让CSS处理样式
    element.className = `stats-value ${newClass}`;
}

// 优化的颜色更新函数 - 减少DOM操作
function updateStatsColors() {
    const fps = parseInt(document.getElementById('fps')?.textContent) || 0;
    const detectionFps = parseInt(document.getElementById('detectionFps')?.textContent) || 0;
    const latency = parseInt(document.getElementById('latency')?.textContent) || 0;
    const queueLength = parseInt(document.getElementById('queueLength')?.textContent) || 0;
    const poseCount = parseInt(document.getElementById('poseCount')?.textContent) || 0;
    
    // 只在值变化时更新样式
    if (fps !== lastStatsState.fps) {
        const fpsElement = document.getElementById('fps');
        if (fps >= 25) updateElementIfChanged(fpsElement, 'excellent', fps, lastStatsState.fps);
        else if (fps >= 20) updateElementIfChanged(fpsElement, 'good', fps, lastStatsState.fps);
        else if (fps >= 15) updateElementIfChanged(fpsElement, 'warning', fps, lastStatsState.fps);
        else updateElementIfChanged(fpsElement, 'error', fps, lastStatsState.fps);
        lastStatsState.fps = fps;
    }
    
    if (detectionFps !== lastStatsState.detectionFps) {
        const detectionFpsElement = document.getElementById('detectionFps');
        if (detectionFps >= 15) updateElementIfChanged(detectionFpsElement, 'excellent', detectionFps, lastStatsState.detectionFps);
        else if (detectionFps >= 10) updateElementIfChanged(detectionFpsElement, 'good', detectionFps, lastStatsState.detectionFps);
        else if (detectionFps >= 5) updateElementIfChanged(detectionFpsElement, 'warning', detectionFps, lastStatsState.detectionFps);
        else updateElementIfChanged(detectionFpsElement, 'error', detectionFps, lastStatsState.detectionFps);
        lastStatsState.detectionFps = detectionFps;
    }
    
    if (latency !== lastStatsState.latency) {
        const latencyElement = document.getElementById('latency');
        if (latency <= 30) updateElementIfChanged(latencyElement, 'excellent', latency, lastStatsState.latency);
        else if (latency <= 50) updateElementIfChanged(latencyElement, 'good', latency, lastStatsState.latency);
        else if (latency <= 80) updateElementIfChanged(latencyElement, 'warning', latency, lastStatsState.latency);
        else updateElementIfChanged(latencyElement, 'error', latency, lastStatsState.latency);
        lastStatsState.latency = latency;
    }
    
    if (queueLength !== lastStatsState.queueLength) {
        const queueElement = document.getElementById('queueLength');
        if (queueLength === 0) updateElementIfChanged(queueElement, 'excellent', queueLength, lastStatsState.queueLength);
        else if (queueLength <= 1) updateElementIfChanged(queueElement, 'good', queueLength, lastStatsState.queueLength);
        else if (queueLength <= 2) updateElementIfChanged(queueElement, 'warning', queueLength, lastStatsState.queueLength);
        else updateElementIfChanged(queueElement, 'error', queueLength, lastStatsState.queueLength);
        lastStatsState.queueLength = queueLength;
    }
    
    if (poseCount !== lastStatsState.poseCount) {
        const poseCountElement = document.getElementById('poseCount');
        const colorLegend = document.getElementById('colorLegend');
        if (poseCount > 0) {
            updateElementIfChanged(poseCountElement, 'excellent', poseCount, lastStatsState.poseCount);
            if (colorLegend) colorLegend.style.display = 'block';
        } else {
            poseCountElement.className = 'stats-value';
            if (colorLegend) colorLegend.style.display = 'none';
        }
        lastStatsState.poseCount = poseCount;
    }
}

// 键盘快捷键处理
function handleKeyboardShortcuts(e) {
    if (e.ctrlKey) {
        if (e.key === '1') {
            e.preventDefault();
            window.toggleStats();
        } else if (e.key === '2') {
            e.preventDefault();
            window.toggleConfig();
        }
    }
}

// 初始化面板控件
function initializePanelControls() {
    console.log("[Panel Controls] 初始化面板控件...");
    
    // 为统计面板绑定点击事件
    const statsHeader = document.querySelector('.stats-header');
    if (statsHeader) {
        statsHeader.addEventListener('click', window.toggleStats);
    }
    
    // 为统计面板最小化按钮绑定点击事件
    const statsMinimizeBtn = document.getElementById('statsMinimizeBtn');
    if (statsMinimizeBtn) {
        statsMinimizeBtn.addEventListener('click', function(e) {
            e.stopPropagation();
            window.toggleStats();
        });
    }
    
    // 绑定键盘快捷键
    document.addEventListener('keydown', handleKeyboardShortcuts);
    
    // 启动颜色更新定时器 - 降低频率以提升性能
    setInterval(updateStatsColors, 1000); // 从500ms改为1000ms
    console.log("[Panel Controls] 颜色更新定时器已启动 (1秒间隔)");
}

// DOM 加载完成后初始化
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializePanelControls);
} else {
    initializePanelControls();
}

// 导出函数供其他脚本使用
window.PanelControls = {
    toggleStats: window.toggleStats,
    toggleConfig: window.toggleConfig,
    updateStatsColors: updateStatsColors
};

console.log("[Panel Controls] 性能优化版本初始化完成");