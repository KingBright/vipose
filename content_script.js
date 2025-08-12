// content_script.js - Hybrid logic for robust video detection

console.log("[Content Script] Final Hybrid Logic version loaded.");

function findVideoAndContainer() {
    // Bilibili specific selectors
    const videoElement = document.querySelector(".bpx-player-video-area video, #bilibili-player video");
    // The positioning anchor should be a stable, non-transformed parent.
    // The main player container is a good candidate.
    const positioningContainer = document.querySelector("#bilibili-player");

    if (videoElement && positioningContainer) {
        console.log("[Content Script] Found Bilibili video and its positioning container.");
        return { videoElement, positioningContainer };
    }

    // Generic fallback if Bilibili selectors fail
    console.log("[Content Script] Using generic fallback search.");
    const allVideos = Array.from(document.querySelectorAll("video")).filter(v => v.offsetWidth > 100 && v.offsetHeight > 100);
    if (allVideos.length > 0) {
        allVideos.sort((a, b) => (b.offsetWidth * b.offsetHeight) - (a.offsetWidth * a.offsetHeight));
        const mainVideo = allVideos[0];
        // In generic cases, assume the video's parent is the position anchor
        return { videoElement: mainVideo, positioningContainer: mainVideo.parentElement };
    }

    return { videoElement: null, positioningContainer: null };
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "getVideoDimensions") {
        const { videoElement, positioningContainer } = findVideoAndContainer();

        if (videoElement && positioningContainer) {
            // 1. Get STABLE position from the non-transformed container
            const containerRect = positioningContainer.getBoundingClientRect();
            const videoRect = videoElement.getBoundingClientRect();

            // 2. Get REAL layout dimensions from the video element itself (immune to transform)
            const layoutWidth = videoElement.offsetWidth;
            const layoutHeight = videoElement.offsetHeight;

            // 3. Calculate the true top-left position. Sometimes the video element is offset within its container.
            // We take the container's top-left and add the video's relative offset.
            const trueX = containerRect.left + (videoRect.left - containerRect.left);
            const trueY = containerRect.top + (videoRect.top - containerRect.top);

            // 4. Calculate letterboxing/pillarboxing based on REAL dimensions
            let finalX = trueX;
            let finalY = trueY;
            let finalWidth = layoutWidth;
            let finalHeight = layoutHeight;

            const videoNativeWidth = videoElement.videoWidth;
            const videoNativeHeight = videoElement.videoHeight;

            if (videoNativeWidth > 0 && videoNativeHeight > 0 && layoutWidth > 0 && layoutHeight > 0) {
                const videoAspectRatio = videoNativeWidth / videoNativeHeight;
                const containerAspectRatio = layoutWidth / layoutHeight;
                
                if (Math.abs(videoAspectRatio - containerAspectRatio) > 0.02) {
                    if (videoAspectRatio > containerAspectRatio) { // Letterbox
                        const scaledHeight = layoutWidth / videoAspectRatio;
                        finalY += (layoutHeight - scaledHeight) / 2;
                        finalHeight = scaledHeight;
                    } else { // Pillarbox
                        const scaledWidth = layoutHeight * videoAspectRatio;
                        finalX += (layoutWidth - scaledWidth) / 2;
                        finalWidth = scaledWidth;
                    }
                }
            }

            const response = {
                x: finalX,
                y: finalY,
                width: finalWidth,
                height: finalHeight,
                viewportWidth: window.innerWidth,
                found: true
            };

            console.log("[Content Script] FINAL calculated dimensions:", response);
            sendResponse(response);

        } else {
            console.error("[Content Script] No suitable video element found.");
            sendResponse({ found: false });
        }
    } else if (request.action === "ping") {
        sendResponse({ status: "alive" });
    }
    
    return true; // Keep message channel open for async response
});
