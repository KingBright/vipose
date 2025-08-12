// sandbox.js - 简化性能优化版本

import { PoseLandmarker, FilesetResolver } from './vision_bundle.js';

console.log("[Sandbox] 简化性能优化版本加载中...");

let poseLandmarker;

try {
    const vision = await FilesetResolver.forVisionTasks("./mediapipe");
    poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
            modelAssetPath: `pose_landmarker_heavy.task`,
            delegate: "GPU"
        },
        runningMode: "IMAGE",
        numPoses: 3,
        minPoseDetectionConfidence: 0.5, // 提高阈值减少计算
        minPosePresenceConfidence: 0.5,
        outputSegmentationMasks: false,
    });
    
    console.log("[Sandbox] MediaPipe 初始化成功");
    parent.postMessage({ type: 'sandbox_ready' }, '*');
} catch (e) {
    console.error("[Sandbox] 初始化失败:", e);
    parent.postMessage({ type: 'sandbox_error', error: e.message }, '*');
}

window.addEventListener('message', async (event) => {
    if (event.data.type === 'detect_pose') {
        if (!poseLandmarker) return;

        try {
            const { imageData } = event.data;
            
            // 使用简单的 OffscreenCanvas，避免复杂的图像处理
            const canvas = new OffscreenCanvas(imageData.width, imageData.height);
            const ctx = canvas.getContext('2d');
            ctx.putImageData(imageData, 0, 0);
            
            // 执行检测
            const results = await poseLandmarker.detect(canvas);
            
            if (results && results.landmarks && results.landmarks.length > 0) {
                // 简化的坐标转换
                const processedLandmarks = results.landmarks.map(poseLandmarks => {
                    return poseLandmarks.map(landmark => ({
                        x: landmark.x * imageData.width,
                        y: landmark.y * imageData.height,
                        z: landmark.z || 0,
                        visibility: landmark.visibility || 1.0
                    }));
                });
                
                parent.postMessage({ 
                    type: 'pose_results', 
                    results: {
                        landmarks: processedLandmarks,
                        image: { width: imageData.width, height: imageData.height }
                    }
                }, '*');
            } else {
                parent.postMessage({ 
                    type: 'pose_results', 
                    results: {
                        landmarks: [],
                        image: { width: imageData.width, height: imageData.height }
                    }
                }, '*');
            }

        } catch (e) {
            console.error("[Sandbox] 检测错误:", e);
            parent.postMessage({ 
                type: 'pose_error', 
                error: e.message 
            }, '*');
        }
    }
});